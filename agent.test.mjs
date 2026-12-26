import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadConfig, LocalAgent } from './agent.mjs';

async function fixture(t, overrides = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'local-agent-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'src'));
  await writeFile(path.join(root, 'src', 'demo.ts'), 'export const double = (n: number) => n * 2;');
  await writeFile(path.join(root, '.env'), 'SECRET=hidden');
  const config = loadConfig({
    LOCAL_AGENT_ROOT: root, LOCAL_AGENT_API_KEY: 'test-key',
    ...overrides
  });
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push({ url: String(url), opts });
    if (String(url).endsWith('/models')) return Response.json({data:[{id:'alternative'}]});
    return Response.json({model:'alternative', choices:[{message:{content:'test result'},finish_reason:'stop'}],
      usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110}});
  };
  return {agent: new LocalAgent(config, fetcher), calls, config};
}

test('defaults use the requested provider and declared context', () => {
  const c = loadConfig({LOCAL_AGENT_API_KEY:'fake'});
  assert.equal(c.baseUrl, 'http://192.168.0.110:8080/v1');
  assert.equal(c.model, 'models\\Ternary-Bonsai-2.5-27B-PTQ1_0-mtp.gguf');
  assert.equal(c.contextWindow, 262144);
});
test('delegates task and reads only explicitly selected paths, with bounded output', async t => {
  const {agent,calls} = await fixture(t);
  const result = await agent.run({role:'test_writer',task:'Write two tests for double with supplied expected values',files:['src/demo.ts'],model:'alternative',maxOutputTokens:256});
  assert.equal(result.status,'ok'); assert.equal(result.output,'test result');
  assert.equal(result.modelRequested,'alternative'); assert.equal(result.modelReported,'alternative');
  assert.equal(result.usage.total_tokens,110);
  assert.equal(calls.length,1); assert.match(calls[0].url,/\/chat\/completions$/);
  assert.equal(calls[0].opts.headers.Authorization,'Bearer test-key');
  const body = JSON.parse(calls[0].opts.body);
  assert.equal(body.model,'alternative'); assert.equal(body.max_tokens,256);
  assert.match(body.messages[1].content,/export const double/);
  assert.doesNotMatch(body.messages[1].content,/SECRET=hidden/);
  assert.doesNotMatch(JSON.stringify(result),/test-key/);
  assert.deepEqual(result.files,['src/demo.ts']);
});
test('rejects absolute paths, traversal, restricted files and unknown roles before network', async t => {
  const {agent,calls,config} = await fixture(t);
  for (const file of ['../outside.ts','.env',path.join(config.root,'src','demo.ts'),'src/../.env','src/demo.ts:stream']) {
    await assert.rejects(agent.run({role:'explorer',task:'Inspect',files:[file]}));
  }
  await assert.rejects(agent.run({role:'unknown',task:'Inspect'}));
  await assert.rejects(agent.run({role:'explorer',task:'Inspect',maxOutputTokens:999999}));
  assert.equal(calls.length,0);
});
test('fails closed on input size limits', async t => {
  const {agent,calls} = await fixture(t,{LOCAL_AGENT_MAX_INPUT_BYTES:'1024'});
  await assert.rejects(agent.run({role:'explorer',task:'x'.repeat(1500)}),/budget|limit/i);
  assert.equal(calls.length,0);
});
test('lists models dynamically', async t => {
  const {agent,calls} = await fixture(t);
  assert.deepEqual(await agent.listModels(),['alternative']);
  assert.match(calls[0].url,/\/models$/);
});
test('rejects missing credential, invalid endpoint and unsupported arguments', async t => {
  const {agent,calls} = await fixture(t);
  assert.throws(()=>loadConfig({LOCAL_AGENT_URL:'file:///etc/passwd'}));
  assert.throws(()=>loadConfig({LOCAL_AGENT_URL:'http://user:pass@localhost/v1'}));
  await assert.rejects(new LocalAgent(loadConfig({}), async()=>assert.fail('network')).listModels(),/API_KEY/);
  await assert.rejects(agent.run({role:'explorer',task:'Inspect',endpoint:'http://example.org'}),/argument/i);
  assert.equal(calls.length,0);
});
test('does not silently treat HTTP or malformed output as success; handles truncation', async t => {
  const {config} = await fixture(t);
  await assert.rejects(new LocalAgent(config,async()=>new Response('private error', {status:503})).run({role:'explorer',task:'Inspect'}),/503/);
  assert.equal((await new LocalAgent(config,async()=>Response.json({choices:[]})).run({role:'explorer',task:'Inspect'})).status,'error');
  const truncated = new LocalAgent(config,async()=>Response.json({choices:[{message:{content:'partial'},finish_reason:'length'}]}));
  assert.equal((await truncated.run({role:'explorer',task:'Inspect'})).status,'truncated');
});
test('timeout is explicit and has no automatic fallback', async t => {
  const {config} = await fixture(t,{LOCAL_AGENT_TIMEOUT_MS:'20'});
  let count=0;
  const agent = new LocalAgent(config,async (_url,opts)=>{
    count++;
    return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true}));
  });
  // Keep the process alive while AbortSignal.timeout uses an unref'd timer.
  const keepAlive = setInterval(()=>{},100);
  try { await assert.rejects(agent.run({role:'explorer',task:'Inspect'}),/timeout/i); }
  finally {clearInterval(keepAlive);}
  assert.equal(count,1);
});

