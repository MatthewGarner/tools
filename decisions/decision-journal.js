import {workshopSubject} from '../assets/workshop-brief.js';
import {dialog} from './local-note-panel.js';
import {records,recordDecision,reviewDecision,forecastGroups,amount} from '../volvelle/decision-record.js';
import {scoreText} from '../volvelle/diagrams/forecast.js';

function add(parent,tag,text,cls){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(cls)el.className=cls;
 parent.append(el);
 return el;
}

function workshop(parent,entry){
 const panel=add(parent,'details',null,'estimate');
 add(panel,'summary','Include a workshop finding');
 let read,loading;
 panel.ontoggle=async()=>{
  if(!panel.open||read||loading)return;
  loading=add(panel,'p','Loading…');
  try{
   const {attachFinding}=await import('./workshop-panel.js');
   if(!panel.isConnected)return;
   read=attachFinding(add,panel,entry);
   loading.remove();
  }catch{loading.textContent='Could not open the finding. Close this section and try again.'}
  finally{loading=null}
 };
 return ()=>{
  try{return read?.()}
  catch(e){panel.open=true;throw e}
 };
}

function showFinding(parent,item){
 const panel=add(parent,'details',null,'estimate');
 add(panel,'summary','Workshop judgement · '+item.prepared);
 add(panel,'strong',workshopSubject(item.method)+' · '+item.subject);
 add(panel,'p',item.method+' · '+item.finding);
 add(panel,'p',item.qualification);
 add(panel,'p','Concern · '+item.concern,'concern');
 if(item.stress)add(panel,'p',item.stress);
 add(panel,'p','Response · '+item.response);
}

