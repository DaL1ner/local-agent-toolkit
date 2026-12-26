import {readFileSync,statSync,statfsSync} from 'node:fs';
import {networkInterfaces} from 'node:os';

// Compare observations with the established typed-verifier resource envelope.
// This does NOT establish containment of arbitrary code or job-to-job isolation.
const between=(v,max)=>Number.isFinite(v)&&v>0&&v<=max;
export function assessIsolation(o){
 const predicates={
  uid:Number.isInteger(o.uid)&&o.uid>0,noNewPrivs:o.noNewPrivs===true,seccomp:o.seccomp===true,noCapabilities:o.noCapabilities===true,
  rootReadOnly:o.rootReadOnly===true,unexpectedMounts:o.unexpectedMounts===0,nonLoopbackInterfaces:o.nonLoopbackInterfaces===0,dockerSocketPresent:o.dockerSocketPresent===false,
  memoryMaxBytes:between(o.memoryMaxBytes,768*1024*1024),swapMaxBytes:o.swapMaxBytes===0,pidsMax:between(o.pidsMax,64),cpuLimit:between(o.cpuLimit,1),
  scratchTmpfs:o.scratchTmpfs===true,scratchMaxBytes:between(o.scratchMaxBytes,128*1024*1024)
 };
 const missingOrFailed=Object.keys(predicates).filter(k=>!predicates[k]);
 return {status:missingOrFailed.length?'insufficient-or-unknown':'observed-controls-match',missingOrFailed,observations:o};
}
const read=p=>{try{return readFileSync(p,'utf8').trim();}catch{return null;}};
const limit=s=>{if(typeof s!=='string'||!/^\d+$/.test(s))return null;const n=Number(s);return Number.isSafeInteger(n)?n:null;};
const field=(s,k)=>s?.match(new RegExp('^'+k+':\\s*([^\\r\\n]+)','m'))?.[1]?.trim()??null;
const standardMounts=new Set(['/','/proc','/dev','/dev/pts','/dev/shm','/dev/mqueue','/sys','/sys/fs/cgroup','/etc/hostname','/etc/hosts','/etc/resolv.conf','/proc/acpi','/proc/asound','/proc/interrupts','/proc/kcore','/proc/keys','/proc/latency_stats','/proc/timer_list','/proc/scsi','/sys/firmware','/sys/devices/virtual/powercap']);
function parseMounts(s){
 if(!s)return null;
 const out=[];for(const line of s.split('\n')){
  const i=line.indexOf(' - ');if(i<0)return null;
  const lhs=line.slice(0,i).split(' '),rhs=line.slice(i+3).split(' ');
  if(lhs.length<6||rhs.length<3)return null;
  out.push({target:lhs[4],options:lhs[5].split(','),type:rhs[0]});
 }return out;
}
function socketPresent(){
 let unknown=false;
 for(const path of ['/var/run/docker.sock','/run/docker.sock'])try{statSync(path);return true;}catch(e){if(e.code!=='ENOENT'&&e.code!=='ENOTDIR')unknown=true;}
 return unknown?null:false;
}
function nonLoopback(){try{return Object.values(networkInterfaces()).filter(entries=>entries?.some(a=>!a.internal)).length;}catch{return null;}}
export function observeIsolation(){
 if(process.platform!=='linux')return {status:'unsupported-platform',missingOrFailed:[],observations:null};
 const status=read('/proc/self/status'), mounts=parseMounts(read('/proc/self/mountinfo'));
 const root=mounts?.filter(m=>m.target==='/'), scratch=mounts?.filter(m=>['/tmp','/scratch'].includes(m.target)&&m.type==='tmpfs'&&m.options.includes('rw'));
 const rootReadOnly=root?.length===1?root[0].options.includes('ro'):null;
 // Only count known scratch tmpfs as an expected extra mount. Never disclose host paths.
 const unexpectedMounts=mounts?mounts.filter(m=>!standardMounts.has(m.target)&&!scratch?.includes(m)).length:null;
 let scratchMaxBytes=null;
 if(scratch?.length===1)try{const st=statfsSync(scratch[0].target);const size=st.bsize*st.blocks;if(Number.isSafeInteger(size))scratchMaxBytes=size;}catch{}
 // A private cgroup v2 namespace exposes the process cgroup at '/'. Other layouts are unknown.
 const cgroup=read('/proc/self/cgroup')?.split('\n').includes('0::/');
 const cg=k=>cgroup?read('/sys/fs/cgroup/'+k):null;
 const cpu=cg('cpu.max')?.split(/\s+/)??[],quota=limit(cpu[0]),period=limit(cpu[1]);
 const caps=['CapEff','CapPrm','CapBnd','CapAmb'].map(k=>field(status,k));
 return assessIsolation({uid:typeof process.getuid==='function'?process.getuid():null,noNewPrivs:field(status,'NoNewPrivs')==='1',seccomp:field(status,'Seccomp')==='2',
 noCapabilities:caps.every(v=>v!==null&&/^0+$/.test(v)),rootReadOnly,unexpectedMounts,nonLoopbackInterfaces:nonLoopback(),dockerSocketPresent:socketPresent(),
 memoryMaxBytes:limit(cg('memory.max')),swapMaxBytes:limit(cg('memory.swap.max')),pidsMax:limit(cg('pids.max')),cpuLimit:quota!==null&&period>0?quota/period:null,
 scratchTmpfs:scratch?.length===1,scratchMaxBytes});
}
