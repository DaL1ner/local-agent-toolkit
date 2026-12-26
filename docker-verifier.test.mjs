import {test} from 'node:test';
import assert from 'node:assert/strict';
import { buildDockerArgs, classifyDockerResult, getBenchmarkCases } from './docker-verifier.mjs';

const image='sha256:'+'a'.repeat(64),name='local-agent-check-'+'b'.repeat(32);
test('isolated invocation uses a pinned image, no network, read-only fixture and constrained resources',()=>{
  const args=buildDockerArgs({image,name,fixture:'D:\\workspace\\fixture'});
  for(const flag of ['--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65534:65534','--pids-limit=64','--memory=256m','--memory-swap=256m','--cpus=1','--workdir=/work'])
    assert.ok(args.includes(flag),flag);
  assert.ok(args.includes('type=bind,source=D:\\workspace\\fixture,target=/work,readonly'));
  assert.ok(args.includes('--entrypoint=node'));
  assert.deepEqual(args.slice(-5),[image,'--test','--test-reporter=spec','--test-timeout=5000','/work/candidate.test.mjs']);
  assert.throws(()=>buildDockerArgs({image:'node:latest',name,fixture:'D:\\a'}),/image/);
  assert.throws(()=>buildDockerArgs({image,name:'existing-container',fixture:'D:\\a'}),/name/);
  assert.throws(()=>buildDockerArgs({image,name,fixture:'D:\\a,target=/etc'}),/fixture/);
});
test('infrastructure, timeout and container failures are never detected mutants',()=>{
  assert.equal(classifyDockerResult({status:0,stdout:'ok',stderr:''}).exit,0);
  assert.equal(classifyDockerResult({status:1,stdout:'failure',stderr:''}).exit,1);
  for(const status of [null,125,126,127,137]) assert.throws(()=>classifyDockerResult({status}),/execution/);
  assert.throws(()=>classifyDockerResult({status:1,error:new Error('timeout')}),/execution/);
});
test('oracle matches the established two benchmark contracts',()=>{
  const t2=getBenchmarkCases('T2'),t3=getBenchmarkCases('T3');
  assert.equal(t2.length,15);assert.equal(t3.length,22);
  assert.equal(t2[0].name,'correct');assert.match(t3[0].source,/export async function loadOrFetch/);
  assert.ok(t2.some(c=>c.name==='premature return for pending put'));
  assert.throws(()=>getBenchmarkCases('other'),/benchmark/);
});