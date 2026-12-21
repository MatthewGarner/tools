// Uncertainty here concerns our estimates of expected payoffs. We do not
// draw a second outcome inside each chance node. All options see the same
// input vector and use the same decision policy as the live source.
import {gaussian,mulberry32,quantile} from '../assets/series.js';
import {prepareRanges} from '../volvelle/decision-ranges.js';
import {calculationsIn} from '../volvelle/metric-decision.js';
import {markdown} from '../volvelle/diagrams/model.js';
import {styledProjection} from '../volvelle/block-style.js';

const fail=message=>{throw Error(message)};
function bounded(value,lo,hi,name){
 if(!Number.isFinite(value)||value<lo||value>hi)fail('Use '+lo+' to '+hi+' for '+name+'.');
 return value;
}

// Standard normal CDF (A&S 26.2.17, absolute error below 7.5e-8).
// The latent correlation between two axes is the product of their loadings.
// A single shared factor always gives a valid joint distribution.
function percentile(x){
 if(!x)return .5;
 const t=1/(1+.2316419*Math.abs(x));
 const tail=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return x<0?tail:1-tail;
}

function sampler({input,low,high,shape='uniform',loading=0}){
 bounded(loading,-1,1,'shared movement');
 const residual=Math.sqrt(1-loading*loading);
 if(!['uniform','triangular','integer'].includes(shape))fail('Choose uniform, integer or triangular for '+input.row+'.');
 if(shape==='integer'&&(!Number.isSafeInteger(low)||!Number.isSafeInteger(high)||high-low>=1e7))
  fail('Use whole endpoints with at most ten million possible values for '+input.row+'.');
 const width=high-low;
 const peak=shape==='triangular'?bounded(input.value,low,high,'the current '+input.row):low;
 const cut=(peak-low)/width;
 return (shared,independent)=>{
  const q=percentile(loading*shared+residual*independent);
  if(shape==='integer')return Math.min(high,low+Math.floor((width+1)*q));
  const v=shape==='uniform'?low+width*q:
   q<cut?low+Math.sqrt(q*width*(peak-low)):high-Math.sqrt((1-q)*width*(high-peak));
  return Math.min(high,Math.max(low,v));
 };
}

function parameters(study,{option,ranges}){
 // Reuse range validation, including units, pin boundaries and stale values.
 const checked=study.compare({option,ranges});
 const axes=ranges.map(r=>{
  const row=checked.rows.find(({input})=>input.id===r.id&&input.row===r.row&&input.note===(r.note??study.catalogue.note));
  return {input:row.input,label:row.label,low:r.low,high:r.high,shape:r.shape??'uniform',loading:r.loading??0};
 });
 return {axes,option:checked.option,currency:checked.currency,baseline:checked.baseline};
}

function evaluate(study,axes,values,option){
 const {now}=study.trial(axes.map((a,i)=>[a.input,values[i]]));
 const selected=now.options.find(o=>o.label===option);
 const rivals=now.options.filter(o=>o!==selected);
 const other=(study.catalogue.min?Math.min:Math.max)(...rivals.map(o=>o.value));
 const gap=study.catalogue.min?other-selected.value:selected.value-other;
 if(!Number.isFinite(gap))fail('Rescale the payoffs.');
 return {now,gap,rivals:rivals.filter(o=>o.value===other).map(o=>o.label)};
}

// Count actual draws in equal-width intervals. A distribution of bin
// centres would invent outcomes and change the displayed median. Align
// zero to an edge when possible. Compare against the published decimals.
function distribution(gaps,option,currency,source){
 try{
  const lo=gaps[0],hi=gaps.at(-1);
  const title='title: '+option+' · sampled lead';
  if(lo===hi){
   const fixed=Number(lo.toFixed(6));
   if(fixed!==lo)fail('Rescale the fixed amount to show it exactly.');
   const input=[title,'unit: '+currency+' lead',fixed+' = 100%'];
   return {markdown:markdown('volvelle-distribution',styledProjection(source,input.join('\n')))};
  }
  const raw=(hi-lo)/12,exponent=Math.floor(Math.log10(raw));
  const scale=10**Math.min(9,Math.max(0,1-exponent));
  const multiple=[1,2,2.5,5,10].find(n=>n*10**exponent>=raw)??10;
  const step=Math.max(1,Math.round(multiple*10**exponent*scale));
  if(!Number.isSafeInteger(step)||Math.max(Math.abs(lo),Math.abs(hi))*scale>Number.MAX_SAFE_INTEGER-3*step)
   fail('Rescale the amounts for precise interval labels.');
  let start=Math.floor(lo*scale/step)*step;
  if(start/scale>lo)start-=step;
  const counts=[0];
  for(const gap of gaps){
   while(gap>=(start+counts.length*step)/scale){
    if(counts.length>=32)fail('Rescale the interval width.');
    counts.push(0);
   }
   counts[counts.length-1]++;
  }
  const text=n=>Number(n/scale).toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:9});
  const body=[title,'unit: '+currency+' lead','start: '+text(start),'width: '+text(step),'counts: '+counts.join(' | ')];
  return {markdown:markdown('volvelle-histogram',styledProjection(source,body.join('\n')))};
 }catch(e){return {markdown:null,chartIssue:e.message}}
}

