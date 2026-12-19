// A figure contains the original DSL plus optional presentation and reference metadata.
// Both the local command and the studio use the native parsers and renderers.
import {parse as why} from '../why/parse.js';
import {project as projectWhy} from '../why/project.js';
import {renderCausalField} from '../why/render-causal-field.js';
import {renderDeliveryLens} from '../why/render-delivery-lens.js';
import {parse as map} from '../map/parse.js';
import {resolve} from '../map/zones.js';
import {readout} from '../map/readout.js';
import {render as drawMap} from '../map/render.js';
import {parse as roadmap,applyWorld,KEYS as roadmapKeys} from '../roadmap/parse.js';
import {renderChapter} from '../roadmap/chapter-paint.js';
import {parse as paths,CONFIG_KEYS as pathKeys} from '../paths/parse.js';
import {project} from '../paths/project.js';
import {ripple} from './ripple.js';
import {projectLearningCloseOut} from '../paths/learning-closeout.js';
import {treeLayout} from '../paths/layout-tree.js';
import {treeProjection} from '../paths/tree.js';
import {renderTree,renderOutline} from '../paths/render-tree.js';
import {overviewProjection,decisionImpactProjection} from '../paths/overview.js';
import {renderOverview,renderOverviewNarrow} from '../paths/render-overview.js';
import {renderConditions,renderConditionsNarrow} from '../paths/render-conditions.js';
import {renderQuestionLens,renderQuestionLensNarrow} from '../paths/render-question-lens.js';
import {learningAgendaProjection} from '../paths/learning-agenda.js';
import {renderLearningAgenda,renderLearningAgendaNarrow} from '../paths/render-learning-agenda.js';
import {renderPlans,renderPlansNarrow} from '../paths/render-plans.js';
import {chartColors} from '../assets/accent.js';
import {setConfigLine} from '../assets/config-line.js';
import {decodeHash} from '../assets/series.js';

