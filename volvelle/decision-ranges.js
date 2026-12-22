import {calculationsIn} from './metric-decision.js';
import {decimal} from './metrics.js';
import {styledProjection} from './block-style.js';
import {markdown,parse} from './diagrams/model.js';
import {prepareTrial} from './decision-trial.js';

const fail=text=>{throw Error(text)};
// An ordinary decision never needs the diagram parser. Only callers
// requesting a portable sensitivity chart pay for chart validation.
export function prepareRanges(documents,settings){
 return prepareTrial(documents,settings,chart);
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
