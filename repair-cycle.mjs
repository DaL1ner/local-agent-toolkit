import { buildRepairRequest, compareRepairs, validateReport } from './repair-feedback.mjs';

const MAX_CANDIDATE_BYTES=65536;
const USAGE_FIELDS=['prompt_tokens','completion_tokens','total_tokens'];
function normalizeCandidate(output,language){
  if(typeof output!=='string'||!output.trim()||output.includes('\0')||Buffer.byteLength(output)>MAX_CANDIDATE_BYTES)
    throw new Error('Invalid candidate');
  const fence=language==='rust'?/^```(?:rust|rs)?\s*\n([\s\S]*?)\n```\s*$/i:language==='typescript'?/^```(?:typescript|ts|mts)?\s*\n([\s\S]*?)\n```\s*$/i:null;
  if(fence)return output.trim().replace(fence,'$1')+'\n';
  return output.trim().replace(/^```(?:javascript|js|mjs)?\s*\n([\s\S]*?)\n```\s*$/i,'$1')+'\n';
}

// generate and verify are trusted caller-supplied adapters. Neither this module nor
// the MCP server executes returned code. The verifier must enforce isolation itself.
export async function runRepairCycle({request,generate,verify,maxRepairs=2,retryRegression=false,language='javascript',initialCandidate,onAttempt=async()=>{}}){
  if(!['javascript','rust','typescript'].includes(language))throw Error('Invalid repair language');
  if(!Number.isInteger(maxRepairs)||maxRepairs<0||maxRepairs>2) throw new Error('Invalid maxRepairs (0..2)');
  if(typeof retryRegression!=='boolean')throw new Error('Invalid retryRegression');
  if(request?.role!=='test_writer') throw new Error('Only test_writer supported');
  if(typeof request.task!=='string'||!request.task.trim()||Buffer.byteLength(request.task)>16384||
     !['standard','deep'].includes(request.profile)||request.maxOutputTokens!==8192||
     !Array.isArray(request.skills)||request.files?.length||request.evidenceMode||request.reasoningBudgetTokens!==undefined||
     Object.keys(request).some(k=>!['role','task','profile','maxOutputTokens','skills','model'].includes(k)))
    throw new Error('Invalid synthetic benchmark request');
  if(typeof generate!=='function'||typeof verify!=='function'||typeof onAttempt!=='function') throw new Error('Missing trusted adapters');
  const seed=initialCandidate===undefined?undefined:normalizeCandidate(initialCandidate,language);
  const initial=structuredClone(request),attempts=[];
  const started=Date.now();
  let best=null,req=initial,reason='repair-limit';
  for(let i=1;i<=1+maxRepairs;i++){
    const attempt={number:i,request:structuredClone(req)};
    if(i===1&&seed!==undefined){
      attempt.origin='seed';attempt.candidate=seed;attempt.generationMs=0;
    }else{
      const t=Date.now();
      try {attempt.response=await generate(req);} catch {attempt.error='generation-error';}
      attempt.generationMs=Date.now()-t;
    }
    if(attempt.origin!=='seed'&&!attempt.error){
      if(attempt.response?.status!=='ok'||attempt.response?.finishReason!=='stop') attempt.error='generation-incomplete';
      else {
        try {attempt.candidate=normalizeCandidate(attempt.response.output,language);} catch {attempt.error='invalid-candidate';}
      }
    }
    let next;
    if(!attempt.error){
      const v=Date.now();
      try {
        attempt.verification=await verify(attempt.candidate);
        const {report,diagnostic}=attempt.verification;
        validateReport(report);
        attempt.comparison=best?compareRepairs(best.verification.report,report):{accept:true,reason:'initial'};
        if(attempt.comparison.accept){
          // A complete report always stops, even on the final allowed iteration.
          if(report.baselinePass&&report.detected===report.mutants) reason='objective-met';
          else if(i<=maxRepairs){
            next=buildRepairRequest({contract:initial.task,candidate:attempt.candidate,report,diagnostic,language});
            // Hold the original model, skill variant, profile and output budget constant.
            next={...next,...initial,task:next.task};
          }
          best=attempt;
        }else {
          reason=attempt.comparison.reason;
          if(retryRegression&&reason==='coverage-regression'&&i<=maxRepairs){
            const accepted=best.verification;
            next=buildRepairRequest({contract:initial.task,candidate:best.candidate,report:accepted.report,
              diagnostic:accepted.diagnostic,regressedReport:report,language});
            next={...next,...initial,task:next.task};
            attempt.recoveryFrom=best.number;
            reason='repair-limit';
          }
        }
      }catch(error){attempt.error='verification-error';attempt.verificationError=String(error?.message??'Unknown verifier error').slice(0,512);}
      attempt.verificationMs=Date.now()-v;
    }
    attempts.push(attempt);
    await onAttempt(structuredClone(attempt));
    if(attempt.error){reason=attempt.error;break;}
    if(!next) break;
    req=next;
  }
  const status=reason==='objective-met'?'complete':best?.verification.report.baselinePass?'partial':'failed';
  const usage={};
  for(const field of USAGE_FIELDS){
    const values=attempts.filter(a=>a.origin!=='seed').map(a=>a.response?.usage?.[field]);
    usage[field]=values.every(v=>Number.isSafeInteger(v)&&v>=0)?values.reduce((a,b)=>a+b,0):null;
  }
  return {status,reason,bestAttempt:best?.number??null,attempts,usage,elapsedMs:Date.now()-started};
}
