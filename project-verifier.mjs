import {buildTypedDockerArgs,classifyTypedResult} from './typed-verifier.mjs';
import {docker,resolveDockerImage} from './docker-verifier.mjs';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';import path from 'node:path';import {randomUUID} from 'node:crypto';

export const RUNNERS=Object.freeze({
 rust:{subject:'subject.rs',candidate:'candidate.rs',extensions:['.rs'],imageKind:'rust',imageEnv:'LOCAL_AGENT_RUST_IMAGE',image:'rust:1.90-bookworm',probe:'#[path = "subject.rs"] mod subject; #[test] fn toolkit_probe() {}'},
 typescript:{subject:'subject.mts',candidate:'candidate.test.mts',extensions:['.ts','.mts'],imageKind:'typescript',imageEnv:'LOCAL_AGENT_TYPESCRIPT_IMAGE',image:'local-agent-typescript:5.9.3',probe:"import './subject.mts'; import {test} from 'node:test'; test('toolkit probe',()=>{});"},
 javascript:{subject:'subject.mjs',candidate:'candidate.test.mjs',extensions:['.js','.mjs'],imageKind:'node',imageEnv:'LOCAL_AGENT_DOCKER_IMAGE',image:'node:24-bookworm-slim',probe:"import './subject.mjs'; import {test} from 'node:test'; test('toolkit probe',()=>{});"}
});
export function resolveProjectImage(runner){const r=RUNNERS[runner];if(!Object.hasOwn(RUNNERS,runner))throw Error('Unknown runner');return resolveDockerImage(process.env[r.imageEnv]||r.image,r.imageKind);}
// Counts are a sanity check, not an attestation: model-generated code can print arbitrary text.
export function parseTestCount(runner,stdout){
 if(typeof stdout!=='string')return null;
 if(runner==='rust'){
  const lines=[...stdout.matchAll(/^test result: ok\. (\d+) passed; (\d+) failed; (\d+) ignored; (\d+) measured; (\d+) filtered out;/gm)];
  if(lines.length!==1)return null;const [,p,f,i,m,o]=lines[0].map(Number);return [p,f,i,m,o].every(Number.isSafeInteger)&&f===0&&i===0&&m===0&&o===0?p:null;
 }
 const value=key=>{const found=[...stdout.matchAll(new RegExp('^(?:ℹ|#) '+key+' (\\d+)\\r?$','gm'))];return found.length===1?Number(found[0][1]):null;};
 const counts=['tests','pass','fail','skipped','todo'].map(value);const [tests,pass,fail,skip,todo]=counts;
 return counts.every(Number.isSafeInteger)&&tests===pass&&fail===0&&skip===0&&todo===0?pass:null;
}
export function runIsolatedSource({runner,source,candidate,image,timeoutMs}){
 if(!Object.hasOwn(RUNNERS,runner))throw Error('Unknown runner');
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>45000)throw Error('Invalid verification timeout');
 for(const value of [source,candidate])if(typeof value!=='string'||!value.trim()||value.includes('\0')||Buffer.byteLength(value)>65536)throw Error('Invalid snapshot or candidate');
 const r=RUNNERS[runner],fixture=mkdtempSync(path.join(tmpdir(),'local-agent-verified-'));const subject=path.join(fixture,r.subject),test=path.join(fixture,r.candidate);
 try{
  chmodSync(fixture,0o755);writeFileSync(subject,source,{flag:'wx',mode:0o644});writeFileSync(test,candidate,{flag:'wx',mode:0o644});
  const name='local-agent-check-'+randomUUID().replaceAll('-','');
  const result=docker(buildTypedDockerArgs({language:runner,image,name,fixture}),timeoutMs);
  try{const verdict=classifyTypedResult(result);return {...verdict,testCount:verdict.kind==='pass'?parseTestCount(runner,result.stdout):null};}
  catch(error){const cleanup=docker(['rm','-f',name],10000);if(cleanup.error||!(cleanup.status===0||/No such container/i.test(String(cleanup.stderr??''))))throw Error('Isolated container cleanup could not be confirmed: '+name);throw error;}
 }finally{for(const p of [test,subject])try{unlinkSync(p);}catch(e){if(e.code!=='ENOENT')throw e;}rmdirSync(fixture);}
}
