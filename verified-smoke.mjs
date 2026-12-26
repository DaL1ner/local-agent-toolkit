// Real MCP stdio smoke: explicit project root, no changes to project files.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='--root'||!path.isAbsolute(args[1]))throw Error('Usage: node verified-smoke.mjs --root <absolute Stratum path>');
if(process.env.LOCAL_AGENT_ENABLE_VERIFIED_TESTS!=='1')throw Error('Set LOCAL_AGENT_ENABLE_VERIFIED_TESTS=1 explicitly before smoke');
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'--root',args[1]],{cwd:import.meta.dirname,env:process.env,stdio:['pipe','pipe','inherit'],windowsHide:true});
const lines=createInterface({input:child.stdout,crlfDelay:Infinity}),iterator=lines[Symbol.asyncIterator]();
const timer=setTimeout(()=>child.kill(),315000);let id=0;
function send(msg){child.stdin.write(JSON.stringify(msg)+'\n');}
async function call(method,params={}){const requestId=++id;send({jsonrpc:'2.0',id:requestId,method,params});const next=await iterator.next();if(next.done)throw Error('MCP process ended before reply');const msg=JSON.parse(next.value);if(msg.id!==requestId||msg.error)throw Error('Unexpected MCP reply: '+JSON.stringify(msg.error??{id:msg.id}));return msg.result;}
try{
 await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'verified-smoke',version:'1'}});send({jsonrpc:'2.0',method:'notifications/initialized'});
 const available=await call('tools/list');if(!available.tools.some(t=>t.name==='run_verified_test_task'))throw Error('Verified tool missing');
 const task={runner:'typescript',sourceFile:'apps/desktop/src/documentPaths.ts',contract:'isMermaidPath returns true for paths with a final .mmd or .mermaid extension, case-insensitive; isMarkdownPath returns true for final .md or .markdown extension, case-insensitive. Check both positive cases with mixed case, directory names, empty string, no extension, unrelated extension, and misleading suffix such as note.md.bak; the two functions must distinguish Markdown from Mermaid. Use real exported functions and exact expected booleans. Return only tests; do not modify the source.',maxRepairs:2};
 const response=await call('tools/call',{name:'run_verified_test_task',arguments:task});const result=JSON.parse(response.content[0].text);
 const out=new URL('./benchmarks/verified-smoke/',import.meta.url);await mkdir(out,{recursive:true});const file=new URL('run-'+randomUUID()+'.json',out);
 await writeFile(file,JSON.stringify({task,result},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({resultFile:fileURLToPath(file),...result},null,2));
 if(result.status!=='passed_checks')process.exitCode=1;
}finally{clearTimeout(timer);child.stdin.end();lines.close();child.kill();}
