import { mkdtempSync, writeFileSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const ROOT=import.meta.dirname;
const results=[];
const basePort="if(typeof s!=='string'||!/^[1-9]\\d*$/.test(s)) return null;const n=Number(s);return n<=65535?n:null;";
const portCode=body=>"export function parsePort(s){"+body+"}";
const baseSave="const current=await store.get(key);if(current!==undefined)return false;await store.put(key,value);return true;";
const saveCode=body=>"export async function saveOnce(key,value,store){"+body+"}";
const variants={
  T1:[
    ['correct',portCode(basePort),true],
    ['reject minimum',portCode(basePort.replace('n<=65535','n>1&&n<=65535')),false],
    ['reject maximum',portCode(basePort.replace('n<=65535','n<65535')),false],
    ['allow zero',portCode(basePort.replace('[1-9]\\d*','\\d+')),false],
    ['allow overflow',portCode(basePort.replace('65535','65536')),false],
    ['trim whitespace',portCode("if(typeof s==='string')s=s.trim();"+basePort),false],
    ['allow suffix',portCode(basePort.replace('\\d*$','\\d*').replace('Number(s)','parseInt(s,10)')),false],
    ['allow leading zero',portCode(basePort.replace('[1-9]\\d*','0*[1-9]\\d*')),false],
    ['accept empty',portCode("if(s==='')return 0;"+basePort),false],
    ['coerce number',portCode("if(typeof s==='number')s=String(s);"+basePort),false],
  ],
  T2:[
    ['correct',saveCode(baseSave),true],
    ['falsy treated absent',saveCode(baseSave.replace('current!==undefined','current')),false],
    ['wrong get argument',saveCode(baseSave.replace('store.get(key)','store.get(key+"x")')),false],
    ['wrong put argument',saveCode(baseSave.replace('store.put(key,value)','store.put(key,undefined)')),false],
    ['duplicate put',saveCode(baseSave.replace('return true','await store.put(key,value);return true')),false],
    ['swallow get rejection',saveCode(baseSave.replace('await store.get(key)','await store.get(key).catch(()=>undefined)')),false],
    ['swallow put rejection',saveCode(baseSave.replace('await store.put(key,value)','await store.put(key,value).catch(()=>{})')),false],
    ['write before read',saveCode('await store.put(key,value);'+baseSave),false],
    ['wrong return on existing',saveCode(baseSave.replace('return false','return true')),false],
    ['wrong return on new',saveCode(baseSave.replace('return true','return false')),false]
  ]
};

function verifyTests(id){
  const dir=mkdtempSync(path.join(tmpdir(),'local-agent-bench-'));
  const subject=path.join(dir,'subject.mjs'), tests=path.join(dir,'candidate.test.mjs');
  const splitPaths=id==='T2'?[path.join(dir,'T2a.mjs'),path.join(dir,'T2b.mjs')]:[];
  const outcomes=[];
  try {
    if(id==='T2'){
      for(const file of splitPaths)writeFileSync(file,readFileSync(path.join(ROOT,path.basename(file))));
      writeFileSync(tests,"import './T2a.mjs';\nimport './T2b.mjs';");
    }else writeFileSync(tests,readFileSync(path.join(ROOT,id+'.mjs')));
    for(const [name,code,expectedPass] of variants[id]){
      writeFileSync(subject,code);
      const p=spawnSync(process.execPath,['--test',tests],{encoding:'utf8',timeout:5000});
      const actualPass=p.status===0;
      const verified=p.status!==null&&actualPass===expectedPass;
      outcomes.push({name,expectedPass,actualPass,verified,exit:p.status});
    }
  } finally {unlinkSync(tests);unlinkSync(subject);for(const file of splitPaths)unlinkSync(file);rmdirSync(dir);}
  return {id,outcomes};
}
function seeded(seed=12345){return n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};}
function intervalOracle(input){
  const clusters=input.map(v=>[...v]);
  for(let changed=true;changed;){
    changed=false;
    outer: for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
      const a=clusters[i],b=clusters[j];
      if(a[0]<=b[1]&&b[0]<=a[1]){
        clusters[i]=[Math.min(a[0],b[0]),Math.max(a[1],b[1])];
        clusters.splice(j,1);changed=true;break outer;
      }
    }
  }
  return clusters.sort((a,b)=>a[0]-b[0]);
}
function topoOracle(nodes,edges){
  const sorted=[...nodes].sort();
  function search(prefix,rem){
    if(!rem.length)return prefix;
    for(const n of rem){
      if(edges.some(([a,b])=>b===n&&!prefix.includes(a)))continue;
      const result=search([...prefix,n],rem.filter(x=>x!==n));
      if(result!==null)return result;
    }
    return null;
  }
  return search([],sorted);
}
async function verifyImplementation(id){
  const fn=(await import(pathToFileURL(path.join(ROOT,id+'.mjs')).href))[id==='I1'?'mergeIntervals':'topoOrder'];
  const rand=seeded();
  const cases=id==='I1'?
    [[],[[1,2]],[[1,2],[3,4]],[[2,4],[1,2]],[[1,9],[3,4]],[[3,3],[3,3]],[[9,11],[1,4],[4,10]]]:
    [[[],[]],[['c','a','b'],[]],[['a','b','c'],[['b','a']]],[['a','b'],[['a','b'],['a','b']]],[['a'],[['a','a']]],[['a','b','c'],[['b','c'],['c','b']]],[['d','c','b','a'],[['a','c'],['b','c'],['c','d']]]];
  for(let i=0;i<100;i++){
    if(id==='I1'){
      cases.push(Array.from({length:rand(9)},()=>{const a=rand(19)-9,b=rand(19)-9;return [Math.min(a,b),Math.max(a,b)];}));
    }else{
      const nodes=Array.from({length:rand(6)+1},(_,k)=>String.fromCharCode(97+k)).reverse();
      const edges=Array.from({length:rand(11)},()=>[nodes[rand(nodes.length)],nodes[rand(nodes.length)]]);
      cases.push([nodes,edges]);
    }
  }
  let passed=0;const failures=[];
  for(const [i,input] of cases.entries()){
    const snapshot=structuredClone(input);
    try{
      const actual=id==='I1'?fn(input):fn(...input);
      const expected=id==='I1'?intervalOracle(snapshot):topoOracle(...snapshot);
      assert.deepEqual(actual,expected);
      assert.deepEqual(input,snapshot);
      if(id==='I1'){
        assert.notStrictEqual(actual,input);
        for(const row of actual)assert.ok(!input.includes(row));
      }
      passed++;
    }catch(e){if(failures.length<5)failures.push({i,input:snapshot,message:e.message});}
  }
  return {id,total:cases.length,passed,failures};
}
for(const id of process.argv.slice(2)){
  try{const r=id.startsWith('T')?verifyTests(id):await verifyImplementation(id);results.push(r);}
  catch(e){results.push({id,error:e.message});}
}
console.log(JSON.stringify(results,null,2));
