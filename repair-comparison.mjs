export function comparisonPlan(repeats=3){
  if(!Number.isInteger(repeats)||repeats<1||repeats>3)throw new Error('Invalid repeats (1..3)');
  const plan=[];
  for(let repetition=1;repetition<=repeats;repetition++){
    const order=repetition%2===1?[['T2','deep'],['T2','standard'],['T3','standard'],['T3','deep']]:[['T3','deep'],['T3','standard'],['T2','standard'],['T2','deep']];
    for(const [id,profile] of order)plan.push({id,profile,maxRepairs:profile==='deep'?0:2,repetition});
  }
  return plan;
}
const mean=(rows,get)=>{
  const values=rows.map(get);
  return values.length&&values.every(v=>Number.isFinite(v)&&v>=0)?values.reduce((a,b)=>a+b,0)/values.length:null;
};
export function summarizeComparison(rows){
  const result={};
  for(const profile of ['deep','standard']){
    const group=rows.filter(r=>r.profile===profile);
    const evaluable=group.filter(r=>Number.isInteger(r.mutants)&&r.mutants>0);
    result[profile]={
      runs:group.length,evaluable:evaluable.length,valid:evaluable.filter(r=>r.baselinePass).length,
      complete:group.filter(r=>r.status==='complete').length,
      infrastructureErrors:group.filter(r=>['verification-error','generation-error'].includes(r.reason)).length,
      unverified:group.length-evaluable.length,
      detected:evaluable.reduce((sum,r)=>sum+(r.baselinePass?r.detected:0),0),
      mutants:evaluable.reduce((sum,r)=>sum+r.mutants,0),
      attempts:group.reduce((sum,r)=>sum+r.attemptCount,0),
      meanElapsedMs:mean(group,r=>r.elapsedMs),
      meanPromptTokens:mean(group,r=>r.usage?.prompt_tokens),
      meanCompletionTokens:mean(group,r=>r.usage?.completion_tokens),
      meanTotalTokens:mean(group,r=>r.usage?.total_tokens)
    };
  }
  return result;
}
export function holdoutPlan(repeats=1){
  if(!Number.isInteger(repeats)||repeats<1||repeats>3)throw new Error('Invalid repeats (1..3)');
  const ids=['T4','T5','T6'],strategies=['deep','standard','repair'],plan=[];
  for(let repetition=1;repetition<=repeats;repetition++){
    for(let i=0;i<ids.length;i++){
      const id=ids[(i+repetition-1)%ids.length];
      for(let j=0;j<strategies.length;j++){
        const strategy=strategies[(j+i+2*(repetition-1))%strategies.length];
        plan.push({id,strategy,profile:strategy==='deep'?'deep':'standard',
          maxRepairs:strategy==='repair'?2:0,retryRegression:strategy==='repair',repetition});
      }
    }
  }
  return plan;
}

export function summarizeHoldout(rows){
  const out={};
  for(const strategy of ['deep','standard','repair']){
    const group=rows.filter(r=>r.strategy===strategy);
    const hidden=group.filter(r=>Number.isInteger(r.hidden?.mutants)&&r.hidden.mutants>0);
    const grouped=summarizeComparison(group.map(r=>({...r,profile:'standard'}))).standard;
    out[strategy]={...grouped,hiddenEvaluable:hidden.length,
      hiddenValid:hidden.filter(r=>r.hidden.baselinePass).length,
      hiddenDetected:hidden.reduce((sum,r)=>sum+(r.hidden.baselinePass?r.hidden.detected:0),0),
      hiddenMutants:hidden.reduce((sum,r)=>sum+r.hidden.mutants,0),
      hiddenComplete:hidden.filter(r=>r.hidden.baselinePass&&r.hidden.detected===r.hidden.mutants).length,
      meanHiddenElapsedMs:mean(group,r=>r.hiddenElapsedMs),
      meanTotalElapsedMs:mean(group,r=>r.totalElapsedMs)};
  }
  return out;
}