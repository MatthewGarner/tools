import {parse,appendForecast,appendResult} from './model.js';
import {day,scoreText} from './forecast.js';

const record=source=>parse('volvelle-forecast',source);
export function reviewRecord(before,after){
 let old;
 try{old=record(before)}catch{return 'Repairs the forecast record.'}
 const next=record(after);
 const changed=old.yes!==next.yes||old.rows.some(r=>{
  const row=next.rows.find(item=>item.target===r.target);
  return !row||row.made!==r.made||row.percent!==r.percent||
   r.recorded&&(r.status!==row.status||r.recorded!==row.recorded||r.evidence!==row.evidence);
 });
 return changed?'This changes the original forecasts, their definition or a previous result. Check the history before saving.':
  'Original forecasts and previous results retained. '+scoreSummary(next);
}
const scoreSummary=m=>m.scored?'Brier score '+scoreText(m.brier)+' · '+m.scored+' of '+m.rows.length+' scored.':'No score yet.';

// The same editor runs in the browser and inside a note. It only changes
// a local undoable draft. The host owns copy, review and any write-back.
export function recordPanel(host,{read,commit,lock}){
 const el=(parent,name,text)=>{
  const node=host.ownerDocument.createElement(name);
  if(text)node.textContent=text;
  parent.append(node);
  return node;
 };
 function button(parent,text,fn){
  const b=el(parent,'button',text);
  b.type='button';b.onclick=fn;
  return b;
 }
 const section=el(host,'div');section.className='forecast-actions';
 const actions=el(section,'div');
 const result=button(actions,'Record result',()=>open(true));
 const add=button(actions,'New forecast',()=>open(false));
 const form=el(section,'fieldset');form.hidden=true;
 const feedback=el(section,'p');feedback.setAttribute('role','status');
 let model,pending;
 function sync(){
  actions.hidden=false;form.hidden=true;
  form.replaceChildren();feedback.textContent='';
  try{model=record(read())}catch{section.hidden=true;return}
  section.hidden=false;
  pending=model.rows.filter(r=>!r.recorded);
  result.hidden=!pending.length;
  add.hidden=model.rows.length>=32;
  if(result.hidden&&add.hidden)feedback.textContent='This record is full. Start a new series for future forecasts.';
 }
 function open(isResult){
  feedback.textContent='';
  el(form,'legend',isResult?'Record a result':'Make a forecast');
  el(form,'p','Yes = '+model.yes);
  const fields=el(form,'div');
  function field(name,type,value=''){
   const label=el(fields,'label',name);
   const options=Array.isArray(type);
   const input=el(label,options?'select':'input');
   if(options){
    for(const [key,title] of type)el(input,'option',title).value=key;
   }else{
    input.type=type;
    input.value=value;
   }
   return input;
  }
  const target=field('Target day',isResult?pending.map(r=>[r.target,day(r.target)+' · '+r.percent+'%']):'date');
  const date=field(isResult?'Recorded on':'Forecast made on','date',model.asOf);
  if(isResult){
   target.onchange=()=>{date.value=target.value<=model.asOf?model.asOf:''};
   target.onchange();
  }
  const value=isResult?field('Outcome',[['','Choose…'],['yes','Yes'],['no','No'],['void','Void']]):field('Chance of yes (%)','text');
  const evidence=isResult?field('Evidence or reason','text'):null;
  if(!isResult)value.inputMode='decimal';
  el(form,'p','A later entry date advances the review date. Existing forecasts stay unchanged.');
  const issue=el(form,'p');issue.setAttribute('role','alert');
  const finish=()=>{
   if(!result.hidden&&isResult)result.focus();
   else if(!add.hidden)add.focus();
   else if(!result.hidden)result.focus();
   else{feedback.tabIndex=-1;feedback.focus()}
  };
  button(form,isResult?'Add result':'Add forecast',()=>{
   try{
    if(!target.value||!date.value)throw Error('Fill in both dates.');
    if(!isResult&&!/^\d{1,3}([.,]\d{1,2})?$/.test(value.value.trim()))
     throw Error('Enter a chance from 0 to 100 with up to two decimal places.');
    const source=isResult?
     appendResult(read(),{target:target.value,status:value.value,recorded:date.value,evidence:evidence.value}):
     appendForecast(read(),{target:target.value,made:date.value,percent:Number(value.value.replace(',','.'))});
    const forDay=day(target.value);
    commit({source});
    feedback.textContent=(isResult?'Result':'Forecast')+' added for '+forDay+'. '+scoreSummary(model);
    finish();
   }catch(e){issue.textContent=e.message}
  });
  function cancel(){sync();lock();finish()}
  button(form,'Discard',cancel);
  form.oninput=()=>{issue.textContent=''};
  form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel()}};
  actions.hidden=true;form.hidden=false;lock();target.focus();
 }
 return {sync,dirty:()=>!form.hidden,lock:disabled=>{result.disabled=add.disabled=disabled}};
}
