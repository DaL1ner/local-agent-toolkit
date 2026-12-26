import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {LocalAgent,loadConfig} from './agent.mjs';

const dir=new URL('./benchmarks/context-pilot-01/',import.meta.url);
const rangesDir=new URL('./benchmarks/context-pilot-02/',import.meta.url);
export async function checkSources(manifest,read=readFile){
  const rows=[];
  for(const entry of manifest.files){
    if(!/^apps\/desktop\/src\/[A-Za-z0-9]+\.tsx?$/.test(entry.path))throw Error('Unexpected context pilot path');
    const bytes=await read(resolve(manifest.root,entry.path));
    const sha256=createHash('sha256').update(bytes).digest('hex');
    if(sha256!==entry.sha256)throw Error('Frozen source changed: '+entry.path);
    rows.push({path:entry.path,bytes:bytes.length,sha256});
  }
  return {passed:true,files:rows,totalBytes:rows.reduce((n,r)=>n+r.bytes,0)};
}
// Exercise the real read/serialize path with a stub, not with llama.cpp.
async function checkPackaging(manifest,pilotDir=dir,ranges=false){
  const task=await readFile(new URL('contract.md',pilotDir),'utf8')+'\nReturn evidenceMode JSON, with claim IDs Q1–Q8 and '+(ranges?'minimal ranges, no quotes.':'minimal exact quotes.');
  const config=loadConfig({LOCAL_AGENT_ROOT:manifest.root,LOCAL_AGENT_API_KEY:'offline-fixture',LOCAL_AGENT_MAX_INPUT_BYTES:'131072'},[]);
  const agent=new LocalAgent(config,async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({claims:[],unknowns:['offline packaging probe']})}}]})));
  const r=await agent.run({role:'explorer',task,files:manifest.files.map(f=>f.path),profile:'standard',maxOutputTokens:8192,evidenceMode:ranges?'ranges':'verified',skills:[ranges?'range-trace':'source-trace','extract-facts']});
  if(r.status!=='ok')throw Error('Offline context packaging failed');
  return {serializedInputBytes:r.inputBytes,budgetBytes:config.maxInputBytes,offline:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]==='check'&&(process.argv.length===3||process.argv.length===4&&process.argv[3]==='--ranges')){
    try{const ranges=process.argv[3]==='--ranges',pilotDir=ranges?rangesDir:dir;const manifest=JSON.parse(await readFile(new URL('manifest.json',pilotDir),'utf8'));console.log(JSON.stringify({...await checkSources(manifest),packaging:await checkPackaging(manifest,pilotDir,ranges)},null,2));}
    catch(e){console.error('Context pilot stopped: '+e.message);process.exitCode=1;}
  }else{console.error('Usage: node context-pilot.mjs check [--ranges]');process.exitCode=1;}
}
