import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { LocalAgent, ROLES, PROFILES, loadConfig } from './agent.mjs';
import { SKILL_CATALOG, MAX_SKILLS } from './local-skills.mjs';
import {runVerifiedTask} from './verified-task.mjs';
import {checkTestCandidate} from './candidate-check.mjs';

const VERSIONS=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const TOOLS=[
  {
    name:'get_local_agent_status',description:'Inspect effective local agent root, model and token limits without connecting to the provider or returning credentials.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
  },
  {
    name:'list_local_models',description:'Discover model IDs from the configured local llama.cpp server. Does not use OpenAI.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true}
  },
  {
    name:'run_local_task',
    description:'Delegate a bounded, independently verifiable task to the local LLM. Reads only explicit relative workspace text paths; never writes or executes code. Supply exact expected behavior for tests. Returns unverified candidate output and provider usage. Never silently falls back to OpenAI.',
    inputSchema:{type:'object',required:['role','task'],additionalProperties:false,properties:{
      role:{type:'string',enum:Object.keys(ROLES)},
      task:{type:'string',minLength:1,description:'Self-contained task and acceptance criteria; no secrets.'},
      files:{type:'array',items:{type:'string'},maxItems:32,uniqueItems:true,description:'Explicit relative UTF-8 paths scoped to configured root.'},
      model:{type:'string',minLength:1,maxLength:512,description:'Optional model ID from list_local_models; defaults to configured model.'},
      maxOutputTokens:{type:'integer',minimum:64,description:'Optional total generation limit (thinking and final answer) within configured cap.'},
      reasoningBudgetTokens:{type:'integer',minimum:0,description:'Optional provider-dependent thinking budget; 0 requests immediate end of thinking. Must be at least 64 below maxOutputTokens. Cannot combine with profile. Application is not guaranteed.'},
      profile:{type:'string',enum:Object.keys(PROFILES),description:'Experimental reasoning presets: fast=0, standard=1024, deep=4096. Omit for legacy handling or use explicit reasoningBudgetTokens instead. Main agent chooses and verifies; no automatic retry.'},
      evidenceMode:{type:'string',enum:['verified','ranges'],description:'Explorer-only with explicit files. verified requires exact model quotes; ranges requires only references and returns deduplicated toolkit-extracted excerpts from the sent snapshot. Neither validates semantic truth.'},
      skills:{type:'array',maxItems:MAX_SKILLS,uniqueItems:true,items:{type:'string',enum:SKILL_CATALOG.map(s=>s.id)},description:'Optional focused instruction IDs, no paths or custom text. Select only relevant role-compatible skills; none by default. '+SKILL_CATALOG.map(s=>`${s.id} (${s.roles.join('/')}): ${s.description}`).join(' ')}
    }},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:false,openWorldHint:true}
  },
  {
    name:'check_test_candidate',
    description:'Explicit service-only verifier: check one supplied candidate against an exact SHA-256-pinned, self-contained workspace source snapshot using the disconnected Docker service. No generation, no host execution, no repository writes, no arbitrary commands or fallback. Passing checks is not semantic proof.',
    inputSchema:{type:'object',required:['runner','sourceFile','sourceSha256','candidate'],additionalProperties:false,properties:{runner:{type:'string',enum:['rust','typescript','javascript']},sourceFile:{type:'string',minLength:1,maxLength:1024},sourceSha256:{type:'string',pattern:'^[a-f0-9]{64}$'},candidate:{type:'string',minLength:1,maxLength:48000}}},
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false}
  },
  {
    name:'run_verified_test_task',
    description:'Opt-in: write and check a bounded test candidate for ONE explicitly selected, self-contained workspace source module (Rust std, TypeScript or JavaScript ESM). Copies only the snapshot and candidate into disconnected Docker using the explicitly configured backend, no fallback, arbitrary commands, dependencies, repo writes or host execution. Up to two repairs. Passing compilation/tests is NOT proof of contract coverage or correctness; main agent must review before applying. Requires LOCAL_AGENT_ENABLE_VERIFIED_TESTS=1 or explicit --enable-verified-tests launcher flag, and a prepared image. Service backend additionally requires the explicitly started loopback verifier and its separate token.',
    inputSchema:{type:'object',required:['runner','sourceFile','contract'],additionalProperties:false,properties:{
      runner:{type:'string',enum:['rust','typescript','javascript']},sourceFile:{type:'string',minLength:1,maxLength:1024,description:'Explicit relative UTF-8 source path within configured workspace; module must be self-contained.'},
      contract:{type:'string',minLength:1,maxLength:8192,description:'Expected observable behavior, boundaries and exact assertions; no secrets.'},
      focus:{type:'string',enum:['default','async','filesystem'],description:'Optional runner-compatible focused skill: async for JS/TS, filesystem for Rust.'},
      profile:{type:'string',enum:['standard','deep']},model:{type:'string',minLength:1,maxLength:512},maxRepairs:{type:'integer',minimum:0,maximum:2}
    }},
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true}
  }
];
const rpcResult=(id,result)=>({jsonrpc:'2.0',id,result});
const rpcError=(id,code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}});
const toolResult=(body,isError=false)=>({content:[{type:'text',text:JSON.stringify(body)}],isError});
export function createDispatcher(agent,{verifiedRunner=args=>runVerifiedTask(args,{agent}),candidateChecker=args=>checkTestCandidate(args,{agent})}={}) {
  let phase='new';
  return async msg=>{
    if(!msg || msg.jsonrpc!=='2.0' || typeof msg.method!=='string') return rpcError(msg?.id,-32600,'Invalid request');
    const hasId=Object.hasOwn(msg,'id');
    if(!hasId) {
      if(msg.method==='notifications/initialized' && phase==='initializing') phase='ready';
      return null;
    }
    const {id,method,params={}}=msg;
    if(method==='ping') return rpcResult(id,{});
    if(method==='initialize') {
      if(phase!=='new') return rpcError(id,-32600,'Already initialized');
      if(!params || typeof params.protocolVersion!=='string') return rpcError(id,-32602,'Missing protocol version');
      phase='initializing';
      return rpcResult(id,{protocolVersion:VERSIONS.includes(params.protocolVersion)?params.protocolVersion:VERSIONS[0],
        capabilities:{tools:{listChanged:false}},serverInfo:{name:'local-agent-toolkit',version:'0.7.0'},
        instructions:'Use only for bounded, independently verifiable local tasks. All candidate outputs require main-agent review, even when isolated compile and test checks pass.'});
    }
    if(phase!=='ready') return rpcError(id,-32002,'Server not initialized');
    if(method==='tools/list') return rpcResult(id,{tools:TOOLS});
    if(method!=='tools/call') return rpcError(id,-32601,'Method not found');
    if(!params || !TOOLS.some(t=>t.name===params.name)) return rpcError(id,-32602,'Unknown tool');
    try {
      const args=params.arguments??{};
      if(typeof args!=='object'||Array.isArray(args)) throw new Error('Invalid arguments');
      if(params.name==='get_local_agent_status') {
        if(Object.keys(args).length) throw new Error('Unexpected arguments');
        return rpcResult(id,toolResult(await agent.status()));
      }
      if(params.name==='list_local_models') {
        if(Object.keys(args).length) throw new Error('Unexpected arguments');
        return rpcResult(id,toolResult({models:await agent.listModels()}));
      }
      if(params.name==='run_verified_test_task') {
        const result=await verifiedRunner(args);
        return rpcResult(id,toolResult(result,['error','blocked'].includes(result.status)));
      }
      if(params.name==='check_test_candidate') return rpcResult(id,toolResult(await candidateChecker(args)));
      const result=await agent.run(args);
      return rpcResult(id,toolResult(result,result.status!=='ok'));
    } catch(e) {
      // Only a bounded error message, no request body, headers, stack, or provider error body.
      const message=String(e instanceof Error?e.message:'Local operation failed').slice(0,512);
      return rpcResult(id,toolResult({status:'error',message},true));
    }
  };
}
async function main() {
  const agent=new LocalAgent(loadConfig(process.env,process.argv.slice(2)));
  const dispatch=createDispatcher(agent);
  const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
  // Sequential requests prevent simultaneously exhausting a single local GPU.
  for await(const line of input) {
    if(!line.trim()) continue;
    let message;
    try{message=JSON.parse(line);}
    catch{process.stdout.write(JSON.stringify(rpcError(null,-32700,'Parse error'))+'\n');continue;}
    const result=await dispatch(message);
    if(result!==null) process.stdout.write(JSON.stringify(result)+'\n');
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(()=>{process.stderr.write('Local agent MCP server failed to start or process a request. Check configuration.\n');process.exitCode=1;});
}