import {instruments} from './instruments.js';
const parsers={why,map,paths,roadmap};
export const tools=[...Object.keys(parsers),...Object.keys(instruments)];
export const views={
 why:{ost:'Causal tree',map:'Delivery lens'},
 paths:{brief:'Brief',conditions:'Conditions',question:'Question lens',agenda:'Learning agenda',tree:'Tree',plans:'Possible plans'},
 roadmap:{grid:'Time grid',board:'Horizons',focus:'Spotlight',register:'Register'},
 map:{},...Object.fromEntries(Object.entries(instruments).map(([k,v])=>[k,v.views]))
};
export const today=()=>new Date().toLocaleDateString('sv-SE');
export function inspect(f,asOf=today(),comparing=false){
 if(!tools.includes(f.tool)||typeof f.source!=='string')throw Error('Choose a supported diagram and supply its source.');
 if(instruments[f.tool])return instruments[f.tool].inspect(f,asOf,comparing);
 const m=parsers[f.tool](f.source);
 const p=f.tool==='paths'?project(m,asOf):null;
 const style=f.tool==='map'?m.preset||'custom':f.tool==='why'?f.view||'ost':m.style||'grid';
 const view=style==='overview'?'brief':style==='dependencies'?'question':style;
 const warnings=(p?.warnings||m.warnings||[]).map(w=>w.message||String(w));
 if(f.tool==='map')for(const w of resolve(m).warnings||[])warnings.push(w.message||String(w));
 if(p)for(const d of p.decisions)for(const w of projectLearningCloseOut(d,p.today)?.warnings||[])warnings.push(w.message);
 return {m,p,view,warnings};
}
export const settings={
 ...Object.fromEntries(Object.entries(instruments).map(([k,v])=>[k,v.settings])),
 paths:pathKeys,roadmap:[...roadmapKeys.split('|'),'links'],
 why:['title','palette','accent','paper','ink'],
 map:['preset','title','palette','accent','paper','ink','x','y','zones','verdict']
};
export function setting(source,key,value,tool){
 if(!tools.includes(tool))throw Error('Unknown tool.');
 if(!settings[tool]?.includes(key))throw Error('Unknown '+tool+' setting “'+key+'”.');
 const headers=new RegExp('^('+settings[tool].join('|')+')\\s*:','i');
 if(/[\r\n]/.test(value))throw Error('Use a single setting on one line.');
 if(instruments[tool])return instruments[tool].setting(source,key,value);
 // Roadmap allows a lane named Links below a horizon. A setting edit
 // must never replace or remove those work items, even when clearing.
 if(tool==='roadmap'&&key==='links'&&/^\s*links\s*:/im.test(source)){
  const lines=source.split(/\r?\n/);
  const items=new Set(roadmap(source).items.map(item=>item.srcLine));
  const matches=(line,i)=>!items.has(i)&&/^\s*links\s*:/i.test(line);
  const ending=source.includes('\r\n')?'\r\n':'\n';
  if(!String(value??'').trim())return lines.filter((line,i)=>!matches(line,i)).join(ending);
  const at=lines.findLastIndex(matches);
  if(at<0)lines.unshift(setConfigLine('',key,value,headers));
  else lines[at]=setConfigLine(lines[at],key,value,headers);
  return lines.join(ending);
 }
 // Preserve prose, comments, IDs, unknown tags and unrelated settings.
 if(tool==='why'){
  // Beyond the first node "Title: …" is ordinary opportunity text.
  const lines=source.split('\n'),cut=lines.findIndex(line=>!/^\s*(?:$|\/\/|(?:title|palette|accent|ink|paper)\s*:)/i.test(line));
  if(cut>=0){
   const lead=setConfigLine(lines.slice(0,cut).join('\n'),key,value,headers);
   return (lead?lead+'\n':'')+lines.slice(cut).join('\n');
  }
 }
 return setConfigLine(source,key,value,headers);
}
export function setView(f,id){
 if(!tools.includes(f.tool))throw Error('Unsupported diagram.');
 if(f.tool==='paths'&&id==='ripple')return {...f,view:id};
 if(!Object.hasOwn(views[f.tool],id))throw Error('Unknown '+f.tool+' view “'+id+'”.');
 if(instruments[f.tool])return instruments[f.tool].setView?.(f,id)??{...f};
 if(f.tool==='why')return {...f,view:id};
 const {view,...rest}=f;
 return {...rest,source:setting(f.source,'style',id,f.tool)};
}
function pathFigure(m,p,style,ctx){
 const width=ctx.width,narrow=width<520;
 const c={...ctx,projection:p,today:p.today,colors:chartColors(m,ctx)};
 if(style==='plans')return (narrow?renderPlansNarrow:renderPlans)(p,c);
 if(style==='tree'){
   const topology=treeProjection(p);
   return narrow?renderOutline(topology,c):renderTree(topology,treeLayout(topology,c),c);
 }
 const ov=style==='agenda'?learningAgendaProjection(m,p):overviewProjection(p);
 const key=p.decisionByName[ctx.selectedKey]?.key||ov.initialSelection?.key;
 const impact=key?decisionImpactProjection(m,p,key):null;
 Object.assign(c,{impact,selectedKey:key,expandedGroups:ctx.expandedGroups||new Set()});
 if(style==='question')return (width<720?renderQuestionLensNarrow:renderQuestionLens)(ov,c);
 if(style==='conditions')return (width<720?renderConditionsNarrow:renderConditions)(ov,c);
 if(style==='agenda')return (narrow?renderLearningAgendaNarrow:renderLearningAgenda)(ov,c);
 return (narrow?renderOverviewNarrow:renderOverview)(ov,c);
}
export function renderFigure(f,ctx,snapshot=inspect(f,ctx.today)){
 const {m,p,view,warnings}=snapshot;
 const c={...ctx,diff:snapshot.diff,edit:false,interactive:!!ctx.live,intent:'native',slide:false};
 let svg;
 switch(f.tool){
 case 'why':svg=(view==='map'?renderDeliveryLens:renderCausalField)(m,projectWhy(m),c,c.diff);break;
 case 'map':{const zones=resolve(m);svg=drawMap(m,zones,readout(m,zones),c);break;}
 case 'paths':svg=pathFigure(m,p,view,c);break;
 case 'roadmap':svg=renderChapter(m,c);break;
 default:svg=instruments[f.tool].render(f,c,snapshot);
 }
 if(!svg||/="(?:NaN|Infinity)"/.test(svg))throw Error('Check the source before rendering this figure.');
 return {svg,warnings,view};
}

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

