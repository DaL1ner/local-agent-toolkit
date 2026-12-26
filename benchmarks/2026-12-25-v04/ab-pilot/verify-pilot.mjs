import { mkdtempSync, writeFileSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const base="const current=await store.get(key);if(current!==undefined)return false;await store.put(key,value);return true;";
const variants=[
 ['correct',base,true],
 ['falsy treated absent',base.replace('current!==undefined','current'),false],
 ['wrong get argument',base.replace('store.get(key)','store.get(key+"x")'),false],
 ['wrong put argument',base.replace('store.put(key,value)','store.put(key,undefined)'),false],
 ['duplicate put',base.replace('return true','await store.put(key,value);return true'),false],
 ['swallow get rejection',base.replace('await store.get(key)','await store.get(key).catch(()=>undefined)'),false],
 ['swallow put rejection',base.replace('await store.put(key,value)','await store.put(key,value).catch(()=>{})'),false],
 ['write before read','await store.put(key,value);'+base,false],
 ['wrong return on existing',base.replace('return false','return true'),false],
 ['wrong return on new',base.replace('return true','return false'),false],
 ['extra get argument',base.replace('store.get(key)','store.get(key,"extra")'),false],
 ['extra put argument',base.replace('store.put(key,value)','store.put(key,value,"extra")'),false],
 ['premature return for pending put',base.replace('await store.put(key,value)','await Promise.race([store.put(key,value),Promise.resolve().then(()=>undefined).then(()=>undefined)])'),false],
 ['clone get error',base.replace('store.get(key)','store.get(key).catch(e=>{throw new Error(e.message)})'),false],
 ['clone put error',base.replace('store.put(key,value)','store.put(key,value).catch(e=>{throw new Error(e.message)})'),false],
];
const root=import.meta.dirname;
const candidates=[['A','A/T2.mjs'],['B','B/T2.mjs'],['local-original','local-original.mjs']];
const results=[];
for(const [id,file] of candidates){
 const dir=mkdtempSync(path.join(tmpdir(),'local-agent-ab-'));
 const subject=path.join(dir,'subject.mjs'), tests=path.join(dir,'candidate.test.mjs');
 const outcomes=[];
 try {
  writeFileSync(tests,readFileSync(path.join(root,file)));
  for(const [name,body,expectedPass] of variants){
   writeFileSync(subject,`export async function saveOnce(key,value,store){${body}}`);
   const p=spawnSync(process.execPath,['--test',tests],{encoding:'utf8',timeout:5000});
   outcomes.push({name,expectedPass,actualPass:p.status===0,verified:p.status!==null&&(p.status===0)===expectedPass,exit:p.status});
  }
 } finally {unlinkSync(tests);unlinkSync(subject);rmdirSync(dir);}
 results.push({id,outcomes});
}
console.log(JSON.stringify(results,null,2));
