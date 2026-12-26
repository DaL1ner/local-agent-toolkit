import {getHoldoutCases,HOLDOUT_IDS} from './holdout-oracle.mjs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync,writeFileSync,unlinkSync,rmdirSync,chmodSync,existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

// Snapshot of the established v0.5 synthetic oracle. The earlier verifier is unchanged.
const t2='const current=await store.get(key);if(current!==undefined)return false;await store.put(key,value);return true;';
const t3='const existing=await cache.get(key);if(existing!==undefined)return existing;const fetched=await fetcher(key);await cache.put(key,fetched);return fetched;';
const variants={
  T2:[
    ['falsy treated absent',t2.replace('current!==undefined','current')],
    ['wrong get argument',t2.replace('store.get(key)','store.get(key+"x")')],
    ['wrong put argument',t2.replace('store.put(key,value)','store.put(key,undefined)')],
    ['duplicate put',t2.replace('return true','await store.put(key,value);return true')],
    ['swallow get rejection',t2.replace('await store.get(key)','await store.get(key).catch(()=>undefined)')],
    ['swallow put rejection',t2.replace('await store.put(key,value)','await store.put(key,value).catch(()=>{})')],
    ['write before read','await store.put(key,value);'+t2],
    ['wrong return on existing',t2.replace('return false','return true')],
    ['wrong return on new',t2.replace('return true','return false')],
    ['extra get argument',t2.replace('store.get(key)','store.get(key,"extra")')],
    ['extra put argument',t2.replace('store.put(key,value)','store.put(key,value,"extra")')],
    ['premature return for pending put',t2.replace('await store.put(key,value)','await Promise.race([store.put(key,value),Promise.resolve().then(()=>undefined).then(()=>undefined)])')],
    ['clone get error',t2.replace('store.get(key)','store.get(key).catch(e=>{throw new Error(e.message)})')],
    ['clone put error',t2.replace('store.put(key,value)','store.put(key,value).catch(e=>{throw new Error(e.message)})')]
  ],
  T3:[
    ['falsy cache miss',t3.replace('existing!==undefined','existing')],
    ['wrong get key',t3.replace('cache.get(key)','cache.get(key+"x")')],
    ['extra get argument',t3.replace('cache.get(key)','cache.get(key, "extra")')],
    ['wrong fetch key',t3.replace('fetcher(key)','fetcher(key+"x")')],
    ['extra fetch argument',t3.replace('fetcher(key)','fetcher(key,"extra")')],
    ['wrong put value',t3.replace('cache.put(key,fetched)','cache.put(key,undefined)')],
    ['extra put argument',t3.replace('cache.put(key,fetched)','cache.put(key,fetched,"extra")')],
    ['duplicate get',t3.replace('if(existing','await cache.get(key);if(existing')],
    ['duplicate fetch',t3.replace('await cache.put','await fetcher(key);await cache.put')],
    ['duplicate put',t3.replace('return fetched','await cache.put(key,fetched);return fetched')],
    ['fetch before read settles',t3.replace('const existing=await cache.get(key);','const pending=cache.get(key);const early=fetcher(key);early.catch(()=>{});const existing=await pending;').replace('await fetcher(key);await cache.put','await early;await cache.put')],
    ['write before fetch settles',t3.replace('const fetched=await fetcher(key)','const fetched=fetcher(key)')],
    ['premature return for pending put',t3.replace('await cache.put(key,fetched)','await Promise.race([cache.put(key,fetched),Promise.resolve().then(()=>undefined).then(()=>undefined)])')],
    ['wrong return after fetch',t3.replace('return fetched','return key')],
    ['coerce fetched value',t3.replace('return fetched','return fetched || "default"')],
    ['swallow read error',t3.replace('cache.get(key)','cache.get(key).catch(()=>undefined)')],
    ['swallow fetch error',t3.replace('fetcher(key)','fetcher(key).catch(()=>undefined)')],
    ['swallow put error',t3.replace('cache.put(key,fetched)','cache.put(key,fetched).catch(()=>{})')],
    ['clone read error',t3.replace('cache.get(key)','cache.get(key).catch(e=>{throw new Error(e.message)})')],
    ['clone fetch error',t3.replace('fetcher(key)','fetcher(key).catch(e=>{throw new Error(e.message)})')],
    ['clone put error',t3.replace('cache.put(key,fetched)','cache.put(key,fetched).catch(e=>{throw new Error(e.message)})')]
  ]
};
export function getBenchmarkCases(id,{hidden=false}={}){
  if(HOLDOUT_IDS.includes(id))return getHoldoutCases(id,{hidden});
  if(hidden)throw new Error('No hidden oracle for benchmark');
  if(!Object.hasOwn(variants,id)) throw new Error('Unknown benchmark ID');
  const base=id==='T2'?t2:t3;
  const declaration=id==='T2'?'saveOnce(key,value,store)':'loadOrFetch(key,cache,fetcher)';
  return [['correct',base],...variants[id]].map(([name,body])=>({name,source:'export async function '+declaration+'{'+body+'}'}));
}
const IMAGE_ID=/^sha256:[a-f0-9]{64}$/;
export function buildDockerSandboxArgs({image,name,fixture}){
  if(!IMAGE_ID.test(image)) throw new Error('Expected immutable Docker image ID');
  if(!/^local-agent-check-[a-f0-9]{32}$/.test(name)) throw new Error('Invalid container name');
  if(typeof fixture!=='string'||!(path.win32.isAbsolute(fixture)||path.posix.isAbsolute(fixture))||/[,\r\n"\0]/.test(fixture))
    throw new Error('Invalid fixture path');
  return ['run','--rm','--name',name,'--pull=never','--network=none','--read-only',
    '--cap-drop=ALL','--security-opt=no-new-privileges','--user=65534:65534',
    '--pids-limit=64','--memory=256m','--memory-swap=256m','--cpus=1',
    '--shm-size=16m','--ipc=private','--ulimit=nofile=256:256','--workdir=/work',
    '--mount','type=bind,source='+fixture+',target=/work,readonly'];
}
export function buildDockerArgs({image,name,fixture}){
  return [...buildDockerSandboxArgs({image,name,fixture}),
    '--entrypoint=node',image,'--test','--test-reporter=spec','--test-timeout=5000','/work/candidate.test.mjs'];
}
export function classifyDockerResult(result){
  if(result?.error||result?.signal||![0,1].includes(result?.status)) throw new Error('Docker execution failed or exceeded limits');
  return {exit:result.status,diagnostic:(String(result.stdout??'')+'\n'+String(result.stderr??'')).trim()};
}
export function docker(args,timeout=15000,{platform=process.platform,spawn=spawnSync,exists=existsSync}={}){
  const commandArgs=platform==='win32'?['--context','desktop-linux',...args]:args;
  const options={shell:false,encoding:'utf8',timeout,maxBuffer:128*1024,windowsHide:true};
  const result=spawn('docker',commandArgs,options);
  // Only a missing executable triggers a lookup at the standard local install path.
  // Permission denial, remote contexts and failed commands never trigger a fallback.
  const desktopExe='C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe';
  if(platform==='win32'&&result.error?.code==='ENOENT'&&exists(desktopExe))return spawn(desktopExe,commandArgs,options);
  return result;
}
function resolutionError(label,result){
  const stderr=String(result?.stderr??'').replace(/[\x00-\x1f]+/g,' ').trim().slice(0,320);
  return new Error(`${label} (exit=${result?.status??'none'}, spawn=${result?.error?.code??'none'}, signal=${result?.signal??'none'})${stderr?': '+stderr:''}`);
}
export function resolveDockerImage(tag='node:24-bookworm-slim',kind='node',{platform=process.platform,execute=docker}={}){
  const patterns={node:/^node:[a-zA-Z0-9._-]+$/,rust:/^rust:[a-zA-Z0-9._-]+$/,typescript:/^local-agent-typescript:[a-zA-Z0-9._-]+$/};
  if(!Object.hasOwn(patterns,kind))throw Error('Unknown image kind');
  if(typeof tag!=='string'||(!patterns[kind].test(tag)&&!IMAGE_ID.test(tag))) throw new Error('Invalid trusted image reference');
  if(platform==='win32'){
    const context=execute(['context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}']);
    if(context.error||context.signal||context.status!==0)throw resolutionError('Local Docker Desktop Linux context unavailable',context);
    if(String(context.stdout??'').trim()!=='npipe:////./pipe/dockerDesktopLinuxEngine')throw new Error('Local Docker Desktop Linux context has unexpected endpoint; refusing remote or unknown engine');
  }
  const info=execute(['info','--format','{{.OSType}}']);
  if(info.error||info.signal||info.status!==0||String(info.stdout??'').trim()!=='linux') throw resolutionError('Linux Docker engine unavailable; no host execution fallback',info);
  const result=execute(['image','inspect','--format','{{.Id}} {{.Os}}',tag]);
  const [id,os]=String(result.stdout??'').trim().split(/\s+/);
  if(result.error||result.signal||result.status!==0||os!=='linux'||!IMAGE_ID.test(id)) throw resolutionError('Trusted local Linux image unavailable; no automatic pull',result);
  return id;
}
function executeCase(image,fixture){
  const name='local-agent-check-'+randomUUID().replaceAll('-','');
  const result=docker(buildDockerArgs({image,name,fixture}),20000);
  try {return classifyDockerResult(result);}
  catch(error){
    // If the attach client was interrupted, the container can still exist.
    // The random name belongs only to this invocation.
    const cleanup=docker(['rm','-f',name],10000);
    if(cleanup.error||!(cleanup.status===0||/No such container/i.test(String(cleanup.stderr??''))))
      throw new Error('Docker execution failed and cleanup could not be confirmed: '+name);
    throw error;
  }
}
export function compactDiagnostic(text){
  // Synthetic isolated fixture only: no project files, credentials or host logs.
  const clean=text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\0/g,'');
  const bytes=Buffer.from(clean);
  if(bytes.length<=8000)return clean||'Node test process exited with status 1 (no diagnostics).';
  return bytes.subarray(0,3900).toString()+'\n[diagnostic truncated]\n'+bytes.subarray(-3900).toString();
}

// Never mount project directories, user directories, environment files or Docker sockets.
// Each oracle case receives only the two freshly written synthetic files.
export function verifyInDocker(id,candidate,image,{hidden=false}={}){
  if(!IMAGE_ID.test(image)) throw new Error('Expected immutable Docker image ID');
  if(typeof candidate!=='string'||!candidate.trim()||candidate.includes('\0')||Buffer.byteLength(candidate)>65536)
    throw new Error('Invalid candidate');
  const cases=getBenchmarkCases(id,{hidden}),outcomes=[];
  const fixture=mkdtempSync(path.join(tmpdir(),'local-agent-docker-'));
  const subject=path.join(fixture,'subject.mjs'),test=path.join(fixture,'candidate.test.mjs');
  let diagnostic;
  try{
    chmodSync(fixture,0o755);
    writeFileSync(test,candidate,{flag:'wx',mode:0o644});
    for(const [i,c] of cases.entries()){
      writeFileSync(subject,c.source,{mode:0o644});
      const result=executeCase(image,fixture);
      const expectedPass=i===0,actualPass=result.exit===0;
      outcomes.push({name:c.name,expectedPass,actualPass,verified:expectedPass===actualPass,exit:result.exit});
      if(i===0&&!actualPass)diagnostic=compactDiagnostic(result.diagnostic);
    }
  }finally{
    // Only the two exact files and our newly created directory are removed.
    for(const p of [test,subject])try{unlinkSync(p);}catch(e){if(e.code!=='ENOENT')throw e;}
    rmdirSync(fixture);
  }
  const baselinePass=outcomes[0].actualPass;
  return {report:{id:hidden?id+"-hidden":id,baselinePass,mutants:outcomes.length-1,detected:baselinePass?outcomes.slice(1).filter(o=>o.verified).length:null,outcomes},diagnostic};
}
