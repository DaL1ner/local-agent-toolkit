import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getTypedCases,typedTask,typedPlan} from './typed-oracle.mjs';
import {buildTypedDockerArgs,classifyTypedResult,verifyTypedCases} from './typed-verifier.mjs';
import {runRepairCycle} from './repair-cycle.mjs';
import {selectSkills} from './local-skills.mjs';
const image='sha256:'+'a'.repeat(64), name='local-agent-check-'+'b'.repeat(32);
test('typed tasks have independent fixed visible and hidden cases and bounded balanced paired plan',()=>{
 for(const id of ['R1','TS1']){
  const a=getTypedCases(id), b=getTypedCases(id,{hidden:true});
  assert.equal(a[0].source,b[0].source);assert.equal(a[0].name,'correct');
  assert.ok(a.length>=7&&b.length>=3);assert.equal(new Set([...a.slice(1),...b.slice(1)].map(c=>c.name)).size,a.length+b.length-2);
  for(const c of [...a.slice(1),...b.slice(1)])assert.notEqual(c.source,a[0].source);
  assert.ok(typedTask(id).request.task.includes(id==='R1'?'subject.rs':'subject.mts'));
 }
 assert.equal(typedPlan(3).length,12);assert.equal(typedPlan(1).length,4);
 assert.throws(()=>typedPlan(4));assert.throws(()=>getTypedCases('unknown'));
});
test('typed sandbox allows only fixed runners and scratch tmpfs; no automatic pulls or writable host mount',()=>{
 for(const language of ['rust','typescript']){
  const args=buildTypedDockerArgs({language,image,name,fixture:'D:\\tmp\\fixture'});
  for(const flag of ['--network=none','--read-only','--cap-drop=ALL','--pull=never','--user=65534:65534'])assert.ok(args.includes(flag));
  assert.ok(args.some(a=>a.includes('target=/work,readonly')));assert.ok(args.some(a=>a.includes('/scratch:')));
  assert.ok(args.at(-1).includes(language==='rust'?'rustc':'tsc'));
 }
 assert.throws(()=>buildTypedDockerArgs({language:'sh',image,name,fixture:'D:\\tmp\\fixture'}));
 assert.throws(()=>buildTypedDockerArgs({language:'rust',image:'rust:latest',name,fixture:'D:\\tmp\\fixture'}));
});
test('compiler failures are repairable on baseline and never count as killed mutants',()=>{
 assert.equal(classifyTypedResult({status:10}).kind,'compile');
 assert.equal(classifyTypedResult({status:11}).kind,'test');
 assert.throws(()=>classifyTypedResult({status:137}));
 const failed=verifyTypedCases('R1',()=>({kind:'compile',diagnostic:'error[E0308]'}));
 assert.equal(failed.report.baselinePass,false);assert.equal(failed.report.detected,null);
 assert.ok(failed.report.outcomes.slice(1).every(o=>o.exit===null&&!o.verified));
 let n=0;assert.throws(()=>verifyTypedCases('R1',()=>++n===1?{kind:'pass'}:{kind:'compile'}),/mutant/i);
});
test('typed Docker command has a single image boundary and shell entrypoint, no inherited Node runner',()=>{
 for(const language of ['rust','typescript']){
  const args=buildTypedDockerArgs({language,image,name,fixture:'D:\\tmp\\fixture'});
  assert.equal(args.filter(a=>a===image).length,1);
  assert.deepEqual(args.slice(-5,-1),['--entrypoint','/bin/sh',image,'-c']);
  assert.equal(args.filter(a=>a==='--entrypoint'||a.startsWith('--entrypoint=')).length,1);
  assert.ok(!args.includes('--entrypoint=node'));
  assert.ok(!args.includes('--test-reporter=spec'));
  assert.ok(!args.includes('--test'));
  assert.ok(args.indexOf('--tmpfs')<args.indexOf(image));
 }
});
test('typed repair prompt retains language and normalizes its code fence',async()=>{
 for(const [language,skill,fence] of [['rust','rust-tests-examples','rust'],['typescript','typescript-tests','ts']]){
  const request={role:'test_writer',task:'Contract',profile:'standard',maxOutputTokens:8192,skills:['contract-tests',skill]};
  await selectSkills(request.skills,'test_writer');
  let n=0;const calls=[];
  const result=await runRepairCycle({request,language, generate:async req=>{calls.push(req);return {status:'ok',finishReason:'stop',output:'```'+fence+'\n// candidate\n```'}},verify:async candidate=>{assert.equal(candidate,'// candidate\n');return verifyTypedCases(language==='rust'?'R1':'TS1',(_,i)=>i===0?{kind:++n===1?'compile':'pass',diagnostic:'type error'}:{kind:'test'});}});
  assert.equal(result.status,'complete');assert.equal(calls.length,2);assert.match(calls[1].task,new RegExp(language==='rust'?'Rust':'TypeScript'));assert.doesNotMatch(calls[1].task,/JavaScript/);assert.deepEqual(calls[1].skills,request.skills);
 }
});


test('typed Docker failures retain exit status and bounded diagnostic rather than losing cause',()=>{
 assert.throws(()=>classifyTypedResult({status:125,stderr:'docker: invalid mount option'}), e=>e.message.includes('125')&&e.message.includes('invalid mount option'));
 assert.throws(()=>classifyTypedResult({status:12,stdout:'[typed-runner] rust test exit=126',stderr:'Permission denied'}),e=>e.message.includes('12')&&e.message.includes('Permission denied')&&e.message.includes('rust test exit=126'));
 assert.throws(()=>classifyTypedResult({status:null,signal:'SIGTERM',error:{code:'ETIMEDOUT'}}),e=>e.message.includes('SIGTERM')&&e.message.includes('ETIMEDOUT'));
 assert.throws(()=>classifyTypedResult({status:125,stderr:'x'.repeat(20000)}),e=>e.message.length<8500);
});
