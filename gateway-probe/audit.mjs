import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {observeIsolation} from './isolation.mjs';
function runFixedFixture(file){
 const env=process.platform==='win32'?{SystemRoot:process.env.SystemRoot??'C:\\Windows'}:{LANG:'C'};
 const r=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-timeout=1000',fileURLToPath(new URL(file,import.meta.url))],{env,encoding:'utf8',timeout:3000,maxBuffer:32768,windowsHide:true});
 if(r.error||r.signal||![0,1].includes(r.status))return 'infrastructure-error';
 const summary=(key,n)=>new RegExp('^# '+key+' '+n+'\\r?$','m').test(r.stdout??'');
 if(!summary('tests',1)||!summary('skipped',0)||!summary('todo',0))return 'infrastructure-error';
 if(r.status===0&&summary('pass',1)&&summary('fail',0))return 'pass';
 if(r.status===1&&summary('pass',0)&&summary('fail',1))return 'test-failure';
 return 'infrastructure-error';
}
export function auditRuntime(){
 return {marker:'LOCAL_AGENT_GATEWAY_AUDIT_V1',runtime:process.platform,isolation:observeIsolation(),fixedFixtures:{passing:runFixedFixture('./fixture-pass.mjs'),failing:runFixedFixture('./fixture-fail.mjs')},generatedExecutionAllowed:false};
}

