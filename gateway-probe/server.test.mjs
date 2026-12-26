import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const server = fileURLToPath(new URL('./server.mjs', import.meta.url));
const request = (id, method, params) => ({jsonrpc:'2.0', id, method, params});
const initialize = request(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}});
const initialized = {jsonrpc:'2.0',method:'notifications/initialized'};
const call = (id,args={},name='local_agent_gateway_probe') => request(id,'tools/call',{name,arguments:args});
function exchange(messages) {
  const result = spawnSync(process.execPath,[server],{input:messages.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:5000,windowsHide:true});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  return result.stdout.trim().split('\n').map(line=>JSON.parse(line));
}
test('stdio handshake exposes only the fixed probe and audit and returns the fixed result',()=>{
  const replies=exchange([initialize,initialized,request(2,'tools/list',{}),call(3)]);
  assert.equal(replies.length,3);
  assert.equal(replies[0].result.protocolVersion,'2025-06-18');
  assert.equal(replies[0].result.serverInfo.name,'local-agent-gateway-probe');
  assert.deepEqual(replies[1].result.tools.map(t=>t.name),['local_agent_gateway_probe','local_agent_gateway_audit']);
  assert.deepEqual(replies[1].result.tools[0].inputSchema,{type:'object',properties:{},additionalProperties:false});
  assert.deepEqual(JSON.parse(replies[2].result.content[0].text),{status:'ok',marker:'LOCAL_AGENT_GATEWAY_PROBE_V1',runtime:process.platform});
});
test('rejects unknown tools and all nonempty or non-object arguments',()=>{
  const replies=exchange([initialize,initialized,call(2,{command:'ignored'}),call(3,[]),call(4,null),call(5,{},'execute'),call(6)]);
  for(const reply of replies.slice(1,5)) assert.equal(reply.error.code,-32602);
  assert.equal(JSON.parse(replies[5].result.content[0].text).status,'ok');
});
test('refuses tool access before the handshake completes',()=>{
  const replies=exchange([call(1),initialize,call(2),initialized,call(3)]);
  assert.equal(replies[0].error.code,-32002);
  assert.equal(replies[2].error.code,-32002);
  assert.equal(JSON.parse(replies[3].result.content[0].text).status,'ok');
});

test('audit accepts no parameters, reports runtime observations and runs only fixed pass/fail fixtures',()=>{
  const replies=exchange([initialize,initialized,call(2,{source:'throw Error()'},'local_agent_gateway_audit'),call(3,{},'local_agent_gateway_audit')]);
  assert.equal(replies[1].error.code,-32602);
  const body=JSON.parse(replies[2].result.content[0].text);
  assert.equal(body.marker,'LOCAL_AGENT_GATEWAY_AUDIT_V1');
  assert.equal(body.runtime,process.platform);
  assert.deepEqual(body.fixedFixtures,{passing:'pass',failing:'test-failure'});
  assert.equal(body.generatedExecutionAllowed,false);
  if(process.platform!=='linux') assert.equal(body.isolation.status,'unsupported-platform');
});
