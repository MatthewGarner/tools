// Every run is a deterministic counterfactual. No probabilities are assigned to
// settings. In particular a fraction of winning corners is never a win rate.
const steps=16,refinements=12;
const different=(a,b)=>a.winners.length!==b.winners.length||a.winners.some((w,i)=>w!==b.winners[i]);
const regret=(best,value)=>{
 const delta=Math.abs(best-value);
 if(!Number.isFinite(delta))throw Error('Rescale the option values.');
 return delta;
};

// A changing metric can be a ratio or a product of several changing terms.
// Keep two actual observations around a change, never interpolate a root.
// Pause between trials so the same generator works in a note and in the CLI.
function* inspect({label,input,cases},option,trial){
 const [lo,hi]=cases.map(c=>c.value);
 const values=new Set([lo,hi]);
 if(input.value>lo&&input.value<hi)values.add(input.value);
 for(let i=1;i<steps;i++)values.add(lo+(hi-lo)*(i/steps));
 const points=[...values].sort((a,b)=>a-b);
 const switches=[];
 let previous,worst,checked=0,budget=steps*refinements;
 function* test(value){
  yield;
  const {now}=trial([[input,value]]);
  const selected=now.options.find(o=>o.label===option);
  const gap=regret(now.value,selected.value);
  const at={value,choice:now.choice,winners:now.winners};
  if(!worst||gap>worst.regret)worst={...at,regret:gap};
  checked++;
  return at;
 }
 // Another action or a tie can win between the endpoints. Keep every
 // change we observe. Bound work even on numerically noisy models.
 function* narrow(lower,upper,depth){
  if(!different(lower,upper))return;
  const mid=lower.value+(upper.value-lower.value)/2;
  if(!depth||!budget||mid===lower.value||mid===upper.value){
   switches.push({lower,upper});return;
  }
  budget--;
  const between=yield* test(mid);
  yield* narrow(lower,between,depth-1);
  yield* narrow(between,upper,depth-1);
 }
 for(const value of points){
  const here=yield* test(value);
  if(previous)yield* narrow(previous,here,refinements);
  previous=here;
 }
 return {label,checked,switches,worst};
}

function* combinations(rows,options,trial){
 const total=2**rows.length;
 const outcomes=options.map(option=>({option,worst:null}));
 let invalid=0,firstIssue;
 for(let mask=0;mask<total;mask++){
  const inputs=rows.map((row,i)=>row.cases[(mask>>i)&1].value);
  yield;
  let now;
  try{({now}=trial(rows.map(({input},i)=>[input,inputs[i]])))}
  catch(e){
   invalid++;
   firstIssue??={inputs,error:e.message};
   continue;
  }
  now.options.forEach(({value},i)=>{
   const gap=regret(now.value,value);
   const result=outcomes[i];
   if(!result.worst||gap>result.worst.regret)
    result.worst={inputs,regret:gap,choice:now.choice,value,best:now.value};
  });
 }
 // Never rank an option on an incomplete set of corners.
 const data={labels:rows.map(r=>r.label),total,invalid};
 if(invalid)return {...data,firstIssue};
 const maximum=outcomes.map(o=>o.worst.regret);
 const least=Math.min(...maximum);
 const robust=outcomes.filter(o=>o.worst.regret===least).map(o=>o.option);
 return {...data,outcomes,robust};
}

export function* examine({rows,option},options,trial){
 const singles=[];
 for(const row of rows){
  try{singles.push(yield* inspect(row,option,trial))}
  catch(error){singles.push({label:row.label,issue:error.message})}
 }
 const result={steps,refinements,singles};
 if(!singles.some(s=>s.issue)){
  const largest=Math.max(...singles.map(s=>s.worst.regret));
  result.priority=singles.filter(s=>largest>0&&s.worst.regret===largest).map(s=>s.label);
 }
 if(rows.length>1)result.joint=yield* combinations(rows,options,trial);
 return result;
}
