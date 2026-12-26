import { LocalAgent,loadConfig } from './agent.mjs';
import { runRepairCycle } from './repair-cycle.mjs';
import { resolveDockerImage,verifyInDocker } from './docker-verifier.mjs';
import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const bench=new URL('./benchmarks/2026-12-26-v05/',import.meta.url);
const args=process.argv.slice(2);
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
  if(args.length!==3||!['T2','T3'].includes(id)||!['standard','deep'].includes(profile)||!['0','1','2'].includes(limit))
    throw new Error('Usage: node repair-benchmark.mjs T2|T3 standard|deep 0|1|2 OR smoke');
  const maxRepairs=Number(limit);
  const config=loadConfig(),agent=new LocalAgent(config);
  if(!config.apiKey)throw new Error('LOCAL_AGENT_API_KEY is not configured in this shell');
  if(config.maxOutputTokens<8192)throw new Error('Benchmark requires maxOutputTokens >= 8192');
  const tasks=JSON.parse(await readFile(new URL('tasks.json',bench),'utf8'));
  const request={...tasks[id],profile,maxOutputTokens:8192,skills:['contract-tests','node-tests-examples','async-js-tests-examples'],model:config.model};
  const runs=new URL('repair-cycle-runs/',bench);
  await mkdir(runs,{recursive:true});
  const name=id+'-'+profile+'-'+limit+'-'+randomUUID();
  const dir=new URL(name+'/',runs);
  await mkdir(dir);
  const save=(file,data)=>writeFile(new URL(file,dir),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  await save('run.json',{id,profile,maxRepairs,image,request});
  const result=await runRepairCycle({request,maxRepairs,generate:req=>agent.run(req),verify:candidate=>verifyInDocker(id,candidate,image),
    onAttempt:async attempt=>{
      await save('attempt-'+attempt.number+'.json',attempt);
      if(attempt.candidate)await writeFile(new URL('attempt-'+attempt.number+'.mjs',dir),attempt.candidate,{flag:'wx'});
      const report=attempt.verification?.report;
      console.log(JSON.stringify({attempt:attempt.number,status:attempt.response?.status,baselinePass:report?.baselinePass,detected:report?.detected,mutants:report?.mutants,comparison:attempt.comparison,error:attempt.error,verificationError:attempt.verificationError}));
    }});
  const best=result.attempts.find(a=>a.number===result.bestAttempt);
  const summary={status:result.status,reason:result.reason,bestAttempt:result.bestAttempt,attemptCount:result.attempts.length,
    baselinePass:best?.verification.report.baselinePass??false,detected:best?.verification.report.detected??null,
    mutants:best?.verification.report.mutants??null,usage:result.usage,elapsedMs:result.elapsedMs,runDirectory:dir.pathname};
  await save('summary.json',summary);
  console.log(JSON.stringify(summary,null,2));
  if(result.status!=='complete')process.exitCode=1;
}
main().catch(e=>{console.error('Benchmark stopped:',e.message);process.exitCode=1;});