// A study accompanies the author's Markdown. It is not another live figure.
// Rehearse numeric changes through the same source review used by metric trees.
import {scanFences} from '../../assets/figure-fence.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {trialMarkdown} from '../../volvelle/input-review.js';
import {prepareTrial} from '../../volvelle/decision-trial.js';

const fail=message=>{throw Error(message)};
const address=({note,id,row,unit},path)=>[note===path?null:note,id,row,unit];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function applyTrial({entry,notes,study},changes){
 const copies=new Map(notes),edits=[];
 const effects=new Map();
 for(const [input,value] of changes){
  if(!study.catalogue.inputs.includes(input))fail('Choose a current input.');
  const {note,id,row}=input;
  const documents=new Map([...copies].map(([name,text])=>[name,calculationsIn(text)]));
  const source=resolveCalculations(documents).find(e=>e.path===note&&e.model?.id===id)?.source;
  const review=trialMarkdown(Object.fromEntries(copies),{note,id,row,value,expectedSource:source});
  edits.push(review);
  for(const impact of review.impact){
   const key=JSON.stringify([impact.note,impact.tool,impact.id,impact.title]);
   effects.set(key,{...impact,before:effects.get(key)?.before??impact.before});
  }
  copies.set(note,review.markdown);
 }
 const documents=new Map([...copies].map(([name,text])=>[name,calculationsIn(text)]));
 const updated=resolveCalculations(documents).find(e=>e.path===entry.path&&e.source===entry.source&&e.tool==='decision');
 const trial=study.trial([...changes]);
 if(!updated?.now||updated.unverified||!same(trial.now.options,updated.now.options))
  fail('These edits do not reproduce the trial. Check the precision of the inputs.');
 return {copies,edits,effects:[...effects.values()],entry:updated,documents};
}

// Capture only the decision and the live calculations feeding it. Do not
// sweep in the author's prose, other open documents or a pin's current source.
function graph({entry,entries}){
 const sources=[[null,'decision',entry.source]],seen=new Set();
 function visit(path,ref){
  if(ref.mode!=='live')return;
  const name=ref.note||path;
  const e=entries.find(e=>e.path===name&&e.tool==='metrics'&&e.model?.id===ref.id);
  if(!e||e.error||e.result?.issue)fail('Check the live inputs before pinning.');
  if(seen.has(e))return;
  seen.add(e);
  sources.push([name===entry.path?null:name,'metrics',e.source]);
  for(const row of e.model.rows.values())visit(name,row);
 }
 for(const r of entry.refs)visit(entry.path,r);
 return sources;
}
export function pinStudy(context,changes,{goal,axis,levels,design}={}){
 const {entry,study}=context;
 const key=input=>address(input,entry.path);
 return {version:1,title:entry.title,unit:entry.currency,min:!!entry.min,sources:graph(context),
  changes:Array.from(changes,([input,value])=>[key(input),value]),
  ...(goal!=null?{goal,axis:axis&&key(axis),...(levels&&{levels})}:{}),...(design&&{design}),
  result:study.trial([...changes]).now.options};
}

export function appendPin(text,pin,summary){
 const eol=text.includes('\r\n')?'\r\n':'\n';
 const block=markdownBlock('tools-study',JSON.stringify(pin));
 if(block.length>200000)fail('This comparison is too large to pin. Keep a separate copy instead.');
 const addition=['### Fixed comparison',markdownBlock('text',summary),
  'The figures above can change. Reopen this note in Linked decisions to compare the fixed result with current inputs.',block].join('\n\n');
 const next=text+eol+eol+addition.replaceAll('\n',eol)+eol;
 const found=readPins(next).at(-1);
 if(!same(found,pin))fail('Close any unfinished Markdown block before saving a comparison.');
 return next;
}
export function readPins(text){
 if(!text.includes('tools-study'))return [];
 const {blocks}=scanFences(text,info=>info.trim()==='tools-study'?{}:null);
 return blocks.map(({figure:{source}})=>{
  try{
   if(source.length>200000)throw Error();
   const pin=JSON.parse(source);
   if(pin?.version!==1||typeof pin.title!=='string'||!Array.isArray(pin.sources)||
    !Array.isArray(pin.changes)||!Array.isArray(pin.result)||!pin.result.length||
    !pin.result.every(r=>typeof r?.label==='string'&&Number.isFinite(r.value)&&typeof r.best==='boolean'))throw Error();
   return pin;
  }catch{return {issue:'Unreadable comparison. Check the tools-study block in Markdown.'}}
 });
}
export function replayPin(context,pin){
 const {study,entry}=context;
 if(entry.title!==pin.title||entry.currency!==pin.unit||!!entry.min!==pin.min||
   !same(entry.now.options.map(o=>o.label),pin.result.map(o=>o.label)))
  fail('The options, unit or objective changed. Keep the fixed comparison and start a new trial.');
 const input=key=>{
  const found=study.catalogue.inputs.find(i=>same(address(i,entry.path),key));
  if(!found)fail('An input has moved or changed unit. Check the original study.');
  return found;
 };
 const changes=new Map(),seen=new Set();
 for(const [key,value] of pin.changes){
  const row=input(key);
  if(!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER||seen.has(row))fail('Check the pinned inputs.');
  seen.add(row);
  if(value!==row.value)changes.set(row,value);
 }
 if(pin.goal!=null&&(!Number.isFinite(pin.goal)||!pin.axis))fail('Check the saved target.');
 if(pin.levels){
  const {low,high,steps}=pin.levels;
  if(!Number.isFinite(low)||!Number.isFinite(high)||low>=high||!Number.isInteger(steps)||steps<1||steps>100)
   fail('Check the saved levels.');
 }
 const result=study.trial([...changes]).now;
 const stale=!same(pin.sources,graph(context));
 if(!stale&&!same(pin.result,result.options))fail('The fixed result did not reproduce. Check its original inputs.');
 return {changes,result,stale,goal:pin.goal,levels:pin.levels,axis:pin.axis&&input(pin.axis),design:pin.design};
}

// Recalculate the historical case without consulting any current notes.
export function originalStudy(pin,path=''){
 const docs=new Map();
 for(const [name,tool,source] of pin.sources){
  const key=name??path;
  if(typeof key!=='string'||typeof source!=='string'||!['decision','metrics'].includes(tool))
   fail('Check the original calculations.');
  if(!docs.has(key))docs.set(key,[]);
  docs.get(key).push({tool,source});
 }
 const entries=resolveCalculations(docs),entry=entries[0];
 const study=prepareTrial(docs,{note:path,source:entry.source});
 const result=replayPin({entry,entries,study},pin);
 if(result.stale)fail('The stored sources do not match this study.');
 return result;
}
