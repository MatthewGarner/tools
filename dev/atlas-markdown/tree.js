import {decision,control,move,working,styled} from './tree-model.js';
import {styleEditor} from './style.js';
import {fence} from '../../atlas/notation.js';
import {changeSpan,draftSource,lf} from './draft.js';
export {default as css} from './tree.css';

// The mounted figure is immutable. Each open gets a fresh local branch.
// Paint the real reading layout with the edited source, including its warnings.
export function mount(host,figure,paint,review){
 if(review)figure={...figure,source:review.body};
 const doc=host.ownerDocument;
 const el=(parent,name,text)=>{
  const node=doc.createElement(name);
  if(text!==undefined)node.textContent=text;
  parent.append(node);
  return node;
 };
 const action=(parent,text,fn)=>{
  const b=el(parent,'button',text);
  b.type='button';b.onclick=fn;
  return b;
 };
 const first=decision(figure.source);
 let result=first,source=figure.source,selected=0,base,from,track;
 const undo=[];
 const box=el(host,'section');box.className='trial';
 const header=el(box,'header');
 const label=el(header,'strong'),value=el(header,'span'),amount=el(value,'output');
 const unit=el(value,'small','Expected value');
 header.setAttribute('aria-live','polite');
 const original=el(box,'p');original.className='sub';
 const controls=el(box,'div');controls.className='inputs';
 const field=el(controls,'label');
 const name=el(field,'span','Test an assumption');
 const select=el(field,'select');
 const pair=el(controls,'div');pair.className='track';
 const slider=el(pair,'input');slider.type='range';
 const readout=el(pair,'b');
 const note=el(controls,'p');note.className='sub';
 const more=el(box,'div');more.className='more';
 const details=el(more,'details');
 el(details,'summary','Show working');
 const maths=el(details,'div');
 const editor=el(more,'details');
 el(editor,'summary','Edit source');
 el(editor,'p','Edit the source or paste one tree block. Copied Markdown includes comments.').className='sub';
 const input=el(editor,'textarea');input.spellcheck=false;input.rows=9;
 input.setAttribute('aria-label','Decision tree source');
 const error=el(editor,'div');error.setAttribute('role','alert');
 const apply=action(editor,'Update draft',()=>{
  try{
   const text=draftSource(input.value,figure);
   const next=decision(text);
   const issues=next.warnings.filter(w=>!first.warnings.includes(w));
   if(issues.length){error.textContent=issues.join(' ');return}
   remember();selected=0;show(text,next);populate();editor.open=false;select.focus({preventScroll:true});
  }catch(err){error.textContent=err.message}
 });
 const style=styleEditor(more,{el,action,pending,read:()=>result.brand(),commit:profile=>{
  const next=styled(source,profile);
  if(next!==source){remember();show(next);populate()}
  else{style.refresh();pending()}
 }});
 const footer=el(box,'footer');
 const back=action(footer,'Undo',()=>{
  const previous=undo.pop();
  if(previous!==undefined){show(previous);populate()}
 });
 const reset=action(footer,'Reset',()=>{
  remember();show(figure.source,first);populate()
 });
 const copy=action(footer,'Copy Markdown',async()=>{
  const text=fence({tool:'tree',source,...(figure.view?{view:figure.view}:{})},{language:'volvelle'});
  try{
   await doc.defaultView.navigator.clipboard.writeText(text);
   status.textContent='Markdown copied, including any source comments. The original is unchanged.'
  }catch{
   status.textContent='Copy the selected Markdown manually.';
   const area=el(status,'textarea');
   area.readOnly=true;area.value=text;area.rows=6;
   area.setAttribute('aria-label','Markdown to copy');area.select()
  }
 });
 copy.className='copy';
 let saved=false;
 const reviewButton=review&&action(box,'Review changes',()=>{
  const draft=source;
  const {start,removed,added}=changeSpan(figure.source,draft);
  changes.replaceChildren();
  el(changes,'h4','Update this tree?');
  const before=(first.choice+' '+first.amount).trim(),after=(result.choice+' '+result.amount).trim();
  el(changes,'p',before===after?'Both versions show '+before+'.':before+' → '+after);
  el(changes,'p','Changes from source line '+(start+1)+'. Only this tree will change.');
  // A multi-line replacement can include unchanged context between edits.
  // Marking each line as removed would misrepresent the proposed update.
  const multiline=removed.length>1||added.length>1;
  for(const [lines,title,key,mark] of [[removed,'Current','old','− '],[added,'Proposed','new','+ ']]){
   if(!lines.length)continue;
   if(multiline)el(changes,'b',title);
   el(changes,'pre',(multiline?'':mark)+lines.join('\n')).className=key;
  }
  const submit=action(changes,'Apply to note',async()=>{
   if(changes.hidden||draft!==source||submit.disabled||!submit.isConnected)return;
   submit.disabled=true;
   try{
    await review.save(draft);
    saved=true;pending();
    status.textContent='Tree updated.';
   }catch{
    changes.hidden=true;reviewButton.hidden=false;
    status.textContent='Could not update safely. Check the active note for newer edits. You can still copy your draft.';
   }
  });
  const cancel=action(changes,'Cancel',()=>{
   changes.hidden=true;reviewButton.hidden=false;reviewButton.focus();
  });
  changes.hidden=false;reviewButton.hidden=true;
  cancel.focus();
 });
 const changes=el(box,'div');changes.className='changes';changes.hidden=true;
 const status=el(box,'p');status.className='status';status.setAttribute('role','status');
 function remember(){
  if(undo.at(-1)!==source)undo.push(source);
  if(undo.length>40)undo.shift();
 }
 function pending(){
  // Prevent an uncommitted source edit from being overwritten by the slider.
  const editing=input.value!==lf(source),styling=style.dirty();
  const dirty=editing||styling;
  style.lock(editing);
  input.disabled=styling;
  changes.hidden=true;
  if(reviewButton)reviewButton.hidden=saved||dirty||source===figure.source;
  select.disabled=slider.disabled=copy.disabled=dirty;
  back.disabled=dirty||!undo.length;
  reset.disabled=source===figure.source&&!dirty;
  apply.disabled=!editing;
  status.textContent=styling?'Apply or cancel the style before continuing.':editing?'Update the draft or reset before continuing.':'';
 }
 function explain(){
  maths.replaceChildren();
  if(details.open)for(const line of working(result))el(maths,'p',line);
 }
 function show(text,next=decision(text)){
  source=text;result=next;
  label.textContent=result.choice;amount.textContent=result.amount;
  unit.hidden=!result.amount||result.choice==='Expected value';
  original.textContent=source===figure.source?'Local draft · The original stays unchanged.':
   'Original · '+first.choice+' '+first.amount;
  input.value=source;error.textContent='';
  style.refresh();explain();pending();paint(source);
 }
 function choose(){
  selected=select.selectedIndex;
  from=source;base=result;
  const descriptor=result.fields[selected];
  name.textContent=descriptor.ambiguous||descriptor.node.label.length>18?
   descriptor.label+' · line '+(descriptor.line+1):'Test an assumption';
  track=control(result,selected);pair.hidden=!track;
  if(!track){note.textContent='Edit the source to change this input.';return}
  const {lo,hi,mid,prob,marks}=track;
  slider.setAttribute('aria-label',descriptor.label+(prob?' probability':' payoff'));
  slider.min=String(lo);slider.max=String(hi);
  slider.step=String(prob ? .001 : (hi-lo)/1000);
  slider.value=String(mid);
  display(mid);
  note.textContent=marks.length?(base.ranged?'With other inputs at their midpoints, the choice changes near ':'The choice changes near ')+marks.join(' and ')+'.':'';
  if(base.ranged)note.textContent+=' Release to recalculate the ranges.';
 }
 function display(x){
  readout.textContent=track.text(x);
  slider.setAttribute('aria-valuetext',readout.textContent);
 }
 function populate(){
  select.replaceChildren();
  controls.hidden=!result.fields.length;
  if(controls.hidden)return;
  result.fields.forEach(({kind,node,ambiguous,line},i)=>{
   const option=el(select,'option',(ambiguous?'L'+(line+1)+' · ':'')+(kind==='prob'?'Chance':'Payoff')+' · '+node.label);
   option.value=String(i);
  });
  select.selectedIndex=Math.min(Math.max(selected,0),result.fields.length-1);
  choose()
 }
 // Keep the extent and the original siblings stable until another input is selected.
 // Moving back from 100% must restore their old proportions.
 let dragging=false;
 slider.oninput=()=>{
  if(!dragging){remember();dragging=true}
  const x=slider.valueAsNumber;display(x);
  if(!base.ranged)show(move(from,base,selected,x))
 };
 slider.onchange=()=>{
  const draft=move(from,base,selected,slider.valueAsNumber);
  if(draft!==source)show(draft);
  dragging=false;
 };
 input.oninput=()=>{error.textContent='';pending()};
 select.onchange=choose;
 details.ontoggle=explain;
 show(source,first);populate();
}
