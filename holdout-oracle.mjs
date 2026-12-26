export const HOLDOUT_IDS=Object.freeze(['T4','T5','T6']);
const t4=`export function summarizeOrders(rows){
 if(!Array.isArray(rows))throw new TypeError('rows');
 const map=new Map();
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.customer!=='string'||!row.customer.trim()||
     !Number.isSafeInteger(row.amount)||row.amount<0||!['paid','pending'].includes(row.status))throw new TypeError('row');
  if(row.status!=='paid')continue;
  const customer=row.customer.trim();
  const entry=map.get(customer)??{customer,total:0,count:0};
  entry.total+=row.amount;entry.count++;map.set(customer,entry);
 }
 return [...map.values()];
}`;
const t5=`export function applyCommand(state,command){
 let status=null;
 if(state.status==='draft'&&command==='submit')status='submitted';
 if(state.status==='submitted'&&command==='approve')status='approved';
 if(state.status==='submitted'&&command==='reject')status='rejected';
 if(state.status==='rejected'&&command==='reopen')status='draft';
 if(status===null)return null;
 return {id:state.id,status,revision:state.revision+1};
}`;
const t6=`export async function collectResults(ids,fetchOne){
 const results=[];
 for(const id of ids){
  const value=await fetchOne(id);
  results.push({id,value});
 }
 return results;
}`;
const data={
 T4:{base:t4,visible:[
  ['pending included',t4.replace("if(row.status!=='paid')continue;","")],
  ['customer not trimmed',t4.replace('const customer=row.customer.trim();','const customer=row.customer;')],
  ['case-insensitive grouping',t4.replace('const customer=row.customer.trim();','const customer=row.customer.trim().toLowerCase();')],
  ['total overwritten',t4.replace('entry.total+=row.amount','entry.total=row.amount')],
  ['count omitted',t4.replace('entry.count++','')],
  ['alphabetical order',t4.replace('return [...map.values()]','return [...map.values()].sort((a,b)=>a.customer.localeCompare(b.customer))')],
  ['negative amount accepted',t4.replace('||row.amount<0','')],
  ['non-integer amount accepted',t4.replace('Number.isSafeInteger(row.amount)','Number.isFinite(row.amount)')],
  ['invalid pending row ignored',t4.replace('for(const row of rows){',"for(const row of rows){if(row?.status==='pending')continue;")],
  ['zero amount skipped',t4.replace("if(row.status!=='paid')continue;","if(row.status!=='paid'||row.amount===0)continue;")],
  ['input mutation',t4.replace('const customer=row.customer.trim();','const customer=row.customer=row.customer.trim();')]
 ],hidden:[
  ['unsafe integer accepted',t4.replace('Number.isSafeInteger(row.amount)','Number.isInteger(row.amount)')],
  ['whitespace-only customer accepted',t4.replace('!row.customer.trim()','!row.customer')],
  ['prototype-looking key lost',t4.replace('const entry=map.get(customer)',"if(customer==='__proto__')continue; const entry=map.get(customer)")],
  ['empty result wrong type',t4.replace('return [...map.values()]','return map.size?[...map.values()]:null')]
 ]},
 T5:{base:t5,visible:[
  ['submit transition missing',t5.replace("status='submitted'","status=null")],
  ['approve transition missing',t5.replace("status='approved'","status=null")],
  ['reject transition missing',t5.replace("status='rejected'","status=null")],
  ['reopen transition missing',t5.replace("status='draft'","status=null")],
  ['approve allowed from draft',t5.replace("state.status==='submitted'&&command==='approve'","['submitted','draft'].includes(state.status)&&command==='approve'")],
  ['approved not terminal',t5.replace("state.status==='rejected'&&command==='reopen'","['rejected','approved'].includes(state.status)&&command==='reopen'")],
  ['revision not incremented',t5.replace('state.revision+1','state.revision')],
  ['revision increments twice',t5.replace('state.revision+1','state.revision+2')],
  ['invalid command returns original',t5.replace('if(status===null)return null','if(status===null)return state')],
  ['mutates input',t5.replace('return {id:state.id,status,revision:state.revision+1};','state.status=status;state.revision++;return state;')],
  ['id changed',t5.replace('id:state.id','id:"new"')]
 ],hidden:[
  ['zero revision mishandled',t5.replace('state.revision+1','(state.revision||1)+1')],
  ['unknown command treated as submit',t5.replace("command==='submit'","(command==='submit'||command==='unknown')")],
  ['returned object aliases input',t5.replace('return {id:state.id,status,revision:state.revision+1};','return Object.assign(state,{status,revision:state.revision+1});')],
  ['reject becomes approved',t5.replace("status='rejected'","status='approved'")]
 ]},
 T6:{base:t6,visible:[
  ['parallel rather than sequential',`export async function collectResults(ids,fetchOne){return Promise.all(ids.map(async id=>({id,value:await fetchOne(id)})));}`],
  ['duplicate identifiers skipped',t6.replace('for(const id of ids)','for(const id of new Set(ids))')],
  ['wrong fetch argument',t6.replace('fetchOne(id)','fetchOne(String(id)+"x")')],
  ['extra fetch argument',t6.replace('fetchOne(id)','fetchOne(id,"extra")')],
  ['value coerced',t6.replace('results.push({id,value})','results.push({id,value:value||"default"})')],
  ['results reversed',t6.replace('return results','return results.reverse()')],
  ['rejection swallowed',t6.replace('await fetchOne(id)','await Promise.resolve(fetchOne(id)).catch(()=>undefined)')],
  ['rejection cloned',t6.replace('await fetchOne(id)','await Promise.resolve(fetchOne(id)).catch(e=>{throw new Error(e.message)})')],
  ['continues after rejection',`export async function collectResults(ids,fetchOne){const results=[];let err;for(const id of ids){try{results.push({id,value:await fetchOne(id)});}catch(e){err=e;}}if(err)throw err;return results;}`],
  ['premature settlement',t6.replace('await fetchOne(id)','await Promise.race([fetchOne(id),Promise.resolve().then(()=>undefined).then(()=>undefined)])')]
 ],hidden:[
  ['empty input calls dependency',t6.replace('const results=[];','const results=[];if(ids.length===0)await fetchOne(undefined);')],
  ['input array modified',t6.replace('for(const id of ids)','for(const id of ids.splice(0))')],
  ['numeric ID coerced',t6.replace('fetchOne(id)','fetchOne(String(id))')],
  ['object value cloned',t6.replace('results.push({id,value})','results.push({id,value:value&&typeof value==="object"?{...value}:value})')]
 ]}
};
export function getHoldoutCases(id,{hidden=false}={}){
 if(!Object.hasOwn(data,id))throw new Error('Unknown holdout benchmark ID');
 const {base,visible,hidden:privateCases}=data[id];
 return [['correct',base],...(hidden?privateCases:visible)].map(([name,source])=>({name,source}));
}