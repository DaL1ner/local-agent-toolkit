import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export const MAX_SKILLS=3;
const MAX_SKILL_BYTES=4096;
// Only this trusted, toolkit-owned catalogue can provide instruction text. Workspace
// files remain data, and a request cannot supply a path or arbitrary skill text.
export const SKILL_CATALOG=Object.freeze([
  {id:'contract-tests',roles:['test_writer'],description:'Derive focused tests from the supplied behavioral contract, including boundaries and negative cases.'},
  {id:'node-tests',roles:['test_writer'],runner:'node',description:'Correct Node.js node:test / assert/strict assertions, mocks and rejection checks.'},
  {id:'async-js-tests',roles:['test_writer'],runner:'node',description:'Deterministic JS/TS async ordering, pending promises, error propagation and cleanup.'},
  {id:'node-tests-examples',roles:['test_writer'],runner:'node',variantOf:'node-tests',description:'Node.js assertions and exact mocks, with short executable patterns.'},
  {id:'async-js-tests-examples',roles:['test_writer'],runner:'node',variantOf:'async-js-tests',description:'Deterministic async tests with concrete pending and rejection patterns.'},
  {id:'rust-tests',roles:['test_writer'],runner:'rust',description:'Rust unit tests using existing APIs, Result variants, invariants and fixture isolation.'},
  {id:'rust-tests-examples',roles:['test_writer'],runner:'rust',variantOf:'rust-tests',description:'Rust tests with explicit Result variants, bounds and compiler-compatible patterns.'},
  {id:'typescript-tests',roles:['test_writer'],runner:'typescript',description:'Strict TypeScript Node tests, narrowing unions and verifying identity.'},
  {id:'rust-fs-tests',roles:['test_writer'],runner:'rust',description:'Isolated standard-library filesystem fixtures and exact byte checks.'},
  {id:'typed-async-tests',roles:['test_writer'],runner:'typescript',description:'Deterministic strict TypeScript async tests with typed deferred promises.'},
  {id:'implement-contract',roles:['implementer'],description:'Small implementation against an explicit contract; preserve public API and constraints.'},
  {id:'source-trace',roles:['explorer'],description:'Trace data and control flow across supplied functions, including guards and failure paths.'},
  {id:'range-trace',roles:['explorer'],variantOf:'source-trace',description:'Trace complete question-specific evidence chains using compact numbered source ranges, without copying quotes.'},
  {id:'extract-facts',roles:['explorer'],description:'Extract compact, source-grounded facts and distinguish unknowns from interpretation.'},
  {id:'evidence-docs',roles:['documentation'],description:'Draft concise documentation from facts; separate proposals and implementation status.'}
].map(s=>Object.freeze({...s,roles:Object.freeze(s.roles)})));
const BY_ID=new Map(SKILL_CATALOG.map(s=>[s.id,s]));

export async function selectSkills(selection,role) {
  if(selection===undefined) return [];
  if(!Array.isArray(selection)||selection.length>MAX_SKILLS||new Set(selection).size!==selection.length) throw new Error('Invalid skill selection (max 3 distinct IDs)');
  const entries=selection.map(id=>{
    const skill=BY_ID.get(id);
    if(!skill||!skill.roles.includes(role)) throw new Error('Unknown or role-incompatible skill');
    return skill;
  });
  if(new Set(entries.map(s=>s.variantOf??s.id)).size!==entries.length) throw new Error('Incompatible skill variants');
  if(new Set(entries.map(s=>s.runner).filter(Boolean)).size>1) throw new Error('Incompatible skill runners');
  return Promise.all(entries.map(async skill=>{
    const bytes=await readFile(new URL(`./skills/${skill.id}.md`,import.meta.url));
    if(!bytes.length||bytes.length>MAX_SKILL_BYTES) throw new Error('Invalid skill size');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(!text.trim()||text.includes('\0')) throw new Error('Invalid skill text');
    return {id:skill.id,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),text:text.trim()};
  }));
}
