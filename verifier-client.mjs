import {request as httpRequest} from 'node:http';
import {HOST,PORT,MAX_REPLY,validToken,validRunner,validImage,validJob,validVerdict,exactKeys} from './verifier-wire.mjs';
// Direct HTTP to the numeric loopback address: no proxy agent, URL input or redirect following.
function requestJson(port,token,path,body,timeout){
 return new Promise((resolve,reject)=>{
  const payload=body===undefined?null:Buffer.from(JSON.stringify(body));
  const request=httpRequest({host:HOST,port,path,method:payload===null?'GET':'POST',agent:false,signal:AbortSignal.timeout(timeout),headers:{Authorization:'Bearer '+token,...(payload===null?{}:{'Content-Type':'application/json','Content-Length':payload.length})}},response=>{
   let size=0;const chunks=[];
   response.on('error',reject);response.on('data',chunk=>{size+=chunk.length;if(size>MAX_REPLY){response.destroy(Error('Verifier response exceeds limit'));return;}chunks.push(chunk);});
   response.on('end',()=>{
    try{const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));resolve({status:response.statusCode,result});}
    catch{reject(Error('Verifier response is not valid JSON'));}
   });
  });
  request.on('error',reject);request.end(payload??undefined);
 });
}
export function createVerifierClient({token,port=PORT}={}){
 if(!validToken(token))throw Error('Verifier token must be 64 lowercase hexadecimal characters');
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid verifier port');
 async function request(path,body,timeout){
  const {status,result}=await requestJson(port,token,path,body,timeout);
  if(status!==200){const allowed=['verification-infrastructure-error','image-not-pinned','verifier-busy','unauthorized','authentication-rate-limited','forbidden-origin','invalid-verification-request','invalid-runner-request','request-too-large','unsupported-content-type','invalid-json','unknown-endpoint'];throw Error('Verifier HTTP '+status+': '+(allowed.includes(result?.error)?result.error:'unexpected-error'));}
  return result;
 }
 return {
  async health(){const r=await request('/v1/health',undefined,5000);if(!exactKeys(r,['status','protocol'])||r.status!=='ok'||r.protocol!==1)throw Error('Unexpected verifier protocol');return r;},
  async resolveImage(runner,timeoutMs=50000){if(!validRunner(runner)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>50000)throw Error('Invalid image resolution request');const r=await request('/v1/resolve',{runner},timeoutMs);if(!exactKeys(r,['image'])||!validImage(r.image))throw Error('Invalid resolved image');return r.image;},
  async execute(job){if(!validJob(job))throw Error('Invalid verification request');const r=await request('/v1/verify',job,job.timeoutMs+12000);if(!validVerdict(r))throw Error('Invalid verification result');return r;}
 };
}
