import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessIsolation} from './isolation.mjs';
const good={uid:65534,noNewPrivs:true,seccomp:true,noCapabilities:true,rootReadOnly:true,unexpectedMounts:0,nonLoopbackInterfaces:0,dockerSocketPresent:false,memoryMaxBytes:805306368,swapMaxBytes:0,pidsMax:64,cpuLimit:1,scratchTmpfs:true,scratchMaxBytes:134217728};
test('observed controls match the prior explicit Docker execution policy',()=>{
 const report=assessIsolation(good);assert.equal(report.status,'observed-controls-match');assert.deepEqual(report.missingOrFailed,[]);
});
test('missing, unknown, or weaker controls are never treated as sufficient',()=>{
 for(const [key,value] of Object.entries({uid:0,noNewPrivs:false,seccomp:null,noCapabilities:false,rootReadOnly:false,unexpectedMounts:1,nonLoopbackInterfaces:1,dockerSocketPresent:true,memoryMaxBytes:null,swapMaxBytes:100,pidsMax:65,cpuLimit:2,scratchTmpfs:false,scratchMaxBytes:134217729})){
  const report=assessIsolation({...good,[key]:value});assert.equal(report.status,'insufficient-or-unknown',key);assert.ok(report.missingOrFailed.includes(key),key);
 }
 assert.equal(assessIsolation({}).status,'insufficient-or-unknown');
});
