import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ADVANCED_IDS,typedTask,getTypedCases,typedPlan} from './typed-oracle.mjs';
import {runRepairCycle} from './repair-cycle.mjs';
import {seedPlan,makeSeed,checkSeedReport,summarizeSeeded} from './seeded-repair.mjs';
import {verifyTypedCases} from './typed-verifier.mjs';
import {readFile} from 'node:fs/promises';
const request={role:'test_writer',task:'Contract',profile:'standard',maxOutputTokens:8192,skills:['contract-tests','rust-tests-examples']};
function report(kind){return verifyTypedCases('R1',(_,i)=>({kind:i===0?kind==='compile'?'compile':kind==='baseline'?'test':'pass':kind==='coverage'?'pass':'test',diagnostic:'specific diagnostic'}));}
test('advanced tasks add trait, filesystem and async generic fixtures without changing old plan',()=>{
 assert.deepEqual(ADVANCED_IDS,['R2','R3','TS2']);assert.equal(typedPlan(1).length,4);assert.equal(typedPlan(1,ADVANCED_IDS).length,6);
 for(const id of ADVANCED_IDS){const a=getTypedCases(id), b=getTypedCases(id,{hidden:true});assert.equal(a[0].source,b[0].source);assert.ok(a.length>=7&&b.length>=4);assert.equal(new Set([...a.slice(1),...b.slice(1)].map(c=>c.name)).size,a.length+b.length-2);for(const c of [...a.slice(1),...b.slice(1)])assert.notEqual(c.source,a[0].source);assert.ok(typedTask(id).request.task.length<16384);}
});
test('seed is verified without generation and repair budget and usage count only real requests',async()=>{
 const calls=[],checks=[];const result=await runRepairCycle({request,language:'rust',initialCandidate:'// seeded',maxRepairs:2,generate:async req=>{calls.push(req);return {status:'ok',finishReason:'stop',output:'// repaired',usage:{prompt_tokens:7,completion_tokens:3,total_tokens:10}}},verify:candidate=>{checks.push(candidate);return report(checks.length===1?'compile':'pass')}});
 assert.equal(result.status,'complete');assert.equal(result.attempts[0].origin,'seed');assert.equal(result.attempts[0].generationMs,0);assert.equal(result.attempts[1].number,2);assert.equal(calls.length,1);assert.equal(result.usage.total_tokens,10);assert.match(calls[0].task,/specific diagnostic/);assert.match(calls[0].task,/seeded/);assert.equal(checks.length,2);
});
test('seed must be nonempty and cannot add extra model calls',async()=>{
 let calls=0;const options={request,language:'rust',initialCandidate:'// seeded',maxRepairs:2,generate:async()=>{calls++;return {status:'ok',finishReason:'stop',output:'// still broken',usage:{total_tokens:1}}},verify:()=>report('compile')};
 const r=await runRepairCycle(options);assert.ok(calls<=2);assert.equal(r.attempts[0].origin,'seed');
 await assert.rejects(runRepairCycle({...options,initialCandidate:''}),/candidate/i);
});
test('six seed scenarios are deterministic and validate actual failure class',async()=>{
 const plan=seedPlan();assert.equal(plan.length,6);
 for(const s of plan){const ref=await readFile(new URL('./benchmarks/typed-pilot/reference-'+s.id.toLowerCase()+'.'+typedTask(s.id).extension,import.meta.url),'utf8');const seed=makeSeed(s,ref);assert.notEqual(seed,ref);assert.equal(seed,makeSeed(s,ref));}
 for(const kind of ['compile','baseline','coverage']){assert.doesNotThrow(()=>checkSeedReport(kind,report(kind).report));assert.throws(()=>checkSeedReport(kind,report('pass').report),/seed/i);}
 assert.throws(()=>checkSeedReport('compile',report('baseline').report),/seed/i);
 const summary=summarizeSeeded([{kind:'compile',status:'complete',modelCalls:1,usage:{total_tokens:10},hidden:{baselinePass:true,detected:3,mutants:3}},{kind:'compile',status:'failed',modelCalls:2,usage:{total_tokens:20}}]);assert.equal(summary.total,2);assert.equal(summary.completed,1);assert.equal(summary.modelCalls,3);assert.equal(summary.totalTokens,30);
});
