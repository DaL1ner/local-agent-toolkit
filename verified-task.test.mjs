import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runVerifiedTask,parseTestCount} from './verified-task.mjs';
import {createDispatcher} from './server.mjs';
import {mkdtemp,writeFile,readFile,unlink,rmdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';
const args={runner:'rust',sourceFile:'module.rs',contract:'Return exactly one valid test of the public function.',maxRepairs:2};
const source='pub fn value()->u32 { 3 }';
const code='#[path = "subject.rs"] mod subject; #[test] fn check(){assert_eq!(subject::value(),3);}';
function fixture(outcomes){const calls=[],checks=[],reads=[];const agent={config:{verifiedTestsEnabled:true,root:'unused',model:'local',maxOutputTokens:8192,timeoutMs:100000},run:async(req,opts)=>{calls.push({req,opts});return {status:'ok',finishReason:'stop',output:code,usage:{prompt_tokens:2,completion_tokens:3,total_tokens:5}};}};return {calls,checks,reads,options:{agent,sourceReader:async(root,files)=>{reads.push(files);return [{path:files[0],content:source}]},imageResolver:()=> 'sha256:'+'a'.repeat(64),execute:o=>{checks.push(o);return outcomes[checks.length-1];}}};}
test('one immutable source snapshot, real diagnostic feedback, bounded repair, no mutation claim',async()=>{
 const f=fixture([{kind:'pass',testCount:1},{kind:'compile',diagnostic:'Rust error E0308'},{kind:'pass',testCount:1}]);
 const r=await runVerifiedTask(args,f.options);assert.equal(r.status,'passed_checks');assert.equal(r.modelCalls,2);assert.equal(r.usage.total_tokens,10);assert.equal(f.reads.length,1);assert.equal(f.checks.length,3);assert.ok(f.checks.every(c=>c.source===source));assert.match(f.calls[1].req.task,/Rust error E0308/);assert.match(f.calls[1].req.task,/pub fn value/);assert.equal(f.calls[0].req.files,undefined);assert.equal(r.candidate,code+'\n');assert.equal(r.semanticReviewRequired,true);assert.match(r.scope,/no mutation/i);assert.match(r.sourceSha256,/^[a-f0-9]{64}$/);
});
test('bad inputs, disabled tool, and failed source probe cause no generation',async()=>{
 const f=fixture([{kind:'compile',diagnostic:'unresolved imports'}]);for(const x of [{...args,command:'cargo test'},{...args,sourceFile:'../secret.rs'},{...args,runner:'shell'},{...args,maxRepairs:3}])await assert.rejects(runVerifiedTask(x,f.options));assert.equal(f.reads.length,0);assert.equal(f.calls.length,0);
 const blocked=await runVerifiedTask(args,f.options);assert.equal(blocked.status,'blocked');assert.equal(f.calls.length,0);
 await assert.rejects(runVerifiedTask(args,{...f.options,agent:{...f.options.agent,config:{...f.options.agent.config,verifiedTestsEnabled:false}}}),/disabled/i);
});
test('passing empty or skipped suite is not accepted; repair is capped and infra does not retry',async()=>{
 const f=fixture([{kind:'pass',testCount:1},{kind:'pass',testCount:0},{kind:'pass',testCount:0},{kind:'pass',testCount:0}]);const r=await runVerifiedTask(args,f.options);assert.equal(r.status,'failed_checks');assert.equal(r.modelCalls,3);assert.equal(f.checks.length,4);
 const g=fixture([{kind:'pass',testCount:1}]);g.options.execute=o=>{if(g.checks.length){throw Error('docker offline')}g.checks.push(o);return {kind:'pass',testCount:1}};const b=await runVerifiedTask(args,g.options);assert.equal(b.status,'error');assert.equal(g.calls.length,1);
});
test('real file read uses workspace paths and leaves source unchanged',async t=>{
 const d=await mkdtemp(path.join(tmpdir(),'verified-task-'));const p=path.join(d,'module.rs');await writeFile(p,source);t.after(async()=>{await unlink(p);await rmdir(d)});const f=fixture([{kind:'pass',testCount:1},{kind:'pass',testCount:1}]);delete f.options.sourceReader;f.options.agent.config.root=d;const r=await runVerifiedTask(args,f.options);assert.equal(r.status,'passed_checks');assert.equal(await readFile(p,'utf8'),source);
});
test('parse test counts rejects summaries with skipped tests and no trustworthy count',()=>{
 assert.equal(parseTestCount('rust','test result: ok. 4 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished'),4);
 assert.equal(parseTestCount('rust','test result: ok. 3 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished'),null);
 assert.equal(parseTestCount('typescript','ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ skipped 0\nℹ todo 0'),3);assert.equal(parseTestCount('typescript','fake success'),null);
});
test('MCP exposes and dispatches new tool without forwarding to ordinary agent.run',async()=>{
 let received;const dispatch=createDispatcher({run:()=>{throw Error('wrong tool')}},{verifiedRunner:async a=>{received=a;return {status:'passed_checks',semanticReviewRequired:true}}});const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,params});await dispatch(rpc(1,'initialize',{protocolVersion:'2025-11-25'}));await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});const list=await dispatch(rpc(2,'tools/list',{}));assert.ok(list.result.tools.some(c=>c.name==='run_verified_test_task'));const result=await dispatch(rpc(3,'tools/call',{name:'run_verified_test_task',arguments:args}));assert.deepEqual(received,args);assert.equal(result.result.isError,false);
});

test('service backend automatically performs preflight, repair and final check through one authenticated HTTP client',async t=>{
 const {createVerifierService}=await import('./verifier-service.mjs');const {createVerifierClient}=await import('./verifier-client.mjs');
 const token='d'.repeat(64),image='sha256:'+'f'.repeat(64),checks=[];let resolves=0;
 const server=createVerifierService({token,imageResolver:r=>{assert.equal(r,'rust');resolves++;return image;},execute:job=>{checks.push(job);return checks.length===2?{kind:'compile',testCount:null,diagnostic:'Rust error E0308'}:{kind:'pass',testCount:1,diagnostic:'ok'};}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const f=fixture([]);delete f.options.imageResolver;delete f.options.execute;f.options.agent.config.verificationBackend='service';f.options.agent.config.verifierToken=token;
 f.options.clientFactory=opts=>createVerifierClient({...opts,port:server.address().port});
 const r=await runVerifiedTask(args,f.options);assert.equal(r.status,'passed_checks');assert.equal(r.verificationBackend,'service');assert.equal(r.modelCalls,2);assert.equal(checks.length,3);assert.equal(resolves,1);assert.ok(checks.every(c=>c.source===source&&c.image===image));assert.match(f.calls[1].req.task,/Rust error E0308/);
});
test('service unavailable or missing token never runs local Docker or generates a candidate',async()=>{
 const f=fixture([]);delete f.options.imageResolver;delete f.options.execute;f.options.agent.config.verificationBackend='service';f.options.clientFactory=()=>{throw Error('Verifier unavailable');};
 const r=await runVerifiedTask(args,f.options);assert.equal(r.status,'error');assert.equal(r.verificationBackend,'service');assert.equal(r.modelCalls,0);assert.match(r.diagnostic,/Verifier unavailable/);
 delete f.options.clientFactory;const missing=await runVerifiedTask(args,f.options);assert.equal(missing.status,'error');assert.equal(missing.modelCalls,0);assert.match(missing.diagnostic,/token/i);assert.equal(f.calls.length,0);
});
