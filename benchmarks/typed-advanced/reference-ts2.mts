import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectDistinct} from './subject.mts';
function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve};}
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
test('empty and duplicates; exact calls and order',async()=>{
 const calls:number[][]=[];const fetch=async(...args:[number])=>{calls.push(args);return args[0]===2?false:0};
 assert.deepEqual(await collectDistinct([],fetch),[]);assert.deepEqual(calls,[]);
 const keys=[2,1,2,1,3],saved=[...keys];assert.deepEqual(await collectDistinct(keys,fetch),[{key:2,value:false},{key:1,value:0},{key:3,value:0}]);assert.deepEqual(calls,[[2],[1],[3]]);assert.deepEqual(keys,saved);
});
test('same value zero, original object identity and value identity',async()=>{
 const a={x:1},b={x:1},value={data:1};const keys=[a,b,a];const calls: typeof a[]=[];
 const result=await collectDistinct(keys,async key=>{calls.push(key);return value;});assert.equal(result.length,2);assert.equal(calls[0],a);assert.equal(calls[1],b);assert.equal(result[0].key,a);assert.equal(result[1].key,b);assert.equal(result[0].value,value);assert.equal(result[1].value,value);
 const nums=await collectDistinct([-0,+0,NaN,NaN],async key=>key);assert.equal(nums.length,2);assert.ok(Object.is(nums[0].key,-0));assert.ok(Number.isNaN(nums[1].key));
});
test('awaits each fetch and final completion',async()=>{
 const d=[deferred<string>(),deferred<string>()];const calls:number[]=[];let settled=false;
 const job=collectDistinct([0,1],(key)=>{calls.push(key);return d[key].promise});const observed=job.then(()=>{settled=true},()=>{settled=true});
 try{await tick();assert.deepEqual(calls,[0]);assert.equal(settled,false);d[0].resolve('first');await tick();assert.deepEqual(calls,[0,1]);assert.equal(settled,false);d[1].resolve('second');assert.deepEqual(await job,[{key:0,value:'first'},{key:1,value:'second'}]);}
 finally{d[0].resolve('first');d[1].resolve('second');await observed;}
});
test('propagates same rejection and stops calls',async()=>{
 const error=new Error('original');const calls:number[]=[];
 await assert.rejects(collectDistinct([1,2,3],async k=>{calls.push(k);if(k===2)throw error;return k;}),e=>e===error);assert.deepEqual(calls,[1,2]);
});
