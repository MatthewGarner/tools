// A lightweight revision marker for change detection. The DSL is always
// authoritative. Nothing is copied across figures without an explicit edit.
import {metadata,tools,inspect} from './library.js';
import {flatten,reviseItem} from './controls.js';
import {editLabel} from '../map/edit-targets.js';

export function revision({source}){
 let h=2166136261;
 for(const ch of source.replace(/\r\n/g,'\n'))h=Math.imul(h^ch.codePointAt(0),16777619);
 return (h>>>0).toString(16).padStart(8,'0');
}
export const upstream=f=>(f.from||'').split(',').filter(Boolean).map(part=>{
 const [id,seen]=part.split('@');
 return {id,seen};
});
export function links(figures){
 const index=new Map();
 for(const [i,f] of figures.entries()){
  if(f.id&&index.has(f.id))throw Error('Duplicate figure ID “'+f.id+'”.');
  if(f.id)index.set(f.id,i);
 }
 return figures.flatMap((f,to)=>upstream(f).map(({id,seen})=>{
  const from=index.get(id);
  return {id,from,to,status:from==null?'missing':seen===revision(figures[from])?'reviewed':'review'};
 }));
}
function validate(figures){
 const edges=links(figures),active=new Set(),done=new Set();
 function visit(i){
  if(done.has(i))return;
  if(active.has(i))throw Error('A connection would lead back to the same figure.');
  active.add(i);
  for(const edge of edges)if(edge.to===i&&edge.from!=null)visit(edge.from);
  active.delete(i);done.add(i);
 }
 figures.forEach((_,i)=>visit(i));
 return figures;
}
export function disconnect(f,id){
 const {from,...next}=f;
 const keep=(from||'').split(',').filter(s=>s.split('@')[0]!==id).join(',');
 return keep?{...next,from:keep}:next;
}
export function connect(figures,from,to){
 if(!figures[from]||!figures[to]||from===to)throw Error('Choose two different figures.');
 const next=figures.slice(),source={...next[from]};
 if(!source.id){
  const used=new Set(figures.flatMap(f=>[f.id,...upstream(f).map(r=>r.id)]));
  let id=source.tool;
  for(let i=2;used.has(id);i++)id=source.tool+'-'+i;
  source.id=id;
 }
 next[from]=source;
 const target=disconnect(next[to],source.id);
 next[to]={...target,from:[target.from,source.id+'@'+revision(source)].filter(Boolean).join(',')};
 return validate(next);
}

export function choices(parent,child){
 const a=inspect(parent).m,b=inspect(child).m;
 if(parent.tool==='why'&&child.tool==='map'){
  return {label:'Use an assumption as a point label',values:flatten(a.outcomes).filter(n=>n.kind==='assumption').map(n=>n.label),targets:b.items.map(t=>t.label)};
 }
 if(parent.tool==='map'&&child.tool==='paths'){
  return {label:'Use a test as the learning plan',values:a.items.flatMap(t=>t.fields.filter(f=>f.key.toLowerCase()==='test').map(f=>f.val)),targets:b.decisions.map(d=>d.name+' · '+(d.learn||d.question||''))};
 }
}
export function adopt(parent,child,valueIndex,targetIndex){
 const options=choices(parent,child),value=options?.values[valueIndex];
 if(!value||options.targets[targetIndex]==null)throw Error('Select a source and destination.');
 if(child.tool==='paths')return reviseItem(child,targetIndex,'learn',value);
 const item=inspect(child).m.items[targetIndex],lines=child.source.split('\n');
 lines[item.srcLine]=editLabel(lines[item.srcLine],item.label,value);
 const source=lines.join('\n'),after=inspect({...child,source}).m.items[targetIndex];
 if(after?.label!==value||after.x!==item.x||after.y!==item.y||JSON.stringify(after.fields)!==JSON.stringify(item.fields))throw Error('This label changes Map syntax. Edit the point directly.');
 return source;
}

export function cleanDraft(raw){
 if(raw?.format!=='atlas/1'||!Array.isArray(raw.figures)||!raw.figures.length||(!raw.brief&&raw.figures.length!==1))throw Error('Choose an Atlas file with one figure or a sequence.');
 const pick=(obj,fields)=>Object.fromEntries(fields.map(k=>[k,typeof obj[k]==='string'?obj[k]:'']));
 const figures=raw.figures.map(f=>{
  if(!tools.includes(f?.tool)||typeof f.source!=='string')throw Error('The file contains an unsupported figure.');
  return {...pick(f,['source','caption','body','heading']),tool:f.tool,...metadata(f)};
 });
 return {figures:validate(figures),meta:{brief:!!raw.brief,...pick(raw,['title','lead','subtitle','closing'])}};
}
