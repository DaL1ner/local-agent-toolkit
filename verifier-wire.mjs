// Shared wire contract for the explicitly launched, loopback-only verifier.
export const PORT=48765;
export const HOST='127.0.0.1';
export const MAX_BODY=512*1024;
export const MAX_REPLY=64*1024;
export const RUNNER_NAMES=['javascript','typescript','rust'];
export const validRunner=r=>RUNNER_NAMES.includes(r);
export const validImage=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
export const validToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const exactKeys=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const text=(v,max)=>typeof v==='string'&&!!v.trim()&&!v.includes('\0')&&Buffer.byteLength(v)<=max;
export function validJob(v){return exactKeys(v,['runner','source','candidate','image','timeoutMs'])&&validRunner(v.runner)&&validImage(v.image)&&text(v.source,32768)&&text(v.candidate,48000)&&Number.isSafeInteger(v.timeoutMs)&&v.timeoutMs>=1000&&v.timeoutMs<=45000;}
export function validVerdict(v){return exactKeys(v,['kind','testCount','diagnostic'])&&['pass','compile','test'].includes(v.kind)&&(v.testCount===null||(v.kind==='pass'&&Number.isSafeInteger(v.testCount)&&v.testCount>=0))&&typeof v.diagnostic==='string'&&Buffer.byteLength(v.diagnostic)<=16384;}
