import {reviewProposal,limit} from './proposal.js';
// Local copies only. Navigate the supplied figures one hop at a time so
// large models and circular references don't sprawl beyond a note column.
import {moneyPerPerson} from '../volvelle/metrics.js';
import {describeLinks,linkTargets,previewReference} from '../volvelle/reference-review.js';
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
 return fmt+(!unit||unit==='1'?'':' '+(unit==='person'&&value!==1?'people':unit));
};
const display=f=>f.issue?'Unverified':(f.choice?f.choice+' · ':'')+amount(f.value,f.unit);
const place=f=>(f.note||'This note')+' · Line '+f.line;
const address=(r,owner)=>(r.note===owner.note?'':r.note)+'#'+r.id;
const refName=(r,owner)=>'[['+address(r,owner)+']]';

export function inspectNotes({notes,path,entries,current,apply,reveal,start,row,useEstimate,addNotes}){
 const text=Object.fromEntries(notes);
 const figures=describeLinks(text);
 // Integer note names sort ahead of other object keys. Keep each link
 // anchored to the note and block instead of assuming Map order survived.
 const byNote=new Map(Array.from(notes.keys(),name=>[name,[]]));
 for(const entry of entries)byNote.get(entry.path)?.push(entry);
 const ordered=figures.map(f=>byNote.get(f.note)?.[f.block]);
 if(!figures.length||figures.length!==entries.length||ordered.includes(undefined)||start&&!ordered.includes(start))
  throw Error('Check the Markdown before opening connections.');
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
 let index=start?ordered.indexOf(start):figures.findIndex(f=>f.note===path);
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

 function openPanel(from,title){
  warn('');el.scrollTop=0;
  get('h2').textContent=title;
  el.setAttribute('aria-label',title);
  body.hidden=get('.locator').hidden=get('.notice').hidden=true;
  panel.hidden=false;panel.replaceChildren();
  return action(panel,'← Connections',()=>{
   panel.hidden=true;panel.replaceChildren();
   get('h2').textContent='Connections';
   el.setAttribute('aria-label','Connections');
   body.hidden=get('.locator').hidden=get('.notice').hidden=false;
   warn('');from.focus();
  });
 }

 function proposal(from){
  openPanel(from,'Review a proposed edit');
  const entry=add(panel,'div');
  add(entry,'p','Check a local JSON request for volvelle trial or volvelle relink. All original notes must match the open copies. Only one line can change.');
  add(entry,'p','Tools recalculates the effects here. No text goes to an agent. Files on your device stay unchanged.','help');
  const bar=add(entry,'div','','bar'),file=add(bar,'input');
  file.type='file';file.accept='.json,application/json';file.hidden=true;
  const choose=action(bar,'Choose JSON file',()=>file.click(),'main-action');
  const input=add(add(entry,'label','Or paste the request'),'textarea');
  input.autocomplete='off';input.spellcheck=false;input.rows=4;
  const controls=add(entry,'div','','bar');
  const inspect=action(controls,'Review changes',()=>check(input.value));
  const result=add(panel,'div','','impact');
  result.setAttribute('aria-live','polite');
  let revision=0;
  const clear=()=>{
   revision++;warn('');result.replaceChildren();entry.hidden=false;
   inspect.disabled=!input.value.trim();
  };
  input.oninput=clear;
  clear();
  function check(raw){
   clear();
   if(!current())return warn('The notes changed. Open connections again.');
   try{
    const draft=reviewProposal(text,raw);
    const target=figures.find(f=>f.note===draft.note&&f.block===draft.block);
    entry.hidden=true;
    const title=add(result,'h3',target.title);
    title.tabIndex=-1;
    add(result,'p',(target.note||'This note')+' · '+(draft.id?'Change a measurement':draft.mode==='live'?'Live link':'Pinned link'),'selected');
    present(result,draft,'Checked against all open notes. One Undo restores the previous copy.');
    action(result.querySelector('.bar'),'Change request',()=>{clear();input.focus()});
    title.focus({preventScroll:true});el.scrollTop=0;
   }catch(e){
    warn(e.message);get('[role=alert]').scrollIntoView({block:'nearest'});
   }
  }
  file.onchange=async()=>{
   const selected=file.files[0];file.value='';
   if(!selected)return;
   input.value='';clear();
   const version=revision;
   choose.disabled=true;
   try{
    if(selected.size>limit)throw Error('Choose a JSON file up to 4 MB.');
    const raw=await selected.text();
    if(version===revision&&result.isConnected)check(raw);
   }catch(e){if(version===revision&&result.isConnected)warn(e.message)}
   finally{choose.disabled=false}
  };
  choose.focus();
 }

 function present(review,draft,scope){
  showImpact(add,review,draft,scope);
  if(useEstimate){
   const change=review.querySelector('.change');
   const detail=add(review,'details');
   add(detail,'summary','Review Markdown');
   detail.append(change);
  }
  const buttons=add(review,'div','','bar');
  const applyButton=action(buttons,'Apply to copy',()=>{
   if(!el.open||!applyButton.isConnected)return;
   if(!current())return warn('The notes changed. Review the new source first.');
   cancel();apply(draft);
  },'main-action');
  action(buttons,'Cancel',cancel);
  review.scrollIntoView({block:'nearest'});
 }

 function offer(review,change,selected,scope,owner=index){
  review.replaceChildren();warn('');
  if(!change)return;
  try{
   const f=figures[owner];
   const draft=previewReference(text,{note:f.note,block:f.block,expectedSource:ordered[owner].source,...change});
   if(selected)add(review,'p',selected,'selected');
   present(review,draft,scope);
  }catch(e){
   warn(e.message);
   get('[role=alert]').scrollIntoView({block:'nearest'});
  }
 }

 // Start at the measured evidence. Use the same eligibility and one-line
 // preview as starting from the decision, including cross-note paths.
 function connectEstimate(target){
  openPanel(get('.pick'),'Link to existing decision');
  add(panel,'p',target.title+' · '+display(target)+' · '+place(target),'selected');
  const pick=add(add(panel,'label','Which value should use this estimate?'),'select');
  pick.add(new Option('Choose an input…',''));
  const options=[];
  for(const [owner,f] of figures.entries()){
   if(f.tool!=='decision'||ordered[owner].recorded)continue;
   function addTarget(field,change){
    if(field.target===index||!linkTargets(figures,f,field).includes(target))return;
    const ref=field.mode?' · '+field.mode+' '+refName(field,f):' · fixed';
    const label=field.name+' · '+f.title+ref+' · '+place(f);
    pick.add(new Option(label,options.length));
    options.push({owner,label,change:{...change,replacement:address(target,f)}});
   }
   f.inputs.forEach((field,input)=>addTarget(field,{input}));
   f.literals.forEach((field,literal)=>addTarget(field,{literal,mode:'live'}));
  }
  if(!options.length){
   pick.parentNode.remove();
   add(panel,'p','This estimate is already used wherever it fits. Add an option or a compatible outcome to link it elsewhere.');
   return;
  }
  const review=add(panel,'div','','impact');
  pick.onchange=()=>{
   const selected=options[pick.value];
   if(!selected){review.replaceChildren();warn('');return}
   const {owner,label,change}=selected;
   const pinned=figures[owner].inputs[change.input]?.mode==='pinned';
   const ref=figures[owner].inputs[change.input]??figures[owner].literals[change.literal];
   const using=ref.probability?amount(target.value*100,'')+'%':display(target);
   offer(review,change,ref.name+' ← '+target.title+' · '+using,pinned?'The pin keeps its value. Only its comparison source changes.':'The selected input will follow this estimate. Undo restores its previous source.',owner);
  };
  pick.focus();
 }

 function changeTarget(f,ref,j,from){
  const back=openPanel(from,from.textContent);
  add(panel,'h3',ref.name);
  add(panel,'p',place(f)+' · '+refName(ref,f));
  add(panel,'p',ref.mode==='pinned'?'This changes the source for comparison. The pinned value stays fixed.':'Check the new live value and its effects before you apply it.');
  const label=add(panel,'label','Use the output of');
  const pick=add(label,'select');
  pick.add(new Option('Choose a verified metric…',''));
  for(const target of linkTargets(figures,f,ref)){
   if(target===figures[ref.target])continue;
   const name=address(target,f);
   pick.add(new Option(name+' · '+target.title+' · '+display(target),name));
  }
  if(pick.length===1){
   label.remove();
   add(panel,'p','No compatible source is available. Open a verified metric with matching units that does not depend on this figure.');
   back.focus();
   return;
  }
  const review=add(panel,'div','','impact');
  pick.onchange=()=>offer(review,pick.value&&{input:j,replacement:pick.value},
   pick.selectedOptions[0].textContent,'Only this reference will change. Undo restores the previous link.');
  pick.focus();el.scrollTop=0;
 }

 function linkValue(f,from){
  openPanel(from,'Link a value');
  add(panel,'p',f.title+' · '+(f.note||'This note'),'location');
  const local=add(add(panel,'label','Value to link'),'select','','literal');
  local.add(new Option('Choose a saved value…',''));
  const show=(r,n)=>r.probability?amount(n*100,'')+'%':amount(n,r.unit);
  f.literals.forEach((r,i)=>local.add(new Option(show(r,r.saved)+' · '+r.name+' · Line '+r.line,i)));
  const source=add(panel,'div');
  local.onchange=()=>{
   source.replaceChildren();warn('');
   if(!local.value)return;
   const literal=+local.value,field=f.literals[literal],saved=show(field,field.saved);
   const targets=linkTargets(figures,f,field);
   if(!targets.length){
    const need=field.probability?'a ratio from 0 to 1':field.unit==='1'?'a unitless number':'a value in '+field.unit;
    add(source,'p','No matching metric for '+field.name+'. Open a metric with an ID that returns '+need+
     '. The source cannot depend on this figure.','issue');
    action(source,'Add notes',()=>{
     if(!current())return warn('The notes changed. Open connections again.');
     cancel();addNotes();
    });
    return;
   }
   const pick=add(add(source,'label','Use the output of'),'select','','target');
   pick.add(new Option('Choose a verified metric…',''));
   targets.forEach(t=>pick.add(new Option(show(field,t.value)+' · '+t.title+' · '+refName(t,f),address(t,f))));
   const options=add(source,'div');
   pick.onchange=()=>{
    options.replaceChildren();warn('');
    if(!pick.value)return;
    const target=targets[pick.selectedIndex-1],latest=show(field,target.value);
    add(options,'p',field.name+' ← '+target.title+' '+refName(target,f),'selected');
    const modes=add(options,'fieldset','','modes');
    add(modes,'legend','Which value should count?');
    const review=add(options,'div','','impact');
    review.setAttribute('aria-live','polite');
    for(const mode of ['live','pinned']){
     const live=mode==='live';
     const label=add(modes,'label');
     const radio=add(label,'input');
     radio.type='radio';radio.name='mode';radio.value=mode;
     const text=add(label,'span');
     add(text,'strong',live?'Live · '+latest:'Pinned · '+saved);
     add(text,'span',live?'Follow the metric. Keep '+saved+' as the fallback.':'Keep the saved value. Show the metric for comparison.');
     radio.onchange=()=>offer(review,{literal,mode,replacement:pick.value},'',
      (live?'Live will use '+latest+' now.':'Pinned will keep '+saved+'.')+' Undo removes this link.');
    }
   };
  };
  const preset=ordered[index]===start?f.literals.findIndex(field=>field.name===row):-1;
  if(preset>=0||f.literals.length===1){local.selectedIndex=preset>=0?preset+1:1;local.onchange()}
  local.focus();el.scrollTop=0;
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
  add(label,'p',f.needsLink?'Awaiting first link':display(f),'answer');
  const actions=add(focus,'div','','bar');
  if(f.literals.length){
   const link=action(actions,'Link a value',()=>linkValue(f,link),'main-action');
  }
  action(actions,'Open figure →',()=>go(f));
  if(f.issue&&!f.needsLink)add(body,'p',f.issue,'issue');
  if(f.needsLink&&!f.literals.length)add(body,'p','Use a plain decimal payoff or a fixed probability beside p=rest.','issue');
  const sides=add(body,'div','','sides');
  const left=add(sides,'section'),right=add(sides,'section');
  add(left,'h4','Inputs · '+f.inputs.length);
  add(right,'h4','Used by · '+f.users.length);
  if(!f.inputs.length)add(left,'p',f.issue&&!f.needsLink?'Check the source lines in this figure.':'This figure uses only its own values.');
  if(!f.users.length)add(right,'p','No other open calculation uses this output.');
  f.inputs.forEach((ref,j)=>branch(left,f,j,ref,true));
  for(const {figure,input} of f.users){
   const target=figures[figure];
   branch(right,target,input,target.inputs[input],false);
  }
  const review=action(body,'Review a proposed edit',()=>proposal(review),'proposal');
 }
 select.onchange=()=>visit(+select.value);
 prior.onclick=()=>{if(trail.length)visit(trail.pop(),true)};
 draw();el.showModal();
 if(useEstimate)return connectEstimate(figures[index]);
 if(start&&row!==null)get('.focus .main-action')?.click();
}
