import {calculationsIn,decisionTrial,resolveCalculations} from './metric-decision.js';
import {writableInputs} from './input-review.js';
import {decimal,trialMetricValues} from './metrics.js';
import {examine} from './decision-stress.js';
import {alternatives} from './decision-boundary.js';
import {valueOfInformation} from '../tree/information.js';
import {styledProjection} from './block-style.js';
import {markdown,parse} from './diagrams/model.js';

const key=(note,id,row)=>JSON.stringify([note,id,row]);
const fail=text=>{throw Error(text)};
function planTest(choice,{accuracy,secondAccuracy,cost,delay=0}={}){
 if(!choice)fail('A test needs one two-outcome option and at least one certain alternative.');
 if(![accuracy,secondAccuracy].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
  fail('Use an accuracy between 0 and 1 for each outcome.');
 if(![cost,delay].every(x=>Number.isFinite(x)&&x>=0))fail('Use non-negative amounts for the fee and delay.');
 const total=cost+delay;
 const result=valueOfInformation(choice,{accuracy,secondAccuracy,cost:total});
 // Use the engine's break-even tolerance for both comparisons.
 const ceiling=cost?valueOfInformation(choice,{accuracy,secondAccuracy,cost:delay}).net:result.net;
 const action=result.net>0?'test':result.net<0?'act':'tie';
 return {...choice,accuracy,secondAccuracy,cost,delay,total,...result,action,
  breakEvenFee:ceiling<0?null:ceiling};
}
const requireVerified=entry=>{
 if(entry?.error||entry?.unverified||!entry?.now)
  fail(entry?.error||entry?.refs?.find(ref=>ref.mode==='live'&&ref.issue)?.issue||'Resolve all live inputs before comparing assumptions.');
};

// Follow the explicit live paths backwards from this decision. A shared
// driver is varied once, even if several branches consume the result.
export function prepareRanges(documents,{note='',source,title}={}){
 const entries=resolveCalculations(documents);
 const matches=entries.filter(e=>e.path===note&&e.tool==='decision'&&!e.recorded&&
  (source===undefined||e.source===source)&&(title===undefined||e.title===title));
 if(!matches.length)fail('Choose a linked decision in the supplied note.');
 if(matches.some(e=>e.source!==matches[0].source))fail('Choose one decision by its title or exact source.');
 const entry=matches[0];
 requireVerified(entry);
 const metrics=new Map(entries.filter(e=>e.tool==='metrics'&&e.model?.id).map(e=>[key(e.path,e.model.id),e]));
 const inputs=[],origins=new Map(),seen=new Set(),pins=new Set();
 function visit(path,ref){
  const address=ref.note||path;
  if(ref.mode==='pinned'){pins.add((address?address+' ':'')+'#'+ref.id);return}
  const k=key(address,ref.id);
  if(seen.has(k))return;
  seen.add(k);
  const metric=metrics.get(k);
  if(!metric||metric.error||metric.result.issue)fail('Check the source for '+ref.id+'.');
  for(const r of writableInputs(metric)){
   inputs.push({note:address,id:ref.id,title:metric.model.title,row:r.name,value:r.value,unit:r.result.unit});
   origins.set(key(address,ref.id,r.name),{metric,row:r});
  }
  for(const r of metric.model.rows.values())if(r.mode)visit(address,r);
 }
 for(const ref of entry.refs)visit(note,ref);
 const options=entry.now.options.map(o=>o.label);
 const pairs=entry.min?null:alternatives(entry);
 const best=pairs?.reduce((a,b)=>a.fallback>=b.fallback?a:b);
 const test=best&&{...best,alternative:pairs.filter(p=>p.fallback===best.fallback).map(p=>p.alternative).join(' / ')};
 const catalogue={note,title:entry.title,currency:entry.currency,...(entry.min?{min:true}:{}),inputs,pinned:[...pins],options,test};
 const price=settings=>planTest(test,settings);
 const paths=new Set([note,...Array.from(seen,k=>metrics.get(k).path)]);
 const project=decisionTrial(entry);
 // The verified graph fixes units, links and row identities. Only replace
 // numbers, including several rows in the same metric, for this one trial.
 const trial=updates=>{
  const value=trialMetricValues(updates.map(([input,v])=>[origins.get(key(input.note,input.id,input.row)).row,v]));
  return project(ref=>value(metrics.get(key(ref.note||note,ref.id))));
 };
 const explore=result=>examine(result,options,trial);
 function compare({ranges,option=options[0],explore:deep=false}){
  if(typeof deep!=='boolean')fail('Set explore to true or false.');
  if(!options.includes(option))fail('Choose an option from this decision.');
  if(!Array.isArray(ranges)||!ranges.length||ranges.length>8)fail('Compare between one and eight inputs.');
  const margin=e=>{
   requireVerified(e);
   const chosen=e.now.options.find(o=>o.label===option);
   const others=e.now.options.filter(o=>o!==chosen);
   const best=(entry.min?Math.min:Math.max)(...others.map(o=>o.value));
   const gap=entry.min?best-chosen.value:chosen.value-best;
   if(!Number.isFinite(gap))fail('Rescale the option values.');
   return {gap,choice:e.now.choice,rivals:others.filter(o=>o.value===best).map(o=>o.label),
    value:chosen.value,other:best,...(e.experiment&&{testGain:e.experiment.net})};
  };
  const baseline=margin(entry);
  const used=new Set();
  if(ranges.some(v=>!v||typeof v!=='object'||Array.isArray(v)))fail('Supply an input and two endpoints for each range.');
  const rows=ranges.map(({note:path=note,id,row,low,high,expected},i)=>{
   const k=key(path,id,row),origin=origins.get(k);
   if(!origin)fail('Choose a live source input. Pinned values stay fixed.');
   if(used.has(k))fail('Enter one range per source input.');
   used.add(k);
   const input=inputs.find(v=>key(v.note,v.id,v.row)===k);
   if(expected!==undefined&&input.value!==expected)fail('The current value of '+row+' changed. Check the original.');
   if(![low,high].every(v=>Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER)||low>=high)
    fail('Give '+row+' two numbers in the original unit, with low below high.');
   function at(value){
    try{
     return {value,result:margin(trial([[input,value]]))};
    }catch(e){fail(row+' at '+decimal(value)+' · '+e.message)}
   }
   const cases=[at(low),at(high)];
   // No note path enters the portable figure. Short ordinals disambiguate
   // repeated input names even when different notes use identical IDs.
   const label=ranges.some((item,j)=>j!==i&&item.row===row)?row+' · '+id+' ('+(i+1)+')':row;
   return {input,label,cases,span:Math.abs(cases[1].result.gap-cases[0].result.gap),
    changes:cases.some(c=>c.result.choice!==baseline.choice)};
  }).sort((a,b)=>b.span-a.span);
  const result={option,rows,baseline,currency:entry.currency,pinned:catalogue.pinned,
   ...chart(entry,option,baseline,rows)};
  if(deep){
   const scan=explore(result);
   let step;
   do{step=scan.next()}while(!step.done);
   result.exploration=step.value;
  }
  return result;
 }
 // An unrelated open block can change without invalidating a trial.
 // Always expire a result if an ancestor has a different source, even
 // when two changes cancel out and the visible baseline stays the same.
 const current=next=>{
  for(const path of paths){
   const a=documents.get(path),b=next.get(path);
   if(!a||!b||a.length!==b.length||a.some((r,i)=>r.source!==b[i].source||r.tool!==b[i].tool))return false;
  }
  return true;
 };
 return {catalogue,compare,current,price,explore,trial,source:entry.source};
}

// Keep every calculation at model precision. Round only the fixed copy
// to the precision supported by the chart. Never round a lead into a tie.
function chart(entry,option,baseline,rows){
 try{
  const show=n=>{
   const rounded=Number(n.toFixed(9));
   if(n&&!rounded)fail('Use larger units to keep tiny leads visible in the chart.');
   return decimal(rounded);
  };
  const label=(v,u)=>/^[£€$]$/.test(u)?u+v.toLocaleString('en-GB',{maximumSignificantDigits:17}):decimal(v)+(u==='1'?'':' '+u);
  const body=['title: '+option+' vs best alternative','unit: '+entry.currency+' advantage','base: '+show(baseline.gap)];
  for(const {label:name,input,cases} of rows)body.push(name+' = '+cases.map(c=>label(c.value,input.unit)+': '+show(c.result.gap)).join(' | '));
  const source=styledProjection(entry.source,body.join('\n'));
  const figure=markdown('volvelle-sensitivity',source);
  const plotted=parse('volvelle-sensitivity',source);
  if(plotted.rows.some(r=>r.span===0&&rows.find(item=>item.label===r.name).span>0))
   fail('Rescale the ranges for a legible chart.');
  return {markdown:figure};
 }catch(e){return {markdown:null,chartIssue:e.message}}
}

export function sensitivityNotes(notes,settings={}){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))fail('Supply note names and Markdown as an object.');
 const documents=new Map(Object.entries(notes).map(([name,text])=>[name,calculationsIn(text)]));
 const study=prepareRanges(documents,settings);
 if(settings.explore!==undefined&&settings.ranges===undefined)fail('Supply ranges to explore.');
 const report=settings.ranges===undefined?study.catalogue:study.compare(settings);
 if(settings.experiment!==undefined){
  if(!settings.experiment||typeof settings.experiment!=='object')fail('Supply an experiment object.');
  report.experiment=study.price(settings.experiment);
 }
 return report;
}
