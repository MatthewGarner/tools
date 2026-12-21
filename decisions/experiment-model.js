import {assessReports,difference,reportChoice} from './experiment-signals.js';
import {prepareRanges} from '../volvelle/decision-ranges.js';
import {calculationsIn} from '../volvelle/metric-decision.js';
import {valueOfInformation} from '../tree/information.js';

export {assessReports};
const fail=(message,index,field)=>{throw Object.assign(Error(message),{index,field})};
const amount=x=>Number.isFinite(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER;
export const maxTests=8;

// A design wins or ties when gain − days × daily cost is at least
// every rival's value, including zero for acting now. Intersect those
// half-lines. Never interpolate quality or sample size between designs.
function winningRates(test,rows){
 let from=0,to=Infinity;
 for(const other of [{beforeDelay:0,days:0},...rows]){
  const span=test.days-other.days;
  const gap=test.beforeDelay-other.beforeDelay;
  if(span>0)to=Math.min(to,gap/span);
  else if(span<0)from=Math.max(from,gap/span);
  else if(gap<0)return null;
 }
 if(to<from||!Number.isFinite(from))return null;
 return {from,to:Number.isFinite(to)?to:null};
}

// Each row is a complete design, yielding one report. The caller
// supplies conditional report accuracy for that exact sample size. Counts
// affect cost only. No independence, learning curve or retesting model.
export function priceDesigns(study,{tests,dayCost}={}){
 if(study.catalogue.min)throw Error('Test fees require a maximised benefit. Use hours saved instead of hours spent.');
 const {title,currency,test:binary}=study.catalogue;
 const choice=binary||reportChoice(study.trial([]).now);
 if(!choice)fail('Use one two-outcome or larger chance branch with distinctly named uncertain outcomes. Keep all alternatives certain.');
 let baseline=binary?valueOfInformation(choice,{accuracy:1,cost:0}):null;
 if(!amount(dayCost))fail('Enter a non-negative cost per day.',null,'dayCost');
 if(!Array.isArray(tests)||!tests.length||tests.length>maxTests)fail('Compare one to '+maxTests+' tests.');
 const names=new Set();
 const rows=Array.from(tests,(test,index)=>{
  const invalid=(field,message)=>fail('Test '+(index+1)+' · '+message,index,field);
  const name=typeof test?.name==='string'?test.name.trim():'';
  if(!name||name.length>80||/[\x00-\x1f]/.test(name)||names.has(name.toLowerCase()))
   invalid('name','Give each test a different name up to 80 characters.');
  names.add(name.toLowerCase());
  const {n,accuracy,secondAccuracy,setup,perUnit,days}=test;
  // A flat quote for a single report may have no sample frame at all.
  if(n===null){
   if(perUnit!==0)invalid('n','Enter a sample size when there is a cost per item.');
  }else if(!Number.isSafeInteger(n)||n<1)invalid('n','Enter a whole sample size of at least one.');
  if(binary&&(test.reports!==undefined||test.conditionals!==undefined))
   invalid('accuracy','Use the two correct-report rates for a binary decision.');
  if(binary)for(const key of ['accuracy','secondAccuracy'])if(!Number.isFinite(test[key])||test[key]<0||test[key]>1)
   invalid(key,'Use a probability from 0 to 1 for each correct report.');
  for(const key of ['setup','perUnit','days'])if(!amount(test[key]))invalid(key,'Use non-negative costs and days.');
  const cost=setup+perUnit*(n??0),delay=days*dayCost;
  if(!amount(cost+delay))invalid('setup','Rescale the costs before comparing these tests.');
  let quote,quality,beforeDelay;
  if(binary){
   quality={accuracy,secondAccuracy};
   quote=study.price({...quality,cost,delay});
   beforeDelay=delay?study.price({...quality,cost}).net:quote.net;
  }else{
   if(accuracy!==undefined||secondAccuracy!==undefined)
    invalid('conditionals','Give every conditional report probability for these outcomes.');
   let values;
   try{values=assessReports(choice,test)}
   catch(e){throw Object.assign(e,{index,field:'conditionals',message:'Test '+(index+1)+' · '+e.message})}
   // Preserve the exact design, without returning caller metadata or
   // mutable references into the input when a study is saved.
   quality={reports:[...test.reports],conditionals:test.conditionals.map(({outcome,probabilities})=>
    ({outcome,probabilities:[...probabilities]}))};
   const {now,evsi,evpi}=values;
   baseline??={now,evpi,cutoff:null};
   const total=cost+delay,net=difference(evsi,total);
   const ceiling=difference(evsi,delay),afterFee=now.best+net;
   if(!Number.isFinite(afterFee))invalid('setup','Rescale the amounts in this decision.');
   quote={...values,total,net,afterFee,breakEvenFee:ceiling<0?null:ceiling};
   beforeDelay=difference(evsi,cost);
  }
  const {evsi,net,afterFee,breakEvenFee,total,now}=quote;
  // With these same outcomes and accuracy, this is the time that
  // consumes all the remaining gain. It is not a stopping time inferred
  // from intermediate results, which no design here supplies.
  const limit=dayCost>0?beforeDelay/dayCost:null;
  const breakEvenDays=net===0&&dayCost>0?days:Number.isFinite(limit)&&limit>=0?limit:null;
  const signals=!binary?quote.signals:quote.signals.map(signal=>{
   if(!signal.chance)return {...signal,remaining:null,switches:null};
   const {posterior,action}=signal;
   const {evpi}=valueOfInformation({...choice,p:posterior},{accuracy:1,cost:0});
   return {...signal,remaining:evpi,switches:now.action&&action?Math.sign(signal.gap)!==Math.sign(now.gap):null};
  });
  return {name,n,...quality,setup,perUnit,days,cost,delay,total,evsi,net,afterFee,
   beforeDelay,breakEvenFee,breakEvenDays,signals};
 });
 for(const row of rows)row.winningRates=winningRates(row,rows);
 const {now,cutoff,evpi}=baseline;
 const best=rows.reduce((a,b)=>a.net>=b.net?a:b);
 // The single-test engine treats floating-point cancellation at break-even
 // as a tie. Compare net gains before formatting currency for display.
 const leaders=rows.filter(r=>best.net>0?r.net>0&&best.net-r.net<=32*Number.EPSILON*Math.max(best.evsi,r.evsi):r.net===0).map(r=>r.name);
 return {title,currency,choice,now,evpi,cutoff,dayCost,tests:rows,leaders,
  action:best.net>0?'test':leaders.length?'tie':'act'};
}

// Pure entry point for named Markdown documents. The comparison has the
// same link verification rules as the single-test ranges reader.
export function compareExperiments(notes,settings={}){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))fail('Supply note names and Markdown as an object.');
 if(!settings||typeof settings!=='object'||Array.isArray(settings))fail('Supply a comparison object.');
 const docs=new Map(Object.entries(notes).map(([path,text])=>[path,calculationsIn(text)]));
 return priceDesigns(prepareRanges(docs,settings),settings);
}
