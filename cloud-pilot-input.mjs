import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createVerifierClient} from './verifier-client.mjs';
export const dir=new URL('./benchmarks/cloud-pilot-01/',import.meta.url);
export const repeatDir=new URL('./benchmarks/cloud-pilot-02/',import.meta.url);
export const expectedHash='8496fdb6dde805c8f78fd02f3c209065ced3c593e5f4045223b3bfee7cc92a2e';
export const modes=['A','B','C'];
const original='D:/Stratum/apps/desktop/src/graphViewState.ts';
export const sourceHash=source=>createHash('sha256').update(source).digest('hex');
export async function snapshot(pilotDir=dir){const source=await readFile(new URL('source.mts',pilotDir),'utf8');if(sourceHash(source)!==expectedHash||sourceHash(await readFile(original,'utf8'))!==expectedHash)throw Error('Source snapshot changed; no experiment result');return source;}
export async function candidate(mode,pilotDir=dir){if(!modes.includes(mode))throw Error('Expected mode A, B or C');const text=await readFile(new URL(mode+'.mts',pilotDir),'utf8');if(!text.trim()||text.includes('\0')||Buffer.byteLength(text)>48000)throw Error('Invalid candidate file');return text;}
export async function runner(){const client=createVerifierClient({token:process.env.LOCAL_AGENT_VERIFIER_TOKEN});const image=await client.resolveImage('typescript');return {image,execute:(source,candidate)=>client.execute({runner:'typescript',source,candidate,image,timeoutMs:45000})};}
