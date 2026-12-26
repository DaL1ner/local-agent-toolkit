import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRepairRequest, compareRepairs } from './repair-feedback.mjs';

function report(passed, detected) {
  return { id:'T2', baselinePass:passed, mutants:2, detected:passed?detected.length:null,
    outcomes:[{name:'correct',expectedPass:true,actualPass:passed,verified:passed,exit:passed?0:1},
      ...['extra get argument','premature return for pending put'].map(name=>({
        name,expectedPass:false,actualPass:!detected.includes(name),verified:detected.includes(name),exit:detected.includes(name)?1:0
      }))] };
}
const candidate='import { test } from "node:test";';
test('repair request uses baseline diagnostics only when the baseline fails',()=>{
  const request=buildRepairRequest({contract:'Return exactly one result',candidate,report:report(false,[]),diagnostic:'AssertionError: expected 1, got 2'});
  assert.equal(request.role,'test_writer');
  assert.equal(request.profile,'standard');
  assert.equal(request.maxOutputTokens,8192);
  assert.match(request.task,/AssertionError/);
  assert.match(request.task,/Return exactly one result/);
  assert.match(request.task,/node:test/);
  assert.doesNotMatch(request.task,/premature return for pending put/);
  assert.throws(()=>buildRepairRequest({contract:'x',candidate,report:report(false,[])}),/diagnostic/);
});
test('repair request reports only missed behaviors; completed suites need no repair',()=>{
  const request=buildRepairRequest({contract:'x',candidate,report:report(true,['extra get argument'])});
  assert.match(request.task,/premature return for pending put/);
  assert.doesNotMatch(request.task,/extra get argument/);
  assert.equal(buildRepairRequest({contract:'x',candidate,report:report(true,['extra get argument','premature return for pending put'])}),null);
});
test('repair selection is monotone and rejects regressions or mismatched oracle',()=>{
  const initial=report(true,['extra get argument']);
  assert.equal(compareRepairs(initial,report(true,['extra get argument','premature return for pending put'])).accept,true);
  assert.equal(compareRepairs(initial,report(true,['premature return for pending put'])).accept,false);
  assert.equal(compareRepairs(initial,initial).accept,false);
  assert.equal(compareRepairs(initial,report(false,[])).accept,false);
  assert.equal(compareRepairs(report(false,[]),initial).accept,true);
  assert.throws(()=>compareRepairs(initial,{...initial,id:'T3'}),/oracle/);
});
test('repair rejects malformed or inconsistent reports and excessive data',()=>{
  assert.throws(()=>buildRepairRequest({contract:'x',candidate,report:{...report(true,[]),detected:2}}),/report/);
  assert.throws(()=>buildRepairRequest({contract:'x',candidate:'x'.repeat(65537),report:report(true,[])}),/candidate/);
  assert.throws(()=>buildRepairRequest({contract:'x',candidate,report:report(false,[]),diagnostic:'x'.repeat(8193)}),/diagnostic/);
});