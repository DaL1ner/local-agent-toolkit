import { createInterface } from 'node:readline';
import { auditRuntime } from './audit.mjs';

const versions = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const tool = {
  name: 'local_agent_gateway_probe',
  description: 'Return a fixed diagnostic marker and runtime platform. Does not execute code or access workspace files.',
  inputSchema: {type:'object',properties:{},additionalProperties:false},
  annotations: {readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
};
const auditTool={...tool,name:'local_agent_gateway_audit',description:'Report selected Linux isolation controls and run two fixed diagnostic fixtures. No supplied code, paths, commands or secrets.'};
const tools=[tool,auditTool];
let phase = 'new';
const result = (id, value) => ({jsonrpc:'2.0',id,result:value});
const error = (id,code,message) => ({jsonrpc:'2.0',id:id??null,error:{code,message}});
function dispatch(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return error(msg?.id,-32600,'Invalid request');
  if (!Object.hasOwn(msg,'id')) {
    if (msg.method==='notifications/initialized' && phase==='initializing') phase='ready';
    return null;
  }
  const {id,method,params} = msg;
  if (method==='ping') return result(id,{});
  if (method==='initialize') {
    if (phase!=='new' || typeof params?.protocolVersion!=='string') return error(id,-32602,'Invalid initialization');
    phase='initializing';
    return result(id,{protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'local-agent-gateway-probe',version:'0.2.0'}});
  }
  if (phase!=='ready') return error(id,-32002,'Server not initialized');
  if (method==='tools/list') return result(id,{tools});
  if (method!=='tools/call') return error(id,-32601,'Method not found');
  const args=Object.hasOwn(params??{},'arguments')?params.arguments:{};
  if (!tools.some(t=>t.name===params?.name) || !args || typeof args!=='object' || Array.isArray(args) || Object.keys(args).length) return error(id,-32602,'Only parameterless diagnostic tools are supported');
  const body=params.name===auditTool.name?auditRuntime():{status:'ok',marker:'LOCAL_AGENT_GATEWAY_PROBE_V1',runtime:process.platform};
  return result(id,{content:[{type:'text',text:JSON.stringify(body)}],isError:false});
}
const lines=createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
for await (const line of lines) {
  let response;
  try { response=dispatch(JSON.parse(line)); }
  catch { response=error(null,-32700,'Invalid JSON request'); }
  if (response) process.stdout.write(JSON.stringify(response)+'\n');
}