export function* simulate(study,settings){
 const {axes,option,currency,baseline}=parameters(study,settings);
 const {draws=2000,seed=42}=settings;
 if(![1000,2000,5000,10000].includes(draws))fail('Use 1000, 2000, 5000 or 10000 samples.');
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)fail('Use a whole seed from 0 to 4294967295.');
 const normal=gaussian(mulberry32(seed)),sample=axes.map(sampler);
 const options=study.catalogue.options.map(label=>({label,wins:0,ties:0,mean:0,meanRegret:0,worstRegret:0}));
 const gaps=[];
 let mean=0,sumSquares=0;
 for(let i=0;i<draws;i++){
  const shared=normal(),values=sample.map(f=>f(shared,normal()));
  let result;
  try{result=evaluate(study,axes,values,option)}
  catch(e){fail('Sample '+(i+1)+' failed. '+e.message+' Check '+axes.map((a,j)=>a.label+' = '+values[j].toPrecision(6)).join(', ')+'. No samples were discarded.')}
  const {now,gap}=result;
  gaps.push(gap);
  const delta=gap-mean;
  mean+=delta/(i+1);sumSquares+=delta*(gap-mean);
  now.options.forEach((o,j)=>{
   const row=options[j],regret=Math.abs(now.value-o.value);
   if(o.best)row[now.winners.length===1?'wins':'ties']++;
   row.mean+=(o.value-row.mean)/(i+1);
   row.meanRegret+=(regret-row.meanRegret)/(i+1);
   row.worstRegret=Math.max(row.worstRegret,regret);
  });
  yield {done:i+1,total:draws};
 }
 if(!Number.isFinite(sumSquares)||options.some(o=>!Number.isFinite(o.mean+o.meanRegret+o.worstRegret)))
  fail('Rescale the payoffs before comparing futures.');
 gaps.sort((a,b)=>a-b);
 const interval=[.1,.5,.9].map(q=>quantile(gaps,q));
 const max=(study.catalogue.min?Math.min:Math.max)(...options.map(o=>o.mean));
 return {kind:'simulation',title:study.catalogue.title,option,currency,axes,baseline,seed,draws,options,mean,interval,
  leading:options.filter(o=>o.mean===max).map(o=>o.label),
  standardError:Math.sqrt(sumSquares/(draws*(draws-1))),
  ...distribution(gaps,option,currency,study.source)};
}

// Enumerate actual levels instead of assuming monotonicity. At every
// candidate, try all endpoint combinations of the remaining uncertainties.
export function* target(study,settings){
 const {axes,option,currency,baseline}=parameters(study,settings);
 const {lever=0,steps=20,lead=0}=settings;
 if(!Number.isInteger(lever)||!axes[lever])fail('Choose an input to adjust.');
 if(!Number.isInteger(steps)||steps<1||steps>1000)fail('Use 1 to 1000 intervals.');
 bounded(lead,0,Number.MAX_SAFE_INTEGER,'the target lead');
 const count=2**(axes.length-1),total=count*(steps+1);
 if(total>8192)fail('Use fewer intervals or inputs. Check at most 8192 combinations.');
 const {low,high}=axes[lever];
 let best,first,last,passing=0,segments=0,previous=false,prior;
 for(let i=0;i<=steps;i++){
  const level=i===steps?high:low+(high-low)*i/steps;
  if(i&&level<=prior)fail('The interval is too small for distinct levels. Reduce the number of steps.');
  prior=level;
  let worst;
  for(let j=0;j<count;j++){
   let mask=j;
   const values=axes.map((a,k)=>{
    if(k===lever)return level;
    const v=mask&1?a.high:a.low;
    mask>>=1;
    return v;
   });
   let result;
   try{result=evaluate(study,axes,values,option)}
   catch(e){fail('Invalid combination at '+values.join(', ')+'. '+e.message)}
   if(!worst||result.gap<worst.gap)worst={level,values,gap:result.gap,rivals:result.rivals};
   yield {done:i*count+j+1,total};
  }
  if(!best||worst.gap>best.gap)best=worst;
  if(worst.gap>=lead){
   first??=worst;last=worst;passing++;
   if(!previous)segments++;
  }
  previous=worst.gap>=lead;
 }
 return {kind:'target',title:study.catalogue.title,option,currency,baseline,axes,lead,lever,steps,total,passing,segments,
  first,last,best,shortfall:Math.max(0,lead-best.gap)};
}

export function futures({notes,kind,...settings}){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))fail('Pass selected notes by name.');
 const documents=new Map(Object.entries(notes).map(([name,md])=>[name,calculationsIn(md)]));
 const study=prepareRanges(documents,settings);
 if(kind!=='target'&&kind!=='simulation')fail('Choose target or simulation.');
 const run=(kind==='target'?target:simulate)(study,settings);
 for(;;){
  const step=run.next();
  if(step.done)return step.value;
 }
}