test('explicit launch root takes precedence and reports effective safe settings', async t=>{
  const {config}=await fixture(t);
  const c=loadConfig({LOCAL_AGENT_ROOT:'other-root',LOCAL_AGENT_API_KEY:'do-not-return',LOCAL_AGENT_MAX_OUTPUT_TOKENS:'16384',LOCAL_AGENT_DEFAULT_OUTPUT_TOKENS:'8192'},['--root',config.root]);
  assert.equal(c.root,config.root);
  assert.equal(c.rootSource,'argument');
  const status=await new LocalAgent(c).status();
  assert.equal(status.root,config.root);
  assert.equal(status.rootIsDirectory,true);
  assert.equal(status.defaultOutputTokens,8192);
  assert.equal(status.maxOutputTokens,16384);
  assert.equal(status.apiKeyConfigured,true);
  assert.doesNotMatch(JSON.stringify(status),/do-not-return/);
  assert.throws(()=>loadConfig({},['--root','relative']),/absolute/i);
  assert.throws(()=>loadConfig({},['--root',config.root,'--root',config.root]),/argument/i);
});
test('verified test opt-in can be explicitly passed by launcher without environment forwarding',async t=>{
  const {config}=await fixture(t);
  assert.equal(loadConfig({},['--root',config.root]).verifiedTestsEnabled,false);
  assert.equal(loadConfig({LOCAL_AGENT_ENABLE_VERIFIED_TESTS:'1'},['--root',config.root]).verifiedTestsEnabled,true);
  const c=loadConfig({},['--root',config.root,'--enable-verified-tests']);
  assert.equal(c.verifiedTestsEnabled,true);
  assert.equal((await new LocalAgent(c).status()).verifiedTestsEnabled,true);
  assert.throws(()=>loadConfig({},['--enable-verified-tests']),/argument/i);
  assert.throws(()=>loadConfig({},['--root',config.root,'--enable-verified-tests','--enable-verified-tests']),/argument/i);
  assert.throws(()=>loadConfig({},['--root',config.root,'--arbitrary']),/argument/i);
});

