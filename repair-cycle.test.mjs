import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runRepairCycle } from './repair-cycle.mjs';

const request={role:'test_writer',task:'Contract',profile:'standard',maxOutputTokens:8192,skills:['contract-tests','node-tests-examples','async-js-tests-examples']};
function verification(pass,detected){
  return {report:{id:'T2',baselinePass:pass,mutants:2,detected:pass?detected.length:null,
    outcomes:[{name:'correct',expectedPass:true,actualPass:pass,verified:pass,exit:pass?0:1},
      ...['extra argument','premature settlement'].map(name=>({name,expectedPass:false,actualPass:!detected.includes(name),verified:detected.includes(name),exit:detected.includes(name)?1:0}))]},
    diagnostic:pass?undefined:'AssertionError: expected true'};
}
function fixture(reports){
  const calls=[],checks=[],saved=[];
  return {calls,checks,saved,options:{request,generate:async req=>{calls.push(req);return {status:'ok',finishReason:'stop',output:'// candidate '+calls.length,usage:{completion_tokens:10}};},
    verify:async candidate=>{checks.push(candidate);return reports[checks.length-1];},onAttempt:async attempt=>saved.push(attempt)}};
}
test('up to two repairs, original contract retained and stops at objective',async()=>{
  const f=fixture([verification(false,[]),verification(true,['extra argument']),verification(true,['extra argument','premature settlement'])]);
  const result=await runRepairCycle(f.options);
  assert.equal(result.status,'complete');assert.equal(result.bestAttempt,3);
  assert.equal(f.calls.length,3); assert.equal(f.saved.length,3);
  assert.match(f.calls[1].task,/AssertionError/);assert.match(f.calls[2].task,/premature settlement/);
  assert.match(f.calls[2].task,/Contract/); assert.doesNotMatch(f.calls[2].task,/AssertionError/);
  assert.equal(result.attempts.length,3);
  assert.equal(result.usage.completion_tokens,30);
});
test('stops when no improvement and retains best candidate',async()=>{
  const f=fixture([verification(true,['extra argument']),verification(true,['premature settlement'])]);
  const r=await runRepairCycle(f.options);
  assert.equal(r.status,'partial');assert.equal(r.reason,'coverage-regression');assert.equal(r.bestAttempt,1);
  assert.equal(f.calls.length,2);
});
test('deep single-shot control makes no repair call',async()=>{
  const f=fixture([verification(true,['extra argument'])]);
  const r=await runRepairCycle({...f.options,request:{...request,profile:'deep'},maxRepairs:0});
  assert.equal(r.reason,'repair-limit');assert.equal(f.calls.length,1);assert.equal(r.status,'partial');
});
test('provider and verifier failures stop and preserve prior result',async()=>{
  const f=fixture([verification(true,['extra argument'])]);
  const g=f.options.generate;
  let calls=0;
  const r=await runRepairCycle({...f.options,generate:async req=>++calls===1?g(req):{status:'truncated',finishReason:'length',output:'partial'}});
  assert.equal(r.reason,'generation-incomplete');assert.equal(r.bestAttempt,1);assert.equal(f.checks.length,1);
  const x=await runRepairCycle({...f.options,verify:async()=>{throw new Error('docker failed')}});
  assert.equal(x.reason,'verification-error');assert.equal(x.bestAttempt,null);assert.equal(x.attempts[0].verificationError,'docker failed');
});
test('rejects invalid limits and task roles before generating',async()=>{
  const f=fixture([]);
  await assert.rejects(runRepairCycle({...f.options,maxRepairs:3}),/maxRepairs/);
  await assert.rejects(runRepairCycle({...f.options,request:{...request,role:'implementer'}}),/test_writer/);
  assert.equal(f.calls.length,0);
});
test('experimental recovery retries from the saved best after a coverage regression',async()=>{
  const f=fixture([verification(true,['extra argument']),verification(true,['premature settlement']),verification(true,['extra argument','premature settlement'])]);
  const r=await runRepairCycle({...f.options,retryRegression:true});
  assert.equal(r.status,'complete');assert.equal(r.bestAttempt,3);
  assert.equal(f.calls.length,3);assert.equal(r.attempts[1].comparison.accept,false);
  const payload=JSON.parse(f.calls[2].task.split('\n').at(-1));
  assert.equal(payload.priorCandidate,'// candidate 1\n');
  assert.deepEqual(payload.verificationFeedback.regressedBehaviors,['extra argument']);
  assert.deepEqual(payload.verificationFeedback.behaviors,['premature settlement']);
});
test('recovery cannot exceed the existing limit or accept a second regression',async()=>{
  const f=fixture([verification(true,['extra argument']),verification(true,['premature settlement']),verification(true,['premature settlement'])]);
  const r=await runRepairCycle({...f.options,retryRegression:true});
  assert.equal(r.bestAttempt,1);assert.equal(r.reason,'coverage-regression');assert.equal(f.calls.length,3);
  const g=fixture([verification(true,['extra argument']),verification(true,['premature settlement'])]);
  assert.equal((await runRepairCycle({...g.options,retryRegression:true,maxRepairs:1})).bestAttempt,1);
  assert.equal(g.calls.length,2);
});