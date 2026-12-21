// A grid is a set of deterministic trials. Its spacing carries no probability
// and only a reviewed edit can change the open copy.
import {trialMarkdown} from '../volvelle/input-review.js';
import {prepareRanges} from '../volvelle/decision-ranges.js';
import {calculationsIn} from '../volvelle/metric-decision.js';

export function directChance(entry,input){
 return entry.refs.find(r=>r.mode==='live'&&r.prob&&r.id===input.id&&
   (r.note||entry.path)===input.note&&r.measure===input.row);
}

export function directRanges(study,entry){
 // Only a probability read directly from a literal has a known 0–1 scale.
 // In particular, never put the numerator of an observed rate on that scale.
 return study.catalogue.inputs.filter(i=>directChance(entry,i)).slice(0,2)
  .map(({note,id,row,value})=>({note,id,row,expected:value,low:0,high:1}));
}

function levels(low,high){
 return [...new Set(Array.from({length:5},(_,i)=>{
  const v=i===4?high:low+(high-low)*(i/4);
  const short=Number(v.toPrecision(14));
  return i&&i!==4&&short>low&&short<high?short:v;
 }))];
}

function trial(study,axes,values){
 if(!Array.isArray(values)||values.length!==axes.length)throw Error('Supply a value for each changing input.');
 const changes=axes.map(({input,low,high},i)=>{
  const v=values[i];
  if(!Number.isFinite(v)||v<low||v>high)throw Error('Keep '+input.row+' within its range.');
  return [input,v];
 });
 const {now}=study.trial(changes);
 const options=now.options.map(({label,value})=>{
  const loss=Math.abs(now.value-value);
  if(!Number.isFinite(loss))throw Error('Rescale these amounts before comparing.');
  return {label,value,loss};
 });
 return {values,options,winners:now.winners,best:now.value};
}

export function caseMap(study,ranges){
 if(!Array.isArray(ranges)||ranges.length<1||ranges.length>2)throw Error('Map one or two input ranges.');
 const {rows}=study.compare({ranges});
 const axes=ranges.map(({note=study.catalogue.note,id,row,low,high})=>{
  const {input,label}=rows.find(r=>r.input.note===note&&r.input.id===id&&r.input.row===row);
  return {input,label,low,high,levels:levels(low,high)};
 });
 // The current estimate may be outside a deliberately adverse range.
 const base=trial(study,[],[]);
 base.values=axes.map(a=>a.input.value);
 const at=values=>trial(study,axes,values);
 const points=[];
 const [x,y]=axes;
 for(const v of y?[...y.levels].reverse():[null])for(const u of x.levels){
  const values=y?[u,v]:[u];
  try{points.push(at(values))}
  catch(e){points.push({values,issue:e.message})}
 }
 const valid=points.filter(p=>!p.issue);
 const complete=valid.length===points.length;
 // Missing corners must never make a choice look safer than it is.
 const risks=complete?base.options.map(({label},i)=>{
  const worst=points.reduce((a,b)=>a.options[i].loss>=b.options[i].loss?a:b);
  return {label,worst,loss:worst.options[i].loss};
 }):[];
 const least=Math.min(...risks.map(r=>r.loss));
 return {base,axes,points,at,risks,robust:risks.filter(r=>r.loss===least).map(r=>r.label)};
}

export function contrastOptions(base,other){
 return base.options.map(({label,value:a},i)=>({label,a,b:other.options[i].value}));
}

// Text and agent callers replay the very same cases. Supplying a reference
// never grants access to any note outside this request.
export async function replayContrast({notes,note='',title,ranges,values,probability,test}){
 const docs=new Map(Object.entries(notes).map(([path,text])=>[path,calculationsIn(text)]));
 const study=prepareRanges(docs,{note,title});
 if(study.catalogue.min)throw Error('Pricing a test requires a maximised benefit.');
 const grid=caseMap(study,ranges);
 const other=grid.at(values);
 const {analyseFutures,futuresMarkdown}=await import('./two-futures.js');
 const result=analyseFutures({options:contrastOptions(grid.base,other),probability,test});
 return {result,markdown:futuresMarkdown(result,study.catalogue.currency)};
}

// For a single, exclusive two-leaf chance the option is linear in p.
// Nested decisions and shared assumptions can change the policy part way
// across the interval. Leave those to the finite case study.
export function isolatedChance({entry,entries},input){
 if(!entry||!entries||!directChance(entry,input))return;
 const metric=entries.find(e=>e.tool==='metrics'&&e.path===input.note&&e.model?.id===input.id);
 if(metric?.usedBy?.length!==1||metric.model.rows.size!==1||entry.plan||entry.experiment)return;
 const ref=directChance(entry,input);
 for(let node of entry.before.model.root.children){
  while(node.kind==='decision'&&node.children.length===1)node=node.children[0];
  if(node.kind==='chance'&&node.children.length===2&&node.children.every(c=>c.kind==='leaf')&&
     node.children.some(c=>c.srcLine===ref.i)&&node.children.some(c=>c.p==='rest'))return metric;
 }
}

export function previewTrial(context,axes,values){
 const {entry,notes}=context;
 if(!entry||!notes||axes.length!==values.length)throw Error('Reopen this choice from the latest note.');
 const copies=Object.fromEntries(notes),changes=[];
 for(const [i,{input,low,high}] of axes.entries()){
  const value=values[i];
  if(value===input.value)continue;
  const {note,id,row}=input;
  const metric=isolatedChance(context,input);
  if(!metric||note!==entry.path||metric.result.value!==input.value||value<low||value>high||value<0||value>1)
   throw Error('Review shared or calculated inputs at their source.');
  const draft=trialMarkdown(copies,{note,id,row,value,expectedSource:metric.source});
  if(draft.impact.length!==2||draft.impact[1].mode!=='live'||draft.impact[1].title!==entry.title)
   throw Error('This input affects other work. Review it at its source.');
  changes.push({title:input.title||id,line:draft.noteLine,before:draft.before,after:draft.after});
  copies[note]=draft.markdown;
 }
 if(!changes.length)throw Error('Choose a different input first.');
 return {changes,markdown:copies[entry.path]};
}
