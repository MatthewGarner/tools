import {analysisControls} from './analysis-controls.js';
import {mountCohort} from './launch-cohort.js';
import {sendReadingClub} from './launch-transfer.js';
import {decisionBoundary} from '../volvelle/decision-boundary.js';
import {example,launch,change,record,note,amount,percent} from '../volvelle/launch-model.js';
import {standalonePlan} from '../volvelle/decision-options.js';
import {standaloneDecision} from '../volvelle/metric-decision.js';

const $=s=>document.querySelector(s);
const write=(s,text)=>{$(s).textContent=text};
const count=n=>n.toLocaleString('en-GB',{maximumFractionDigits:2});
const controls=[...document.querySelectorAll('[data-name]')];
const memo=$('#preview'),dialog=$('dialog'),source=$('#source');
let state={model:launch(example),records:[]};
if(location.hash==='#cautious')state.model=launch(change(state.model,{chance:20}));
const history=[];
let comparing;
const drawCohort=mountCohort($('#cohort'),model=>push({...state,model}));
function draw(){
 const {model,records}=state;
 if(comparing&&comparing!==model.source)closeRanges('The model changed. Compare the new inputs to refresh the chart.');
 const {members,decision,values:v,test:t}=model;
 $('#undo').disabled=!history.length;
 $('#boundary').hidden=!decisionBoundary(decision);
 $('#reset').disabled=model.source===example;
 $('#conversion').max=Math.max(20,Math.ceil(v.conversion));
 for(const input of controls){
  const n=v[input.dataset.name];
  if(input.type==='range'){
   input.step=Number.isInteger(n*10)?'0.1':'any';
   input.setAttribute('aria-valuetext',percent(n/100));
  }
  if(input.type==='range'||Number(input.value)!==n||!input.value)input.value=n;
  input.setCustomValidity('');
 }
 drawCohort(model);
 $('#cohort-help').hidden=!model.cohort;
 $('[data-name=high]').readOnly=!!model.cohort;
 write('#strong-label',model.cohort?'Strong (£ from cohort)':'Strong (£ per member)');
 write('#copy-notice','This opens a separate copy in a new tab on this site. It includes the working model'+(records.length?' and '+records.length+' dated '+(records.length===1?'decision':'decisions')+', including your reasons':'')+'. Later edits stay separate.');
 $('#pin').checked=v.pin;
 write('#prior',percent(v.chance/100));
 write('#uptake',percent(v.conversion/100));
 write('#members',count(members)+' expected members from '+count(v.readers)+' readers.');
 write('#binding',v.pin?'Pinned · Updates to the forecast leave this chance fixed.':'Live · The decision follows the forecast.');
 write('#now',t.now.action?t.now.action+' leads by '+amount(Math.abs(t.now.expected)):'Both options tie');
 write('#lead','Expected value in year one. Waiting earns £0.');
 write('#strong',percent(t.p)+' strong');
 write('#weak',percent(1-t.p)+' weak');
 write('#gain',amount(t.x));write('#loss',amount(t.y));
 $('.split i').style.width=t.p*100+'%';
 write('#math',percent(t.p)+' × '+amount(t.x)+' + '+percent(1-t.p)+' × '+amount(t.y)+' = '+amount(t.now.expected)+' for launching. Only displayed values are rounded.');
 $('.split b').hidden=t.cutoff===null;
 $('.split b').style.left=t.cutoff*100+'%';
 write('#threshold',t.cutoff===null?t.x===t.y?'Retention has no effect on this choice.':'The same option leads at every probability.':
  'Break-even at '+percent(t.cutoff)+'. '+(t.cutoff===1||t.cutoff===0?'':(t.x>t.y?'Above':'Below')+' that, launch leads.'));
 write('#joined',count(members));
 for(const [name,text] of Object.entries({readers:count(v.readers),conversion:percent(v.conversion/100),setup:amount(v.setup),
  high:amount(v.high)+' each',low:amount(v.low)+' each'}))
  write('[data-edit='+name+'] strong',text);
 for(const [name,value] of [['high',t.x],['low',t.y]])
  write('#'+name+'-result',count(members)+' × '+amount(v[name])+' − '+amount(v.setup)+' = '+amount(value));
 write('#value',!t.net?'The pilot breaks even':t.net>0?'Test first':'Skip the pilot');
 write('#difference','After the fee, testing first is worth '+amount(t.afterFee)+
  (t.net?', '+amount(Math.abs(t.net))+(t.net>0?' more':' less')+' than deciding now.':', the same as deciding now.'));
 write('#evsi',amount(t.evsi));write('#evpi',amount(t.evpi));
 $('.meter i').style.width=(t.evpi?100*t.evsi/t.evpi:0)+'%';
 $('.perfect').style.opacity=t.evpi?1:0;
 $('#reports').replaceChildren(...t.signals.map(({chance,posterior,action,best},i)=>{
  const p=document.createElement('p');
  p.textContent=(i?'Weak':'Strong')+' report'+(chance?' ('+percent(chance)+') · '+percent(posterior)+' chance of strong retention. '+(action||'Either option')+' gives '+amount(best)+' before cost.':' is impossible.');
  return p;
 }));
 write('#work','Weight the best choice after each report by its probability. Subtract '+amount(t.now.best)+' for acting now. The result, '+amount(t.evsi)+', is the most to pay. Perfect information would reveal the true outcome before you choose. Figures are rounded for display.');
 write('#plan-name',decision.plan?'If we choose “'+decision.now.choice+'” today':'No single plan leads');
 $('#steps').replaceChildren(...(decision.plan??[]).map((s,i)=>{
  const li=document.createElement('li'),when=document.createElement('small');
  when.textContent=['Now','Next','Later'][i];
  li.append(when,s);
  return li;
 }));
 $('#roadmap').hidden=!decision.plan;
 $('#history').replaceChildren(...records.map(r=>{
  const p=document.createElement('p');
  p.textContent=r.split('\n')[0].slice(3);
  return p;
 }));
 for(const s of ['#plan-status','#status','#saved'])write(s,'');
 memo.textContent=note(model.source,records);
}
function push(next,group=false){
 if(!group){
  history.push(state);
  if(history.length>50)history.shift();
 }
 state=next;
 draw();
}
function update(changes,group){
 const source=change(state.model,changes);
 if(state.model.source===source)return false;
 push({...state,model:launch(source)},group);
 return true;
}
for(const input of controls){
 let drag=false;
 const range=input.type==='range';
 if(!range)input.required=true;
 input.addEventListener('input',()=>{
  input.setCustomValidity('');
  if(range){
   try{drag=update({[input.dataset.name]:input.valueAsNumber},drag)||drag}
   catch(error){
    input.value=state.model.values[input.dataset.name];
    input.setCustomValidity(error.message);input.reportValidity();
   }
  }
 });
 input.onchange=()=>{
  if(range){drag=false;return}
  if(input.value===''||!input.checkValidity()){
   input.value=state.model.values[input.dataset.name];
   input.setCustomValidity('Input restored. Use a non-negative number in the indicated range.');
   input.reportValidity();return;
  }
  try{update({[input.dataset.name]:input.valueAsNumber})}
  catch(e){
   input.value=state.model.values[input.dataset.name];
   input.setCustomValidity(e.message);input.reportValidity();
  }
 };
}
$('#pin').onchange=e=>update({pin:e.target.checked});
$('#july').onclick=()=>update({chance:20});
$('#reset').onclick=()=>push({...state,model:launch(example)});
$('#undo').onclick=()=>{if(history.length){state=history.pop();draw()}};
$('#assumptions').onclick=e=>{
 const panel=$('#economy');
 panel.hidden=!panel.hidden;
 e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
 e.currentTarget.textContent=panel.hidden?'Change amounts ↓':'Hide amounts ↑';
};
$('#commit').onsubmit=e=>{
 e.preventDefault();
 const form=e.currentTarget;
 try{
  const entry=record(state.model,Object.fromEntries(new FormData(form)));
  if(entry===state.records.at(-1))throw Error('This decision is already in the note.');
  push({...state,records:[...state.records,entry]});
  write('#saved','Added a fixed decision. Download the note to keep it.');
  form.elements.date.value=form.elements.review.value;
  for(const name of ['review','action','reason'])form.elements[name].value='';
 }catch(error){write('#saved',error.message)}
};

