// Local copies only. Navigate the supplied figures one hop at a time so
// large models and circular references don't sprawl beyond a note column.
import {moneyPerPerson} from '../volvelle/metrics.js';
import {describeLinks,previewReference} from '../volvelle/reference-review.js';
import {showImpact} from '../volvelle/input-panel.js';
import {dialog} from './local-note-panel.js';

function add(parent,tag,text='',cls=''){
 const e=document.createElement(tag);
 e.textContent=text;e.className=cls;parent.append(e);
 return e;
}
function action(parent,name,fn,cls){
 const button=add(parent,'button',name,cls);
 button.onclick=fn;
 return button;
}
const amount=(value,unit)=>{
 if(value===undefined)return 'Unavailable';
 const format=n=>n.toLocaleString('en-GB',{maximumSignificantDigits:9});
 const perPerson=moneyPerPerson(value,unit,format);
 if(perPerson)return perPerson;
 const fmt=format(value);
 if(/^[£$€]$/.test(unit))return (value<0?'−':'')+unit+fmt.replace(/^-/,'');
 return fmt+(!unit||unit==='1'?'':' '+unit);
};
const display=f=>f.issue?'Unverified':(f.choice?f.choice+' · ':'')+amount(f.value,f.unit);
const place=f=>(f.note||'This note')+' · Line '+f.line;
const refName=(r,owner)=>'[['+(r.note===owner.note?'':r.note)+'#'+r.id+']]';

export function inspectNotes({notes,path,entries,current,apply,reveal}){
 const text=Object.fromEntries(notes);
 const figures=describeLinks(text);
 if(!figures.length||figures.length!==entries.length)throw Error('Check the Markdown before opening connections.');
 const {el,get,cancel,warn}=dialog('Connections',`
  <div class="locator">
   <label>Trace a figure<select class="pick"></select></label>
   <button class="previous">← Back</button>
  </div>
  <div class="links"></div>
  <div class="replacement" hidden></div>
  <p class="notice">Only calculations in the open copies appear here. A live link follows its source. A pin keeps the number saved in the note.</p>`);
 el.classList.add('connections');
 get('.close').textContent='Close';
 const body=get('.links'),panel=get('.replacement'),select=get('.pick'),prior=get('.previous');
 figures.forEach((f,i)=>select.add(new Option((f.issue?'Check · ':'')+f.title+(figures.some(other=>other!==f&&other.title===f.title)?' — '+place(f):''),i)));
 const trail=[];
 let index=figures.findIndex(f=>f.note===path);
 if(index<0)index=0;

 function go(f,line){
  if(!current())return warn('The notes changed. Open connections again.');
  cancel();reveal(f.note,f.block,line);
 }

 function visit(i,back=false){
  if(index!==i&&!back)trail.push(index);
  index=i;
  draw();
  get('h3').focus({preventScroll:true});
  el.scrollTop=0;
 }

 function changeTarget(f,ref,j,from){
  warn('');
  const previous=index,owned=entries[index];
  body.hidden=get('.locator').hidden=get('.notice').hidden=true;
  panel.hidden=false;panel.replaceChildren();
  const back=action(panel,'← Connections',()=>{
   panel.hidden=true;
   body.hidden=get('.locator').hidden=get('.notice').hidden=false;
   warn('');from.focus();
  });
  add(panel,'h3',ref.name);
  add(panel,'p',place(f)+' · '+refName(ref,f));
  add(panel,'p',ref.mode==='pinned'?'This changes the source for comparison. The pinned value stays fixed.':'Check the new live value and its effects before you apply it.');
  const label=add(panel,'label','Use the output of');
  const pick=add(label,'select');
  pick.add(new Option('Choose a verified metric…',''));
  for(const [id,target] of figures.entries()){
   if(!target.id||target.issue||id===previous||id===ref.target||target.unit!==ref.unit)continue;
   const name=(target.note===f.note?'':target.note)+'#'+target.id;
   pick.add(new Option(name+' · '+target.title+' · '+display(target),name));
  }
  if(pick.length===1){
   label.remove();
   add(panel,'p','No other verified metric has matching units. Add its note or check its ID and units first.');
   back.focus();
   return;
  }
  const review=add(panel,'div','','impact');
  pick.onchange=()=>{
   review.replaceChildren();warn('');
   if(!pick.value)return;
   try{
    const draft=previewReference(text,{note:f.note,block:f.block,input:j,expectedSource:owned.source,replacement:pick.value});
    add(review,'p',pick.selectedOptions[0].textContent,'selected');
    showImpact(add,review,draft,'Only this reference will change. Undo restores the previous link.');
    action(review,'Apply to copy',()=>{
     if(!current())return warn('The notes changed. Review the new source first.');
     cancel();apply(draft);
    },'main-action');
   }catch(e){warn(e.message)}
  };
  pick.focus();el.scrollTop=0;
 }

 function branch(list,owner,input,ref,source){
  const item=add(list,'div','','branch '+ref.mode);
  const info=add(item,'div','','line-meta');
  add(info,'strong',ref.mode==='live'?'Live':'Pinned');
  add(info,'span',(source?'':(owner.note||'This note')+' · ')+'Line '+ref.line);
  add(item,'div',ref.name,'field');
  const target=source?figures[ref.target]:owner;
  if(target){
   const jump=action(item,'',()=>visit(source?ref.target:figures.indexOf(owner)),'follow');
   add(jump,'span',target.title+' →');
   if(source)add(jump,'span',place(target));
  }
  add(item,'code',refName(ref,owner));
  const fixed=ref.mode==='pinned';
  const show=n=>ref.probability&&n!==undefined?amount(n*100,'')+'%':amount(n,ref.unit);
  const value=fixed||!ref.issue?show(ref.current):'Unverified';
  add(item,'p',value+(fixed?' pinned · Latest '+show(ref.latest):
   ' · Saved '+show(ref.saved)),'reading');
  if(ref.issue)add(item,'p',ref.issue,'issue');
  if(source){
   const actions=add(item,'div','','bar');
   const button=action(actions,ref.issue?'Repair link':'Change source',()=>changeTarget(owner,ref,input,button));
   action(actions,'Show line',()=>go(owner,ref.line));
  }
 }
 function draw(){
  warn('');body.replaceChildren();select.value=String(index);
  prior.hidden=!trail.length;
  const f=figures[index];
  const focus=add(body,'div','','focus');
  const label=add(focus,'div');
  add(label,'p',place(f)+(f.id?' · #'+f.id:''),'location');
  add(label,'h3',f.title).tabIndex=-1;
  add(label,'p',display(f),'answer');
  action(focus,'Open figure →',()=>go(f));
  if(f.issue)add(body,'p',f.issue,'issue');
  const sides=add(body,'div','','sides');
  const left=add(sides,'section'),right=add(sides,'section');
  add(left,'h4','Inputs · '+f.inputs.length);
  add(right,'h4','Used by · '+f.users.length);
  if(!f.inputs.length)add(left,'p',f.issue?'Check the source lines in this figure.':'This figure uses only its own values.');
  if(!f.users.length)add(right,'p','No other open calculation uses this output.');
  f.inputs.forEach((ref,j)=>branch(left,f,j,ref,true));
  for(const {figure,input} of f.users){
   const target=figures[figure];
   branch(right,target,input,target.inputs[input],false);
  }
 }
 select.onchange=()=>visit(+select.value);
 prior.onclick=()=>{if(trail.length)visit(trail.pop(),true)};
 draw();el.showModal();
}