// The same info string travels in Markdown, the plugin and the CLI.
// Body text stays untouched. Only presentation metadata lives outside the DSL.
const tick=String.fromCharCode(96);
const identifier=/^[a-zA-Z][\w-]{0,63}$/;
export function metadata(f){
 const extra={};
 const {id,from,view,tool}=f;
 if(id!==undefined){
  if(typeof id!=='string'||!identifier.test(id))throw Error('Use a short figure ID starting with a letter.');
  extra.id=id;
 }
 if(from!==undefined){
  if(typeof from!=='string'||!from.split(',').every(s=>/^[a-zA-Z][\w-]{0,63}(?:@[a-f0-9]{8})?$/.test(s)))throw Error('Use comma-separated figure IDs for from.');
  extra.from=from;
 }
 if(view!==undefined){
  if(typeof view!=='string'||!(tool==='paths'&&view==='ripple'||Object.hasOwn(views[tool]||{},view)))throw Error('Unknown '+tool+' view “'+view+'”.');
  extra.view=view;
 }
 for(const key of ['target','level'])if(f[key]!==undefined){
  if(tool!=='timeline'||view!=='forecast'||!Number.isSafeInteger(f[key])||key==='level'&&![50,60,70,75,80,85,90,95].includes(f[key]))throw Error('Invalid forecast '+key+'.');
  extra[key]=f[key];
 }
 return extra;
}
export function parseFence(info){
 const [lang,...words]=info.trim().split(/\s+/);
 if(lang!=='atlas'&&!(lang==='dsl'&&words[0]?.startsWith('tool=')))return null;
 const tool=words.shift()?.replace(/^tool=/,'');
 if(!tools.includes(tool))throw Error('Unknown diagram type “'+(tool||'')+'”.');
 const f={tool};
 for(const word of words){
  const [key,value,...rest]=word.split('=');
  if(!value||rest.length||!['view','id','from','level','target'].includes(key)||Object.hasOwn(f,key))throw Error('Invalid figure attribute “'+word+'”.');
  f[key]=key==='target'||key==='level'?Number(value):value;
 }
 return {tool,...metadata(f)};
}
export function fence(f){
 if(!tools.includes(f.tool))throw Error('Unsupported diagram.');
 let length=3;
 for(const match of f.source.matchAll(/^`+/gm))length=Math.max(length,match[0].length+1);
 const delimiter=tick.repeat(length);
 const attrs=Object.entries(metadata(f)).map(([k,v])=>' '+k+'='+v).join('');
 return delimiter+'atlas '+f.tool+attrs+'\n'+f.source+'\n'+delimiter;
}
function fences(text){
 const ranges=[],opener=/^(`{3,}|~{3,})([^\n]*)\n/gm;
 let start;
 while((start=opener.exec(text))){
  const info=parseFence(start[2]),ticks=start[1];
  const close=new RegExp('^'+ticks[0]+'{'+ticks.length+',}[ \\t]*$','gm');
  close.lastIndex=opener.lastIndex;
  const end=close.exec(text);
  if(!end){
   if(info)throw Error('Close the DSL fence before importing.');
   break;
  }
  if(info){
   const source=text.slice(opener.lastIndex,end.index).replace(/\n$/,'');
   ranges.push({0:text.slice(start.index,close.lastIndex),index:start.index,figure:{...info,source}});
  }
  opener.lastIndex=close.lastIndex;
 }
 return ranges;
}
export const blocks=text=>fences(text.replace(/\r\n/g,'\n')).map(m=>m.figure);
export function toolState(f){
 const state={t:f.source,e:0};
 if(f.tool==='why'||f.tool==='bets')state.v=f.view||(f.tool==='why'?'ost':'board');
 if(f.tool==='timeline'&&f.view==='forecast')Object.assign(state,{view:'forecast',target:f.target,level:f.level});
 return state;
}
export function fromState(id,state){
 if(!tools.includes(id))throw Error('Use a link from a supported Atlas tool.');
 if(typeof state?.t!=='string')throw Error('This link has no readable diagram.');
 const f={tool:id,source:state.t};
 if(id==='why')f.view=state.v==='map'?'map':'ost';
 if(id==='bets')f.view=state.v==='quadrant'?'quadrant':'board';
 if(id==='timeline'&&state.view==='forecast')Object.assign(f,metadata({tool:id,view:'forecast',target:state.target,level:state.level}));
 return f;
}
export async function readSource(text,tool){
 if(!text.trim())throw Error('Paste source, a fenced block or a tool link first.');
 if(/^https?:\/\/\S+$/i.test(text.trim())){
   const u=new URL(text.trim()),id=u.pathname.split('/').filter(Boolean).at(-1);
   return fromState(id,await decodeHash(u.hash.slice(1)));
 }
 const found=blocks(text);
 if(found.length>1)throw Error('Choose one fenced figure at a time.');
 if(found.length)return found[0];
 if(/^`{3,}dsl\s+tool=/m.test(text))throw Error('Close the DSL fence before importing.');
 const simple=text.trim().match(/^```(dsl|why|map|paths|roadmap|timeline|tree|bets|wardley|case)?\s*\n([\s\S]*)\n```$/i);
 if(simple)return {tool:!simple[1]||simple[1].toLowerCase()==='dsl'?tool:simple[1].toLowerCase(),source:simple[2]};
 return {tool,source:text};
}

export function markdown(d){
 if(!d.brief)return fence(d.figures[0]);
 return [d.subtitle,'# '+d.title,d.lead,
  ...d.figures.flatMap(f=>['## '+f.heading,f.body,fence(f),f.caption]),
  d.closing&&'<!-- atlas:closing -->\n'+d.closing].filter(Boolean).join('\n\n');
}
// Read only the prose around fenced ranges so heading-like lines in a model
// cannot split its source. JSON is the lossless format for arbitrary prose.
export function readBrief(raw){
 const text=raw.replace(/\r\n/g,'\n');
 const ranges=fences(text);
 if(!ranges.length)return null;
 const front=text.slice(0,ranges[0].index);
 const heading=/^# (.*)$/m.exec(front);
 if(!heading)return null;
 const startOfSection=s=>s.search(/^## .*$/m);
 const first=startOfSection(front);
 if(first<heading.index)return null;
 const meta={brief:true,subtitle:front.slice(0,heading.index).trim(),title:heading[1],
  lead:front.slice(heading.index+heading[0].length,first).trim(),closing:''};
 let section=front.slice(first);
 const figures=ranges.map(({figure:f},i)=>{
  const m=ranges[i],next=ranges[i+1];
  const after=text.slice(m.index+m[0].length,next?.index);
  const end=next?startOfSection(after):after.indexOf('<!-- atlas:closing -->');
  if(next&&end<0)throw Error('Add a ## section heading before each figure.');
  const [title,...body]=section.split('\n');
  section=after.slice(end);
  if(!next&&end>=0)meta.closing=section.slice('<!-- atlas:closing -->'.length).trim();
  return {...f,heading:title.slice(3),body:body.join('\n').trim(),caption:(end<0?after:after.slice(0,end)).trim()};
 });
 return {figures,meta};
}