function closeRanges(message=''){
 const slot=$('#ranges');
 slot.shadowRoot?.querySelector('.ranges')?.dispatchEvent(new Event('ranges-close'));
 slot.shadowRoot?.replaceChildren();
 slot.hidden=true;comparing=null;
 $('#compare-inputs').hidden=false;
 $('#compare-inputs').disabled=false;
 write('#range-status',message);
 if(!message)$('#compare-inputs').focus();
}
$('#compare-inputs').onclick=async()=>{
 const {decision,source,values}=state.model;
 comparing=source;
 $('#compare-inputs').disabled=true;
 try{
  const [{metricCanvas},{showRanges},{calculationsIn}]=await Promise.all([
   import('../volvelle/metric-view.js'),import('../volvelle/range-panel.js'),import('../volvelle/metric-decision.js')
  ]);
  if(comparing!==source)return;
  const slot=$('#ranges');
  write('#range-status','');
  slot.hidden=false;$('#compare-inputs').hidden=true;
  const {box,add}=metricCanvas(slot);
  const examples=[{id:'members',row:'Conversion',low:.04,high:.12},{id:'setup',row:'Setup',low:36000,high:60000}];
  if(!values.pin)examples.unshift({id:'renewal',row:'Chance',low:.2,high:.8});
  showRanges(box,add,decision,{...analysisControls(),documents:new Map([['',calculationsIn(source)]]),examples},closeRanges);
 }catch(e){closeRanges(e.message)}
};
if(location.hash==='#ranges')$('#compare-inputs').click();

