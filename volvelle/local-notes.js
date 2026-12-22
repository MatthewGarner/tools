// This editor knows exactly the note names supplied to it. No basename
// fallback or file discovery. Internal paths do not carry the .md suffix.
import {validReference,claimedID} from './metrics.js';
import {markdownBlock} from '../assets/markdown-block.js';

export function notePath(name){
 const path=name.trim().replace(/\.md$/i,'');
 if(!path||!validReference(path,'note'))throw Error('Use a name such as Demand or Team/Demand without a leading slash.');
 return path;
}

export function addNotes(notes,files){
 const updated=new Map(notes);
 for(const {name,text} of files){
  const path=notePath(name);
  if(updated.has(path))throw Error('“'+path+'” already exists. Give each note a distinct path.');
  updated.set(path,text);
 }
 if(updated.size>32)throw Error('Open up to 32 notes at a time.');
 return updated;
}

// Textareas always present LF. Keep original line endings on either side of
// a manual edit, even if one pasted section used different terminators.
const lf=s=>s.replace(/\r\n?/g,'\n');
export function editText(raw,next){
 if(!raw.includes('\r'))return next;
 const old=lf(raw);
 if(old===next)return raw;
 let start=0,end=0;
 while(old[start]===next[start])start++;
 while(end<Math.min(old.length,next.length)-start&&old.at(-1-end)===next.at(-1-end))end++;
 function rawIndex(offset){
  let n=0;
  for(let i=0;i<offset;i++)if(raw[n++]==='\r'&&raw[n]==='\n')n++;
  return n;
 }
 const insert=next.slice(start,next.length-end).replaceAll('\n',raw.match(/\r\n?|\n/)[0]);
 return raw.slice(0,rawIndex(start))+insert+raw.slice(rawIndex(old.length-end));
}

const refs=e=>[...(e.refs??e.model?.rows.values()??[])].filter(r=>r.mode);
const address=(path,id)=>JSON.stringify([path,id]);

// Index consumers by figure, rather than title. Two decisions can have
// identical names and two notes may use the same local ID.
export function connections(entries){
 const inputs=new Map(),users=new Map();
 for(const e of entries){
  if(e.tool==='decision')continue;
  const id=claimedID(e);
  if(!id)continue;
  const k=address(e.path,id);
  inputs.set(k,inputs.has(k)?null:e);
 }
 const source=(entry,ref)=>inputs.get(address(ref.note||entry.path,ref.id));
 for(const e of entries)for(const ref of refs(e)){
  const target=source(e,ref);
  if(!target)continue;
  if(!users.has(target))users.set(target,[]);
  users.get(target).push({entry:e,ref});
 }
 return {source,users};
}

// Follow only the explicit links reachable from this note. Keep pins
// and saved literals intact. Fresh local IDs disambiguate external inputs.
export function collectFigures(entries,path){
 const {source}=connections(entries);
 const group=entries.filter(e=>e.path===path),seen=new Set(group),ids=new Map(),used=new Set();
 if(!group.length)throw Error('Add a metric or linked decision first.');
 for(const e of group)if(e.model?.id){
  ids.set(e,e.model.id);used.add(e.model.id);
 }
 for(const entry of group){
  if(entry.error||entry.unverified||entry.result?.issue)
   throw Error('Resolve errors and unverified values before combining figures.');
  for(const ref of refs(entry)){
   const target=source(entry,ref);
   if(!target||ref.issue||ref.unverified)
    throw Error('Include the matching source for '+ref.id+' first, even if it is pinned.');
   if(seen.has(target))continue;
   const prefix=target.model.id;
   let id=prefix;
   for(let n=2;used.has(id);n++)id=prefix.slice(0,63-String(n).length)+'-'+n;
   used.add(id);ids.set(target,id);
   group.push(target);seen.add(target);
  }
 }
 if(group.length>32)throw Error('A combined note can hold up to 32 calculations. Download the notes separately.');
 const markdown=group.map(entry=>{
  const lines=entry.source.split('\n');
  for(const ref of refs(entry).reverse()){
   const old='[['+ref.note+'#'+ref.id+']]';
   const line=lines[ref.i],end=ref.end??line.trimEnd().length;
   if(line.slice(end-old.length,end)!==old)throw Error('Reopen the note to refresh its references.');
   lines[ref.i]=line.slice(0,end-old.length)+'[[#'+ids.get(source(entry,ref))+']]'+line.slice(end);
  }
  if(entry.path!==path){
   const i=lines.findIndex(s=>/^\s*id:/.test(s));
   lines[i]='id: '+ids.get(entry);
  }
  return markdownBlock(entry.tool==='decision'?'volvelle tree':'volvelle-metrics',lines.join('\n'));
 }).join('\n\n')+'\n';
 return {markdown,count:group.length,notes:[...new Set(group.map(e=>e.path))]};
}
