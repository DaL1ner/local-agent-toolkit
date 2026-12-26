import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {checkSources} from './context-pilot.mjs';

test('context pilot checks exact frozen bytes and fails on a changed source',async()=>{
  const original=Buffer.from('abc\n');
  const manifest={root:'fixture',files:[{path:'apps/desktop/src/GraphCanvas.tsx',sha256:createHash('sha256').update(original).digest('hex')}]};
  assert.equal((await checkSources(manifest,async()=>original)).totalBytes,4);
  await assert.rejects(checkSources(manifest,async()=>Buffer.from('abc\r\n')),/Frozen source changed/);
  await assert.rejects(checkSources({...manifest,files:[{path:'../private.ts'}]},async()=>original),/Unexpected context pilot path/);
});

test('both experimental prompts contain the identical contract and source allowlist',async()=>{
 for(const pilot of ['context-pilot-01','context-pilot-02']){
  const dir=new URL(`./benchmarks/${pilot}/`,import.meta.url);
  const contract=await readFile(new URL('contract.md',dir),'utf8');
  const manifest=JSON.parse(await readFile(new URL('manifest.json',dir),'utf8'));
  for(const mode of ['A','B']){
    const prompt=await readFile(new URL(`prompt-${mode}.md`,dir),'utf8');
    assert.ok(prompt.endsWith(contract));
    for(const entry of manifest.files)assert.ok(prompt.includes(entry.path));
    assert.match(prompt,/yield_time_ms=30000/);
    if(pilot==='context-pilot-02'&&mode==='B'){assert.match(prompt,/evidenceMode=ranges/);assert.match(prompt,/range-trace/);}
  }
 }
});
