import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonPlan,summarizeComparison,holdoutPlan,summarizeHoldout} from './repair-comparison.mjs';

test('balanced paired plan alternates order and rejects unbounded runs',()=>{
 const plan=comparisonPlan(3);
 assert.equal(plan.length,12);
 for(const id of ['T2','T3']) for(const profile of ['deep','standard'])
  assert.equal(plan.filter(x=>x.id===id&&x.profile===profile).length,3);
 for(const x of plan)assert.equal(x.maxRepairs,x.profile==='deep'?0:2);
 for(const id of ['T2','T3'])assert.notEqual(plan.find(x=>x.id===id&&x.repetition===1).profile,plan.find(x=>x.id===id&&x.repetition===2).profile);
 assert.throws(()=>comparisonPlan(0),/repeats/);
 assert.throws(()=>comparisonPlan(4),/repeats/);
});
test('aggregation includes invalid baseline as zero and counts actual attempts and usage',()=>{
 const rows=[
  {id:'T2',profile:'deep',status:'partial',baselinePass:true,detected:12,mutants:14,attemptCount:1,elapsedMs:1000,usage:{completion_tokens:10}},
  {id:'T3',profile:'deep',status:'failed',baselinePass:false,detected:null,mutants:21,attemptCount:1,elapsedMs:2000,usage:{completion_tokens:20}},
  {id:'T2',profile:'standard',status:'complete',baselinePass:true,detected:14,mutants:14,attemptCount:2,elapsedMs:3000,usage:{completion_tokens:25}},
 ];
 const report=summarizeComparison(rows);
 assert.equal(report.deep.valid,1);assert.equal(report.deep.detected,12);assert.equal(report.deep.mutants,35);
 assert.equal(report.deep.meanElapsedMs,1500);assert.equal(report.deep.meanCompletionTokens,15);
 assert.equal(report.standard.attempts,2);assert.equal(report.standard.complete,1);
});
test('infrastructure errors and missing verification are not included in quality denominator',()=>{
 const rows=[{id:'T2',profile:'deep',reason:'verification-error',status:'failed',baselinePass:false,attemptCount:1,elapsedMs:1000,usage:{completion_tokens:10}}];
 const r=summarizeComparison(rows);
 assert.equal(r.deep.runs,1);assert.equal(r.deep.evaluable,0);assert.equal(r.deep.mutants,0);assert.equal(r.deep.infrastructureErrors,1);
 assert.equal(r.standard.meanElapsedMs,null);
});
test('holdout comparison has three independent strategies per task and rotates order',()=>{
 const plan=holdoutPlan(3);
 assert.equal(plan.length,27);
 for(const id of ['T4','T5','T6'])for(const strategy of ['deep','standard','repair']){
  assert.equal(plan.filter(x=>x.id===id&&x.strategy===strategy).length,3);
  assert.ok(plan.filter(x=>x.strategy===strategy).every(x=>x.maxRepairs===(strategy==='repair'?2:0)));
 }
 assert.ok(plan.filter(x=>x.strategy==='repair').every(x=>x.retryRegression===true&&x.profile==='standard'));
 assert.notEqual(plan.find(x=>x.id==='T4'&&x.repetition===1).strategy,plan.find(x=>x.id==='T4'&&x.repetition===2).strategy);
});
test('holdout totals keep hidden results separate and distinguish Standard arms',()=>{
 const base={id:'T4',profile:'standard',status:'complete',baselinePass:true,detected:10,mutants:10,attemptCount:1,elapsedMs:1000,usage:{completion_tokens:10}};
 const r=summarizeHoldout([{...base,strategy:'standard',hidden:{baselinePass:true,detected:2,mutants:4}},
 {...base,strategy:'repair',hidden:{baselinePass:true,detected:4,mutants:4}}]);
 assert.equal(r.standard.complete,1);assert.equal(r.repair.complete,1);
 assert.equal(r.standard.hiddenDetected,2);assert.equal(r.repair.hiddenDetected,4);
 assert.equal(r.deep.hiddenEvaluable,0);
});