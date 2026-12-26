// Independent, synthetic contracts. No Stratum source or production decisions are used.
const r2=`#[derive(Debug, PartialEq, Eq)]
pub enum PublishError { Conflict, Exhausted, Store(String) }
pub trait Store { fn head(&mut self, key: &str) -> Result<Option<u32>, PublishError>; fn append(&mut self, key: &str, revision: u32, payload: &str) -> Result<(), PublishError>; }
pub fn publish(store: &mut impl Store, key: &str, expected: Option<u32>, payload: &str) -> Result<u32, PublishError> {
 let current = store.head(key)?;
 if current != expected { return Err(PublishError::Conflict); }
 let revision = match current { None => 1, Some(n) => n.checked_add(1).ok_or(PublishError::Exhausted)? };
 store.append(key, revision, payload)?;
 Ok(revision)
}`;
const r3=`use std::{fs,io,path::Path};
#[derive(Debug, PartialEq, Eq)] pub enum LoadError { InvalidUtf8, Io }
pub fn read_snapshot(dir: &Path) -> Result<Option<String>, LoadError> {
 let path=dir.join("snapshot.txt");
 let bytes=match fs::read(&path) { Ok(b)=>b, Err(e) if e.kind()==io::ErrorKind::NotFound=>return Ok(None), Err(_)=>return Err(LoadError::Io) };
 let text=String::from_utf8(bytes).map_err(|_|LoadError::InvalidUtf8)?;
 Ok(Some(text))
}`;
const ts2=`export async function collectDistinct<K,V>(keys: readonly K[], fetch: (key: K)=>Promise<V>): Promise<Array<{key: K; value: V}>> {
 const seen=new Set<K>(); const result:Array<{key:K;value:V}>=[];
 for(const key of keys){
  if(seen.has(key))continue;
  seen.add(key);
  const value=await fetch(key);
  result.push({key,value});
 }
 return result;
}`;
export const ADVANCED_IDS=Object.freeze(['R2','R3','TS2']);
export const advancedData={
 R2:{language:'rust',extension:'rs',skills:['contract-tests','rust-tests-examples'],base:r2,task:`Return complete candidate.rs Rust tests only, using #[path = "subject.rs"] mod subject; and the actual public API. rustc --edition=2021 --test, std only, no files, network, processes or sleep.
API: enum PublishError { Conflict, Exhausted, Store(String) } derives Debug, PartialEq, Eq; trait Store { fn head(&mut self,key:&str)->Result<Option<u32>,PublishError>; fn append(&mut self,key:&str,revision:u32,payload:&str)->Result<(),PublishError>; } pub fn publish(store:&mut impl Store,key:&str,expected:Option<u32>,payload:&str)->Result<u32,PublishError>.
Read head exactly once with the exact key. On head error return the exact variant and message and do not append. If current differs from expected (None distinct from Some(0)), return Conflict, do not append; mismatch has priority over exhaustion. Otherwise next revision is 1 for None or n+1 for Some(n); u32::MAX returns Exhausted, no append. On success append exactly once, after head, with the original key, next revision and original payload (even empty or Unicode). On append error return the exact variant/message; no retry. Return the next revision if append succeeds. Use a simple Store fake with a single ordered call log capturing exact arguments; independent cases and decisive assertions.`,visible:[
 ['head called with wrong key',r2.replace('store.head(key)?','store.head("wrong")?')],
 ['head error suppressed',r2.replace('store.head(key)?','store.head(key).unwrap_or(None)')],
 ['conflict ignored',r2.replace('if current != expected','if false')],
 ['append wrong revision',r2.replace('store.append(key, revision, payload)?','store.append(key, revision.saturating_sub(1), payload)?')],
 ['append wrong payload',r2.replace('store.append(key, revision, payload)?','store.append(key, revision, "")?')],
 ['append error swallowed',r2.replace('store.append(key, revision, payload)?','let _ = store.append(key, revision, payload)')],
 ['duplicate append',r2.replace('store.append(key, revision, payload)?','store.append(key, revision, payload)?; store.append(key, revision, payload)?')],
 ['overflow saturates',r2.replace('n.checked_add(1).ok_or(PublishError::Exhausted)?','n.saturating_add(1)')]
 ],hidden:[
 ['empty and zero conflated',r2.replace('current != expected','current.unwrap_or(0) != expected.unwrap_or(0)')],
 ['overflow prioritized over conflict',r2.replace('if current != expected','if current == Some(u32::MAX) { return Err(PublishError::Exhausted); }\n if current != expected')],
 ['append error replaced',r2.replace('store.append(key, revision, payload)?','store.append(key, revision, payload).map_err(|_|PublishError::Store("generic".into()))?')]
 ]},
 R3:{language:'rust',extension:'rs',skills:['contract-tests','rust-tests-examples','rust-fs-tests'],base:r3,task:`Return complete candidate.rs Rust tests only. #[path = "subject.rs"] mod subject; rustc --edition=2021 --test, std only. API: enum LoadError { InvalidUtf8, Io } derives Debug, PartialEq, Eq; fn read_snapshot(dir:&std::path::Path)->Result<Option<String>,LoadError>.
Read only the file named snapshot.txt inside dir. If it does not exist (including missing dir) return Ok(None). If it exists and is a readable UTF-8 file return Ok(Some(exact contents)), preserving empty string, whitespace, newline, embedded NUL, BOM and Unicode. Invalid UTF-8 returns Err(InvalidUtf8). Other I/O errors, including a directory named snapshot.txt, return Err(Io). Do not alter the files or directories; unrelated files must remain untouched. Tests may create their own uniquely named directories under std::env::temp_dir() (container scratch) and files inside them. Use cleanup limited to your own fixtures, no project files, absolute paths outside temp, network, processes or sleep. Do not rely on permission-denied tests or platform-specific paths.`,visible:[
 ['reads wrong file',r3.replace('dir.join("snapshot.txt")','dir.join("other.txt")')],
 ['missing treated as io error',r3.replace('return Ok(None)','return Err(LoadError::Io)')],
 ['read error treated as absent',r3.replace('Err(_)=>return Err(LoadError::Io)','Err(_)=>return Ok(None)')],
 ['lossy decoding',r3.replace('String::from_utf8(bytes).map_err(|_|LoadError::InvalidUtf8)?','String::from_utf8_lossy(&bytes).into_owned()')],
 ['trims content',r3.replace('Ok(Some(text))','Ok(Some(text.trim().to_owned()))')],
 ['deletes after reading',r3.replace('Ok(Some(text))','let _=fs::remove_file(&path); Ok(Some(text))')],
 ['empty file treated as absent',r3.replace('Ok(Some(text))','if text.is_empty(){Ok(None)}else{Ok(Some(text))}')]
 ],hidden:[
 ['NUL content truncated',r3.replace('Ok(Some(text))','Ok(Some(text.split(\'\\0\').next().unwrap_or("").to_owned()))')],
 ['BOM stripped',r3.replace('Ok(Some(text))','Ok(Some(text.trim_start_matches(\'\\u{feff}\').to_owned()))')],
 ['missing directory is error',r3.replace('let path=','if !dir.exists(){return Err(LoadError::Io);} let path=')]
 ]},
 TS2:{language:'typescript',extension:'mts',skills:['contract-tests','typescript-tests','typed-async-tests'],base:ts2,task:`Return complete candidate.test.mts TypeScript Node.js tests only, strict checking and Node ESM; import {test} from 'node:test'; import assert from 'node:assert/strict'; import {collectDistinct} from './subject.mts'. No dependencies beyond Node types.
API: async function collectDistinct<K,V>(keys: readonly K[], fetch:(key:K)=>Promise<V>):Promise<Array<{key:K;value:V}>>.
Process first occurrence of each distinct key in input order with Set/SameValueZero equality (objects by identity; NaN equals NaN; +0 and -0 equal, but preserve exact first representative including -0). Empty input returns [] and no calls. Call fetch exactly once per distinct key with one exact argument. Await each fetch fully before starting the next, and await final completion before resolving. Return entries with exact original key and exact returned value (object identity and falsy values preserved). Rejection propagates the very same error object and stops later calls; no retries. Never mutate input. Use deterministic deferred promises with cleanup and no sleep, exact call records and typed fixtures. No file, network or process operations.`,visible:[
 ['duplicates fetched',ts2.replace('if(seen.has(key))continue;','')],
 ['parallel fetch',`export async function collectDistinct<K,V>(keys:readonly K[],fetch:(key:K)=>Promise<V>):Promise<Array<{key:K;value:V}>>{const seen=new Set<K>();return Promise.all(keys.filter(k=>{if(seen.has(k))return false;seen.add(k);return true;}).map(async key=>({key,value:await fetch(key)})));}`],
 ['order reversed',ts2.replace('return result;','return result.reverse();')],
 ['extra fetch argument',ts2.replace('await fetch(key)','await (fetch as (key:K,extra:boolean)=>Promise<V>)(key,true)')],
 ['falsy value overwritten',ts2.replace('result.push({key,value})','result.push({key,value:value || ("default" as V)})')],
 ['error replaced',ts2.replace('await fetch(key)','await fetch(key).catch(e=>{throw new Error(String(e))})')],
 ['later calls on failure',ts2.replace('const value=await fetch(key);','let value:V;try{value=await fetch(key);}catch(e){for(const later of keys.slice(keys.indexOf(key)+1))await fetch(later).catch(()=>{});throw e;}')],
 ['premature fulfillment',ts2.replace('await fetch(key)','await Promise.race([fetch(key),Promise.resolve(undefined as V)])')]
 ],hidden:[
 ['keys compared as strings',ts2.replace('seen.has(key)','Array.from(seen).some(k=>String(k)===String(key))')],
 ['first negative zero normalized',ts2.replace('result.push({key,value})','result.push({key:(Object.is(key,-0)?0 as K:key),value})')],
 ['input reordered',ts2.replace('for(const key of keys)','for(const key of (keys as K[]).reverse())')],
 ['returned object cloned',ts2.replace('result.push({key,value})','result.push({key,value:typeof value==="object"&&value!==null?{...value}:value})')]
 ]}
};
