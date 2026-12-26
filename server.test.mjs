import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDispatcher } from './server.mjs';

const request=(id, method,params={})=>({jsonrpc:'2.0',id,method,params});
const make=async()=>{
  const dispatch=createDispatcher({
    listModels:async()=>['test-model'],
    run:async args=>({status:'ok',role:args.role,output:'candidate'})
  });
  const result=await dispatch(request(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}));
  assert.equal(result.result.protocolVersion,'2025-11-25');
  assert.deepEqual(result.result.capabilities,{tools:{listChanged:false}});
  assert.equal(await dispatch({jsonrpc:'2.0',method:'notifications/initialized'}),null);
  return dispatch;
};
test('MCP discovery, model list and local task return compatible content', async()=>{
  const dispatch=await make();
  const list=await dispatch(request(2,'tools/list'));
  assert.deepEqual(list.result.tools.map(t=>t.name),['get_local_agent_status','list_local_models','run_local_task','check_test_candidate','run_verified_test_task']);
  const models=await dispatch(request(3,'tools/call',{name:'list_local_models',arguments:{}}));
  assert.deepEqual(JSON.parse(models.result.content[0].text).models,['test-model']);
  const task=await dispatch(request(4,'tools/call',{name:'run_local_task',arguments:{role:'test_writer',task:'test'}}));
  assert.equal(JSON.parse(task.result.content[0].text).output,'candidate');
  assert.equal(task.result.isError,false);
});
test('MCP reports tool errors and protocol errors correctly', async()=>{
  const dispatch=await make();
  const unknown=await dispatch(request(5,'unknown'));
  assert.equal(unknown.error.code,-32601);
  const tool=await dispatch(request(6,'tools/call',{name:'not_a_tool'}));
  assert.equal(tool.error.code,-32602);
  const early=createDispatcher({});
  assert.equal((await early(request(7,'tools/list'))).error.code,-32002);
  assert.equal(await dispatch({jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:99}}),null);
});
test('real stdio server starts, lists tools and returns explicit offline configuration error', {timeout:5000}, async t=>{
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,env:{...process.env,LOCAL_AGENT_API_KEY:''},stdio:['pipe','pipe','pipe']});
  t.after(()=>child.kill());
  const lines=readline.createInterface({input:child.stdout});
  const iter=lines[Symbol.asyncIterator]();
  const call=async msg=>{
    child.stdin.write(JSON.stringify(msg)+'\n');
    return JSON.parse((await iter.next()).value);
  };
  assert.equal((await call(request(1,'initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'test',version:'1'}}))).result.protocolVersion,'2024-11-05');
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
    assert.deepEqual((await call(request(2,'tools/list'))).result.tools.map(t=>t.name).sort(),['check_test_candidate','get_local_agent_status','list_local_models','run_local_task','run_verified_test_task']);
  const result=await call(request(3,'tools/call',{name:'list_local_models',arguments:{}}));
  assert.equal(result.result.isError,true);
  assert.match(result.result.content[0].text,/API_KEY/);
  child.stdin.end();
});

test('end-to-end MCP tool calls over stdio use real HTTP transport to a local mock', {timeout:8000}, async t=>{
  const {createServer}=await import('node:http');
  const root=await mkdtemp(path.join(tmpdir(),'local-agent-mcp-'));
  const selected=path.join(root,'fixture.md');
  await writeFile(selected,'Explicit launch root test');
  t.after(async()=>{await unlink(selected);await rmdir(root);});
  const requests=[];
  const server=createServer(async(req,res)=>{
    let body=''; for await(const chunk of req) body+=chunk;
    requests.push({url:req.url,authorization:req.headers.authorization,body});
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify(req.url.endsWith('/models')?{data:[{id:'mock-model'}]}:{model:'mock-model',choices:[{message:{content:'LOCAL_AGENT_OK'},finish_reason:'stop'}],usage:{total_tokens:12}}));
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const child=spawn(process.execPath,['server.mjs','--root',root],{cwd:import.meta.dirname,env:{
    ...process.env,LOCAL_AGENT_ROOT:import.meta.dirname,LOCAL_AGENT_URL:'http://127.0.0.1:'+server.address().port+'/v1',
    LOCAL_AGENT_API_KEY:'mock-key',LOCAL_AGENT_MODEL:'mock-model',LOCAL_AGENT_TIMEOUT_MS:'5000'
  },stdio:['pipe','pipe','pipe']});
  t.after(()=>child.kill());
  const lines=readline.createInterface({input:child.stdout});
  const iter=lines[Symbol.asyncIterator]();
  const call=async msg=>{
    child.stdin.write(JSON.stringify(msg)+'\n');
    return JSON.parse((await iter.next()).value);
  };
  await call(request(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}));
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const models=await call(request(2,'tools/call',{name:'list_local_models',arguments:{}}));
  assert.deepEqual(JSON.parse(models.result.content[0].text).models,['mock-model']);
  const status=await call(request(3,'tools/call',{name:'get_local_agent_status',arguments:{}}));
  const effective=JSON.parse(status.result.content[0].text);
  assert.equal(effective.root,root);
  assert.equal(effective.rootSource,'argument');
  const task=await call(request(4,'tools/call',{name:'run_local_task',arguments:{role:'test_writer',task:'Connectivity',files:['fixture.md'],maxOutputTokens:4096,reasoningBudgetTokens:1024}}));
  assert.equal(task.result.isError,false);
  const output=JSON.parse(task.result.content[0].text);
  assert.equal(output.output,'LOCAL_AGENT_OK');
  assert.equal(output.usage.total_tokens,12);
  assert.equal(requests[1].authorization,'Bearer mock-key');
  assert.equal(JSON.parse(requests[1].body).model,'mock-model');
  assert.match(JSON.parse(requests[1].body).messages[1].content,/Explicit launch root test/);
  assert.equal(JSON.parse(requests[1].body).thinking_budget_tokens,1024);
  assert.equal(JSON.parse(requests[1].body).max_tokens,4096);
  assert.equal(output.reasoningBudgetTokensRequested,1024);
  assert.equal(output.nominalAnswerTokens,3072);
  child.stdin.end();
  child.kill();
  server.closeAllConnections();
});

test('MCP status exposes effective root and limits without credentials and rejects unknown tool args', async ()=>{
  const dispatch=createDispatcher({
    status:async()=>({root:'D:/Stratum',rootSource:'argument',apiKeyConfigured:true,defaultOutputTokens:8192,maxOutputTokens:16384})
  });
  await dispatch(request(1,'initialize',{protocolVersion:'2025-11-25'}));
  await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});
  const status=await dispatch(request(2,'tools/call',{name:'get_local_agent_status',arguments:{}}));
  assert.equal(status.result.isError,false);
  assert.equal(JSON.parse(status.result.content[0].text).rootSource,'argument');
  const invalid=await dispatch(request(3,'tools/call',{name:'get_local_agent_status',arguments:{root:'elsewhere'}}));
  assert.equal(invalid.result.isError,true);
});

