import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildCases,evaluateCandidate,sourceHash} from './cloud-pilot.mjs';
import {repeatDir,dir,modes} from './cloud-pilot-input.mjs';
const source=await readFile(new URL('./benchmarks/cloud-pilot-01/source.mts',import.meta.url),'utf8');
test('pilot freezes the original source and produces ten distinct single-change variants',()=>{
 const cases=buildCases(source);assert.equal(cases.length,11);assert.equal(cases[0].source,source);assert.equal(cases[0].name,'baseline');assert.equal(new Set(cases.map(c=>sourceHash(c.source))).size,11);assert.throws(()=>buildCases(source+'\n'),/snapshot/);
});
test('quality scoring counts assertion failures only, never compile failures, and stops on a failed baseline',async()=>{
 const cases=buildCases(source);let calls=0;
 const result=await evaluateCandidate({cases,execute:async()=>{calls++;return calls===1?{kind:'pass',testCount:2}:calls===2?{kind:'test'}:{kind:'pass',testCount:2}}});
 assert.equal(result.baselinePass,true);assert.equal(result.detected,1);assert.equal(result.mutants,10);assert.equal(calls,11);
 calls=0;const bad=await evaluateCandidate({cases,execute:async()=>{calls++;return {kind:'compile'}}});assert.equal(bad.baselinePass,false);assert.equal(bad.detected,null);assert.equal(calls,1);
 await assert.rejects(evaluateCandidate({cases,execute:async c=>c.name==='baseline'?{kind:'pass',testCount:1}:{kind:'compile'}}),/mutant.*compil/i);
});
test('repeat keeps the same frozen source and redirects each mode to a separate candidate with a long-wait protocol',async()=>{
 assert.notEqual(repeatDir.href,dir.href);
 assert.equal(await readFile(new URL('source.mts',repeatDir),'utf8'),source);
 for(const mode of modes){
  const old=await readFile(new URL(`prompt-${mode}.md`,dir),'utf8');
  const prompt=await readFile(new URL(`prompt-${mode}.md`,repeatDir),'utf8');
  const expected=old.replaceAll('CLOUD-PILOT-01','CLOUD-PILOT-02').replaceAll('cloud-pilot-01','cloud-pilot-02')
   .replace('Разрешено только сохранение конечного файла кандидата по указанному ниже пути; не читай чужие кандидаты. При недоступности записи сообщи об этом и верни полный кандидат в ответе, не обходи ограничения.','Разрешены только предварительная проба записи и сохранение собственного конечного кандидата по указанному ниже пути; не читай чужие кандидаты. При недоступности записи остановись и сообщи точную ошибку, не обходи ограничения.');
  assert.ok(prompt.startsWith(expected.trimEnd()));
  assert.doesNotMatch(prompt,/верни полный кандидат в ответе/);
  assert.match(prompt,/yield_time_ms=30000/);assert.match(prompt,new RegExp(`${mode}\\.write-probe`));assert.doesNotMatch(prompt,/cloud-pilot-01/i);
 }
});