test('default generation budget and explicit larger cap are independent', async t=>{
  const {agent,calls}=await fixture(t);
  await agent.run({role:'explorer',task:'Small task'});
  assert.equal(JSON.parse(calls[0].opts.body).max_tokens,8192);
  await agent.run({role:'explorer',task:'Larger task',maxOutputTokens:16384});
  assert.equal(JSON.parse(calls[1].opts.body).max_tokens,16384);
  assert.throws(()=>loadConfig({LOCAL_AGENT_MAX_OUTPUT_TOKENS:'1024',LOCAL_AGENT_DEFAULT_OUTPUT_TOKENS:'2048'}));
  assert.equal(loadConfig({LOCAL_AGENT_MAX_OUTPUT_TOKENS:'1024'}).defaultOutputTokens,1024);
});

test('reasoning-only truncated completion preserves metrics without returning reasoning text', async t=>{
  const {config}=await fixture(t);
  const agent=new LocalAgent(config,async()=>Response.json({
    model:'another',choices:[{message:{content:null,reasoning_content:'private reasoning'},finish_reason:'length'}],
    usage:{prompt_tokens:150,completion_tokens:4096,total_tokens:4246,completion_tokens_details:{reasoning_tokens:4096}}
  }));
  const r=await agent.run({role:'test_writer',task:'Tests',maxOutputTokens:4096});
  assert.equal(r.status,'truncated');
  assert.equal(r.output,'');
  assert.equal(r.finishReason,'length');
  assert.equal(r.maxOutputTokens,4096);
  assert.equal(r.usage.completion_tokens,4096);
  assert.equal(r.diagnostics.reasoningTokens,4096);
  assert.equal(r.diagnostics.reasoningPresent,true);
  assert.equal(r.diagnostics.contentPresent,false);
  assert.doesNotMatch(JSON.stringify(r),/private reasoning/);
});

test('empty stopped and malformed completion return explicit non-success with available metrics', async t=>{
  const {config}=await fixture(t);
  for(const sample of [{choices:[{message:{content:''},finish_reason:'stop'}]}, {choices:[]}]){
    const r=await new LocalAgent(config,async()=>Response.json({...sample,usage:{completion_tokens:12}})).run({role:'explorer',task:'Inspect'});
    assert.equal(r.status,'error'); assert.equal(r.output,''); assert.equal(r.usage.completion_tokens,12);
    assert.ok(r.message);
  }
});

test('reasoning budget is optional and forwards exact zero or positive value without changing total generation cap', async t=>{
  const {agent,calls}=await fixture(t);
  const a=await agent.run({role:'explorer',task:'No extra budget',maxOutputTokens:4096});
  assert.equal(Object.hasOwn(JSON.parse(calls[0].opts.body),'thinking_budget_tokens'),false);
  assert.equal(a.reasoningBudgetTokensRequested,null);
  for(const [i,budget] of [0,1024].entries()) {
    const result=await agent.run({role:'explorer',task:'Bound thinking',maxOutputTokens:4096,reasoningBudgetTokens:budget});
    const body=JSON.parse(calls[i+1].opts.body);
    assert.equal(body.thinking_budget_tokens,budget);
    assert.equal(body.max_tokens,4096);
    assert.equal(result.reasoningBudgetTokensRequested,budget);
    assert.equal(result.nominalAnswerTokens,4096-budget);
    // A provider accepting the request does not prove that the thinking budget was applied.
    assert.equal(result.diagnostics.reasoningBudgetApplied,null);
  }
});

test('rejects invalid reasoning budgets before any provider request and reserves answer space', async t=>{
  const {agent,calls}=await fixture(t);
  for(const budget of [-1,1.5,'100',null,4096,4033,999999]){
    await assert.rejects(agent.run({role:'explorer',task:'Test',maxOutputTokens:4096,reasoningBudgetTokens:budget}),/reasoningBudgetTokens/);
  }
  assert.equal(calls.length,0);
  await agent.run({role:'explorer',task:'Test',maxOutputTokens:4096,reasoningBudgetTokens:4032});
  assert.equal(calls.length,1);
});

