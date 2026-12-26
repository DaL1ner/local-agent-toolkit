import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createVerifierService} from './verifier-service.mjs';
import {createVerifierClient} from './verifier-client.mjs';
const token='a'.repeat(64),image='sha256:'+'b'.repeat(64),other='sha256:'+'c'.repeat(64);
const spec={runner:'javascript',source:'export const value = 3;',candidate:'import "./subject.mjs";',image,timeoutMs:1000};
async function fixture(t,overrides={}){
 const calls=[],resolves=[];
 const server=createVerifierService({token,imageResolver:r=>{resolves.push(r);return image},execute:req=>{calls.push(req);return {kind:'pass',testCount:1,diagnostic:'done'}},...overrides});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const port=server.address().port,base=`http://127.0.0.1:${port}`;
 const request=(url,body,headers={},method='POST')=>fetch(base+url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {calls,resolves,port,request};
}
test('authenticated client pins the allowed image then passes exactly the fixed runner inputs',async t=>{
 const f=await fixture(t);const client=createVerifierClient({token,port:f.port});
 assert.equal((await client.health()).status,'ok');
 assert.equal(await client.resolveImage('javascript'),image);
 assert.deepEqual(await client.execute(spec),{kind:'pass',testCount:1,diagnostic:'done'});
 assert.deepEqual(f.calls,[spec]);assert.deepEqual(f.resolves,['javascript']);
});
test('rejects unauthorized, cross-origin and invalid requests without calling Docker or resolving images',async t=>{
 const f=await fixture(t);
 const attempts=[['/v1/resolve',{runner:'javascript'},{Authorization:'Bearer wrong'},401],['/v1/resolve',{runner:'javascript'},{Origin:'http://evil.example'},403],['/v1/resolve',{runner:'shell'},{},400],['/v1/resolve',{runner:'javascript',image:other},{},400],['/v1/verify',{...spec,command:'echo hello'},{},400],['/v1/verify',{...spec,source:'x'.repeat(32769)},{},400],['/v1/verify',{...spec,candidate:'x'.repeat(48001)},{},400],['/v1/verify',{...spec,timeoutMs:45001},{},400],['/v1/verify',{...spec,source:'\0'},{},400],['/unknown',{}, {},404]];
 for(const [path,body,headers,status] of attempts)assert.equal((await f.request(path,body,headers)).status,status,path);
 assert.deepEqual(f.calls,[]);assert.deepEqual(f.resolves,[]);
});
test('requires a prior pin and never accepts a different image from callers',async t=>{
 const f=await fixture(t);
 assert.equal((await f.request('/v1/verify',spec)).status,409);
 assert.equal((await f.request('/v1/resolve',{runner:'javascript'})).status,200);
 assert.equal((await f.request('/v1/verify',{...spec,image:other})).status,409);
 assert.deepEqual(f.calls,[]);
});
test('backend exceptions do not leak paths or secrets and the client never retries',async t=>{
 let count=0;const f=await fixture(t,{execute:()=>{count++;throw Error('private data HERE')}});
 const client=createVerifierClient({token,port:f.port});await client.resolveImage('javascript');
 await assert.rejects(client.execute(spec),/verification-infrastructure-error/);assert.equal(count,1);
 const r=await f.request('/v1/verify',spec);assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private data HERE/);assert.equal(count,1); // infrastructure failure latches until explicit restart
});
test('refuses missing or weak authentication tokens before listening',()=>{
 for(const value of [undefined,'','short','g'.repeat(64)]){assert.throws(()=>createVerifierService({token:value}),/token/i);assert.throws(()=>createVerifierClient({token:value}),/token/i);}
});

test('oversize requests and unsupported encoding are rejected before Docker',async t=>{
 const f=await fixture(t);
 try{assert.equal((await f.request('/v1/verify',{...spec,source:'x'.repeat(530000)})).status,413);}catch(e){if(e?.cause?.code!=='ECONNRESET')throw e;} // early rejection may close an uploading connection
 assert.equal((await f.request('/v1/resolve',{runner:'javascript'},{'Content-Encoding':'gzip'})).status,415);
 assert.deepEqual(f.calls,[]);assert.deepEqual(f.resolves,[]);
});
test('only one verification may be active; no queued backend call is started',async t=>{
 let release,start;const started=new Promise(resolve=>{start=resolve});const pending=new Promise(resolve=>{release=resolve});let calls=0;
 const f=await fixture(t,{execute:async()=>{calls++;start();await pending;return {kind:'pass',testCount:1,diagnostic:'done'}}});
 const client=createVerifierClient({token,port:f.port});await client.resolveImage('javascript');const first=client.execute(spec);
 await started;try{await assert.rejects(client.execute(spec),/verifier-busy/);assert.equal(calls,1);}finally{release();await first;}
});


test('unauthorized repeated requests are rate limited, valid auth remains usable',async t=>{
 const f=await fixture(t);for(let n=0;n<11;n++){const r=await f.request('/v1/resolve',{runner:'javascript'},{Authorization:'Bearer wrong'});assert.equal(r.status,n<10?401:429);}
 assert.equal((await f.request('/v1/resolve',{runner:'javascript'})).status,200);assert.deepEqual(f.calls,[]);assert.deepEqual(f.resolves,['javascript']);
});
