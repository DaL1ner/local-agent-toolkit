import { createReadStream } from 'node:fs';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const FIELDS=['input_tokens','cached_input_tokens','output_tokens','reasoning_output_tokens','total_tokens'];
function parseTime(value) {
  if(typeof value!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/i.test(value)||!Number.isFinite(Date.parse(value))) throw new Error('Invalid timestamp; specify ISO time with timezone');
  return Date.parse(value);
}
export async function measureUsage(lines,{from,to}={}) {
  const startTime=from===undefined?-Infinity:parseTime(from);
  const endTime=to===undefined?Infinity:parseTime(to);
  if(startTime>=endTime) throw new Error('Invalid interval');
  let baseline, end, previous, count=0;
  // Only attribute token deltas to unambiguous single wait requests. This is
  // descriptive telemetry, not an estimate of actual counterfactual savings.
  let pendingCalls=[];
  const waiting={calls:0,shortCalls:0,unknownDurationCalls:0,ambiguousUpdates:0,usage:Object.fromEntries(FIELDS.map(k=>[k,0]))};
  for await(const line of lines) {
    // Never return prompt, response, rate-limit data, or unrelated event contents.
    if(!/"type"\s*:\s*"(?:token_count|function_call|custom_tool_call)"/.test(line)) continue;
    let e;
    try {e=JSON.parse(line);} catch {throw new Error('Invalid token_count JSON record');}
    if(e.type==='response_item'&&['function_call','custom_tool_call'].includes(e.payload?.type)){
      const p=e.payload;
      let duration;
      const isWait=p.type==='function_call'&&p.name==='wait';
      if(isWait){try{const args=JSON.parse(p.arguments);duration=args.yield_time_ms??10000;}catch{/* No duration attribution for malformed calls. */}}
      pendingCalls.push({isWait,duration});
      continue;
    }
    if(e.type!=='event_msg'||e.payload?.type!=='token_count') continue;
    const usage=e.payload.info?.total_token_usage;
    if(!usage) continue;
    const time=parseTime(e.timestamp);
    if(time>endTime) continue;
    if(!FIELDS.every(k=>Number.isSafeInteger(usage[k])&&usage[k]>=0)||usage.cached_input_tokens>usage.input_tokens) throw new Error('Invalid cumulative token usage');
    const current={timestamp:e.timestamp,time,usage:Object.fromEntries(FIELDS.map(k=>[k,usage[k]]))};
    if(previous&&(time<previous.time||FIELDS.some(k=>current.usage[k]<previous.usage[k]))) throw new Error('Counters reset or events out of order; use a separate session');
    if(time>startTime){
      const polls=pendingCalls.filter(c=>c.isWait);
      waiting.calls+=polls.length;
      for(const {duration} of polls){if(!Number.isFinite(duration)||duration<0)waiting.unknownDurationCalls++;else if(duration<30000)waiting.shortCalls++;}
      if(polls.length===1&&pendingCalls.length===1){for(const k of FIELDS)waiting.usage[k]+=current.usage[k]-(previous?.usage[k]??0);}
      else if(polls.length)waiting.ambiguousUpdates++;
    }
    pendingCalls=[];
    previous=current;
    if(time<=startTime) baseline=current;
    else {end=current;count++;}
  }
  if(from!==undefined&&!baseline) throw new Error('Missing baseline token_count at or before --from');
  if(!end) throw new Error('No token_count updates in measurement interval');
  const usage=Object.fromEntries(FIELDS.map(k=>[k,end.usage[k]-(baseline?.usage[k]??0)]));
  if(usage.cached_input_tokens>usage.input_tokens) throw new Error('Invalid cached input delta');
  usage.uncached_input_tokens=usage.input_tokens-usage.cached_input_tokens;
  waiting.usage.uncached_input_tokens=waiting.usage.input_tokens-waiting.usage.cached_input_tokens;
  return {baseline:baseline?.timestamp??null,end:end.timestamp,count,usage,waiting,scope:baseline?'Difference of cumulative counters':'Full recorded cumulative usage; use a fresh isolated session',note:'Counters are client telemetry, not subscription allowance. Reasoning is reported separately; do not add it again to total_tokens. Waiting usage is attributed only to isolated wait-call updates, not measured savings.'};
}

async function main(args) {
  const [file,...options]=args;
  if(!file||options.length%2) throw new Error('Usage: node cloud-usage.mjs <rollout.jsonl> [--from ISO] [--to ISO]');
  const range={};
  for(let i=0;i<options.length;i+=2){
    const key=options[i].slice(2);
    if(!['--from','--to'].includes(options[i])||Object.hasOwn(range,key)) throw new Error('Invalid arguments');
    range[key]=options[i+1];
  }
  if(!file.toLowerCase().endsWith('.jsonl')) throw new Error('Expected rollout JSONL file');
  const stream=createReadStream(file,{encoding:'utf8'});
  const lines=readline.createInterface({input:stream,crlfDelay:Infinity});
  try {console.log(JSON.stringify(await measureUsage(lines,range),null,2));}
  finally {lines.close();stream.destroy();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv.slice(2)).catch(e=>{console.error(e.code?'Cannot read selected rollout file':e.message);process.exitCode=1;});
}
