// Run only from the user's normal PowerShell. Starts an ephemeral authenticated service,
// pins a locally prepared image, sends three fixed fixtures, then closes its own service.
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {createVerifierClient} from './verifier-client.mjs';
const token=randomBytes(32).toString('hex');
const child=spawn(process.execPath,[fileURLToPath(new URL('./verifier-service.mjs',import.meta.url))],{env:{...process.env,LOCAL_AGENT_VERIFIER_TOKEN:token},stdio:['ignore','pipe','inherit'],windowsHide:true});
const childExit=new Promise(resolve=>{child.once('exit',resolve);child.once('error',resolve);});
const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
try{
 const ready=await Promise.race([once(lines,'line').then(([v])=>v),childExit.then(()=>null),new Promise(resolve=>{const t=setTimeout(()=>resolve(null),5000);t.unref();})]);
 if(ready!=='LOCAL_AGENT_VERIFIER_READY')throw Error('Verifier did not start; ensure the loopback port is not already occupied.');
 const client=createVerifierClient({token});await client.health();
 const runner='javascript',image=await client.resolveImage(runner),source='export const value = () => 3;';
 const header="import {test} from 'node:test'; import assert from 'node:assert/strict'; import {value} from './subject.mjs'; ";
 const fixtures=[['pass',header+"test('value',()=>assert.equal(value(),3));"],['test',header+"test('value',()=>assert.equal(value(),4));"],['compile','const broken = ;']];
 const checks=[];
 for(const [expected,candidate] of fixtures){const r=await client.execute({runner,image,source,candidate,timeoutMs:20000});checks.push({expected,actual:r.kind,testCount:r.testCount,passed:r.kind===expected&&(expected!=='pass'||r.testCount===1)});}
 const passed=checks.every(c=>c.passed);console.log(JSON.stringify({passed,runner,image,checks},null,2));if(!passed)process.exitCode=1;
}catch(e){console.error('Verifier service smoke failed: '+String(e.message).slice(0,200));process.exitCode=1;}
finally{lines.close();child.kill();await childExit;}
