import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {hydrateRangeEvidence} from './range-evidence.mjs';

const documents=[{path:'src/demo.ts',content:'first\r\n  second\r\n    third\r\n'},{path:'src/other.ts',content:'other source'}];
const ref={path:'src/demo.ts',startLine:2,endLine:3};
const candidate=(evidence=[ref])=>JSON.stringify({claims:[{claim:'Observed fact',evidence}],unknowns:['Unestablished behavior']});

test('hydrates exact snapshot lines, preserving indentation and deduplicating repeated ranges',()=>{
  const raw=JSON.stringify({claims:[{claim:'One',evidence:[ref,ref]},{claim:'Two',evidence:[ref]}],unknowns:[]});
  const r=hydrateRangeEvidence(raw,documents);
  assert.equal(r.evidence.status,'valid');assert.equal(r.evidence.checked,3);assert.equal(r.evidence.uniqueRanges,1);
  const o=JSON.parse(r.output);
  assert.deepEqual(o.claims,[{claim:'One',evidence:['E1']},{claim:'Two',evidence:['E1']}]);
  assert.deepEqual(o.excerpts,[{id:'E1',...ref,quote:'  second\n    third'}]);
  assert.deepEqual(o.sources,[{path:'src/demo.ts',snapshotTextSha256:createHash('sha256').update(documents[0].content).digest('hex')}]);
  assert.doesNotMatch(r.output,/other source/);
  assert.match(r.evidence.scope,/meaning remains unverified/);
});

test('fails closed without hydrated text for malformed, foreign, oversized, or fabricated evidence',()=>{
  const invalid=[
    'not JSON',candidate([]),candidate([{...ref,path:'../private.ts'}]),candidate([{...ref,path:'src/not-sent.ts'}]),
    candidate([{...ref,startLine:0}]),candidate([{...ref,endLine:4}]),candidate([{...ref,startLine:3,endLine:2}]),
    candidate([{...ref,startLine:2.5}]),candidate([{...ref,quote:'fabricated'}]),
    JSON.stringify({claims:[{claim:'x',evidence:[ref],extra:'bad'}],unknowns:[]}),
    JSON.stringify({claims:[],unknowns:[],extra:'unexpected'}),
  ];
  for(const raw of invalid){const r=hydrateRangeEvidence(raw,documents);assert.equal(r.evidence.status,'invalid',raw);assert.equal(r.output,'');}
  const giant=[{path:'src/demo.ts',content:'x'.repeat(17000)}];
  const r=hydrateRangeEvidence(candidate([{...ref,startLine:1,endLine:1}]),giant);
  assert.equal(r.evidence.status,'invalid');assert.equal(r.output,'');
  assert.equal(hydrateRangeEvidence('x'.repeat(33000),documents).evidence.status,'invalid');
});

test('unknowns-only reports are allowed but contain no manufactured excerpts',()=>{
  const r=hydrateRangeEvidence(JSON.stringify({claims:[],unknowns:['Not established']}),documents);
  assert.equal(r.evidence.status,'valid');assert.deepEqual(JSON.parse(r.output),{claims:[],unknowns:['Not established'],excerpts:[],sources:[]});
});
