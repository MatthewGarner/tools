import {forecast,project,byId,movable,initialTarget,monthly,increment,dayToISO,parseDate,fmtDay,short,chance,dateAt,limitations,differences,lateProb} from './forecast.js';
import {setConfig,editDates,editTakes,setStatus,editNote,setLane,renameMilestone,removeItemLine} from '../edit-targets.js';
import {windowFor,pct,score,range,brief} from './chart.js';
import {esc,button,ib,row,form,field,icon,option} from './ui.js';
import {$,display,impact,scrub,filterRows,statusText} from './workspace.js';
import {readCases,saveCase,removeCase} from './library.js';

export function mountForecast({editor,refresh,onPreview,showSource,announce}){
const modal=$('#fcDialog');
let worker,timer,nextPlan=null,generation=0,submitted=null,recoverable=null;
const s={base:null,doc:null,view:null,level:80,changes:{},search:'',later:false,all:false,cases:[]};
const dirty=()=>s.base!==s.doc;
const active=()=>s.view==='forecast';
const state=()=>({text:s.base.text,changes:s.changes,target:s.target,level:s.level,excluded:s.excluded});
function restore(o){
  const base=forecast(o.text),changes=o.changes||{};
  const doc=project(base,changes);
  const target=Number.isInteger(o.target)&&o.target>=base.today&&o.target<=parseDate('9999-12-31')?o.target:initialTarget(base);
  const level=[50,60,70,75,80,85,90,95].includes(o.level)?o.level:80;
  const selected=(base.model.items.findLast(movable)||base.model.items[0])?.srcLine;
  Object.assign(s,{base,doc,level,target,selected,changes,excluded:o.excluded||[],search:'',all:false,draftName:o.name||'',span:windowFor(base,target,doc)});
}
function commit(text){
  if(text===s.base.text&&editor.getText()===text){close();return;}
  if(s.base.text!==editor.getText())throw Error('The source changed. Reopen this edit on the latest version.');
  nextPlan={text,target:s.target,level:s.level};
  editor.setText(text,'timeline.change');
  close();refresh();
}
function stop(){
  clearTimeout(timer);worker?.terminate();worker=null;generation++;
}
function analyse(){
  stop();s.results=null;
  if(!s.doc.valid||!active())return;
  const run=generation;
  const show=data=>{
    if(run!==generation)return;
    s.results=data;
    if($('#impact'))$('#impact').innerHTML=impact(s);
    if(s.reopen){s.reopen=false;if(data.route&&!modal.open)route();}
  };
  timer=setTimeout(()=>{
    const fail=()=>show({error:'Could not calculate sensitivities. Test an estimate above.'});
    try{
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>show(e.data);
      worker.onerror=fail;
      worker.postMessage({...state(),day:s.base.today});
    }catch{fail();}
  },120);
}
function redraw(sliding=false){
  analyse();display(s,sliding);onPreview();
  if(!active())refresh();
}
function target(day){
  if(day==null||day<s.doc.today)throw Error('Choose a date on or after the forecast date.');
  s.target=day;
  if(day<s.span.start||day>s.span.end)s.span=windowFor(s.base,day,s.doc);
  close();redraw();
}
function test(changes,sliding=false){
  const next=Object.fromEntries(Object.entries(changes).filter(([,v])=>v));
  const doc=project(s.base,next);
  s.changes=next;s.doc=doc;s.draftName='';
  if(!sliding)s.span=windowFor(s.base,s.target,s.doc);
  redraw(sliding);
}
function pick(id){
  s.selected=id;redraw();
  if(matchMedia('(max-width: 940px)').matches||$('#fcTest').getBoundingClientRect().top<0)
    $('#fcTools').scrollIntoView({block:'start'});
}

function close(){if(modal.open)modal.close();}
function error(e){
  if(modal.open)modal.querySelector('.fcError').textContent=e.message;
  else announce(e.message);
}
function open(name,title,body,submit){
  modal.innerHTML=form(name,title,body,submit);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('h2').setAttribute('tabindex','-1');
  modal.querySelector('h2').focus({preventScroll:true});
}
function settings(){
  const m=s.base.model;
  open('config','Timeline settings',field('title','Title',m.title)+field('today','Forecast as of',m.today==null?'':dayToISO(m.today),'type="date"')+
    '<p>Leave the date empty to use your local calendar.</p>'+field('verdict','Presentation headline',m.verdict,'placeholder="Automatic"'),'Update timeline');
}
function cases(){
  const at=s.target;
  function entry(doc,name,detail,cmd){
    const end=dateAt(doc,s.level),mass=chance(doc,at);
    const data=`<span>${esc(name)}<small>${esc(detail)}</small><i class="meter" style="width:${100*(mass??0)}%"></i></span>
      <strong>${esc(score(doc,at))}</strong><span>${end==null?'—':fmtDay(end)}</span>`;
    return cmd?button(cmd,data,'compare'):`<div class="compare">${data}</div>`;
  }
  open('library','Scenarios',`<p>Compare each option against the same finish date. Select a saved scenario to reopen it with its own target.</p>
    <div class="compare key"><span>Scenario</span><span>${short(at)}</span><span>${s.level}% by</span></div>
    ${entry(s.base,'Original plan','')}
    ${s.doc!==s.base?entry(s.doc,s.draftName||'Current test','Preview'):''}
    ${s.cases.map((a,k)=>{
      let doc;
      try{doc=project(forecast(a.text),a.changes);}catch{
        return `<div class="split">${row('inspect:'+k,a.name,'Check estimates before reopening')}${ib('remove:cases:'+k,'close','Remove '+a.name)}</div>`;
      }
      const n=Object.values(a.changes).filter(Boolean).length;
      const info=[a.text!==s.base.text?'Different plan':'',n===1?'1 change':n+' changes',a.target!==at?'Saved for '+short(a.target):''].filter(Boolean).join(' · ');
      return `<div class="split">${entry(doc,a.name,info,'load:'+k)}${ib('remove:cases:'+k,'close','Remove '+a.name)}</div>`;
    }).join('')}
    ${row('save','Save this scenario','Only on this device','plus')}`);
}
function item(id,lane){
  const i=byId(s.base,id);
  if(!i){
    open('add','Add a milestone',field('label','Name','','required')+field('lane','Workstream',lane)+
      field('estimate','Dates or dependency',dayToISO(s.doc.today+14)+' .. '+dayToISO(s.doc.today+28),'required')+
      '<p>Give a P50 and P90 date, a single date with [fixed], or use [after: Name] [takes: 1w..2w].</p>'+field('note','Note',''),'Add milestone');
    return;
  }
  const links=s.base.model.items.filter(a=>a.after?.some(v=>v.srcLine===i.srcLine));
  open('edit','Edit milestone',`<input type="hidden" name="id" value="${id}">${field('label','Name',i.label,'required')}${field('lane','Workstream',i.lane)}
    ${i.derived?`<p>After ${esc(i.afterRefs.join(', '))}</p>`:''}
    ${field('estimate',i.derived?'Duration range':'Date or P50 .. P90 range',i.rawDates,'required')}
    <label>Status<select name="status">${[['','Open'],['risk','At risk'],...i.derived?[]:[['done','Done'],['fixed','Fixed']]].map(([k,v])=>option(k,v,i.status||'')).join('')}</select></label>
    ${field('note','Note',i.note)}
    ${links.length?`<p>Feeds ${esc(links.map(v=>v.label).join(', '))}</p>`:''}
    <div class="split">${button('source',icon('code')+'Edit dependencies in source','link')}${button('delete:'+id,'Remove','danger')}</div>`,'Save milestone');
}
function changeItem(v){
  const i=byId(s.base,v.id);
  let text=s.base.text;
  if(!i){
    text=text.trimEnd()+'\n'+(v.lane?v.lane+': ':'')+v.label+' '+v.estimate+(v.note?' // '+v.note:'');
  }else{
    if(v.label!==i.label)text=renameMilestone(text,i.srcLine,i.label,v.label);
    const lines=text.split('\n');
    let line=lines[i.srcLine];
    if(v.lane!==(i.lane||'')){
      const updated=setLane(line,v.lane);
      if(updated===line)throw Error('Check the workstream name.');
      line=updated;
    }
    if(v.estimate!==i.rawDates){
      const updated=(i.derived?editTakes:editDates)(line,i.rawDates,v.estimate);
      if(updated===line)throw Error('Enter a valid estimate.');
      line=updated;
    }
    if(v.status!==(i.status||''))line=setStatus(line,v.status);
    lines[i.srcLine]=editNote(line,i.note,v.note);text=lines.join('\n');
  }
  const next=forecast(text),newItem=byId(next,i?.srcLine??text.split('\n').length-1);
  if(!newItem||newItem.label!==v.label||next.model.warnings.length>s.base.model.warnings.length)
    throw Error(next.model.warnings.at(-1)||'Check the name and estimate, or use Edit source for advanced changes.');
  commit(text);
}
function datePanel(){
  open('date','Test a finish date',`<p>Moving this date leaves fixed milestones and individual deadlines in place.</p>
    ${field('target','Finish by',dayToISO(s.target),`type="date" required min="${dayToISO(s.doc.today)}"`)}
    ${s.doc.model.items.filter(i=>i.status==='fixed'&&i.p50>=s.doc.today).map(i=>row('dateAt:'+i.p50,i.label,fmtDay(i.p50))).join('')}
    ${[50,80,90,95].map(l=>{const d=dateAt(s.doc,l);return d!=null?row('dateAt:'+d,l+'% confidence',fmtDay(d)):'';}).join('')}`,'Use this date');
}
function method(){
  const {doc,target}=s;
  open('','How the forecast works',`<p>The shaded area is the chance that all modelled workstreams finish by ${fmtDay(target)}. Scrub the date or use the arrow keys. The height shows when a finish is most likely.</p>
  <p>P50 is the middle estimate. P90 is the date with a 90% chance of completion. Timeline fits a normal curve to each range, conditional on open work still being unfinished on ${fmtDay(doc.today)}.</p>
  <p>Within each workstream the least likely open range governs each date. Separate streams are multiplied as independent. Fixed events set reference dates. Check individual deadline buffers in Decisions.</p>
  ${limitations(doc).map(n=>`<p><strong>${esc(n)}</strong></p>`).join('')}
  ${doc.stats.lanes.map(l=>`<div class="split line"><span>${esc(l.name||'Unassigned')}</span><strong>${pct(1-lateProb(l,target,doc.today))}</strong></div>`).join('')}`);
}
function route(){
  const a=s.results.route;
  open('',a.meets?'A path to '+s.level+'%':'Best path tested',`<p>${score(s.doc,s.target)} → ${pct(a.score)} by ${fmtDay(s.target)}. ${a.meets?'':'The search fell short of '+s.level+'%.'}</p>
  ${a.steps.map(({id,amount,score},k)=>{
    const i=byId(s.doc,id);
    return `<div class="split line"><span>${k+1}. ${esc(i.label)}<small>${amount} ${monthly(i)?'month':'day'}${amount===1?'':'s'} ${i.derived?'shorter':'earlier'}</small></span><strong>${pct(score)}</strong></div>`;
  }).join('')}
  <p>${s.doc.model.items.some(i=>i.deadline)?'This tests the combined finish date. Check individual deadlines in Decisions. ':''}Each step recalculates dependencies and the combined chance. This tests up to four moves across the eight strongest eligible gains. Each moves at most one week, or one calendar month for monthly estimates. It cannot assess cost, staffing or feasibility.</p>
  ${row('constraints','Choose what can move',s.excluded.length?s.excluded.length+' excluded':'All editable estimates allowed','lock')}
  ${a.steps.length?button('try','Try these changes','solid wide'):button('jump','See the confidence date','outline wide')}`);
}
function apply(){
  open('apply','Review changes',`<p>${statusText(s.base,s.target)} → ${statusText(s.doc,s.target)}. Applying will update the source. Undo restores the original estimates.</p>
    ${differences(s.base,s.doc).map(({item,before,type})=>`<div class="line">${esc(item.label)} · ${type}<small>${esc(before?range(before)+' → ':'')}${esc(range(item))}</small></div>`).join('')}
    ${s.doc.model.warnings.map(w=>`<p>${esc(w)}</p>`).join('')}`,'Apply to plan');
}


function library(){
  s.cases=readCases();cases();
  if(recoverable)modal.querySelector('form').insertAdjacentHTML('beforeend',row('recover','Reopen previous test','The source changed during a test.'));
}
function load(a,confirmed=false){
  if(!confirmed&&(dirty()||a.text!==editor.getText())){
    submitted=a;
    open('','Open another scenario?',`<p>${dirty()?'This will replace the active test. Save it first if you need it later. ':''}${a.text!==editor.getText()?'This scenario uses another plan. Opening it replaces the editor text in one undoable edit.':''}</p>${row('restore','Open '+a.name)}`);return;
  }
  const changed=a.text!==editor.getText();
  restore(a);s.view='forecast';
  if(changed)editor.setText(a.text,'timeline.restore');
  close();refresh();
}
function act(action){
  const [cmd,k,n]=action.split(':'),id=Number(k);
  if(dirty()&&['edit','add','settings','delete','drop'].includes(cmd)){
    open('','Editing a scenario',`<p>Apply or reset the changes to edit your plan. You can save this test and return to it later.</p>
      ${row('apply','Review & apply')}${row('save','Save scenario')}${row('reset','Reset changes')}`);return;
  }
  switch(cmd){
    case 'close':close();break;
    case 'settings':settings();break;
    case 'source':close();showSource();break;
    case 'cases':library();break;
    case 'load':load(s.cases[id]);break;
    case 'restore':load(submitted,true);break;
    case 'recover':load(recoverable);break;
    case 'inspect':open('','Estimate unavailable','<p>This test no longer fits the available dates. Your saved copy is unchanged.</p>');break;
    case 'save':{
      const list=readCases();
      open('save','Save scenario',`<p>${statusText(s.doc,s.target)} · Only in this browser and its backups.</p>${field('name','Name','Scenario '+(list.length+1),'required maxlength="100"')}`,'Save');
      modal.querySelector('input').select();break;
    }
    case 'remove':submitted=s.cases[Number(n)];open('','Remove saved scenario?',row('confirm','Remove '+submitted.name,'From this device','close'));break;
    case 'confirm':removeCase(submitted);library();break;
    case 'search':{
      const next=$('#fcSearch');next.hidden=!next.hidden;
      if(!next.hidden)next.focus();else{next.value=s.search='';filterRows('');}break;
    }
    case 'select':pick(id);break;
    case 'what':$('#fcTools').scrollIntoView();break;
    case 'edit':item(id);break;
    case 'add':item(undefined,'');break;
    case 'delete':open('','Remove milestone?',`<p>Dependent milestones may become unplaced. Undo can restore the current plan.</p>${row('drop:'+id,'Remove '+byId(s.base,id).label)}`);break;
    case 'drop':{
      // removeItemLine validates the row. The caller removes precisely that source line.
      if(!removeItemLine(s.base.text,id))throw Error('Milestone not found.');
      const lines=s.base.text.split('\n');lines.splice(id,1);commit(lines.join('\n'));break;
    }
    case 'date':datePanel();break;
    case 'dateAt':target(id);break;
    case 'jump':target(dateAt(s.doc,s.level));break;
    case 'fixed':target(s.doc.fixed.day);break;
    case 'method':method();break;
    case 'step':test({...s.changes,[s.selected]:(s.changes[s.selected]||0)+id});break;
    case 'zero':test({...s.changes,[s.selected]:0});break;
    case 'reset':close();test({});break;
    case 'direction':s.later=!s.later;$('#impact').innerHTML=impact(s);break;
    case 'expand':s.all=!s.all;$('#impact').innerHTML=impact(s);break;
    case 'impact':s.selected=id;test({...s.changes,[id]:(s.changes[id]||0)+(s.later?1:-1)*increment(byId(s.base,id))});break;
    case 'route':route();break;
    case 'constraints':open('constraints','What can move?',`<p>Uncheck estimates to hold their inputs steady during the search. A linked finish can still move with its predecessors.</p>
      ${s.base.model.items.filter(movable).map(i=>`<label class="constraint"><input type="checkbox" name="change" value="${i.srcLine}" ${s.excluded.includes(i.srcLine)?'':'checked'}>${esc(i.label)}</label>`).join('')}`,'Recalculate path');break;
    case 'try':close();test(s.results.route.moves);$('#fcBanner').scrollIntoView({block:'start'});break;
    case 'apply':apply();break;

  }
}
function submit(el){
  const v=Object.fromEntries(new FormData(el));
  for(const key in v)v[key]=v[key].trim();
  switch(el.dataset.form){
    case 'apply':commit(active()?s.doc.text:setConfig(s.doc.text,'style',s.view));break;
    case 'date':target(parseDate(v.target));break;
    case 'config':{
      let text=s.base.text;
      for(const [key,value] of Object.entries(v))text=setConfig(text,key,value);
      commit(text);break;
    }
    case 'edit':case 'add':changeItem(v);break;
    case 'save':saveCase({...state(),name:v.name});close();announce('Scenario saved in this browser.');break;
    case 'constraints':{
      const allowed=new Set(new FormData(el).getAll('change').map(Number));
      s.excluded=s.base.model.items.filter(i=>movable(i)&&!allowed.has(i.srcLine)).map(i=>i.srcLine);
      s.reopen=true;close();redraw();break;
    }

  }
}
modal.addEventListener('submit',e=>{e.preventDefault();try{submit(e.target);}catch(err){error(err);}});
for(const root of document.querySelectorAll('.forecast-ui'))root.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(!b)return;
  try{act(b.dataset.action);}catch(err){error(err);}
});
$('#scenarioList').addEventListener('click',()=>{try{library();}catch(e){error(e);}});
$('#fcInfo').addEventListener('click',method);
$('#forecast').addEventListener('input',({target:el})=>{
  try{
    if(el.id==='fcSearch'){s.search=el.value;filterRows(s.search);}
    if(el.id==='shift')test({...s.changes,[s.selected]:+el.value},true);
    if(el.id==='scrub'){
      s.target=+el.value;scrub(s);analyse();$('#impact').innerHTML=impact(s);onPreview();
    }

  }catch(e){error(e);if(el.id==='shift')el.value=s.changes[s.selected]||0;}
});
$('#forecast').addEventListener('change',({target:el})=>{
  if(el.id==='choice')pick(+el.value);
  if(el.id==='shift'){
    const span=windowFor(s.base,s.target,s.doc);
    if(span.start<s.span.start||span.end>s.span.end){s.span=span;redraw(true);}
  }
  if(el.id==='level'){s.level=+el.value;redraw();}

});
let width=0;
new ResizeObserver(()=>{
  const next=$('#forecast').clientWidth;
  if(next&&next!==width&&active()&&s.doc){
    width=next;display(s);
  }
}).observe($('#forecast'));
return {
  active,dirty,
  start(hash,fresh){
    s.view=fresh||hash?.view==='forecast'?'forecast':null;
    if(hash?.view==='forecast')nextPlan={text:hash.t,target:hash.target,level:hash.level};
  },
  select(style){
    s.view=style;
    if(!active()){
      stop();
      $('#fcSurface').replaceChildren();
      $('#fcTools').replaceChildren();
    }
  },
  sync(text,colors){
    s.c=colors;
    if(s.base?.text!==text){
      if(dirty()&&!nextPlan){
        recoverable={...state(),name:'Previous test'};
        announce('Source changed. Reopen the previous test in Scenarios.');
      }
      const plan=nextPlan?.text===text?nextPlan:{text};
      restore(plan);nextPlan=null;
      if(!active())s.view=null;
    }
    if(active())analyse();
    for(const area of document.querySelectorAll('.forecast-ui'))area.dataset.font=s.doc.model.font;
    if(active()||dirty())display(s);
    else $('#fcBanner').replaceChildren();
  },
  model(original){
    return dirty()?{...s.doc.model,style:active()?original.style:s.view||original.style}:original;
  },
  source(text){
    if(s.base?.text!==text||!dirty())return text;
    return active()?s.doc.text:setConfig(s.doc.text,'style',s.view);
  },
  link(){return active()&&s.doc?{view:'forecast',target:s.target,level:s.level}:{};},
  notes(){return active()&&s.doc?statusText(s.doc,s.target)+' · '+s.level+'% confidence by '+(dateAt(s.doc,s.level)==null?'—':fmtDay(dateAt(s.doc,s.level)))+'\n\n':'';},
  cover(measure,colors=s.c){
    if(active()&&s.doc?.valid)return brief(s.doc,s.base,s.span,s.target,s.level,colors,measure);
    return null;
  }
};
}
