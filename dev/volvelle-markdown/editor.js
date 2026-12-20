import {styleEditor} from './style.js';
import {draftSource,lf,sourceKeys} from './draft.js';
import {el,action,reviewActions} from './review.js';

// Keep this outside the reflowing instrument. A resize must never discard a
// half-written source edit or swap the version under an open review.
export function draftPanel(host,panel,figure,review,{engine,name,validate,redraw,controls,summary,readSource,portable}){
 const original={source:review?.body??lf(figure.source)};
 let current=original;
 const history=[];
 let invalidOriginal=false;
 if(portable)try{validate(original.source)}catch{invalidOriginal=true}
 const box=el(host,'section');box.className='trial draft';
 const extra=controls?.(box,{el,action,read:()=>current.source,commit,lock});
 const editor=el(box,'details');
 el(editor,'summary','Edit source');
 el(editor,'p','Edit the source or paste one block. Copies include source comments.').className='sub';
 const input=el(editor,'textarea');input.rows=8;input.spellcheck=false;
 input.setAttribute('aria-label',name+' source');
 const issue=el(editor,'div');issue.setAttribute('role','alert');
 const apply=action(editor,'Update draft',()=>{
  try{
   const source=readSource?readSource(input.value):draftSource(input.value,figure);
   validate(source,original.source);
   commit({source});
  }catch(error){showError(error)}
 });
 const showError=sourceKeys(input,apply,issue);
 const cancel=action(editor,'Discard typing',()=>{sync();input.focus()});
 // Reuse the loaded family so opening Style never pulls in another engine.
 const style=styleEditor(box,{el,action,pending:lock,
  read:()=>engine.readBrand({...figure,source:current.source}),
  commit:profile=>{
   const {source}=engine.withBrand({...figure,source:current.source},profile);
   if(source!==current.source){validate(source,current.source);commit({source})}
   else{style.refresh();lock()}
  }});
 const footer=el(box,'footer');
 const undo=action(footer,'Undo',()=>{
  current=history.pop();sync();redraw();
 });
 const reset=action(footer,'Reset draft',()=>commit(original));
 const refresh=reviewActions(box,footer,{...figure,...original},review,()=>current.source,
  ()=>summary?.(original.source,current.source),portable,()=>commit(original));
 function lock(){
  const typing=input.value!==current.source;
  const editing=extra?.dirty()??false;
  const styling=style.dirty();
  const busy=typing||editing||styling;
  style.lock(typing||editing);
  extra?.lock(typing||styling);
  input.disabled=editing||styling;
  panel.inert=busy;
  apply.disabled=cancel.disabled=!typing;
  undo.disabled=busy||!history.length;
  reset.disabled=busy||current.source===original.source;
  refresh(busy||(invalidOriginal&&current===original),busy?'Update or discard your edits to continue.':'');
 }
 function sync(){
  input.value=current.source;input.removeAttribute('aria-invalid');issue.textContent='';
  extra?.sync();style.refresh();lock();
 }
 // A move already redrew the live instrument. Keep its selection, keyboard
 // focus and pointer behaviour while recording one reversible draft step.
 function commit(next,draw=true){
  if(next.source!==current.source){
   history.push(current);
   if(history.length>40)history.shift();
  }
  current=next;sync();
  if(draw)redraw();
 }
 input.oninput=()=>{issue.textContent='';lock()};
 sync();
 return {read:()=>current,commit};
}
