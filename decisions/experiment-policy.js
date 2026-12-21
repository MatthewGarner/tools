import {analyseFutures} from './two-futures.js';
import {difference} from './experiment-signals.js';

// A = second outcome, B = first outcome. Only the optimisation uses
// signed benefits. Displayed times and costs remain positive, and net
// always measures the improvement over acting immediately.
export function binaryReport(choice,{accuracy,secondAccuracy},fee=0,delay=0){
 const {min,p}=choice,direction=min?-1:1;
 const options=choice.options.map(({name,x,y})=>({label:name,a:direction*y,b:direction*x}));
 const model=analyseFutures({options,probability:p,test:{sensitivity:accuracy,specificity:secondAccuracy,fee,delay}});
 function policy({winners,best,posterior=p}){
  // A ratio such as one day in three arrives as a rounded decimal.
  // Keep a tie when the two opposing weighted differences cancel to
  // working precision. Never scale this check by a shared setup charge.
  const lead=options.find(o=>o.label===winners[0]);
  if(lead)winners=options.filter(o=>{
   if(winners.includes(o.label))return true;
   const a=posterior*(lead.b-o.b),b=(1-posterior)*(o.a-lead.a);
   return Math.abs(a-b)<=1e-8&&difference(a,b)===0;
  }).map(o=>o.label);
  return {winners,best:best===null?null:direction*best,action:winners.length===1?winners[0]:null};
 }
 const now=policy(model);
 const signals=model.test.signals.toReversed().map(signal=>{
  const {chance,posterior}=signal;
  const next=policy(signal);
  const winner=options.find(o=>o.label===next.winners[0]);
  const regret=key=>Math.max(...options.map(o=>o[key]-winner[key]));
  return {...next,chance,posterior,switches:now.action&&next.action?now.action!==next.action:null,
   remaining:chance?posterior*regret('b')+(1-posterior)*regret('a'):null};
 });
 let {gross:evsi,afterFee,net,breakEvenFee}=model.test;
 if(evsi&&now.winners.some(name=>signals.every(s=>!s.chance||s.winners.includes(name)))){
  // A single action is already optimal under every possible report.
  evsi=0;net=-fee-delay;afterFee=model.best+net;breakEvenFee=delay?null:0;
 }
 const cutoffs=model.switches.map(s=>s.chance);
 return {now,signals,evpi:model.evpi,evsi,afterFee:direction*afterFee,net,total:fee+delay,breakEvenFee,
  cutoffs,cutoff:cutoffs.length===1?cutoffs[0]:null};
}

// A forced response changes the proposed plan, never the best available
// action or the value of information. Compare alternatives by differences
// to retain small losses even with a large cost common to all actions.
export function applyResponses(choice,quote,responses){
 const {options,min}=choice,dir=min?-1:1;
 if(responses!==undefined&&(!Array.isArray(responses)||responses.length!==2||
   Array.from(responses).some(name=>name!==null&&!options.some(o=>o.name===name))))
  throw Error('Choose one valid response or automatic selection for each report.');
 let loss=0;
 const signals=quote.signals.map((s,i)=>{
  if(!s.chance)return s;
  const winners=s.winners??options.filter(o=>o.name===choice.option?s.gap>=0:s.gap<=0&&o.x===choice.fallback).map(o=>o.name);
  const best=options.find(o=>o.name===winners[0]);
  const choices=options.map(o=>{
   const gap=difference(s.posterior*(best.x-o.x),(1-s.posterior)*(o.y-best.y));
   const regret=winners.includes(o.name)?0:Math.max(0,dir*gap);
   // Don't recover a certain payoff by subtracting a rounded
   // posterior loss from the winning value. In particular, 0 stays 0.
   return {name:o.name,value:o.x===o.y?o.x:difference(s.best,dir*regret),regret};
  });
  const selected=responses?.[i];
  if(selected==null)return {...s,choices};
  const chosen=choices.find(o=>o.name===selected);
  loss+=s.chance*chosen.regret;
  return {...s,choices,selected,value:chosen.value};
 });
 return {signals,loss};
}
