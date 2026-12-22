import {fences} from '../../volvelle/diagrams/fences.js';
import {calculationInfo} from '../../volvelle/metric-info.js';

// A replacement owns the host immediately, even while its renderer loads.
// A stale completion or late disposer must never touch the new diagram.
export function createReader(parseFence,prepare){
 const active=new WeakMap();
 function show(host,figure,issue,review){
  active.get(host)?.();
  let disposed=false,clear;
  function dispose(){
   if(disposed)return;
   disposed=true;
   active.delete(host);
   clear?.();
  }
  active.set(host,dispose);
  const fail=error=>{
   if(disposed)return;
   clear?.();
   clear=sourceBlock(host,figure.source,error?.message||String(error));
  };
  const display=paint=>{
   if(disposed)return;
   clear?.();
   clear=paint(host,figure,fail,review);
  };
  try{
   if(issue!==undefined)fail(issue);
   else{
    const ready=prepare(figure.tool);
    if(typeof ready==='function')display(ready);
    else{
     clear=sourceBlock(host,figure.source);
     ready.then(display).catch(fail);
    }
   }
  }catch(error){fail(error)}
  return dispose;
 }
 function mount(host,info,source,review){
  const header=info.trim();
  if(fences.includes(header))return show(host,{tool:header,source},undefined,review);
  let calc;
  try{calc=calculationInfo(header,source)}catch(error){return show(host,{source},error)}
  if(calc)return show(host,{tool:'calculation',source,index:0,group:{records:[{...calc,source}]}});
  const family=/^volvelle\b/.test(header);
  let meta;
  try{meta=header==='volvelle'?null:parseFence(header)}
  catch(error){return show(host,{source},error)}
  if(!meta)return show(host,{source},family?
   'Name the diagram in the fence. Use “volvelle-paths” if this preview hides the fence attributes.':'');
  return show(host,{...meta,source},undefined,review);
 }
 // Collect references before drawing. The offline adapter renders
 // synchronously, so a decision may have to read a later block.
 function enhance(root=document){
  const undo=[],items=[],group={records:[]};
  for(const code of root.querySelectorAll('pre > code:only-child')){
   const pre=code.parentElement;
   const alias=[...code.classList].find(c=>/^language-volvelle-/.test(c));
   const info=(code.dataset.info??pre.dataset.info??alias?.slice('language-'.length)??'').trim();
   if(!/^(?:volvelle(?:-|\s)|dsl\s+tool=)/.test(info))continue;
   const source=code.textContent;let calc=null;
   try{calc=calculationInfo(info,source)}catch{/* mount shows the new name */}
   const index=calc?group.records.push({...calc,source})-1:-1;
   items.push({pre,info,source,index});
  }
  for(const {pre,info,source,index} of items){
   const host=pre.ownerDocument.createElement('div');
   if(pre.id)host.id=pre.id;
   pre.replaceWith(host);
   const dispose=index<0?mount(host,info,source):show(host,{tool:'calculation',source,group,index});
   // Restore the original highlighted DOM and any listeners on disposal.
   undo.push(()=>{dispose();host.replaceWith(pre)});
  }
  return ()=>{for(const restore of undo.splice(0))restore()};
 }
 return {mount,mountFigure:(host,figure)=>show(host,figure),enhance};
}

function sourceBlock(host,source,message){
 const doc=host.ownerDocument;
 const pre=doc.createElement('pre'),code=doc.createElement('code');
 // Long source lines must not widen the page while a chunk is missing.
 pre.style.overflow='auto';
 code.textContent=source;
 pre.append(code);
 host.replaceChildren(pre);
 let warning;
 if(message){
  warning=doc.createElement('p');
  warning.textContent=message;
  warning.setAttribute('role','alert');
  host.prepend(warning);
 }
 return ()=>{warning?.remove();pre.remove()};
}
