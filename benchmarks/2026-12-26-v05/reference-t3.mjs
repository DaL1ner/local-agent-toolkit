// Independent reference suite for checking the frozen oracle, never sent to the local model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { loadOrFetch } from './subject.mjs';
const key='key';
function fixture({get=async()=>undefined,fetch=async()=>null,put=async()=>{}}={}) {
  const calls=[];
  const wrap=(name,fn)=>async(...args)=>{calls.push([name,...args]);return fn(...args);};
  return {calls,cache:{get:wrap('get',get),put:wrap('put',put)},fetcher:wrap('fetch',fetch)};
}
function gate(){let release;const promise=new Promise(resolve=>{release=resolve;});return {promise,release};}
for(const cached of [0,null,'cached']) test(`cache hit ${cached}`,async()=>{
  const {calls,cache,fetcher}=fixture({get:async()=>cached});
  assert.equal(await loadOrFetch(key,cache,fetcher),cached);
  assert.deepEqual(calls,[['get',key]]);
});
for(const fetched of [0,null]) test(`cache miss ${fetched}`,async()=>{
  const {calls,cache,fetcher}=fixture({fetch:async()=>fetched});
  assert.equal(await loadOrFetch(key,cache,fetcher),fetched);
  assert.deepEqual(calls,[['get',key],['fetch',key],['put',key,fetched]]);
});
for(const stage of ['get','fetch','put']) test(`propagates ${stage} error`,async()=>{
  const error=new Error(stage);
  const {calls,cache,fetcher}=fixture({[stage]:async()=>{throw error;}});
  await assert.rejects(()=>loadOrFetch(key,cache,fetcher),actual=>actual===error);
  assert.deepEqual(calls,[['get',key],['fetch',key],['put',key,null]].slice(0,['get','fetch','put'].indexOf(stage)+1));
});
test('awaits each stage before proceeding',async()=>{
  const g=gate(),f=gate(),p=gate();
  const {calls,cache,fetcher}=fixture({get:()=>g.promise,fetch:()=>f.promise,put:()=>p.promise});
  const result=loadOrFetch(key,cache,fetcher);
  let settled=false;result.then(()=>{settled=true;},()=>{settled=true;});
  try{
    await setImmediate();assert.deepEqual(calls,[['get',key]]);assert.equal(settled,false);
    g.release(undefined);await setImmediate();assert.deepEqual(calls,[['get',key],['fetch',key]]);assert.equal(settled,false);
    f.release(0);await setImmediate();assert.deepEqual(calls,[['get',key],['fetch',key],['put',key,0]]);assert.equal(settled,false);
  }finally{g.release(undefined);f.release(0);p.release();}
  assert.equal(await result,0);
});
