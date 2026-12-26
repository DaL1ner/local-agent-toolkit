import {test} from 'node:test';
import assert from 'node:assert/strict';
import { buildDockerArgs, classifyDockerResult, getBenchmarkCases, docker, resolveDockerImage } from './docker-verifier.mjs';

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
test('Windows Docker executable fallback only on missing PATH entry, never permission denial',()=>{
  const calls=[];
  const spawn=(exe,args)=>{calls.push({exe,args});return calls.length===1?{error:{code:'ENOENT'}}:{status:0,stdout:'ok'};};
  assert.equal(docker(['info'],1000,{platform:'win32',spawn,exists:()=>true}).status,0);
  assert.equal(calls.length,2);assert.match(calls[1].exe,/Docker\\Docker\\resources\\bin\\docker\.exe$/i);
  assert.deepEqual(calls[1].args,['--context','desktop-linux','info']);
  let deniedCalls=0;const denied=docker(['info'],1000,{platform:'win32',spawn:()=>{deniedCalls++;return {status:1,stderr:'permission denied'};},exists:()=>true});
  assert.equal(denied.status,1);assert.equal(deniedCalls,1);
});
test('image resolution distinguishes missing executable, wrong context and denied engine access',()=>{
  const context={status:0,stdout:'npipe:////./pipe/dockerDesktopLinuxEngine'};
  assert.throws(()=>resolveDockerImage('node:24-bookworm-slim','node',{platform:'win32',execute:()=>({error:{code:'ENOENT'}})}),/ENOENT/);
  assert.throws(()=>resolveDockerImage('node:24-bookworm-slim','node',{platform:'win32',execute:()=>({status:0,stdout:'tcp://remote:2375'})}),/unexpected endpoint/i);
  let n=0;assert.throws(()=>resolveDockerImage('node:24-bookworm-slim','node',{platform:'win32',execute:()=>++n===1?context:{status:1,stderr:'permission denied'}}),/permission denied/i);
  n=0;assert.equal(resolveDockerImage('node:24-bookworm-slim','node',{platform:'win32',execute:()=>[++n===1?context:n===2?{status:0,stdout:'linux'}:{status:0,stdout:image+' linux'}][0]}),image);
});
