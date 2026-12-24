import {decision,control,findings,move,working,styled} from './tree-model.js';
import {compare} from './tree-compare.js';
import {styleEditor} from './style.js';
import {el,action,reviewActions} from './review.js';
import {draftSource,lf,sourceKeys} from './draft.js';
import trialCSS from './tree.css';
import compareCSS from './tree-compare.css';
export const css=trialCSS+compareCSS;

// The mounted figure is immutable. Each open gets a fresh local branch.
// Paint the real reading layout with the edited source, including its warnings.
export function mount(host,figure,paint,review){
 if(review)figure={...figure,source:review.body};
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
 const scenarios=el(more,'details');scenarios.className='scenarios';
 el(scenarios,'summary','Compare outcomes');
 const comparison=el(scenarios,'div');
 let updateScenario;
 const find=el(more,'details');find.className='find';
 el(find,'summary','Worth finding out');
 const found=el(find,'div');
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
   if(issues.length)throw Error(issues.join(' '));
   remember();selected=0;show(text,next);populate();editor.open=false;select.focus({preventScroll:true});
  }catch(err){showError(err)}
 });
 const showError=sourceKeys(input,apply,error);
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
 const reviewState=reviewActions(box,footer,figure,review,()=>source,()=>{
  const before=(first.choice+' '+first.amount).trim(),after=(result.choice+' '+result.amount).trim();
  return before===after?'Both versions show '+before+'.':before+' → '+after;
 },undefined,()=>reset.click());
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
  select.disabled=slider.disabled=dirty;
  for(const b of found.querySelectorAll('button'))b.disabled=dirty;
  for(const b of comparison.querySelectorAll('button'))b.disabled=dirty||b.closest('tr').ariaCurrent==='true';
  back.disabled=dirty||!undo.length;
  reset.disabled=source===figure.source&&!dirty;
  apply.disabled=!editing;
  reviewState(dirty,styling?'Apply or cancel the style before continuing.':editing?'Update the draft or reset before continuing.':'');
 }
 function explain(){
  maths.replaceChildren();
  if(details.open)for(const line of working(result))el(maths,'p',line);
 }
 function findOut(){
  found.replaceChildren();
  const {root}=result.m;
  find.hidden=!result.ranged||!!result.missing||root.kind!=='decision'||root.children.length<2;
  const view=!find.hidden&&find.open&&findings(result);
  if(!view)return;
  if(!view.rows.length){
   el(found,'p',view.ranged===1?'Finding out the exact figure behind the one range here would almost never change the choice.':
    'No single range here is worth finding out first. An exact figure for any one of them would almost never change the choice.');
   return;
  }
  el(found,'p','How much better you would do on average if you knew one exact figure before choosing. Paying more than this to find it out is not worth it.');
  const list=el(found,'ol');
  for(const row of view.rows){
   const item=el(list,'li');
   if(row.field<0)el(item,'span',row.name);
   else action(item,row.name,()=>{select.selectedIndex=row.field;choose();select.focus({preventScroll:true})}).disabled=select.disabled;
   el(item,'b',row.worth);el(item,'small',row.changes);
  }
  if(view.more)el(found,'p',view.more+(view.more===1?' more is':' more are')+' worth less than these.');
 }
 function compareOptions(){
  comparison.replaceChildren();
  updateScenario=null;
  note.hidden=false;
  if(!scenarios.open)return;
  const view=compare(from,base,selected,track);
  if(view.reason){el(comparison,'p',view.reason);return}
  note.hidden=true;
  el(comparison,'p',view.heading).className='switch';
  const table=el(comparison,'table');
  el(table,'caption','Expected values by '+view.input);
  const head=el(el(table,'thead'),'tr');
  for(const name of ['Input',view.left,view.right])el(head,'th',name).scope='col';
  const body=el(table,'tbody');
  function row(){
   const tr=el(body,'tr'),th=el(tr,'th');th.scope='row';
   return [th,el(tr,'td'),el(tr,'td')];
  }
  const [current,a,b]=row(),start=track.text(track.mid);
  const buttons=view.trials.map(trial=>{
   const [label,left,right]=row();
   [left.textContent,right.textContent]=trial.values;
   const button=action(label,'Try '+trial.input,()=>{
    if(source===trial.draft)return;
    remember();
    slider.value=String(trial.x);display(slider.valueAsNumber);
    show(trial.draft);updateScenario();
   });
   return {button,tr:label.parentNode,input:trial.input};
  });
  updateScenario=()=>{
   const now=readout.textContent;
   const tried=buttons.some(item=>item.input===now);
   current.parentNode.hidden=tried&&buttons.some(item=>item.input===start);
   current.parentNode.ariaCurrent=String(!tried);
   current.textContent=tried?'Start · '+start:'Now · '+now;
   [a.textContent,b.textContent]=view.read(tried?base:result);
   for(const {button,tr,input} of buttons){
    tr.ariaCurrent=String(now===input);
    button.textContent=(now===input?'Now · ':'Try ')+input;
    button.disabled=slider.disabled||now===input;
   }
  };
  updateScenario();
  if(view.formula)el(comparison,'p',view.formula);
  el(comparison,'p',view.caveats).className='sub';
 }
 function show(text,next=decision(text)){
  source=text;result=next;
  label.textContent=result.choice;amount.textContent=result.amount;
  unit.hidden=!result.amount||result.choice==='Expected value';
  original.textContent=source===figure.source?'Local draft · The original stays unchanged.':
   'Original · '+first.choice+' '+first.amount;
  input.value=source;input.removeAttribute('aria-invalid');error.textContent='';
  style.refresh();explain();pending();findOut();paint(source);
 }
 function choose(){
  selected=select.selectedIndex;
  from=source;base=result;
  const descriptor=result.fields[selected];
  name.textContent=descriptor.ambiguous||descriptor.node.label.length>18?
   descriptor.label+' · line '+(descriptor.line+1):'Test an assumption';
  track=control(result,selected);pair.hidden=!track;
  if(!track){note.textContent='Edit the source to change this input.';compareOptions();return}
  const {lo,hi,mid,prob,marks}=track;
  slider.setAttribute('aria-label',descriptor.label+(prob?' probability':' payoff'));
  slider.min=String(lo);slider.max=String(hi);
  slider.step=String(prob ? .001 : (hi-lo)/1000);
  slider.value=String(mid);
  display(mid);
  note.textContent=marks.length?(base.ranged?'With other inputs at their averages, the choice changes near ':'The choice changes near ')+marks.join(' and ')+'.':'';
  if(base.ranged)note.textContent+=' Release to recalculate the ranges.';
  compareOptions();
 }
 function display(x){
  readout.textContent=track.text(x);
  slider.setAttribute('aria-valuetext',readout.textContent);
 }
 function populate(){
  select.replaceChildren();
  controls.hidden=!result.fields.length;
  if(controls.hidden){base=result;from=source;track=null;compareOptions();return}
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
  if(!base.ranged){show(move(from,base,selected,x));updateScenario?.()}
 };
 slider.onchange=()=>{
  const draft=move(from,base,selected,slider.valueAsNumber);
  if(draft!==source){show(draft);updateScenario?.()}
  dragging=false;
 };
 input.oninput=()=>{error.textContent='';pending()};
 select.onchange=choose;
 details.ontoggle=explain;
 find.ontoggle=findOut;
 scenarios.ontoggle=compareOptions;
 show(source,first);populate();
}
