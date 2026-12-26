import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand} from './subject.mjs';
test('state transition matrix with boundary revisions, preservation and new identity',()=>{
 const allowed={'draft:submit':'submitted','submitted:approve':'approved',
 'submitted:reject':'rejected','rejected:reopen':'draft'};
 for(const revision of [0,7])for(const status of ['draft','submitted','approved','rejected'])
  for(const command of ['submit','approve','reject','reopen','unknown','']){
   const state=Object.freeze({id:'record-1',status,revision});
   const expected=allowed[status+':'+command];
   const actual=applyCommand(state,command);
   if(expected){
    assert.deepEqual(actual,{id:'record-1',status:expected,revision:revision+1});
    assert.notEqual(actual,state);
   }else assert.equal(actual,null);
   assert.deepEqual(state,{id:'record-1',status,revision});
  }
});