function copy(selector,make,status){
 $(selector).onclick=async()=>{
  const text=make();
  try{
   await navigator.clipboard.writeText(text);
   write(status,'Copied.');
  }catch{
   write(status,'Copy the selected Markdown.');
   const field=document.createElement('textarea');
   field.value=text;field.readOnly=true;field.setAttribute('aria-label','Markdown to copy');
   $(status).append(field);field.select();
  }
 };
}
copy('#copy',()=>memo.textContent,'#status');
copy('#roadmap',()=>standalonePlan(state.model.decision),'#plan-status');
copy('#boundary',()=>decisionBoundary(state.model.decision),'#status');
copy('#tree',()=>standaloneDecision(state.model.decision),'#status');
copy('#raw',()=>source.value,'#raw-status');
$('#send-club').onclick=async()=>{
 const snapshot=memo.textContent;
 $('#send-club').disabled=true;
 write('#sent','Opening an independent copy…');
 try{
  await sendReadingClub(snapshot);
  write('#sent','Copy received. Later edits stay in this tab.');
 }catch(error){write('#sent',error.message)}
 finally{$('#send-club').disabled=false}
};
$('#download').onclick=()=>{
 const link=document.createElement('a');
 link.download='Reading club.md';
 link.href=URL.createObjectURL(new Blob([memo.textContent],{type:'text/markdown;charset=utf-8'}));
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};

function checkDraft(){
 const button=$('#apply');
 button.disabled=true;
 $('#impact').classList.remove('error');
 if(source.value===state.model.source){
  write('#impact','The working model matches the page.');return;
 }
 try{
  const draft=launch(source.value);
  const say=m=>m.decision.now.choice+' at '+amount(m.decision.now.value)+' · pilot gain '+amount(m.test.net);
  write('#impact',say(state.model)+' → '+say(draft)+'. Pinned decisions stay fixed.');
  button.disabled=false;
  return draft;
 }catch(e){
  $('#impact').classList.add('error');
  write('#impact',e.message);
 }
}
source.oninput=checkDraft;
$('#apply').onclick=()=>{
 const model=checkDraft();
 if(model){push({...state,model});dialog.close()}
};
for(const button of document.querySelectorAll('#edit,[data-edit]')){
 button.onclick=()=>{
  source.value=state.model.source;
  write('#raw-status','');checkDraft();dialog.showModal();
  const field=state.model.cohort&&button.dataset.edit==='high'?'monthly':button.dataset.edit;
  const span=state.model.spans.find(s=>s.name===field);
  source.focus();
  const start=span?.offset??0;
  source.setSelectionRange(start,start+(span?.length??0));
  const lineHeight=parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop=lineHeight*(source.value.slice(0,start).split('\n').length-1)-source.clientHeight/2;
 };
}
draw();
