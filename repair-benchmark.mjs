import { LocalAgent,loadConfig } from './agent.mjs';
import { runRepairCycle } from './repair-cycle.mjs';
import { resolveDockerImage,verifyInDocker,getBenchmarkCases } from './docker-verifier.mjs';
import { comparisonPlan,summarizeComparison,holdoutPlan,summarizeHoldout } from './repair-comparison.mjs';
import { readFile,mkdir,writeFile,appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID,createHash } from 'node:crypto';
import {projectInitial,evaluateBranches,cycleWorkMs,pairedHoldoutPlan,summarizePaired} from './paired-comparison.mjs';

const bench=new URL('./benchmarks/2026-12-26-v05/',import.meta.url);
const holdoutBench=new URL('./benchmarks/2026-12-26-holdout/',import.meta.url);
const args=process.argv.slice(2);
const saveJson=(dir,file,data)=>writeFile(new URL(file,dir),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
async function runOne({job,agent,model,image,tasks,parent}){
  const {id,profile,maxRepairs,repetition,strategy,retryRegression=false}=job;
  const request={...tasks[id],profile,maxOutputTokens:8192,skills:['contract-tests','node-tests-examples',...(['T4','T5'].includes(id)?[]:['async-js-tests-examples'])],model};
  const name=id+'-'+profile+'-'+maxRepairs+'-'+randomUUID();
  const dir=new URL(name+'/',parent);
  await mkdir(dir);
  await saveJson(dir,'run.json',{...job,image,request});
  console.log(JSON.stringify({event:'start',id,profile,strategy,maxRepairs,repetition,runDirectory:fileURLToPath(dir)}));
  const result=await runRepairCycle({request,maxRepairs,retryRegression,generate:req=>agent.run(req),verify:candidate=>verifyInDocker(id,candidate,image),
    onAttempt:async attempt=>{
      await saveJson(dir,'attempt-'+attempt.number+'.json',attempt);
      if(attempt.candidate)await writeFile(new URL('attempt-'+attempt.number+'.mjs',dir),attempt.candidate,{flag:'wx'});
      const report=attempt.verification?.report;
      console.log(JSON.stringify({event:'attempt',id,profile,strategy,repetition,attempt:attempt.number,status:attempt.response?.status,
        baselinePass:report?.baselinePass,detected:report?.detected,mutants:report?.mutants,
        generationMs:attempt.generationMs,verificationMs:attempt.verificationMs,comparison:attempt.comparison,recoveryFrom:attempt.recoveryFrom,
        error:attempt.error,verificationError:attempt.verificationError}));
    }});
  if(job.pairId){
    const paired=strategy==='paired';
    const results=paired?[projectInitial(result),result]:[result];
    const strategies=paired?['standard','repair']:['deep'];
    const evaluation=await evaluateBranches(results,candidate=>verifyInDocker(id,candidate,image,{hidden:true}));
    const first=result.attempts[0];
    const hash=value=>typeof value==='string'?createHash('sha256').update(value).digest('hex'):null;
    const initialCandidateSha256=hash(first.candidate);
    const initialReportSha256=first.verification?.report?hash(JSON.stringify(first.verification.report)):null;
    const rows=[];
    for(const [i,branch] of results.entries()){
      const best=branch.attempts.find(a=>a.number===branch.bestAttempt);
      const h=evaluation.branches[i],branchStrategy=strategies[i];
      // The sum of generation and visible checking times is identical in definition
      // for all projected branches; persistence overhead remains in physical-run.json.
      const elapsedMs=cycleWorkMs(branch);
      const summary={...job,strategy:branchStrategy,maxRepairs:branchStrategy==='repair'?maxRepairs:0,
        retryRegression:branchStrategy==='repair'&&retryRegression,image,model,
        initialCandidateSha256,initialReportSha256,bestCandidateSha256:hash(best?.candidate),
        status:branch.status,reason:branch.reason,bestAttempt:branch.bestAttempt,
        attemptCount:branch.attempts.length,expectedMutants:getBenchmarkCases(id).length-1,
        baselinePass:best?.verification.report.baselinePass??false,detected:best?.verification.report.detected??null,
        mutants:best?.verification.report.mutants??null,usage:branch.usage,elapsedMs,
        hiddenElapsedMs:h.hiddenElapsedMs,hiddenReused:h.hiddenReused,hiddenError:h.hiddenError,
        totalElapsedMs:h.hiddenElapsedMs===null?null:elapsedMs+h.hiddenElapsedMs,
        runDirectory:fileURLToPath(dir)};
      if(h.hidden){
        summary.hidden={baselinePass:h.hidden.baselinePass,detected:h.hidden.detected,mutants:h.hidden.mutants};
        await saveJson(dir,'hidden-'+branchStrategy+'.json',h.hidden);
      }
      await saveJson(dir,paired&&i===0?'standard-summary.json':'summary.json',summary);
      rows.push(summary);
      console.log(JSON.stringify({event:'result',...summary},null,2));
    }
    await saveJson(dir,'physical-run.json',{...job,attemptCount:result.attempts.length,usage:result.usage,
      cycleElapsedMs:result.elapsedMs,generationAndVerificationMs:cycleWorkMs(result),
      hiddenChecks:evaluation.physicalChecks,hiddenElapsedMs:evaluation.physicalHiddenMs,
      physicalElapsedMs:result.elapsedMs+evaluation.physicalHiddenMs});
    return rows;
  }
  const best=result.attempts.find(a=>a.number===result.bestAttempt);
  const summary={...job,image,model,status:result.status,reason:result.reason,bestAttempt:result.bestAttempt,
    attemptCount:result.attempts.length,expectedMutants:getBenchmarkCases(id).length-1,
    baselinePass:best?.verification.report.baselinePass??false,detected:best?.verification.report.detected??null,
    mutants:best?.verification.report.mutants??null,usage:result.usage,elapsedMs:result.elapsedMs,runDirectory:fileURLToPath(dir)};
  if(strategy){
    const t=Date.now();
    // Hidden evaluation happens after selection; no hidden report is supplied to generate().
    if(best&&!['verification-error','generation-error'].includes(summary.reason)){
      try{
        const {report}=verifyInDocker(id,best.candidate,image,{hidden:true});
        await saveJson(dir,'hidden-verification.json',report);
        summary.hidden={baselinePass:report.baselinePass,detected:report.detected,mutants:report.mutants};
      }catch(error){summary.hiddenError=String(error?.message??'Unknown hidden verifier error').slice(0,512);}
    }
    summary.hiddenElapsedMs=Date.now()-t;
    summary.totalElapsedMs=summary.elapsedMs+summary.hiddenElapsedMs;
  }
  await saveJson(dir,'summary.json',summary);
  console.log(JSON.stringify({event:'result',...summary},null,2));
  return summary;
}
async function checkHoldoutReferences(image){
  const results=[];
  for(const id of ['T4','T5','T6']){
    const reference=await readFile(new URL('reference-'+id.toLowerCase()+'.mjs',holdoutBench),'utf8');
    for(const hidden of [false,true]){
      const {report}=verifyInDocker(id,reference,image,{hidden});
      const result={id,hidden,baselinePass:report.baselinePass,detected:report.detected,mutants:report.mutants};
      console.log(JSON.stringify({event:'oracle-smoke',...result}));
      if(!report.baselinePass||report.detected!==report.mutants)throw new Error('Holdout reference failed: '+id+' hidden='+hidden);
      results.push(result);
    }
  }
  return results;
}
async function main(){
  const image=resolveDockerImage(process.env.LOCAL_AGENT_DOCKER_IMAGE||'node:24-bookworm-slim');
  if(args.length===1&&args[0]==='smoke'){
    const reference=await readFile(new URL('reference-t3.mjs',bench),'utf8');
    const {report}=verifyInDocker('T3',reference,image);
    console.log(JSON.stringify({image,baselinePass:report.baselinePass,detected:report.detected,mutants:report.mutants},null,2));
    if(!report.baselinePass||report.detected!==report.mutants)process.exitCode=1;
    return;
  }
  const [id,profile,limit]=args;
  const paired=id==='paired';
  const holdout=id==='holdout'||paired;
  const comparison=id==='compare'||holdout;
  let plan;
  if(comparison&&args.length<=2&&(profile===undefined||['1','2','3'].includes(profile)))plan=paired?pairedHoldoutPlan(Number(profile??3)):holdout?holdoutPlan(Number(profile??1)):comparisonPlan(Number(profile??3));
  else if(args.length===3&&['T2','T3'].includes(id)&&['standard','deep'].includes(profile)&&['0','1','2'].includes(limit))
    plan=[{id,profile,maxRepairs:Number(limit)}];
  else throw new Error('Usage: node repair-benchmark.mjs compare [1|2|3] OR holdout [1|2|3] OR paired [1|2|3] OR T2|T3 standard|deep 0|1|2 OR smoke');
  const config=loadConfig(),agent=new LocalAgent(config);
  if(!config.apiKey)throw new Error('LOCAL_AGENT_API_KEY is not configured in this shell');
  if(config.maxOutputTokens<8192)throw new Error('Benchmark requires maxOutputTokens >= 8192');
  const suite=holdout?holdoutBench:bench;
  const tasks=JSON.parse(await readFile(new URL('tasks.json',suite),'utf8'));
  const runs=new URL('repair-cycle-runs/',suite);
  await mkdir(runs,{recursive:true});
  if(!comparison){
    const summary=await runOne({job:plan[0],agent,model:config.model,image,tasks,parent:runs});
    if(summary.status!=='complete')process.exitCode=1;
    return;
  }
  const batch=new URL((paired?'paired-':'comparison-')+randomUUID()+'/',runs);
  await mkdir(batch);
  await saveJson(batch,'plan.json',{image,model:config.model,mode:paired?'paired':'independent',plan});
  if(holdout)await saveJson(batch,'oracle-smoke.json',await checkHoldoutReferences(image));
  const rows=[];
  let aborted=false,finishedJobs=0;
  const started=Date.now();
  for(const job of plan){
    const output=await runOne({job,agent,model:config.model,image,tasks,parent:batch});
    const summaries=Array.isArray(output)?output:[output];
    rows.push(...summaries);
    finishedJobs++;
    await appendFile(new URL('results.ndjson',batch),summaries.map(s=>JSON.stringify(s)).join('\n')+'\n');
    if(summaries.some(summary=>summary.hiddenError||['verification-error','generation-error'].includes(summary.reason))){
      aborted=true;break;
    }
  }
  const final={planned:paired?plan.reduce((sum,j)=>sum+(j.strategy==='paired'?2:1),0):plan.length,
    finished:rows.length,plannedJobs:plan.length,finishedJobs,mode:paired?'paired':'independent',
    aborted,image,model:config.model,batchElapsedMs:Date.now()-started,
    batchDirectory:fileURLToPath(batch),comparison:paired?summarizePaired(rows):holdout?summarizeHoldout(rows):summarizeComparison(rows),runs:rows};
  await saveJson(batch,'comparison.json',final);
  console.log(JSON.stringify({event:'comparison',...final},null,2));
  if(aborted)process.exitCode=1;
}
main().catch(e=>{console.error('Benchmark stopped:',e.message);process.exitCode=1;});