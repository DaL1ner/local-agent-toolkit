import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeOrders} from './subject.mjs';
test('groups paid in first paid order, preserves case, counts zero, never mutates',()=>{
 const rows=Object.freeze([
  {customer:'A',amount:3,status:'pending'},{customer:' z ',amount:0,status:'paid'},
  {customer:'A',amount:2,status:'paid'},{customer:'z',amount:7,status:'paid'},
  {customer:'Z',amount:1,status:'paid'},{customer:'A',amount:0,status:'paid'},
  {customer:'__proto__',amount:1,status:'paid'}
 ].map(Object.freeze));
 assert.deepEqual(summarizeOrders(rows),[
  {customer:'z',total:7,count:2},{customer:'A',total:2,count:2},
  {customer:'Z',total:1,count:1},{customer:'__proto__',total:1,count:1}]);
});
test('empty and pending-only inputs return new arrays',()=>{
 const a=summarizeOrders([]);assert.deepEqual(a,[]);assert.notEqual(a,summarizeOrders([]));
 assert.deepEqual(summarizeOrders([{customer:'x',amount:2,status:'pending'}]),[]);
});
test('invalid input or any invalid row throws TypeError',()=>{
 for(const bad of [null,{},'x',42])assert.throws(()=>summarizeOrders(bad),TypeError);
 const good={customer:'x',amount:1,status:'paid'};
 for(const bad of [null,[],{...good,customer:' '},{...good,customer:1},{...good,amount:-1},
   {...good,amount:0.5},{...good,amount:Number.MAX_SAFE_INTEGER+1},{...good,amount:NaN},
   {...good,amount:'1'},{...good,status:'unknown'},{...good,status:'pending',amount:-1}])
   assert.throws(()=>summarizeOrders([good,bad]),TypeError);
});