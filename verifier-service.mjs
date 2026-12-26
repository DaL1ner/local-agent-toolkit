import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolveProjectImage,runIsolatedSource} from './project-verifier.mjs';
import {HOST,PORT,MAX_BODY,validToken,validRunner,validImage,validJob,validVerdict,exactKeys} from './verifier-wire.mjs';

// No host paths, command strings, image tags, environment or mounts are accepted over the wire.
class RequestError extends Error{constructor(status,code){super(code);this.status=status;}}
function json(res,status,body){if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'Connection':'close'});res.end(JSON.stringify(body));}
async function readBody(req){
 if(req.headers['content-type']!=='application/json'||req.headers['content-encoding'])throw new RequestError(415,'unsupported-content-type');
 const size=req.headers['content-length'];if(size!==undefined&&(!/^\d+$/.test(size)||Number(size)>MAX_BODY))throw new RequestError(413,'request-too-large');
 const chunks=[];let total=0;
 for await(const chunk of req){total+=chunk.length;if(total>MAX_BODY)throw new RequestError(413,'request-too-large');chunks.push(chunk);}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{throw new RequestError(400,'invalid-json');}
}
export function createVerifierService({token,imageResolver=resolveProjectImage,execute=runIsolatedSource}={}){
 if(!validToken(token))throw Error('Verifier token must be 64 lowercase hexadecimal characters');
 const expected=Buffer.from('Bearer '+token),pins=new Map();let busy=false,faulted=false,failures=0,windowStart=Date.now();
 const server=createServer({maxHeaderSize:4096,headersTimeout:5000,requestTimeout:10000,connectionsCheckingInterval:1000,keepAliveTimeout:1000},async(req,res)=>{
  let locked=false;
  try{
   if(req.socket.remoteAddress!==HOST||req.headers.host!==`${HOST}:${server.address()?.port}`||Object.hasOwn(req.headers,'origin'))throw new RequestError(403,'forbidden-origin');
   const auth=Buffer.from(typeof req.headers.authorization==='string'?req.headers.authorization:'');
   if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){
    const now=Date.now();if(now-windowStart>=60000){failures=0;windowStart=now;}failures++;
    throw new RequestError(failures>10?429:401,failures>10?'authentication-rate-limited':'unauthorized');
   }
   if(faulted)throw new RequestError(503,'verification-infrastructure-error');
   if(req.method==='GET'&&req.url==='/v1/health'){json(res,200,{status:'ok',protocol:1});return;}
   if(req.method!=='POST'||!['/v1/resolve','/v1/verify'].includes(req.url))throw new RequestError(404,'unknown-endpoint');
   const body=await readBody(req);
   if(req.url==='/v1/resolve'&&(!exactKeys(body,['runner'])||!validRunner(body.runner)))throw new RequestError(400,'invalid-runner-request');
   if(req.url==='/v1/verify'&&!validJob(body))throw new RequestError(400,'invalid-verification-request');
   if(busy)throw new RequestError(429,'verifier-busy');busy=true;locked=true;
   if(req.url==='/v1/resolve'){
    if(!pins.has(body.runner)){const image=await imageResolver(body.runner);if(!validImage(image))throw Error('Invalid image from resolver');pins.set(body.runner,image);}
    json(res,200,{image:pins.get(body.runner)});return;
   }
   if(pins.get(body.runner)!==body.image)throw new RequestError(409,'image-not-pinned');
   const verdict=await execute(body);if(!validVerdict(verdict))throw Error('Invalid runner result');
   json(res,200,verdict);
  }catch(e){if(e instanceof RequestError)json(res,e.status,{error:e.message});else {if(locked)faulted=true;json(res,503,{error:'verification-infrastructure-error'});}}
  finally{if(locked)busy=false;}
 });
 server.maxConnections=8;
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==2)throw Error('No launcher arguments supported');
  const server=createVerifierService({token:process.env.LOCAL_AGENT_VERIFIER_TOKEN});
  server.on('error',()=>{process.stderr.write('Verifier failed to bind loopback port.\n');process.exitCode=1;});
  server.listen(PORT,HOST,()=>process.stdout.write('LOCAL_AGENT_VERIFIER_READY\n'));
 }catch{process.stderr.write('Verifier startup refused; configure a random 64-hex LOCAL_AGENT_VERIFIER_TOKEN.\n');process.exitCode=1;}
}

