import {metadata,tools,format,readBrief,blocks,readSource} from './notation.js';
import {calculated} from '../assets/figure-fence.js';
import {decodeHash} from '../assets/series.js';

// A lightweight revision marker for change detection. The DSL is always
// authoritative. Nothing is copied across figures without an explicit edit.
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

export function cleanDraft(raw){
 if(raw?.format!=='volvelle/1'||!Array.isArray(raw.figures)||!raw.figures.length||(!raw.brief&&raw.figures.length!==1))throw Error('Choose a Volvelle file with one figure or a sequence.');
 const pick=(obj,fields)=>Object.fromEntries(fields.map(k=>[k,typeof obj[k]==='string'?obj[k]:'']));
 const figures=raw.figures.map(f=>{
  if(!tools.includes(f?.tool)||typeof f.source!=='string')throw Error('The file contains an unsupported figure.');
  return {...pick(f,['source','caption','body','heading']),tool:f.tool,...metadata(f)};
 });
 return {figures:validate(figures),meta:{brief:!!raw.brief,...pick(raw,['title','lead','subtitle','closing'])}};
}

// URLs contribute only their fragment. Importing a shared link never requests
// the linked page or persists any of its contents.
export async function readDocument(raw,tool){
 const text=raw.trim();
 if(text.startsWith('{'))return cleanDraft(JSON.parse(text));
 const link=/^(?:https?:\/\/[^/]+)?\/volvelle\/?#open\/(\S+)$/i.exec(text);
 if(link)return cleanDraft(await decodeHash(link[1]));
 const brief=readBrief(raw);
 if(brief)return cleanDraft({format,...brief.meta,figures:brief.figures});
 const figures=blocks(raw);
 if(!figures.length){
  if(/^ {0,3}(?:`{3,}|~{3,})[ \t]*volvelle/m.test(raw)&&calculated(raw))throw Error('This is a linked decision. Open it in Decision tree.');
  const f=await readSource(raw,tool);
  if(!tools.includes(f.tool))throw Error('Supply a tool name for plain DSL.');
  figures.push(f);
 }
 return cleanDraft({format,brief:figures.length>1,figures});
}
