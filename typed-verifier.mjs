import {getTypedCases,typedTask} from './typed-oracle.mjs';
import {buildDockerSandboxArgs,docker,compactDiagnostic} from './docker-verifier.mjs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync,chmodSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

// Fixed commands only; never interpolate candidate text or user-controlled arguments.
const commands={
 javascript:'node --check /work/subject.mjs && node --check /work/candidate.test.mjs; s=$?; case $s in 0) ;; 1) exit 10;; *) exit 12;; esac; node --test --test-reporter=spec --test-timeout=5000 /work/candidate.test.mjs; s=$?; case $s in 0) exit 0;; 1) exit 11;; *) exit 12;; esac',
 rust:'rustc --edition=2021 --test /work/candidate.rs -o /scratch/tests; s=$?; case $s in 0) ;; 1) exit 10;; *) echo "[typed-runner] rust compiler exit=$s" >&2; exit 12;; esac; /scratch/tests --test-threads=1; s=$?; case $s in 0) exit 0;; 101) exit 11;; *) echo "[typed-runner] rust test exit=$s" >&2; exit 12;; esac',
 typescript:'node /opt/typed/node_modules/typescript/bin/tsc --strict --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --allowImportingTsExtensions --typeRoots /opt/typed/node_modules/@types --types node /work/subject.mts /work/candidate.test.mts; s=$?; case $s in 0) ;; 1|2) exit 10;; *) echo "[typed-runner] tsc exit=$s" >&2; exit 12;; esac; node --test --test-reporter=spec --test-timeout=5000 /work/candidate.test.mts; s=$?; case $s in 0) exit 0;; 1) exit 11;; *) echo "[typed-runner] node test exit=$s" >&2; exit 12;; esac'
};
export function buildTypedDockerArgs({language,image,name,fixture}){
 if(!Object.hasOwn(commands,language))throw Error('Unknown typed runner');
 const prefix=buildDockerSandboxArgs({image,name,fixture}).map(x=>x==='--memory=256m'?'--memory=768m':x==='--memory-swap=256m'?'--memory-swap=768m':x);
 return [...prefix,'--tmpfs','/scratch:rw,exec,nosuid,nodev,size=128m,mode=1777','--env','TMPDIR=/scratch','--env','HOME=/scratch','--entrypoint','/bin/sh',image,'-c',commands[language]];
}
export function classifyTypedResult(result){
 if(result?.error||result?.signal||![0,10,11].includes(result?.status)){
  const cause=[`exit=${result?.status??'none'}`,`signal=${result?.signal??'none'}`,`spawn=${result?.error?.code??'none'}`].join(', ');
  const output=String(result?.stdout??'')+'\n'+String(result?.stderr??'');
  throw Error('Typed Docker execution failed or exceeded limits ('+cause+')\n'+compactDiagnostic(output.trim()||'No container output.'));
 }
 return {kind:result.status===0?'pass':result.status===10?'compile':'test',diagnostic:compactDiagnostic(String(result.stdout??'')+'\n'+String(result.stderr??''))};
}
export function verifyTypedCases(id,execute,{hidden=false}={}){
 const cases=getTypedCases(id,{hidden}),outcomes=[];let diagnostic,baselinePass=false;
 for(const [i,c] of cases.entries()){
  // Invalid baseline makes all other outcomes uninformative. Avoid expensive runs.
  if(i>0&&!baselinePass){outcomes.push({name:c.name,expectedPass:false,actualPass:false,verified:false,exit:null});continue;}
  const r=execute(c,i);
  if(!['pass','compile','test'].includes(r?.kind))throw Error('Invalid typed runner result');
  if(i>0&&r.kind==='compile')throw Error('Mutant failed compilation; no behavioral score assigned: '+c.name);
  const actualPass=r.kind==='pass',expectedPass=i===0;
  if(i===0){baselinePass=actualPass;if(!actualPass)diagnostic=compactDiagnostic(r.diagnostic||r.kind+' failure');}
  outcomes.push({name:c.name,expectedPass,actualPass,verified:expectedPass===actualPass,exit:actualPass?0:r.kind==='compile'?10:11});
 }
 return {report:{id:hidden?id+'-hidden':id,baselinePass,mutants:cases.length-1,detected:baselinePass?outcomes.slice(1).filter(o=>o.verified).length:null,outcomes},diagnostic};
}
export function verifyTypedInDocker(id,candidate,image,{hidden=false}={}){
 const {language}=typedTask(id);
 if(typeof candidate!=='string'||!candidate.trim()||candidate.includes('\0')||Buffer.byteLength(candidate)>65536)throw Error('Invalid candidate');
 const fixture=mkdtempSync(path.join(tmpdir(),'local-agent-typed-'));
 const subject=path.join(fixture,language==='rust'?'subject.rs':'subject.mts');
 const test=path.join(fixture,language==='rust'?'candidate.rs':'candidate.test.mts');
 try{
  chmodSync(fixture,0o755);writeFileSync(test,candidate,{flag:'wx',mode:0o644});
  return verifyTypedCases(id,(c,i)=>{
   writeFileSync(subject,c.source,{mode:0o644});
   const name='local-agent-check-'+randomUUID().replaceAll('-','');
   const result=docker(buildTypedDockerArgs({language,image,name,fixture}),45000);
   try{return classifyTypedResult(result);}catch(error){
    const cleanup=docker(['rm','-f',name],10000);
    if(cleanup.error||!(cleanup.status===0||/No such container/i.test(String(cleanup.stderr??''))))throw Error('Typed container cleanup could not be confirmed: '+name+'; '+error.message);
    throw Error(`${id} ${hidden?'hidden':'visible'} case ${i} (${language}): ${error.message}`);
   }
  },{hidden});
 }finally{
  for(const p of [test,subject])try{unlinkSync(p);}catch(e){if(e.code!=='ENOENT')throw e;}
  rmdirSync(fixture);
 }
}
