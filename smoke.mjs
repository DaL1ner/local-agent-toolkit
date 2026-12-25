import { LocalAgent, loadConfig } from './agent.mjs';

try {
  const config=loadConfig();
  const agent=new LocalAgent(config);
  const models=await agent.listModels();
  console.log(JSON.stringify({availableModels:models,configuredModel:config.model},null,2));
  if(!models.includes(config.model)) throw new Error('Configured model ID is absent from /models. Set LOCAL_AGENT_MODEL to an exact listed ID.');
  const result=await agent.run({role:'explorer',task:'Connectivity check only. Return exactly LOCAL_AGENT_OK, no explanation.',maxOutputTokens:128});
  const passed=result.status==='ok'&&result.output.trim()==='LOCAL_AGENT_OK';
  console.log(JSON.stringify({passed,status:result.status,modelRequested:result.modelRequested,modelReported:result.modelReported,
    usage:result.usage,elapsedMs:result.elapsedMs,output:result.output},null,2));
  if(!passed) process.exitCode=1;
} catch(e) {
  console.error('Smoke test:',e instanceof Error?e.message:'Unknown error');
  process.exitCode=1;
}
