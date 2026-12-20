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
  const family=header.match(/^(atlas|volvelle)\b/)?.[1];
  let meta;
  try{meta=header===family?null:parseFence(header)}
  catch(error){return show(host,{source},error)}
  if(!meta)return show(host,{source},family?
   'Name the diagram in the fence. Use “'+family+'-paths” if this preview hides the fence attributes.':'');
  return show(host,{...meta,source},undefined,review);
 }
 return {mount,mountFigure:(host,figure)=>show(host,figure)};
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
