// Public baseline-only check for the pilot agents. Does not read the holdout or other candidates.
import {snapshot,candidate,runner,sourceHash,expectedHash,modes} from './cloud-pilot-input.mjs';
try{
 const args=process.argv.slice(2);if(args.length!==1||!modes.includes(args[0]))throw Error('Usage: node cloud-pilot-check.mjs A|B|C');
 const mode=args[0],source=await snapshot(),code=await candidate(mode),{image,execute}=await runner();
 const started=Date.now(),verdict=await execute(source,code);console.log(JSON.stringify({mode,image,sourceSha256:expectedHash,candidateSha256:sourceHash(code),elapsedMs:Date.now()-started,...verdict},null,2));if(verdict.kind!=='pass'||!(verdict.testCount>0))process.exitCode=1;
}catch(e){console.error('Pilot check stopped: '+String(e.message).slice(0,512));process.exitCode=1;}
