import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {getHoldoutCases,HOLDOUT_IDS} from './holdout-oracle.mjs';

for(const id of ['T4','T5','T6'])test(id+' oracle: reference passes correct subject and detects every mutant',()=>{
 const visible=getHoldoutCases(id),hidden=getHoldoutCases(id,{hidden:true});
 assert.equal(visible[0].name,'correct');assert.equal(hidden[0].source,visible[0].source);
 assert.ok(visible.length>=9&&hidden.length>=4);
 assert.ok(hidden.slice(1).every(c=>!visible.some(v=>v.name===c.name||v.source===c.source)));
 const all=[...visible,...hidden.slice(1)];
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 assert.equal(new Set(all.map(c=>c.source)).size,all.length);
 const reference=readFileSync(new URL('./benchmarks/2026-12-26-holdout/reference-'+id.toLowerCase()+'.mjs',import.meta.url));
 const dir=mkdtempSync(path.join(tmpdir(),'local-agent-reference-'));
 const subject=path.join(dir,'subject.mjs'),candidate=path.join(dir,'candidate.test.mjs');
 try{
  writeFileSync(candidate,reference);
  for(const [i,c] of all.entries()){
   writeFileSync(subject,c.source);
   const r=spawnSync(process.execPath,['--test',candidate],{encoding:'utf8',timeout:5000,windowsHide:true,env});
   assert.ok(!r.error&&[0,1].includes(r.status),c.name);
   assert.equal(r.status,i===0?0:1,c.name+' '+r.stdout?.slice(-500));
  }
 }finally{unlinkSync(subject);unlinkSync(candidate);rmdirSync(dir);}
});
test('oracle IDs are fixed and unsupported IDs fail closed',()=>{
 assert.deepEqual(HOLDOUT_IDS,['T4','T5','T6']);
 assert.throws(()=>getHoldoutCases('T7'),/Unknown/);
});