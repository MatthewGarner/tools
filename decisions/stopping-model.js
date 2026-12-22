import {valueOfInformation} from '../tree/information.js';
import {binaryReport} from './experiment-policy.js';
import {assessReports,difference} from './experiment-signals.js';

// A new report may depend on the same underlying state. Only use its
// original rates if the first result says nothing more about those rates
// once that state is fixed. Never buy the same test twice.
function quote(choice,posterior,test){
 const {evsi,signals}=choice.outcomes?
  assessReports(choice,test,posterior):
  choice.shared||choice.min?binaryReport({...choice,p:posterior},test):
  valueOfInformation({...choice,p:posterior},{...test,cost:0});
 const net=difference(evsi,test.total);
 return {name:test.name,evsi,net,cost:test.cost,delay:test.delay,days:test.days,signals};
}

// Input is a fresh priceDesigns result. The first test's fee is sunk by
// the time we see a report. Charge only incremental costs at that point.
export function planFollowUp(model,{independentGivenOutcome}={}){
 if(independentGivenOutcome!==true)
  throw Error('Confirm that the report rates stay the same after the first test for each true outcome.');
 const {tests,choice,min}=model;
 if(tests.some(t=>t.responses))throw Error('Use automatic responses before comparing a second test.');
 if(tests.length<2)throw Error('Add at least two distinct tests to plan a follow-up.');
 const pairs=tests.reduce((sum,a)=>sum+a.signals.length*tests.reduce((n,b)=>n+(a===b?0:b.signals.length),0),0);
 if(pairs*(choice.outcomes?.length??2)>50000)
  throw Error('Use fewer reports or tests to compare two-stage plans.');
 const rows=tests.map(first=>{
  let extra=0,extraCost=0,extraDelay=0,extraDays=0,repeatChance=0,maxDays=first.days;
  const branches=first.signals.map(s=>{
   if(!s.chance)return null;
   const quotes=tests.filter(t=>t!==first).map(t=>quote(choice,s.posterior,t));
   const best=quotes.reduce((a,b)=>a.net>=b.net?a:b);
   // Stop at break-even. For equal gains prefer a shorter wait, then
   // the lower fee, then input order. Show all tied alternatives.
   const leaders=quotes.filter(t=>difference(t.net,best.net)===0);
   const next=best.net>0?leaders.sort((a,b)=>a.days-b.days||a.cost-b.cost)[0]:null;
   const alternatives=quotes.map(({signals,...q})=>q);
   if(next){
    extra+=s.chance*next.net;
    extraCost+=s.chance*next.cost;
    extraDelay+=s.chance*next.delay;
    extraDays+=s.chance*next.days;
    repeatChance+=s.chance;
    maxDays=Math.max(maxDays,first.days+next.days);
   }
   return {next,alternatives,leaders:leaders.map(t=>t.name),bestNet:best.net};
  });
  const net=difference(first.net,-extra);
  const afterFee=model.now.best+(min?-net:net);
  if(!Number.isFinite(afterFee))throw Error('Rescale the amounts in this decision.');
  return {name:first.name,net,afterFee,extra,branches,repeatChance,
   cost:first.cost+extraCost,delay:first.delay+extraDelay,days:first.days+extraDays,maxDays};
 });
 const best=rows.reduce((a,b)=>a.net>=b.net?a:b);
 const leaders=rows.filter(row=>difference(row.net,best.net)===0&&row.net>=0).map(row=>row.name);
 const gain=Math.max(0,best.net);
 const oneShot=Math.max(0,...tests.map(t=>t.net));
 return {min,action:best.net>0?'test':leaders.length?'tie':'act',leaders,rows,gain,oneShot,
  improvement:difference(gain,oneShot),independentGivenOutcome:true};
}
