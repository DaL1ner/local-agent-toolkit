import { mkdtempSync, writeFileSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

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
const id=process.argv[2];
const candidate=process.argv[3];
if(!Object.hasOwn(variants,id)||!candidate) throw new Error('Usage: node verify.mjs T2|T3 <reviewed candidate.mjs>');
const base=id==='T2'?t2:t3;
const declaration=id==='T2'?'saveOnce(key,value,store)':'loadOrFetch(key,cache,fetcher)';
const dir=mkdtempSync(path.join(tmpdir(),'local-agent-skills-'));
const subject=path.join(dir,'subject.mjs'), tests=path.join(dir,'candidate.test.mjs');
const outcomes=[];
try {
  writeFileSync(tests,readFileSync(candidate));
  for(const [name,body] of [['correct',base],...variants[id]]) {
    writeFileSync(subject,`export async function ${declaration}{${body}}`);
    const r=spawnSync(process.execPath,['--test',tests],{encoding:'utf8',timeout:5000});
    const expectedPass=name==='correct';
    outcomes.push({name,expectedPass,actualPass:r.status===0,verified:r.status!==null&&(r.status===0)===expectedPass,exit:r.status});
  }
} finally {unlinkSync(tests);unlinkSync(subject);rmdirSync(dir);}
const baselinePass=outcomes[0].actualPass;
console.log(JSON.stringify({id,baselinePass,mutants:outcomes.length-1,detected:baselinePass?outcomes.slice(1).filter(o=>o.verified).length:null,outcomes},null,2));
