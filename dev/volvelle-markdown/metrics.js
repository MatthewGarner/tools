import {references,calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {drawCalculation} from '../../volvelle/metric-decision-view.js';

// Per-plugin, scoped to mounted trees. A missing path must never resolve to
// another file with the same basename. Never enumerate the vault or fetch URLs.
export function metricReader(app){
 const active=new Set(),off=[];
 const moved=new Map();
 let revision=0,watched=new Set(),queued=false,session={};
 const key=path=>path?.replace(/\.md$/i,'');
 const body=s=>s.replace(/\r\n?/g,'\n').replace(/\n$/,'');
 function refresh(){
  revision++;
  if(queued)return;
  queued=true;
  queueMicrotask(()=>{queued=false;if(active.size)run(revision)});
 }
 async function run(ticket){
  const current=[...active],docs=new Map();
  watched=new Set(current.map(a=>a.path));
  for(const path of watched){
   if(ticket!==revision)return;
   const file=path&&app.vault.getFileByPath(path+'.md');
   let sources=[];
   if(file){
    try{sources=calculationsIn(await app.vault.cachedRead(file))}
    catch{/* An unreadable note supplies no verified inputs. */}
   }
   if(ticket!==revision)return;
   docs.set(path,sources);
   for(const block of sources){
    let refs;
    try{refs=references(block)}catch{continue}
    for(const row of refs)if(row.note&&watched.size<32)watched.add(row.note);
   }
  }
  const results=resolveCalculations(docs,session);
  for(const path of moved.keys())if(!watched.has(path))moved.delete(path);
  for(const item of current){
   // An unsaved edit must not inherit a neighbouring block's connections.
   const entry=results.find(e=>e.path===item.path&&e.tool===item.tool&&body(e.source)===body(item.source))??
    resolveCalculations(new Map([[item.path,[item]]]))[0];
   drawCalculation(item.host,entry,{moved,review:item.review});
  }
 }
 function subscribe(){
  for(const name of ['create','modify','rename','delete']){
   const ref=app.vault.on(name,(file,old)=>{
    const from=key(old),to=key(file.path);
    // Only remember a move observed for an explicit dependency. Never
    // fetch the new path until the author has reviewed and saved it.
    if(name==='rename'&&watched.has(from)&&/\.md$/i.test(file.path))moved.set(from,to);
    if(name==='create'||name==='rename')moved.delete(to);
    if(watched.has(to)||from&&watched.has(from))refresh();
   });
   off.push(()=>app.vault.offref(ref));
  }
 }
 return (source,el,ctx,tool,review)=>{
  const host=el.ownerDocument.createElement('div');
  el.replaceChildren(host);
  if(!active.size)subscribe();
  const item={source,host,path:key(ctx.sourcePath),tool,review};
  active.add(item);refresh();
  return ()=>{
   active.delete(item);
   if(active.size){refresh();return}
   revision++;watched.clear();moved.clear();session={};
   for(const stop of off.splice(0))stop();
  };
 };
}
