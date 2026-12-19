// The studio eagerly registers all families for switching between figures.
// Single-figure hosts can import v1.js to load the same engines on demand.
import {tools,today} from './notation.js';
import {engine} from './engine.js';
import why from './figures/why.js';
import map from './figures/map.js';
import paths from './figures/paths.js';
import roadmap from './figures/roadmap.js';
import {instruments} from './instruments.js';
import {applyWorld} from '../roadmap/parse.js';
import {ripple} from './ripple.js';

export * from './notation.js';
const adapters={why,map,paths,roadmap,...instruments};
const registry=new Map(tools.map(tool=>[tool,engine(tool,adapters[tool])]));
export const settings=Object.fromEntries(tools.map(tool=>[tool,adapters[tool].settings]));
export const comparable=tools.filter(tool=>adapters[tool].diff);
export function forTool(tool){
 const api=registry.get(tool);
 if(!api)throw Error('Unknown tool “'+tool+'”.');
 return api;
}
export const inspect=(f,day,comparing)=>forTool(f.tool).inspect(f,day,comparing);
export const renderFigure=(f,ctx,model)=>forTool(f.tool).renderFigure(f,ctx,model);
export const setting=(source,key,value,tool)=>forTool(tool).setting(source,key,value);
export const setView=(f,id)=>forTool(f.tool).setView(f,id);

// A reader's answers have no place in the diagram, document, link or export.
export function trial(f,choices=new Map(),asOf=today(),model=inspect(f,asOf)){
 const {p,m}=model;
 let questions=[],items=[],active=new Map();
 if(f.tool==='paths'){
  const r=ripple({p,m,day:asOf},choices);
  active=r.active;
  questions=r.result.decisions.map(d=>({id:d.key,name:d.question||d.name,
   fixed:d.answer?.direction,disabled:d.availability!=='active'||!!d.cycle}));
  items=r.rows.map(({item,before,after})=>({name:item.title,period:item.period,before,after}));
  return {questions,items,active,index:r.index,branches:r.arms};
 }else if(f.tool==='roadmap'){
  questions=Object.entries(m.bets).filter(([,b])=>!b.outcome&&b.effective==='unresolved')
   .map(([id,b])=>({id,name:'Bet · '+b.display}));
  for(const {id} of questions)if(choices.has(id))active.set(id,choices.get(id));
  const result=applyWorld(m,Object.fromEntries(active));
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
export function compare(f,choices,asOf=today()){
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