export function showRecord({notes,path,entry,current,commit}){
 const text=notes.get(path),past=records(text,entry).reverse();
 const {el,get,warn,cancel}=dialog('Decision record','<div class="journal"></div>');
 const body=get('.journal'),fmt=n=>amount(n,entry.currency);
 const today=new Date(),local=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 add(body,'p',entry.title,'subject');
 const picker=add(body,'select');
 picker.setAttribute('aria-label','Decision to review');
 picker.add(new Option('Record a new decision',''));
 for(const [i,r] of past.entries())picker.add(new Option('Review · '+r.made+' · '+r.action.label+' · line '+(r.block.start+1),String(i)));
 picker.hidden=!past.length;
 const form=add(body,'form');
 form.autocomplete='off';
 function show(record){
  warn('');form.replaceChildren();
  const field=(name,label,type='text',values)=>{
   const holder=add(form,'label',label);
   const el=add(holder,values?'select':type==='textarea'?'textarea':'input');
   el.name=name;
   if(values)for(const [value,title] of values)el.add(new Option(title,value));
   else if(type==='date'){el.type=type;el.value=local}
   else{el.maxLength=type==='textarea'?500:150;if(type==='textarea')el.rows=2}
   return el;
  };
  let finding;
  const note=add(form,'div',null,'record-summary');
  if(record){
   add(note,'strong',record.made+' · Chose '+record.action.label);
   add(note,'p',record.reason);
   add(note,'p','Reconsider if '+record.criterion);
   add(note,'p','Review due '+record.review);
   if(record.workshop)showFinding(note,record.workshop);
   if(record.inputs.length){
    const detail=add(note,'details');
    add(detail,'summary','Compare recorded inputs');
    for(const input of record.inputs){
     add(detail,'strong',input.source+' · '+input.name);
     add(detail,'p','Then '+input.then+' ('+input.mode+') → now '+input.current+' ('+input.nowMode+')');
    }
    add(detail,'p','Only matching paths, IDs and branches are shown. Check the note for renamed or removed inputs.');
   }
   add(note,'p','Model then · '+record.before.choice+' · '+fmt(record.before.value));
  }
  add(note,'p','Model now · '+entry.now.choice+' · '+fmt(entry.now.value));
  if(!record){
   const choice=field('action','What will you do?','',[
    ['','Select an option'],...entry.now.options.map(o=>[o.label,o.label+' · '+fmt(o.value)])
   ]);
   const cost=add(form,'p');
   choice.onchange=()=>{
    const option=entry.now.options.find(o=>o.label===choice.value);
    cost.textContent=!option?'':option.best?'This is a leading option.':
     'This gives up '+fmt(Math.abs(entry.now.value-option.value))+' in expected value.';
   };
   finding=workshop(form,entry);
   field('reason','Why this choice?','textarea');
   field('criterion','What would change your mind?');
   field('made','Decision date','date');
   field('review','Review on','date').value='';
   const extra=add(form,'details');
   add(extra,'summary','Add a forecast');
   add(extra,'p','Predict an event you can verify on the review date. This estimate is yours.');
   extra.append(field('event','What counts as yes?').parentNode);
   extra.append(field('chance','Chance of yes (%)').parentNode);
   extra.querySelector('[name=chance]').inputMode='decimal';
  }else{
   const review=field('when','Review date','date');
   review.min=record.prediction?.row.recorded||record.made;
   if(review.value<review.min)review.value=review.min;
   const f=record.prediction;
   if(f){
    add(form,'p',f.event+' · '+f.row.percent+'% by '+f.row.target);
    if(f.row.recorded)add(form,'p',f.row.status+' · '+f.row.recorded+' · '+f.row.evidence);
    else field('status','Outcome','',[['','Still open'],['yes','Yes'],['no','No'],['void','Void · cannot assess']]);
   }
   field('evidence','What happened? Include the evidence.','textarea');
   field('judgement','Was the choice sound given what you knew then?','',[['','Choose'],...['Yes','No','Unsure'].map(x=>[x,x])]);
   field('reflection','Why? What will you do differently?','textarea');
  }
  add(form,'p',record?'Append this review to the note. A scored forecast also updates its result and review date.':'Add the decision, inputs, frozen tree and any plan to this note. Your live figures stay linked.');
  add(form,'button',record?'Add review to note':'Add decision to note','main-action').type='submit';
  form.onsubmit=e=>{
   e.preventDefault();
   try{
    if(!current())throw Error('Reopen the latest decision before saving.');
    const data=Object.fromEntries(new FormData(form));
    if(finding)data.workshop=finding();
    const draft=record?reviewDecision(text,entry,record,data):recordDecision(text,entry,data);
    commit(draft);cancel();
   }catch(err){warn(err.message);get('[role=alert]').scrollIntoView({block:'nearest'})}
  };
 }
 picker.onchange=()=>show(past[picker.value]);
 if(past.length)picker.selectedIndex=1;
 show(past[picker.value]);
 if([...notes.values()].some(text=>text.includes('volvelle-forecast'))){
  const extra=add(body,'details');
  add(extra,'summary','Forecasts across open notes');
  extra.ontoggle=()=>{
   if(!extra.open)return;
   extra.ontoggle=null;
   try{
    const groups=forecastGroups(notes);
    add(extra,'p','Only identical event definitions with the same lead time are grouped. Inspect the notes to check comparability. Repeated targets, open and void forecasts are excluded.');
    add(extra,'p','Brier score averages (probability − outcome)², with yes = 1 and no = 0. Lower is better. A small sample cannot establish calibration.');
    for(const group of groups){
     add(extra,'h3',group.event);
     add(extra,'p',group.days+' days ahead · '+group.count+' scored of '+group.rows.length+(group.count?' · Brier '+scoreText(group.brier):''));
     const evidence=add(extra,'details');
     add(evidence,'summary','Check individual forecasts');
     for(const r of group.rows)add(evidence,'p',(r.path||'This note')+' · '+r.target+' · '+r.percent+'% · '+(group.repeats.has(r.target)?'Duplicate target':r.status));
     if(group.chart){
      const field=add(extra,'label','Calibration plot · Markdown');
      const source=add(field,'textarea');
      source.value=group.chart;source.readOnly=true;source.onfocus=()=>source.select();
     }else add(extra,'p','A plot needs 20 scored predictions and 2–32 probabilities with at least five results each.');
    }
   }catch(error){add(extra,'p',error.message)}
  };
 }
 el.showModal();
}
