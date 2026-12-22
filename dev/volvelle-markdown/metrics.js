import {references,resolveCalculations} from '../../volvelle/metric-decision.js';
import {readBlocks,noteTrace} from './trace.js';
import {drawCalculation,clearRanges} from '../../volvelle/metric-decision-view.js';
import {offerSlide} from './calculation-slide.js';
import {acquireFonts,releaseFonts} from './fonts.js';

// A mounted block's authored text is immutable. Its inputs, consumers and
// repair suggestions can still change. Keep the DOM (and keyboard focus)
// when the only event was a prose edit or an unrelated calculation.
function presentation(entry,moved){
 const links=entry.refs??[...entry.model?.rows.values()??[]].filter(r=>r.mode).map(r=>[
  r.mode,r.result?.value,r.result?.issue,r.latest,r.retained,r.unverified,r.target?.model?.root,
  moved.get(r.note)
 ]);
 return JSON.stringify([entry.source,entry.error,entry.usedBy,links,entry.refs?.map(r=>moved.get(r.note))]);
}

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
  const current=[...active],docs=new Map(),places=[];
  watched=new Set(current.map(a=>a.path));
  for(const path of watched){
   if(ticket!==revision)return;
   const file=path&&app.vault.getFileByPath(path+'.md');
   let sources=[];
   if(file){
    try{sources=readBlocks(await app.vault.cachedRead(file),file,places)}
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
  const trace=noteTrace(app,results,places,docs,()=>ticket===revision);
  const identity=e=>JSON.stringify([e.path,e.tool,body(e.source)]);
  const bySource=new Map(results.map(entry=>[identity(entry),entry]));
  for(const path of moved.keys())if(!watched.has(path))moved.delete(path);
  for(const item of current){
   // An unsaved edit must not inherit a neighbouring block's connections.
   const saved=bySource.get(identity(item));
   const entry=saved??
    resolveCalculations(new Map([[item.path,[item]]]))[0];
   // The controls in a retained figure must use the latest calculation
   // graph when starting a trial. A review already open keeps its ticket.
   const trial=item.trial??={};
   Object.assign(trial,{
    documents:docs,label:'Apply to note',
    scope:'This review covers open calculations and their linked notes. Applying it changes one number in this note.',
    offer(){
     if(revision!==ticket)throw Error('The inputs changed. Review the latest source.');
     const offer=item.review?.();
     if(!offer||offer.body!==entry.source)return;
     return draft=>{
      if(ticket!==revision||!active.has(item))throw Error('The inputs changed. Review the latest source.');
      return offer.save(draft.source);
     };
    }
   });
   const stamp=(saved?'':'draft:')+presentation(entry,moved);
   const panel=item.host.shadowRoot?.querySelector('.rehearse');
   const interrupted=panel?.querySelector('input:not(:disabled)');
   if(item.stamp===stamp&&(!panel||interrupted)){
    trace(item,entry);
    const ranges=item.host.shadowRoot?.querySelector('.ranges');
    for(const section of [panel,ranges])section?.dispatchEvent(new item.host.ownerDocument.defaultView.Event('calculations-changed'));
    continue;
   }
   item.stamp=stamp;
   item.inputs=[];
   trial.trace=(el,ref)=>item.inputs.push({el,ref});
   const unresolved=(el,ref)=>item.inputs.push({el,ref,problem:true});
   // As in the local Markdown editor, replace the text-only footer with
   // direct links to each verified location, including distinct pins.
   const shown=entry.usedBy?.length?{...entry,usedBy:[]}:entry;
   drawCalculation(item.host,shown,{moved,review:item.review,trial,unresolved});
   offerSlide(item.host,entry);
   trace(item,entry);
   if(interrupted){
    const alert=item.host.ownerDocument.createElement('p');
    alert.setAttribute('role','status');
    alert.textContent='The open calculations changed. Review your trial value '+interrupted.value+' again before applying.';
    item.host.shadowRoot.querySelector('article')?.prepend(alert);
   }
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
  acquireFonts(el.ownerDocument);
  const host=el.ownerDocument.createElement('div');
  el.replaceChildren(host);
  if(!active.size)subscribe();
  const item={source,host,path:key(ctx.sourcePath),tool,review};
  active.add(item);refresh();
  return ()=>{
   clearRanges(item.host);
   releaseFonts(el.ownerDocument);
   active.delete(item);
   if(active.size){refresh();return}
   revision++;watched.clear();moved.clear();session={};
   for(const stop of off.splice(0))stop();
  };
 };
}
