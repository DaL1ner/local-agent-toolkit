import {createHash} from 'node:crypto';

const MAX_MODEL_BYTES=32768, MAX_EXCERPT_BYTES=16384, MAX_PACKET_BYTES=32768;
const MAX_CLAIMS=48, MAX_REFS=8, MAX_UNIQUE=96, MAX_TEXT=1500;
const scope='Ranges resolved against the supplied snapshot; claim meaning remains unverified.';

export function sourceLines(content){
  if(content==='')return [];
  const lines=content.split(/\r\n|\n|\r/);
  if(lines.at(-1)==='')lines.pop();
  return lines;
}
const exactFields=(value,fields)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));
const nonemptyText=value=>typeof value==='string'&&value.trim().length>0&&value.length<=MAX_TEXT&&!value.includes('\0');

/** Treat model references as data. Never resolve a path or read a file here. */
export function hydrateRangeEvidence(raw,documents){
  let checked=0,excerptBytes=0;
  const invalid=message=>({output:'',evidence:{mode:'ranges',status:'invalid',checked,errors:[message],scope}});
  if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_MODEL_BYTES)return invalid('Range report exceeds byte budget or is not text');
  let data;
  try{data=JSON.parse(raw.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/,'$1'));}catch{return invalid('Expected JSON range evidence object');}
  if(!exactFields(data,['claims','unknowns'])||!Array.isArray(data.claims)||data.claims.length>MAX_CLAIMS||!Array.isArray(data.unknowns)||data.unknowns.length>MAX_CLAIMS||!data.unknowns.every(nonemptyText)||(!data.claims.length&&!data.unknowns.length))return invalid('Invalid range evidence object');
  const docs=new Map(documents.map(d=>[d.path,{lines:sourceLines(d.content),content:d.content}]));
  const excerpts=[],sources=[],seenSources=new Set(),byRange=new Map(),claims=[];
  for(const [i,c] of data.claims.entries()){
    if(!exactFields(c,['claim','evidence'])||!nonemptyText(c.claim)||!Array.isArray(c.evidence)||!c.evidence.length||c.evidence.length>MAX_REFS)return invalid(`Claim ${i+1}: invalid claim or evidence count`);
    const ids=new Set();
    for(const [j,ref] of c.evidence.entries()){
      const label=`Claim ${i+1}, evidence ${j+1}`;
      if(!exactFields(ref,['path','startLine','endLine'])||typeof ref.path!=='string')return invalid(label+': expected path and range only');
      const doc=docs.get(ref.path);
      if(!doc||!Number.isSafeInteger(ref.startLine)||!Number.isSafeInteger(ref.endLine)||ref.startLine<1||ref.endLine<ref.startLine||ref.endLine>doc.lines.length||ref.endLine-ref.startLine>49)return invalid(label+': invalid path or line range');
      const key=JSON.stringify([ref.path,ref.startLine,ref.endLine]);
      let id=byRange.get(key);
      if(!id){
        const quote=doc.lines.slice(ref.startLine-1,ref.endLine).join('\n');
        excerptBytes+=Buffer.byteLength(quote);
        if(excerptBytes>MAX_EXCERPT_BYTES||excerpts.length>=MAX_UNIQUE)return invalid('Unique source excerpt budget exceeded');
        id=`E${excerpts.length+1}`;
        byRange.set(key,id);excerpts.push({id,path:ref.path,startLine:ref.startLine,endLine:ref.endLine,quote});
        if(!seenSources.has(ref.path)){seenSources.add(ref.path);sources.push({path:ref.path,snapshotTextSha256:createHash('sha256').update(doc.content).digest('hex')});}
      }
      ids.add(id);checked++;
    }
    claims.push({claim:c.claim,evidence:[...ids]});
  }
  const output=JSON.stringify({claims,unknowns:data.unknowns,excerpts,sources});
  if(Buffer.byteLength(output)>MAX_PACKET_BYTES)return invalid('Hydrated evidence packet exceeds byte budget');
  return {output,evidence:{mode:'ranges',status:'valid',checked,uniqueRanges:excerpts.length,excerptBytes,packetBytes:Buffer.byteLength(output),errors:[],scope}};
}
