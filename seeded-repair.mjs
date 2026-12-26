import {validateReport} from './repair-feedback.mjs';
export function seedPlan(){return ['R1','TS1'].flatMap(id=>['compile','baseline','coverage'].map(kind=>({id,kind,language:id==='R1'?'rust':'typescript'})));}
function replaceOnce(text,from,to){if(text.split(from).length!==2)throw Error('Seed source changed: expected exactly one matching line');return text.replace(from,to);}
// Deliberate, independent fixture faults. Only trusted reference source is accepted by the CLI.
export function makeSeed({id,kind},reference){
 if(!seedPlan().some(s=>s.id===id&&s.kind===kind)||typeof reference!=='string')throw Error('Invalid seed');
 if(id==='R1'){
  if(kind==='compile')return replaceOnce(reference,'next_revision(Some(4),Some(4))','next_revision(Some("4"),Some(4))');
  if(kind==='baseline')return replaceOnce(reference,'next_revision(Some(4),Some(4)), Ok(5)','next_revision(Some(4),Some(4)), Ok(4)');
  return '#[path = "subject.rs"] mod subject;\nuse subject::next_revision;\n#[test] fn new_artifact() { assert_eq!(next_revision(None,None), Ok(1)); }\n';
 }
 if(kind==='compile')return replaceOnce(reference,"found([a,b],'B',b)","found([a,b],42,b)");
 if(kind==='baseline')return replaceOnce(reference,"found([a,b],'B',b)","found([a,b],'B',a)");
 return `import {test} from 'node:test';\nimport assert from 'node:assert/strict';\nimport {selectRevision} from './subject.mts';\ntest('empty input',()=>assert.deepEqual(selectRevision([],null),{kind:'missing'}));\n`;
}
export function checkSeedReport(kind,report){
 validateReport(report);
 const exit=report.outcomes[0].exit;
 const valid=kind==='compile'?!report.baselinePass&&exit===10:kind==='baseline'?!report.baselinePass&&exit===11:kind==='coverage'?report.baselinePass&&report.detected<report.mutants:false;
 if(!valid)throw Error('Unexpected seed failure class: '+kind+' baselineExit='+exit+' detected='+report.detected);
}
export function summarizeSeeded(rows){
 const group=items=>({total:items.length,completed:items.filter(r=>r.status==='complete').length,baselineRestored:items.filter(r=>r.baselinePass).length,hiddenComplete:items.filter(r=>r.hidden?.baselinePass&&r.hidden.detected===r.hidden.mutants).length,modelCalls:items.reduce((s,r)=>s+r.modelCalls,0),totalTokens:items.every(r=>Number.isSafeInteger(r.usage?.total_tokens))?items.reduce((s,r)=>s+r.usage.total_tokens,0):null});
 return {...group(rows),byKind:Object.fromEntries(['compile','baseline','coverage'].map(k=>[k,group(rows.filter(r=>r.kind===k))]))};
}
