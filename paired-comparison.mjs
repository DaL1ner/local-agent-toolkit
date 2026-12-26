import {validateReport} from './repair-feedback.mjs';
import {summarizeHoldout} from './repair-comparison.mjs';

const USAGE_FIELDS=['prompt_tokens','completion_tokens','total_tokens'];
const infrastructure=result=>['verification-error','generation-error'].includes(result.reason);
export function cycleWorkMs(result){
 return result.attempts.reduce((sum,a)=>sum+(a.generationMs??0)+(a.verificationMs??0),0);
}

// A projection of the already executed first attempt, not a second model call.
export function projectInitial(result){
 const first=result.attempts[0];
 if(!first||first.number!==1)throw new Error('Missing first attempt');
 const report=first.error?null:first.verification?.report;
 if(report)validateReport(report);
 const complete=report?.baselinePass&&report.detected===report.mutants;
 const usage={};
 for(const field of USAGE_FIELDS){
  const n=first.response?.usage?.[field];
  usage[field]=Number.isSafeInteger(n)&&n>=0?n:null;
 }
 return {status:complete?'complete':report?.baselinePass?'partial':'failed',
  reason:first.error??(complete?'objective-met':'repair-limit'),bestAttempt:report?1:null,
  attempts:[first],usage,elapsedMs:cycleWorkMs({attempts:[first]})};
}

// This function is called only after generation and repair have concluded.
// Cache identical bytes within this physical run, never across jobs or different oracles.
export async function evaluateBranches(results,verifyHidden){
 const branches=results.map(()=>({hiddenElapsedMs:null,hiddenReused:false}));
 if(results.some(infrastructure))return {branches,physicalChecks:0,physicalHiddenMs:0};
 const cache=new Map();
 let physicalChecks=0,physicalHiddenMs=0;
 for(const [i,result] of results.entries()){
  const best=result.attempts.find(a=>a.number===result.bestAttempt);
  if(!best)continue;
  if(cache.has(best.candidate)){
   branches[i]={...structuredClone(cache.get(best.candidate)),hiddenReused:true};
   continue;
  }
  const start=Date.now();
  physicalChecks++;
  try{
   const {report}=await verifyHidden(best.candidate);
   validateReport(report);
   if(report.id!==best.verification.report.id+'-hidden')throw Error('Mismatched hidden oracle');
   const elapsed=Date.now()-start;
   physicalHiddenMs+=elapsed;
   branches[i]={hidden:report,hiddenElapsedMs:elapsed,hiddenReused:false};
   cache.set(best.candidate,branches[i]);
  }catch(error){
   const elapsed=Date.now()-start;
   physicalHiddenMs+=elapsed;
   branches[i]={hiddenError:String(error?.message??'Unknown hidden verifier error').slice(0,512),hiddenElapsedMs:elapsed,hiddenReused:false};
   break;
  }
 }
 return {branches,physicalChecks,physicalHiddenMs};
}

export function pairedHoldoutPlan(repeats=3){
 if(!Number.isInteger(repeats)||repeats<1||repeats>3)throw new Error('Invalid repeats (1..3)');
 const ids=['T4','T5','T6'],plan=[];
 for(let repetition=1;repetition<=repeats;repetition++){
  for(let i=0;i<ids.length;i++){
   const id=ids[(i+repetition-1)%ids.length],pairId=id+'-'+repetition;
   const deep={id,repetition,pairId,strategy:'deep',profile:'deep',maxRepairs:0,retryRegression:false};
   const paired={id,repetition,pairId,strategy:'paired',profile:'standard',maxRepairs:2,retryRegression:true};
   plan.push(...((i%2===0)===(repetition%2===1)?[deep,paired]:[paired,deep]));
  }
 }
 return plan;
}

const numeric=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const sum=values=>values.every(numeric)?values.reduce((a,b)=>a+b,0):null;
const avg=values=>values.length&&values.every(n=>typeof n==='number'&&Number.isFinite(n))?values.reduce((a,b)=>a+b,0)/values.length:null;
function score(row){return Number.isInteger(row?.mutants)&&row.mutants>0?(row.baselinePass?row.detected:0):null;}
export function summarizePaired(rows){
 const physical=rows.filter(r=>r.strategy==='deep'||r.strategy==='repair');
 const pairs=new Map();
 for(const r of rows.filter(r=>r.strategy==='standard'||r.strategy==='repair')){
  if(typeof r.pairId!=='string'||!r.pairId)throw Error('Missing pair ID');
  const pair=pairs.get(r.pairId)??{};
  if(pair[r.strategy])throw Error('Duplicate pair branch');
  pair[r.strategy]=r;pairs.set(r.pairId,pair);
 }
 const matched=[];
 for(const pair of pairs.values()){
  const {standard,repair}=pair;
  if(!standard||!repair)continue;
  if(standard.initialCandidateSha256!==repair.initialCandidateSha256||
     standard.initialReportSha256!==repair.initialReportSha256||
     standard.attemptCount!==1||repair.attemptCount<1||
     (standard.runDirectory&&repair.runDirectory&&standard.runDirectory!==repair.runDirectory))
    throw Error('Mismatched pair initial candidate');
  matched.push(pair);
 }
 const visible=matched.filter(({standard,repair})=>score(standard)!==null&&score(repair)!==null&&standard.mutants===repair.mutants);
 const hidden=matched.filter(({standard,repair})=>score(standard.hidden)!==null&&score(repair.hidden)!==null&&standard.hidden.mutants===repair.hidden.mutants);
 const delta=(pairs,get)=>pairs.length?pairs.reduce((s,p)=>s+get(p.repair)-get(p.standard),0):null;
 return {strategies:summarizeHoldout(rows),pairs:matched.length,unpaired:pairs.size-matched.length,
  visiblePairs:visible.length,hiddenPairs:hidden.length,
  visibleDelta:delta(visible,score),hiddenDelta:delta(hidden,r=>score(r.hidden)),
  improvedVisible:visible.filter(p=>score(p.repair)>score(p.standard)).length,
  improvedHidden:hidden.filter(p=>score(p.repair.hidden)>score(p.standard.hidden)).length,
  regressedHidden:hidden.filter(p=>score(p.repair.hidden)<score(p.standard.hidden)).length,
  meanAdditionalMs:avg(matched.map(p=>numeric(p.repair.elapsedMs)&&numeric(p.standard.elapsedMs)?p.repair.elapsedMs-p.standard.elapsedMs:null)),
  meanAdditionalTokens:avg(matched.map(p=>numeric(p.repair.usage?.total_tokens)&&numeric(p.standard.usage?.total_tokens)?p.repair.usage.total_tokens-p.standard.usage.total_tokens:null)),
  physicalCalls:sum(physical.map(r=>r.attemptCount)),hypotheticalCalls:sum(rows.map(r=>r.attemptCount)),
  physicalTotalTokens:sum(physical.map(r=>r.usage?.total_tokens)),hypotheticalTotalTokens:sum(rows.map(r=>r.usage?.total_tokens))};
}