test('named profiles use fixed reasoning budgets while omission retains legacy behavior', async t=>{
  const {agent,calls}=await fixture(t);
  for(const [profile,budget] of [['fast',0],['standard',1024],['deep',4096]]){
    const r=await agent.run({role:'implementer',task:'Candidate',profile});
    const body=JSON.parse(calls.at(-1).opts.body);
    assert.equal(body.thinking_budget_tokens,budget);
    assert.equal(body.max_tokens,8192);
    assert.equal(r.profile,profile);
  }
  for(const args of [{profile:'unknown'},{profile:'standard',reasoningBudgetTokens:0},{profile:'deep',maxOutputTokens:4096}]){
    await assert.rejects(agent.run({role:'implementer',task:'Candidate',...args}));
  }
  assert.equal(calls.length,3);
});

test('numbered evidence validates exact quotes and line ranges against sent snapshots',async t=>{
  const {config}=await fixture(t);
  await writeFile(path.join(config.root,'src','demo.ts'),'first\r\nsecond\r\n');
  let body;
  const result={claims:[{claim:'Second line',evidence:[{path:'src/demo.ts',startLine:2,endLine:2,quote:'second'}]}],unknowns:[]};
  const agent=new LocalAgent(config,async(_url,opts)=>{
    body=JSON.parse(opts.body);
    return Response.json({choices:[{message:{content:JSON.stringify(result)},finish_reason:'stop'}]});
  });
  const args={role:'explorer',task:'Inspect',files:['src/demo.ts'],evidenceMode:'verified'};
  const r=await agent.run(args);
  assert.equal(r.status,'ok');
  assert.equal(r.evidence.status,'valid');
  assert.equal(r.evidence.checked,1);
  assert.match(JSON.parse(body.messages[1].content).files[0].content,/1\tfirst\n2\tsecond/);
  for(const bad of [{path:'../private.ts'},{startLine:3,endLine:3},{quote:'invented'},{startLine:2,endLine:1}]){
    const old=result.claims[0].evidence[0];
    result.claims[0].evidence[0]={...old,...bad};
    const invalid=await agent.run(args);
    assert.equal(invalid.status,'invalid_evidence');
    assert.equal(invalid.evidence.status,'invalid');
    result.claims[0].evidence[0]=old;
  }
  result.claims[0].evidence=[];
  assert.equal((await agent.run(args)).status,'invalid_evidence');
});

test('verified evidence rejects wrong mode and does not widen file access',async t=>{
  const {agent,calls}=await fixture(t);
  for(const args of [{role:'explorer',evidenceMode:'verified'},{role:'implementer',evidenceMode:'verified',files:['src/demo.ts']},{role:'explorer',evidenceMode:'unknown'},{role:'explorer',evidenceMode:'verified',files:['.env']}]){
    await assert.rejects(agent.run({task:'Inspect',...args}));
  }
  assert.equal(calls.length,0);
});

test('range evidence uses the original numbered snapshot even when the file changes during provider execution',async t=>{
  const {config}=await fixture(t);
  const file=path.join(config.root,'src','demo.ts');
  await writeFile(file,'before\r\n  exact indentation\r\n');
  let sent;
  const response={claims:[{claim:'Observed',evidence:[{path:'src/demo.ts',startLine:2,endLine:2}]}],unknowns:[]};
  const a=new LocalAgent(config,async(_url,opts)=>{
    sent=JSON.parse(opts.body);
    await writeFile(file,'changed after request');
    return Response.json({choices:[{message:{content:JSON.stringify(response)},finish_reason:'stop'}]});
  });
  const args={role:'explorer',task:'Inspect',files:['src/demo.ts'],evidenceMode:'ranges'};
  const r=await a.run(args);
  assert.equal(r.status,'ok');assert.equal(r.evidence.status,'valid');assert.match(sent.messages[0].content,/Do NOT reproduce or include quotes/);
  assert.match(JSON.parse(sent.messages[1].content).files[0].content,/2\t  exact indentation/);
  assert.equal(JSON.parse(r.output).excerpts[0].quote,'  exact indentation');
  assert.equal(r.diagnostics.rawOutputBytes,Buffer.byteLength(JSON.stringify(response)));
  assert.equal(r.diagnostics.returnedOutputBytes,Buffer.byteLength(r.output));
});

