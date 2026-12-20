// Both hosts call synchronous operations once a figure has loaded. Node
// registers all families up front. In the studio the document determines
// which engines, editors and language-specific operations are available.
import {toolState,today} from './notation.js';

export const sameModel=(a,b)=>a.tool===b.tool&&JSON.stringify(toolState(a))===JSON.stringify(toolState(b));

export function changedLines(a,b){
 const original=a.split('\n'),incoming=b.split('\n');
 let start=0,end=0;
 const count=Math.min(original.length,incoming.length);
 while(start<count&&original[start]===incoming[start])start++;
 while(start+end<count&&original.at(-1-end)===incoming.at(-1-end))end++;
 const slice=lines=>lines.slice(start,lines.length-end);
 return {line:start+1,removed:slice(original),added:slice(incoming)};
}

export function operations(forTool,helpers){
 const inspect=(f,day,comparing)=>forTool(f.tool).inspect(f,day,comparing);
 const renderFigure=(f,ctx,model)=>forTool(f.tool).renderFigure(f,ctx,model);
 const setting=(source,key,value,tool)=>forTool(tool).setting(source,key,value);
 const setView=(f,id)=>forTool(f.tool).setView(f,id);

 // A reader's answers have no place in the diagram, document, link or export.
 function trial(f,choices=new Map(),asOf=today(),model=inspect(f,asOf)){
  const {p,m}=model;
  let questions=[],items=[],active=new Map();
  if(f.tool==='paths'){
   const r=helpers.paths.ripple({p,m,day:asOf},choices);
   active=r.active;
   questions=r.result.decisions.map(d=>({id:d.key,name:d.question||d.name,
    fixed:d.answer?.direction,disabled:d.availability!=='active'||!!d.cycle}));
   items=r.rows.map(({item,before,after})=>({name:item.title,period:item.period,before,after}));
   return {questions,items,active,index:r.index,branches:r.arms};
  }else if(f.tool==='roadmap'){
   questions=Object.entries(m.bets).filter(([,b])=>!b.outcome&&b.effective==='unresolved')
    .map(([id,b])=>({id,name:'Bet · '+b.display}));
   for(const {id} of questions)if(choices.has(id))active.set(id,choices.get(id));
   const result=helpers.roadmap.applyWorld(m,Object.fromEntries(active));
   for(const q of questions){
    if(result.bets[q.id]?.effective==='moot'){
     q.disabled=true;q.reason='Does not apply';active.delete(q.id);
    }
   }
   const state=t=>t.status==='done'?'Done':({cond:'Conditional',dropped:'Dropped'})[t.worldState]||'In plan';
   items=result.items.map((t,k)=>({name:t.title,period:t.lane,before:state(m.items[k]),after:state(t)}));
  }
  return {questions,items,active};
 }

 // Compare from the same partial plan. An unresolved prerequisite may open
 // another question before any work becomes unconditional.
 function compare(f,choices,asOf=today()){
  const model=inspect(f,asOf),now=trial(f,choices,asOf,model);
  if(f.tool==='paths')return now;
  const available=q=>!q.fixed&&!q.disabled;
  let index=now.questions.findIndex(q=>available(q)&&!now.active.has(q.id));
  if(index===-1)index=now.questions.findLastIndex(available);
  if(index<0)return {...now,index,branches:[]};
  const q=now.questions[index],labels=['won','lost'];
  const plans=labels.map(v=>trial(f,new Map(now.active).set(q.id,v),asOf,model));
  const branches=plans.map((plan,i)=>{
   const other=plans[1-i];
   const opens=plan.questions.filter((d,j)=>available(d)&&other.questions[j]?.disabled).map(d=>d.name);
   const enters=plan.items.filter((t,j)=>t.after==='In plan'&&other.items[j].after!=='In plan').map(t=>t.name);
   return {value:labels[i],opens,enters};
  });
  return {...now,index,branches};
 }

 // A Markdown view attribute can override a native style header. Materialise
 // only that override in the outgoing copy so the specialist sees the same view.
 function nativeFigure(f){
  if(!f.view||f.view==='ripple'||f.view===inspect(f).view)return f;
  return setView(f,f.view);
 }

 // External lenses live outside the DSL. Paths' Ripple is Volvelle-only, and
 // native styles (like Roadmap's register) already travel in the source.
 function nativeEdit(figure,incoming){
  if(incoming.tool!==figure.tool)throw Error('Choose a figure from the same tool.');
  if(sameModel(nativeFigure(figure),incoming))return figure;
  const next={...figure,source:incoming.source};
  if(['roadmap','case','paths'].includes(figure.tool)&&figure.view!=='ripple')delete next.view;
  if(['why','bets','timeline'].includes(figure.tool)){
   for(const key of ['view','target','level']){
    if(incoming[key]===undefined)delete next[key];
    else next[key]=incoming[key];
   }
  }
  return next;
 }

 function choices(parent,child){
  const a=inspect(parent).m,b=inspect(child).m;
  if(parent.tool==='why'&&child.tool==='map'){
   return {label:'Use an assumption as a point label',values:helpers.why.flatten(a.outcomes).filter(n=>n.kind==='assumption').map(n=>n.label),targets:b.items.map(t=>t.label)};
  }
  if(parent.tool==='map'&&child.tool==='paths'){
   return {label:'Use a test as the learning plan',values:a.items.flatMap(t=>t.fields.filter(f=>f.key.toLowerCase()==='test').map(f=>f.val)),targets:b.decisions.map(d=>d.name+' · '+(d.learn||d.question||''))};
  }
 }
 function adopt(parent,child,valueIndex,targetIndex){
  const options=choices(parent,child),value=options?.values[valueIndex];
  if(!value||options.targets[targetIndex]==null)throw Error('Select a source and destination.');
  if(child.tool==='paths')return forTool(child.tool).reviseItem(child,targetIndex,'learn',value);
  const item=inspect(child).m.items[targetIndex],lines=child.source.split('\n');
  lines[item.srcLine]=helpers.map.editLabel(lines[item.srcLine],item.label,value);
  const source=lines.join('\n'),after=inspect({...child,source}).m.items[targetIndex];
  if(after?.label!==value||after.x!==item.x||after.y!==item.y||JSON.stringify(after.fields)!==JSON.stringify(item.fields))throw Error('This label changes Map syntax. Edit the point directly.');
  return source;
 }

 return {inspect,renderFigure,setting,setView,trial,compare,nativeFigure,nativeEdit,choices,adopt};
}
