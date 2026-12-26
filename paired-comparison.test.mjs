import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectInitial, evaluateBranches, pairedHoldoutPlan, summarizePaired} from './paired-comparison.mjs';
import {runRepairCycle} from './repair-cycle.mjs';

const request={role:'test_writer',task:'Contract',profile:'standard',maxOutputTokens:8192,skills:['contract-tests']};
function verification(pass,detected,id='T4'){
 return {report:{id,baselinePass:pass,mutants:2,detected:pass?detected.length:null,
  outcomes:[{name:'correct',expectedPass:true,actualPass:pass,verified:pass,exit:pass?0:1},
  ...['first','second'].map(name=>({name,expectedPass:false,actualPass:!detected.includes(name),verified:detected.includes(name),exit:detected.includes(name)?1:0}))]},
 diagnostic:pass?undefined:'test failure'};
}
function fixture(reports){
 const calls=[],checks=[],events=[];
 return {calls,checks,events,options:{request,generate:async req=>{
  calls.push(req);events.push('generate');
  return {status:'ok',finishReason:'stop',output:'// candidate '+calls.length,usage:{prompt_tokens:5,completion_tokens:10,total_tokens:15}};
 },verify:async candidate=>{checks.push(candidate);events.push('visible');return reports[checks.length-1];}}};
}
test('pair uses one initial generation and projects the exact initial result and cost',async()=>{
 const f=fixture([verification(true,['first']),verification(true,['first','second'])]);
 const repair=await runRepairCycle(f.options);
 const standard=projectInitial(repair);
 assert.equal(standard.bestAttempt,1);assert.equal(standard.status,'partial');
 assert.equal(standard.attempts[0].candidate,repair.attempts[0].candidate);
 assert.deepEqual(standard.attempts[0].verification,repair.attempts[0].verification);
 assert.equal(standard.usage.total_tokens,15);assert.equal(repair.usage.total_tokens,30);
 assert.equal(f.calls.length,2);assert.equal(f.checks.length,2);
 assert.equal(standard.elapsedMs,standard.attempts[0].generationMs+standard.attempts[0].verificationMs);
 const evaluation=await evaluateBranches([standard,repair],async candidate=>{
  f.events.push('hidden');return verification(true,['first'],'T4-hidden');
 });
 assert.equal(evaluation.physicalChecks,2);
 assert.deepEqual(f.events,['generate','visible','generate','visible','hidden','hidden']);
});
test('completed initial candidate is reused, including hidden check and hypothetical cost',async()=>{
 const f=fixture([verification(true,['first','second'])]);
 const repair=await runRepairCycle(f.options);const standard=projectInitial(repair);
 let calls=0;
 const r=await evaluateBranches([standard,repair],async()=>{calls++;return verification(true,['first'],'T4-hidden')});
 assert.equal(standard.status,'complete');assert.equal(repair.status,'complete');
 assert.equal(f.calls.length,1);assert.equal(f.checks.length,1);assert.equal(calls,1);
 assert.equal(r.physicalChecks,1);assert.equal(r.branches[1].hiddenReused,true);
 assert.deepEqual(r.branches[0].hidden,r.branches[1].hidden);
 assert.equal(r.branches[0].hiddenElapsedMs,r.branches[1].hiddenElapsedMs);
});
test('rejected repair keeps original hidden evaluation; failed initial counts as invalid',async()=>{
 const f=fixture([verification(false,[]),verification(false,[])]);
 const repair=await runRepairCycle(f.options);const standard=projectInitial(repair);
 assert.equal(standard.status,'failed');assert.equal(standard.bestAttempt,1);assert.equal(repair.bestAttempt,1);
 const r=await evaluateBranches([standard,repair],async()=>verification(false,[],'T4-hidden'));
 assert.equal(r.physicalChecks,1);assert.equal(r.branches[0].hidden.baselinePass,false);
});
test('verifier infrastructure error halts hidden checks and incomplete generation has no best',async()=>{
 const f=fixture([verification(true,['first'])]);
 const repair=await runRepairCycle({...f.options,verify:async()=>{throw Error('offline')}});
 const initial=projectInitial(repair);
 assert.equal(initial.reason,'verification-error');assert.equal(initial.bestAttempt,null);
 const hidden=await evaluateBranches([initial,repair],async()=>{throw Error('must not run')});
 assert.equal(hidden.physicalChecks,0);
 const g=fixture([]);
 const incomplete=await runRepairCycle({...g.options,generate:async()=>({status:'truncated',finishReason:'length',usage:{total_tokens:10}})});
 assert.equal(projectInitial(incomplete).reason,'generation-incomplete');assert.equal(projectInitial(incomplete).bestAttempt,null);
});
test('hidden failure stops subsequent hidden checks without adding model calls',async()=>{
 const f=fixture([verification(true,['first']),verification(true,['first','second'])]);
 const repair=await runRepairCycle(f.options);
 const r=await evaluateBranches([projectInitial(repair),repair],async()=>{throw Error('hidden offline')});
 assert.equal(r.physicalChecks,1);assert.equal(r.branches[0].hiddenError,'hidden offline');
 assert.equal(r.branches[1].hidden,undefined);assert.equal(f.calls.length,2);
});
test('paired plan produces nine pairs and nine deep controls in three repeats',()=>{
 const plan=pairedHoldoutPlan(3);
 assert.equal(plan.length,18);
 for(const id of ['T4','T5','T6'])for(let rep=1;rep<=3;rep++){
  const jobs=plan.filter(j=>j.id===id&&j.repetition===rep);
  assert.equal(jobs.length,2);assert.equal(jobs[0].pairId,jobs[1].pairId);
  assert.equal(jobs.find(j=>j.strategy==='paired').maxRepairs,2);
  assert.equal(jobs.find(j=>j.strategy==='deep').maxRepairs,0);
 }
 assert.throws(()=>pairedHoldoutPlan(4),/repeats/);
});
test('paired summary counts actual calls once and paired quality deltas including invalid baseline',()=>{
 const base={pairId:'T4-1',baselinePass:false,detected:null,mutants:11,attemptCount:1,
  elapsedMs:1000,usage:{total_tokens:10},hidden:{baselinePass:false,detected:null,mutants:4},initialCandidateSha256:'same',initialReportSha256:'report'};
 const standard={...base,strategy:'standard'};
 const repair={...base,strategy:'repair',baselinePass:true,detected:11,attemptCount:2,
  elapsedMs:3000,usage:{total_tokens:25},hidden:{baselinePass:true,detected:4,mutants:4}};
 const deep={...repair,strategy:'deep',attemptCount:1};
 const r=summarizePaired([standard,repair,deep]);
 assert.equal(r.physicalCalls,3);assert.equal(r.hypotheticalCalls,4);
 assert.equal(r.physicalTotalTokens,50);assert.equal(r.pairs,1);
 assert.equal(r.visibleDelta,11);assert.equal(r.hiddenDelta,4);assert.equal(r.meanAdditionalMs,2000);
 assert.equal(r.meanAdditionalTokens,15);
 assert.throws(()=>summarizePaired([standard,{...repair,initialCandidateSha256:'different'}]),/pair/);
 assert.throws(()=>summarizePaired([standard,{...repair,initialReportSha256:'different'}]),/pair/);
});