import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkTestCandidate} from './candidate-check.mjs';
import {createDispatcher} from './server.mjs';
const source='export const x=1;',sha=createHash('sha256').update(source).digest('hex');
const args={runner:'typescript',sourceFile:'module.ts',sourceSha256:sha,candidate:'import "./subject.mts";'};
const config={verifiedTestsEnabled:true,verificationBackend:'service',verifierToken:'a'.repeat(64),root:'unused'};
function fixture(){const calls=[];return {calls,opts:{agent:{config},sourceReader:async()=>[{content:source}],clientFactory:()=>({resolveImage:async()=> 'sha256:'+'1'.repeat(64),execute:async job=>{calls.push(job);return {kind:'pass',testCount:1,diagnostic:'ok'}}})}};}
test('candidate check pins snapshot and forwards only bounded data to service, no model call',async()=>{
 const f=fixture();const r=await checkTestCandidate(args,f.opts);assert.equal(r.kind,'pass');assert.equal(r.sourceSha256,sha);assert.equal(r.verificationBackend,'service');assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],{runner:'typescript',source,candidate:args.candidate,image:'sha256:'+'1'.repeat(64),timeoutMs:45000});
});
test('rejects unauthorized backend, wrong hash, paths and extra fields before service execution',async()=>{
 const f=fixture();for(const a of [{...args,sourceSha256:'0'.repeat(64)},{...args,sourceFile:'../module.ts'},{...args,command:'echo'},{...args,candidate:'x'.repeat(48001)}])await assert.rejects(checkTestCandidate(a,f.opts));
 await assert.rejects(checkTestCandidate(args,{...f.opts,agent:{config:{...config,verificationBackend:'docker-cli'}}}),/service/i);assert.equal(f.calls.length,0);
});
test('dispatcher offers explicit candidate check and calls it instead of generation',async()=>{
 let received;const dispatch=createDispatcher({run:()=>{throw Error('wrong tool')}},{candidateChecker:async a=>{received=a;return {kind:'pass'}}});const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,params});await dispatch(rpc(1,'initialize',{protocolVersion:'2025-11-25'}));await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});const list=await dispatch(rpc(2,'tools/list',{}));assert.ok(list.result.tools.some(c=>c.name==='check_test_candidate'));const result=await dispatch(rpc(3,'tools/call',{name:'check_test_candidate',arguments:args}));assert.deepEqual(received,args);assert.equal(result.result.isError,false);
});
