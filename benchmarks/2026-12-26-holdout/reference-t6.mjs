import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {collectResults} from './subject.mjs';
function gate(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
test('sequential exact calls, duplicates, types, values, object identity, pending last call',async()=>{
 const ids=Object.freeze(['a',7,'a']);const object={a:1};const values=[0,null,object];
 const gates=ids.map(()=>gate()),calls=[];
 const operation=collectResults(ids,(...args)=>{calls.push(args);return gates[calls.length-1]?.promise;});
 let settled=false;operation.then(()=>{settled=true},()=>{settled=true});
 try{
  for(let i=0;i<ids.length;i++){
   await setImmediate();
   assert.deepEqual(calls,ids.slice(0,i+1).map(id=>[id]));
   assert.equal(settled,false);
   gates[i].resolve(values[i]);
  }
 }finally{gates.forEach((g,i)=>g.resolve(values[i]));}
 const actual=await operation;
 assert.deepEqual(actual,ids.map((id,i)=>({id,value:values[i]})));
 assert.equal(actual[2].value,object);
 assert.deepEqual(calls,ids.map(id=>[id]));
});
test('empty returns fresh array without calls',async()=>{
 const f=()=>{throw new Error('unexpected call')};
 const a=await collectResults([],f);assert.deepEqual(a,[]);assert.notEqual(a,await collectResults([],f));
});
test('rejects with identical error and stops later calls',async()=>{
 const error=new Error('bad');const calls=[];
 await assert.rejects(()=>collectResults(['a','b','c'],async(...args)=>{
  calls.push(args);if(args[0]==='b')throw error;return 0;
 }),e=>e===error);
 assert.deepEqual(calls,[['a'],['b']]);
});