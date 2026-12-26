import {writeFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {measureUsage} from './cloud-usage.mjs';
import {dir,repeatDir,expectedHash,modes,sourceHash,snapshot,candidate,runner} from './cloud-pilot-input.mjs';
export {sourceHash} from './cloud-pilot-input.mjs';
const mutations=[
 ['workspace-ignored','${part}.${workspaceId}','${part}.fixed'],
 ['history-truthy','saved.history === true','Boolean(saved.history)'],
 ['nodes-default-unlocked',"!('nodesLocked' in saved) || saved.nodesLocked !== false","'nodesLocked' in saved && saved.nodesLocked !== false"],
 ['nonstring-type-coerced',"'type' in saved && typeof saved.type === 'string' ? saved.type : ''","'type' in saved ? String(saved.type) : ''"],
 ['id-prefix-ignored'," || !id.startsWith('file:')",''],
 ['oversize-tuple-accepted','entry.length !== 2','entry.length < 2'],
 ['nonfinite-x-accepted','Number.isFinite(point.x) && Number.isFinite(point.y)','Number.isFinite(point.y)'],
 ['nonfinite-y-accepted','Number.isFinite(point.x) && Number.isFinite(point.y)','Number.isFinite(point.x)'],
 ['duplicate-first-wins','positions.set(id, { x: point.x, y: point.y })','if (!positions.has(id)) positions.set(id, { x: point.x, y: point.y })'],
 ['write-failure-propagates','// The open graph remains usable if local storage is unavailable or full.',"throw new Error('storage failure')"],
];
export function buildCases(source){
 if(sourceHash(source)!==expectedHash)throw Error('Source snapshot hash mismatch; stop the experiment');
 return [{name:'baseline',source},...mutations.map(([name,from,to])=>{if(source.split(from).length!==2)throw Error('Mutation anchor is not unique: '+name);return {name,source:source.replace(from,to)};})];
}
export async function evaluateCandidate({cases,execute}){
 const outcomes=[];let baselinePass=false;
 for(const c of cases){const r=await execute(c);if(!['pass','compile','test'].includes(r?.kind))throw Error('Invalid verdict');outcomes.push({name:c.name,kind:r.kind,testCount:r.testCount??null});
  if(c.name==='baseline'){baselinePass=r.kind==='pass'&&Number.isSafeInteger(r.testCount)&&r.testCount>0;if(!baselinePass)break;}
  else if(r.kind==='compile')throw Error('Mutant failed compilation; no behavioral score: '+c.name);
 }
 return {baselinePass,mutants:cases.length-1,detected:baselinePass?outcomes.slice(1).filter(o=>o.kind==='test').length:null,outcomes};
}
const reference=`import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readGraphDisplay,readGraphPositions,writeGraphDisplay} from './subject.mts';
const storage=(raw:string)=>({getItem:(key:string)=>{assert.equal(key,'stratum.graph.positions.ws');return raw;}});
test('display key, defaults and strict flags',()=>{let key=''; const res=readGraphDisplay('ws',{getItem:k=>{key=k;return '{"history":1,"type":4}';}});assert.equal(key,'stratum.graph.display.ws');assert.deepEqual(res,{history:false,linkedOnly:false,edgeLabels:false,type:'',nodesLocked:true});});
test('positions invalid tuples, ID and literal nonfinite coordinates',()=>{const result=readGraphPositions('ws',storage('[["bad",{"x":1,"y":2}],["file:long",{"x":1,"y":2},3],["file:inf-x",{"x":1e309,"y":2}],["file:inf-y",{"x":1,"y":-1e309}],["file:a",{"x":1,"y":2}],["file:a",{"x":3,"y":4}]]'));assert.deepEqual([...result],[['file:a',{x:3,y:4}]]);});
test('write failure does not propagate',()=>assert.doesNotThrow(()=>writeGraphDisplay('ws',{history:false,linkedOnly:false,edgeLabels:false,type:'',nodesLocked:true},{setItem:()=>{throw Error('no storage')}})));`;
async function main(args){
 const [command,...rest]=args;
 if(command==='usage'&&rest.length===3&&new Set(rest).size===3){const rows=[];for(let i=0;i<3;i++){if(!rest[i].toLowerCase().endsWith('.jsonl'))throw Error('Expected rollout JSONL');const stream=createReadStream(rest[i],{encoding:'utf8'}),lines=createInterface({input:stream,crlfDelay:Infinity});try{rows.push({mode:modes[i],...(await measureUsage(lines))});}finally{lines.close();stream.destroy();}}console.log(JSON.stringify(rows,null,2));return;}
 if((command==='score'||command==='oracle-smoke')&&(rest.length===0||rest.length===1&&rest[0]==='--repeat')){const pilotDir=rest.length?repeatDir:dir;const source=await snapshot(pilotDir),cases=buildCases(source),{image,execute}=await runner();const rows=[];for(const mode of command==='score'?modes:['reference']){const code=mode==='reference'?reference:await candidate(mode,pilotDir);const started=Date.now();const result=await evaluateCandidate({cases,execute:c=>execute(c.source,code)});rows.push({mode,image,sourceSha256:expectedHash,candidateSha256:sourceHash(code),elapsedMs:Date.now()-started,...result});console.log(JSON.stringify(rows.at(-1),null,2));}if(command==='score'){await writeFile(new URL('score.json',pilotDir),JSON.stringify(rows,null,2)+'\n',{flag:'wx'});}else if(!rows[0].baselinePass||rows[0].detected!==rows[0].mutants)process.exitCode=1;return;}
 throw Error('Usage: node cloud-pilot.mjs score [--repeat] | oracle-smoke [--repeat] | usage <A.jsonl> <B.jsonl> <C.jsonl>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv.slice(2)).catch(e=>{console.error('Pilot stopped: '+String(e.message).slice(0,512));process.exitCode=1;});

