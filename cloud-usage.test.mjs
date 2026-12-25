import test from 'node:test';
import assert from 'node:assert/strict';
import { measureUsage } from './cloud-usage.mjs';
const event=(timestamp,input,cached,output,reasoning)=>JSON.stringify({timestamp,type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{input_tokens:input,cached_input_tokens:cached,output_tokens:output,reasoning_output_tokens:reasoning,total_tokens:input+output},last_token_usage:{input_tokens:999}}}});
const t1='2026-12-25T10:00:00Z',t2='2026-12-25T10:01:00Z',t3='2026-12-25T10:02:00Z';
test('measurement subtracts cumulative snapshots, not sums of total counters or last usage',async()=>{
  const lines=[event(t1,100,60,20,10),event(t2,200,130,50,20),event(t3,300,200,60,25)];
  const r=await measureUsage(lines,{from:t1,to:t2});
  assert.deepEqual(r.usage,{input_tokens:100,cached_input_tokens:70,uncached_input_tokens:30,output_tokens:30,reasoning_output_tokens:10,total_tokens:130});
  assert.equal(r.baseline,t1);assert.equal(r.end,t2);
});
test('full fresh session uses cumulative totals and ignores unrelated events',async()=>{
  const r=await measureUsage(['{"type":"message","text":"not exported"}',event(t1,100,60,20,10),event(t2,200,130,50,20)]);
  assert.equal(r.usage.total_tokens,250);assert.equal(r.usage.uncached_input_tokens,70);assert.equal(r.baseline,null);
  assert.doesNotMatch(JSON.stringify(r),/not exported/);
});
test('fails on unavailable baseline, counters reset, malformed usage or empty interval',async()=>{
  await assert.rejects(measureUsage([event(t2,200,130,50,20)],{from:t1}),/baseline/i);
  await assert.rejects(measureUsage([event(t1,200,130,50,20),event(t2,100,60,20,10)]),/reset/i);
  await assert.rejects(measureUsage([event(t1,10,20,1,1)]),/invalid/i);
  await assert.rejects(measureUsage([event(t1,100,60,20,10)],{from:t1}),/interval/i);
});
