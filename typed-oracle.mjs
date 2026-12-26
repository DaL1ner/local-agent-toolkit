import {ADVANCED_IDS,advancedData} from './typed-advanced-oracle.mjs';
export {ADVANCED_IDS};
export const TYPED_IDS=Object.freeze(['R1','TS1']);
const rust=`#[derive(Debug, PartialEq, Eq)]
pub enum RevisionError { Conflict, Exhausted }
pub fn next_revision(current: Option<u32>, expected: Option<u32>) -> Result<u32, RevisionError> {
    if current != expected { return Err(RevisionError::Conflict); }
    match current { None => Ok(1), Some(n) => n.checked_add(1).ok_or(RevisionError::Exhausted) }
}`;
const ts=`export interface Revision { id: string; number: number; archived: boolean }
export type Selection = { kind: 'found'; revision: Revision } | { kind: 'missing' };
export function selectRevision(items: readonly Revision[], requested: string | null): Selection {
    let best: Revision | undefined;
    for (const item of items) {
        if (item.archived) continue;
        if (requested !== null) {
            if (item.id === requested) return {kind:'found', revision:item};
        } else if (best === undefined || item.number > best.number) best = item;
    }
    return best === undefined ? {kind:'missing'} : {kind:'found', revision:best};
}`;
const data={
 ...advancedData,
 R1:{language:'rust',extension:'rs',skills:['contract-tests','rust-tests-examples'],base:rust, task:`Write complete Rust tests for the public contract below. Return ONLY the contents of candidate.rs. Import subject with #[path = "subject.rs"] mod subject; use subject::{next_revision, RevisionError};. The verifier uses rustc --edition=2021 --test candidate.rs, standard library only. Do not define or modify the subject.
API: pub enum RevisionError { Conflict, Exhausted } (Debug, PartialEq, Eq); pub fn next_revision(current: Option<u32>, expected: Option<u32>) -> Result<u32, RevisionError>.
The current revision is None for a new artifact; Some(n) is the existing revision, including zero and all u32 values. Expected must exactly equal current, including the distinction between None and Some(0). Mismatch returns Err(Conflict), even if current is u32::MAX. If they match and both are None, return Ok(1). If they match and are Some(n), increment exactly once; if n == u32::MAX, return Err(Exhausted) rather than wrapping, saturating or panicking. Do not read files, spawn processes, use network or sleep. Use independent tests with concrete assertions.`,visible:[
 ['expected revision ignored',rust.replace('if current != expected','if false')],
 ['new artifact starts at zero',rust.replace('None => Ok(1)','None => Ok(0)')],
 ['revision increment omitted',rust.replace('n.checked_add(1)','n.checked_add(0)')],
 ['revision increments twice',rust.replace('n.checked_add(1)','n.checked_add(2)')],
 ['overflow saturates',rust.replace('n.checked_add(1).ok_or(RevisionError::Exhausted)','Ok(n.saturating_add(1))')],
 ['conflict wrong error',rust.replace('return Err(RevisionError::Conflict)','return Err(RevisionError::Exhausted)')],
 ['overflow wrong error',rust.replace('ok_or(RevisionError::Exhausted)','ok_or(RevisionError::Conflict)')]
 ],hidden:[
 ['none and zero conflated',rust.replace('current != expected','current.unwrap_or(0) != expected.unwrap_or(0)')],
 ['overflow takes priority over conflict',rust.replace('if current != expected','if current == Some(u32::MAX) { return Err(RevisionError::Exhausted); }\n    if current != expected')],
 ['largest valid increment rejected',rust.replace('match current','if current == Some(u32::MAX - 1) { return Err(RevisionError::Exhausted); }\n    match current')]
 ]},
 TS1:{language:'typescript',extension:'mts',skills:['contract-tests','typescript-tests'],base:ts,task:`Write complete TypeScript Node.js tests, return ONLY candidate.test.mts. Use import { test } from 'node:test'; import assert from 'node:assert/strict'; import { selectRevision, type Revision } from './subject.mts';. Strict TypeScript checking and Node.js native ESM TypeScript execution are used; no dependencies beyond Node types. Do not change the subject or suppress type checks.
API: interface Revision { id: string; number: number; archived: boolean }; type Selection = { kind: 'found'; revision: Revision } | { kind: 'missing' }; function selectRevision(items: readonly Revision[], requested: string | null): Selection.
If requested is a string (including empty string), return the first non-archived revision whose id equals requested exactly and case-sensitively; if no such revision, return {kind:'missing'} (no fallback). If requested is null, choose the non-archived revision with largest number, including zero and negative finite numbers; ties choose the earliest in input order. Empty or entirely archived input returns {kind:'missing'}. When found, the result must contain the exact original revision object, not a clone. Never change the input array, order or objects. Use concrete expected values, including discriminant and exact identity. Do not read files, spawn processes, use network or sleep.`,visible:[
 ['archived revisions considered',ts.replace('if (item.archived) continue;','')],
 ['requested id ignored',ts.replace('if (item.id === requested)','if (true)')],
 ['lowest number selected',ts.replace('item.number > best.number','item.number < best.number')],
 ['ties choose last',ts.replace('item.number > best.number','item.number >= best.number')],
 ['missing request falls back',ts.replace('if (requested !== null)','if (requested !== null && items.some(r=>r.id===requested && !r.archived))')],
 ['result clones revision',ts.replace('revision:item','revision:{...item}').replace('revision:best','revision:{...best}')],
 ['id case-insensitive',ts.replace('item.id === requested','item.id.toLowerCase() === requested.toLowerCase()')]
 ],hidden:[
 ['empty id treated as default',ts.replace('requested !== null','requested !== null && requested !== ""')],
 ['nonpositive numbers excluded from default',ts.replace('best === undefined || item.number > best.number','item.number > (best?.number ?? 0)')],
 ['input reordered',ts.replace('for (const item of items)','for (const item of (items as Revision[]).reverse())')]
 ]}
};
export function typedTask(id){
 if(!Object.hasOwn(data,id))throw Error('Unknown typed benchmark ID');
 const {language,extension,skills,task}=data[id]; return {language,extension,request:{role:'test_writer',task,skills:[...skills]}};
}
export function getTypedCases(id,{hidden=false}={}){
 if(!Object.hasOwn(data,id))throw Error('Unknown typed benchmark ID');const t=data[id];
 return [['correct',t.base],...(hidden?t.hidden:t.visible)].map(([name,source])=>({name,source}));
}
export function typedPlan(repeats=1,ids=TYPED_IDS){
 if(!Number.isInteger(repeats)||repeats<1||repeats>3)throw Error('Invalid repeats (1..3)');const plan=[];
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!Object.hasOwn(data,id)))throw Error('Invalid typed task list');
 for(let repetition=1;repetition<=repeats;repetition++)for(const [i,id] of (repetition%2?ids:[...ids].reverse()).entries()){
  const base={id,repetition,pairId:id+'-'+repetition,language:typedTask(id).language};
  const deep={...base,strategy:'deep',profile:'deep',maxRepairs:0,retryRegression:false};
  const paired={...base,strategy:'paired',profile:'standard',maxRepairs:2,retryRegression:true};
  plan.push(...(i%2?[paired,deep]:[deep,paired]));
 }return plan;
}