test('range mode rejects unauthorized roles/paths, malformed model output and truncated packets without fallback',async t=>{
  const {agent,calls,config}=await fixture(t);
  for(const args of [{role:'explorer'},{role:'implementer',files:['src/demo.ts']},{role:'explorer',files:['.env']}])await assert.rejects(agent.run({task:'Inspect',evidenceMode:'ranges',...args}));
  assert.equal(calls.length,0);
  const args={role:'explorer',task:'Inspect',files:['src/demo.ts'],evidenceMode:'ranges'};
  let finish='stop';const a=new LocalAgent(config,async()=>Response.json({choices:[{message:{content:'untrusted invalid text'},finish_reason:finish}]}));
  const invalid=await a.run(args);assert.equal(invalid.status,'invalid_evidence');assert.equal(invalid.output,'');assert.equal(invalid.evidence.status,'invalid');
  finish='length';const truncated=await a.run(args);assert.equal(truncated.status,'truncated');assert.equal(truncated.output,'');assert.equal(truncated.evidence,null);
});

test('loads only explicitly selected role-compatible micro-skills into the system message and reports fingerprints',async t=>{
  const {agent,calls}=await fixture(t);
  const task='Generate tests for demo';
  const args={role:'test_writer',task,files:['src/demo.ts'],profile:'standard',skills:['contract-tests','node-tests','async-js-tests']};
  const r=await agent.run(args);
  const {messages,max_tokens,thinking_budget_tokens}=JSON.parse(calls[0].opts.body);
  assert.match(messages[0].content,/contract-tests/);
  assert.match(messages[0].content,/assert\.rejects/);
  assert.match(messages[0].content,/pending promise/i);
  assert.doesNotMatch(messages[0].content,/rust-tests/);
  assert.equal(JSON.parse(messages[1].content).task,task);
  assert.equal(max_tokens,8192);assert.equal(thinking_budget_tokens,1024);
  assert.deepEqual(r.skills.map(s=>s.id),args.skills);
  for(const s of r.skills){assert.match(s.sha256,/^[a-f0-9]{64}$/);assert.ok(s.bytes>0&&s.bytes<=4096);}
  const b=await agent.run({role:'test_writer',task});
  assert.deepEqual(b.skills,[]);
  assert.doesNotMatch(JSON.parse(calls[1].opts.body).messages[0].content,/contract-tests|assert\.rejects/);
  const status=await agent.status();
  assert.ok(status.skillCatalog.some(s=>s.id==='node-tests'&&s.roles.includes('test_writer')));
});

test('rejects unknown, duplicate, wrong-role, traversal and excessive skill selections before provider call',async t=>{
  const {agent,calls}=await fixture(t);
  for(const skills of [null,'node-tests',['../node-tests'],['unknown'],['node-tests','node-tests'],['source-trace'],['node-tests','rust-tests'],['node-tests','contract-tests','async-js-tests','rust-tests']]){
    await assert.rejects(agent.run({role:'test_writer',task:'Tests',skills}),/skill/i);
  }
  assert.equal(calls.length,0);
});

test('selected skill instructions count toward the serialized input cap',async t=>{
  const {agent,calls}=await fixture(t,{LOCAL_AGENT_MAX_INPUT_BYTES:'1024'});
  await assert.rejects(agent.run({role:'test_writer',task:'Tests',skills:['contract-tests','node-tests','async-js-tests']}),/budget/i);
  assert.equal(calls.length,0);
});

