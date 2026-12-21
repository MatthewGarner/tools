import {pendingSurface} from '../volvelle/diagrams/pending.js';
import {choice} from '../volvelle/diagrams/boundary.js';
import {boundaryDraft,previewBoundary} from './boundary-draft.js';

export function mountBoundary(host,{block,markdown,current,commit,showSource,challenge}){
 const doc=host.ownerDocument;
 function add(parent,tag,text='',cls=''){
  const el=doc.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);
  return el;
 }
 function button(parent,text,click){
  const el=add(parent,'button',text);
  el.type='button';el.onclick=click;
  return el;
 }
 const box=add(host,'article','','boundary-edit');
 box.tabIndex=-1;
 const controls=add(box,'div','','be-controls');
 const action=()=>{if(current())showSource(block.start+1)};
 let draft;
 try{draft=boundaryDraft(block)}
 catch(error){
  add(controls,'strong','Check this decision boundary');
  add(controls,'p',error.message).setAttribute('role','alert');
  button(controls,'Find in source ↓',action);
  return ()=>box.remove();
 }
 const track=add(controls,'label','','be-track');
 const heading=add(track,'span'),amount=add(track,'b');
 const range=add(track,'input');
 range.type='range';range.min='0';range.max='100';range.step='any';
 const actions=add(controls,'div','','bar');
 const edit=button(actions,'Edit options',()=>toggle(editor.hidden));
 edit.setAttribute('aria-expanded','false');
 const explore=button(actions,'Would a test help?',async()=>{
  if(!current()||explore.disabled)return;
  explore.disabled=true;
  try{await challenge(draft.model,explore)}
  catch(e){issue.textContent=e.message}
  finally{explore.disabled=false}
 });
 explore.setAttribute('aria-haspopup','dialog');
 const editor=add(controls,'div','','be-editor');
 editor.hidden=true;
 const fields=add(editor,'div','','be-pair');
 add(editor,'p','Enter outcomes in '+draft.model.unit+'. Use the same amount in both columns for a fixed result.');
 const rows=add(editor,'div');
 const extra=button(editor,'Add option',()=>{
  draft.rows.push({name:'',first:'',second:''});
  drawRows();preview();
  rows.lastElementChild.querySelector('input').focus();
 });
 const issue=add(controls,'p','','be-issue');
 issue.setAttribute('role','alert');
 const review=add(controls,'div','','be-review');
 const outcome=add(review,'strong','','be-outcome');
 outcome.setAttribute('role','status');
 const hint=add(review,'p');
 const changes=add(review,'div','','bar');
 const apply=button(changes,'Apply change',()=>{
  if(!current()||!proposed)return;
  commit(proposed.markdown);
 });
 apply.className='main-action';
 button(changes,'Discard trial',()=>{
  draft=boundaryDraft(block);drawEditor();preview();
  range.focus({preventScroll:true});
 });
 const paper=add(box,'div','','be-chart');
 const plot=pendingSurface(paper);
 button(add(box,'footer'),'Find in source ↓',action);

 let proposed,token;
 function field(parent,label,obj,key){
  const wrap=add(parent,'label');
  add(wrap,'span',label);
  const el=add(wrap,'input');
  el.type='text';el.maxLength=240;el.autocomplete='off';el.value=obj[key];
  el.oninput=()=>{
   obj[key]=el.value;
   if(obj===draft)updateLabels();
   preview();
  };
  return el;
 }
 function drawEditor(){
  fields.replaceChildren();
  field(fields,'First outcome',draft,'first');
  field(fields,'Other outcome',draft,'second');
  token=field(fields,'Chance of first outcome (% or fraction)',draft,'chance');
  drawRows();
 }
 function updateLabels(){
  for(const pair of rows.children){
   const [,a,b]=pair.querySelectorAll('label span');
   a.textContent=draft.first.trim()||'First outcome';
   b.textContent=draft.second.trim()||'Other outcome';
  }
 }
 function drawRows(){
  rows.replaceChildren();
  draft.rows.forEach((row,i)=>{
   const line=add(rows,'div','','be-option');
   const header=add(line,'div','','be-name');
   field(header,'Option '+(i+1),row,'name');
   if(draft.rows.length>2){
    const remove=button(header,'Remove',()=>{
     draft.rows.splice(i,1);drawRows();preview();
     (rows.children[i]?.querySelector('input')??extra).focus();
    });
    remove.setAttribute('aria-label','Remove option '+(i+1));
   }
   for(const key of ['first','second'])field(line,draft[key],row,key);
  });
  extra.hidden=draft.rows.length>=6;
 }
 function toggle(open){
  editor.hidden=!open;
  edit.textContent=open?'Close options':'Edit options';
  edit.setAttribute('aria-expanded',String(open));
  if(open)fields.querySelector('input').focus({preventScroll:true});
 }
 function render(m){
  const p=m.probability;
  heading.textContent='Chance of '+m.first;
  amount.textContent=p.exact.length>15?p.short:p.label;
  range.setAttribute('aria-label',heading.textContent);
  range.setAttribute('aria-valuetext',p.label);
  range.value=100*p.chance;
  const winner=m.rows.find(row=>m.winners.includes(row.name));
  outcome.textContent=choice(m.winners)+' · Expected '+m.unit+' '+winner.expectedText;
  plot.set(m);
 }
 function preview(){
  proposed=null;issue.textContent='';
  let next;
  try{
   next=previewBoundary(markdown,block,draft);
   if(next.markdown!==markdown)proposed=next;
  }catch(e){issue.textContent=e.message}
  const changed=!next||!!proposed;
  review.hidden=!changed;
  apply.hidden=!proposed;
  explore.hidden=changed||draft.model.min||!challenge;
  hint.textContent=proposed?'Preview only. Apply this change to your working copy. Undo restores the previous Markdown.':'';
  paper.hidden=outcome.hidden=!next;
  if(next)render(next.model);
 }
 function change(percent){
  draft.chance=token.value=Math.max(0,Math.min(100,percent))+'%';
  preview();
 }
 range.oninput=()=>change(Math.round(range.valueAsNumber));
 range.onkeydown=e=>{
  const p=Number(range.valueAsNumber.toFixed(12));
  const value={Home:0,End:100,ArrowLeft:Math.ceil(p)-1,ArrowDown:Math.ceil(p)-1,
   ArrowRight:Math.floor(p)+1,ArrowUp:Math.floor(p)+1}[e.key];
  if(typeof value==='number'){e.preventDefault();change(value)}
 };
 drawEditor();
 preview();
 return ()=>{plot.dispose();box.remove()};
}
