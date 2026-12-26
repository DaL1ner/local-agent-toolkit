import path from 'node:path';
import {createHash} from 'node:crypto';
import {safeSegments,readContext} from './agent.mjs';
import {RUNNERS} from './project-verifier.mjs';
import {createVerifierClient} from './verifier-client.mjs';
import {exactKeys,validJob} from './verifier-wire.mjs';
export async function checkTestCandidate(args,{agent,sourceReader=readContext,clientFactory=createVerifierClient}={}){
 if(agent?.config?.verifiedTestsEnabled!==true||agent.config.verificationBackend!=='service')throw Error('Candidate check requires explicitly enabled verifier service backend');
 if(!exactKeys(args,['runner','sourceFile','sourceSha256','candidate'])||!Object.hasOwn(RUNNERS,args.runner)||typeof args.sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(args.sourceSha256))throw Error('Invalid candidate check arguments');
 const parts=safeSegments(args.sourceFile);if(!RUNNERS[args.runner].extensions.includes(path.extname(parts.at(-1)).toLowerCase()))throw Error('Source extension incompatible with runner');
 const [doc]=await sourceReader(agent.config.root,[args.sourceFile],32768);
 if(typeof doc?.content!=='string'||createHash('sha256').update(doc.content).digest('hex')!==args.sourceSha256)throw Error('Source snapshot hash mismatch');
 const job={runner:args.runner,source:doc.content,candidate:args.candidate,image:'sha256:'+'0'.repeat(64),timeoutMs:45000};if(!validJob(job))throw Error('Invalid bounded candidate');
 const client=clientFactory({token:agent.config.verifierToken});job.image=await client.resolveImage(job.runner);const result=await client.execute(job);
 return {...result,sourceSha256:args.sourceSha256,image:job.image,verificationBackend:'service',semanticReviewRequired:true};
}