test('all catalogue entries load as bounded exact versioned content',async()=>{
  const {SKILL_CATALOG,selectSkills}=await import('./local-skills.mjs');
  const {createHash}=await import('node:crypto');
  const {readFile}=await import('node:fs/promises');
  for(const {id,roles} of SKILL_CATALOG){
    const [actual]=await selectSkills([id],roles[0]);
    const expected=await readFile(new URL(`./skills/${id}.md`,import.meta.url));
    assert.equal(actual.sha256,createHash('sha256').update(expected).digest('hex'));
    assert.equal(actual.bytes,expected.length);
    assert.ok(actual.text.trim());
  }
});

test('range-trace is an explorer-only alternative to source-trace',async()=>{
  const {selectSkills}=await import('./local-skills.mjs');
  const selected=await selectSkills(['range-trace','extract-facts'],'explorer');
  assert.equal(selected.length,2);assert.match(selected[0].text,/never quote text/);
  await assert.rejects(selectSkills(['range-trace','source-trace'],'explorer'),/variants/);
  await assert.rejects(selectSkills(['range-trace'],'implementer'),/role/);
});

test('example variants retain original instructions and are independently selectable',async t=>{
  const {agent,calls}=await fixture(t);
  const {selectSkills}=await import('./local-skills.mjs');
  for(const [base,variant,pattern] of [['node-tests','node-tests-examples',/recordingMock/],['async-js-tests','async-js-tests-examples',/settled/]]){
    const [original]=await selectSkills([base],'test_writer');
    const [expanded]=await selectSkills([variant],'test_writer');
    assert.ok(expanded.text.startsWith(original.text));
    assert.notEqual(expanded.sha256,original.sha256);
    assert.match(expanded.text,pattern);
  }
  const skills=['contract-tests','node-tests-examples','async-js-tests-examples'];
  const r=await agent.run({role:'test_writer',task:'Tests',profile:'deep',maxOutputTokens:8192,skills});
  assert.deepEqual(r.skills.map(s=>s.id),skills);
  const body=JSON.parse(calls[0].opts.body);
  assert.equal(body.thinking_budget_tokens,4096);assert.equal(body.max_tokens,8192);
  assert.match(body.messages[0].content,/recordingMock/);
  assert.match(body.messages[0].content,/settled/);
  await assert.rejects(agent.run({role:'test_writer',task:'Tests',skills:['node-tests','node-tests-examples']}),/skill/i);
  await assert.rejects(agent.run({role:'test_writer',task:'Tests',skills:['async-js-tests-examples','rust-tests']}),/skill/i);
  await assert.rejects(agent.run({role:'explorer',task:'Inspect',skills:['node-tests-examples']}),/skill/i);
  assert.equal(calls.length,1);
});

test('standalone verifier is explicit, service token is not returned, and missing token does not enable fallback',async t=>{
 const {config}=await fixture(t);const root=config.root,token='c'.repeat(64);
 assert.equal(loadConfig({},['--root',root]).verificationBackend,'docker-cli');
 const c=loadConfig({LOCAL_AGENT_VERIFIER_TOKEN:token},['--root',root,'--enable-verified-tests','--verifier-service']);
 assert.equal(c.verificationBackend,'service');assert.equal(c.verifierToken,token);
 const status=await new LocalAgent(c).status();assert.equal(status.verificationBackend,'service');assert.equal(status.verifierTokenConfigured,true);assert.doesNotMatch(JSON.stringify(status),new RegExp(token));
 const missing=loadConfig({},['--root',root,'--enable-verified-tests','--verifier-service']);assert.equal(missing.verificationBackend,'service');assert.equal((await new LocalAgent(missing).status()).verifierTokenConfigured,false);
 assert.throws(()=>loadConfig({},['--root',root,'--verifier-service']),/opt-in|verified/i);
 assert.throws(()=>loadConfig({},['--root',root,'--enable-verified-tests','--verifier-service','--verifier-service']),/argument/i);
});
