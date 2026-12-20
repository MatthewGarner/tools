import {metric,metricsIn,calculate} from '../../volvelle/metrics.js';
import {drawMetric} from '../../volvelle/metric-view.js';

// Per-plugin, scoped to mounted trees. A missing path must never resolve to
// another file with the same basename. Never enumerate the vault or fetch URLs.
export function metricReader(app){
 const active=new Set(),off=[];
 const verified=new Map();
 let revision=0,watched=new Set(),queued=false;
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
    try{sources=metricsIn(await app.vault.cachedRead(file))}
    catch{/* An unreadable note supplies no verified inputs. */}
   }
   if(ticket!==revision)return;
   docs.set(path,sources);
   for(const block of sources){
    let parsed;
    try{parsed=metric(block)}catch{continue}
    for(const row of parsed.rows.values())if(row.note&&watched.size<32)watched.add(row.note);
   }
  }
  const results=calculate(docs,verified);
  for(const item of current){
   // An unsaved edit must not inherit a neighbouring block's connections.
   const entry=results.find(e=>e.path===item.path&&body(e.source)===body(item.source))??
    calculate(new Map([[item.path,[item.source]]]))[0];
   drawMetric(item.host,entry);
  }
 }
 function subscribe(){
  for(const name of ['create','modify','rename','delete']){
   const ref=app.vault.on(name,(file,old)=>{
    if(watched.has(key(file.path))||old&&watched.has(key(old)))refresh();
   });
   off.push(()=>app.vault.offref(ref));
  }
 }
 return (source,el,ctx)=>{
  const host=el.ownerDocument.createElement('div');
  el.replaceChildren(host);
  if(!active.size)subscribe();
  const item={source,host,path:key(ctx.sourcePath)};
  active.add(item);refresh();
  return ()=>{
   active.delete(item);
   if(active.size){refresh();return}
   revision++;watched.clear();verified.clear();
   for(const stop of off.splice(0))stop();
  };
 };
}