test('MCP advertises and forwards optional thinking budget including zero', async ()=>{
  let forwarded;
  const dispatch=createDispatcher({run:async args=>{forwarded=args;return {status:'ok',output:'candidate'};}});
  await dispatch(request(1,'initialize',{protocolVersion:'2025-11-25'}));
  await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});
  const list=await dispatch(request(2,'tools/list'));
  const schema=list.result.tools.find(t=>t.name==='run_local_task').inputSchema;
  assert.equal(schema.properties.reasoningBudgetTokens.minimum,0);
  assert.equal(schema.required.includes('reasoningBudgetTokens'),false);
  const args={role:'explorer',task:'Test',maxOutputTokens:4096,reasoningBudgetTokens:0};
  const r=await dispatch(request(3,'tools/call',{name:'run_local_task',arguments:args}));
  assert.equal(r.result.isError,false);
  assert.deepEqual(forwarded,args);
});

test('MCP advertises and forwards profile and evidence mode',async()=>{
  let forwarded;
  const dispatch=createDispatcher({run:async args=>{forwarded=args;return {status:'ok'};}});
  await dispatch(request(1,'initialize',{protocolVersion:'2025-11-25'}));
  await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});
  const schema=(await dispatch(request(2,'tools/list'))).result.tools.find(t=>t.name==='run_local_task').inputSchema;
  assert.deepEqual(schema.properties.profile.enum,['fast','standard','deep']);
  assert.deepEqual(schema.properties.evidenceMode.enum,['verified','ranges']);
  const args={role:'explorer',task:'Inspect',files:['src/demo.ts'],profile:'standard',evidenceMode:'verified'};
  await dispatch(request(3,'tools/call',{name:'run_local_task',arguments:args}));
  assert.deepEqual(forwarded,args);
  await dispatch(request(4,'tools/call',{name:'run_local_task',arguments:{...args,evidenceMode:'ranges'}}));
  assert.deepEqual(forwarded,{...args,evidenceMode:'ranges'});
});

test('MCP exposes the allowlisted micro-skill identifiers and forwards selection',async()=>{
  let forwarded;
  const dispatch=createDispatcher({run:async args=>{forwarded=args;return {status:'ok'};}});
  await dispatch(request(1,'initialize',{protocolVersion:'2025-11-25'}));
  await dispatch({jsonrpc:'2.0',method:'notifications/initialized'});
  const schema=(await dispatch(request(2,'tools/list'))).result.tools.find(t=>t.name==='run_local_task').inputSchema;
  assert.ok(schema.properties.skills.items.enum.includes('node-tests'));
  assert.ok(schema.properties.skills.items.enum.includes('node-tests-examples'));
  assert.ok(schema.properties.skills.items.enum.includes('async-js-tests-examples'));
  assert.equal(schema.properties.skills.maxItems,3);
  assert.equal(schema.properties.skills.uniqueItems,true);
  const args={role:'test_writer',task:'Tests',skills:['node-tests','async-js-tests']};
  await dispatch(request(3,'tools/call',{name:'run_local_task',arguments:args}));
  assert.deepEqual(forwarded,args);
});
