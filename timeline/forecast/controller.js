import {forecast,project,byId,movable,initialTarget,increment,parseDate,fmtDay,dateAt,dayToISO,scope} from './forecast.js';
import {setConfig,editDates,editTakes,setStatus,editNote,setLane,renameMilestone,removeItemLine} from '../edit-targets.js';
import {faces} from '../../assets/typography.js';
import {windowFor,brief,leftLine,scopeFits} from './chart.js';
import {row,form} from './ui.js';
import {$,display,impact,scrub,filterRows,statusText} from './workspace.js';
import {localDay} from '../clock.js';
import {mountChange} from '../../assets/change.js';
import {slipParts} from './slip.js';

export function mountForecast({editor,refresh,onPreview,showSource,announce}){
const modal=$('#fcDialog'),change=mountChange($('#forecast'));
let worker,timer,nextPlan=null,generation=0,submitted=null,recoverable=null,refocus=null,fresh=false,pages,paging;
const s={base:null,doc:null,view:null,level:80,changes:{},search:'',later:false,all:false,cases:[]};
const dirty=()=>s.base!==s.doc;
const active=()=>s.view==='forecast';
const state=()=>({text:s.base.text,changes:s.changes,target:s.target,level:s.level,excluded:s.excluded,
  ...(s.base.model.today==null?{asOf:s.base.today}:{})});
const historic=o=>Number.isInteger(o.asOf)&&o.asOf!==localDay()&&forecast(o.text).model.today==null;
function restore(o){
  const asOf=historic(o)?o.asOf:null;
  const base=asOf==null?forecast(o.text):forecast(o.text,asOf),changes=o.changes||{};
  const doc=project(base,changes);
  const target=Number.isInteger(o.target)&&o.target>=base.today&&o.target<=parseDate('9999-12-31')?o.target:initialTarget(base);
  const level=[50,60,70,75,80,85,90,95].includes(o.level)?o.level:80;
  const selected=byId(base,o.selected)&&o.selected||(base.model.items.findLast(movable)||base.model.items[0])?.srcLine;
  Object.assign(s,{base,doc,level,target,selected,changes,asOf,excluded:o.excluded||[],search:'',all:false,draftName:o.name||'',span:windowFor(base,target,doc)});
}
// Undo and Redo reopen the question and test a text last had.
const seen=new Map();
function remember(text,plan){
  if(s.base.model.today==null&&plan.asOf==null)plan={...plan,asOf:s.base.today};
  seen.delete(text);seen.set(text,plan);
  while(seen.size>24)seen.delete(seen.keys().next().value);
}
function commit(text,applied=false){
  if(text===s.base.text&&editor.getText()===text){close();return;}
  if(s.base.text!==editor.getText())throw Error('The source changed. Reopen this edit on the latest version.');
  const before={...state(),selected:s.selected,name:s.draftName,asOf:s.asOf??undefined};
  remember(s.base.text,applied?before:{text:s.base.text,target:s.target,level:s.level,excluded:s.excluded,selected:s.selected});
  nextPlan={text,target:s.target,level:s.level,excluded:applied?s.excluded:[],selected:s.selected};
  remember(text,nextPlan);
  editor.setText(text,'timeline.change');
  close();refresh();
}
// A view, font or palette edit keeps the question and test, remapped to moved lines.
function carried(text){
  if(!s.base)return null;
  const next=s.asOf==null?forecast(text):forecast(text,s.asOf),lines=text.split('\n'),old=s.base.text.split('\n');
  const a=s.base.model.items,b=next.model.items;
  if(next.today!==s.base.today||a.length!==b.length||a.some((i,k)=>i.identity!==b[k].identity||old[i.srcLine]!==lines[b[k].srcLine]))return null;
  const to=new Map(a.map((i,k)=>[i.srcLine,b[k].srcLine]));
  return {text,target:s.target,level:s.level,name:s.draftName,selected:to.get(s.selected),asOf:s.asOf??undefined,
    changes:Object.fromEntries(Object.entries(s.changes).map(([k,v])=>[to.get(+k),v])),
    excluded:s.excluded.map(k=>to.get(k)).filter(k=>k!=null)};
}
function stop(){
  clearTimeout(timer);worker?.terminate();worker=null;generation++;
}
function analyse(){
  stop();s.results=null;
  if(!s.doc.valid||!active())return;
  const run=generation;
  const ready=data=>{
    if(run!==generation)return;
    s.results=data;
    if($('#impact'))$('#impact').innerHTML=impact(s);
    if(refocus&&document.activeElement===document.body)focusAction(refocus);
    refocus=null;
    if(s.reopen){s.reopen=false;if(data.route&&!modal.open)show('route');}
  };
  timer=setTimeout(()=>{
    const fail=()=>ready({error:'Could not calculate sensitivities. Test an estimate above.'});
    try{
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>ready(e.data);
      worker.onerror=fail;
      worker.postMessage({...state(),day:s.base.today});
    }catch{fail();}
  },120);
}
// Keep keyboard focus on the control used, or on the slider at a limit.
const matches=action=>[...document.querySelectorAll(`#forecast [data-action="${CSS.escape(action)}"]`)];
function focusAction(action,at=0){
  const all=matches(action),next=all[Math.min(at,all.length-1)];
  if(!next||next.disabled)return false;
  next.focus({preventScroll:true});return true;
}
// Where focus lands when the control used has gone.
function land(){
  if(refocus||modal.open||(document.activeElement&&document.activeElement!==document.body))return;
  ($('#fcBanner button')||$('#scrub')||$('#shift'))?.focus({preventScroll:true});
}
function keep(fn){
  const el=document.activeElement,action=el?.closest?.('#forecast')?el.dataset?.action:null,at=action?matches(action).indexOf(el):0;
  const away=el?.closest?.('#fcBanner,#fcDialog');
  fn();
  if(away&&!el.isConnected){queueMicrotask(land);return;}
  if(!action||el.isConnected||modal.open)return;
  refocus=null;
  const said=()=>$('#shiftValue')?.textContent+'. '+($('#test-score')?.textContent||'')+'.';
  const tell=t=>{$('#fcLive').textContent=t;};
  if(focusAction(action,at)){if(/^(step|zero)\b/.test(action))tell(said());return;}
  if(/^(step|zero)\b/.test(action)&&$('#shift')){
    $('#shift').focus({preventScroll:true});
    tell((action==='zero'?'Reset. ':'Limit reached. ')+said());return;
  }
  refocus=action;
}
for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{refocus=null;},true);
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
  const doc=project(s.base,next),was=s.doc;
  s.changes=next;s.doc=doc;s.draftName='';
  if(!sliding)s.span=windowFor(s.base,s.target,s.doc);
  redraw(sliding);
  if(!sliding&&active())change.play(slipParts(was,s,$('#forecast')));
}
function pick(id){
  s.selected=id;redraw();
  if(matchMedia('(max-width: 940px)').matches||$('#fcTest').getBoundingClientRect().top<0)
    $('#fcTools').scrollIntoView({block:'start'});
}

function close(){if(modal.open){modal.close();queueMicrotask(land);}}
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
const fetchPages=()=>paging||=import('./pages.js').then(m=>{pages=m;refresh();},()=>{paging=null;});
let lazy,tries=0;
const dialogs=()=>lazy||=import('./dialogs.js'+(tries?'?retry='+tries:'')).catch(e=>{
  lazy=null;tries++;   // a failed load is cached by URL
  throw Error('Could not load this panel. Check the connection and try again.');
});
function show(name,...args){
  const view=s.view,text=s.base?.text;
  return dialogs().then(d=>{
    if(s.view!==view||s.base?.text!==text)return;
    open(...d[name](...(['unavailable','another','editing','remove'].includes(name)?[]:[s]),...args));
  }).catch(error);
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
function recalc(){
  const now={...state(),asOf:undefined,selected:s.selected,name:s.draftName};
  try{restore(now);}catch{unavailable(now,'Some saved changes move an estimate further than today allows.','Cannot recalculate for today');return;}
  close();redraw();announce('Recalculated for '+fmtDay(s.base.today)+'.');
}
function unavailable(a,why,title){
  submitted={...a,changes:{},asOf:undefined,name:''};
  show('unavailable',a,why,title);
}
function library(){
  return dialogs().then(d=>{
    s.cases=d.readCases();open(...d.cases(s,historic));
    if(recoverable)modal.querySelector('form').insertAdjacentHTML('beforeend',row('recover','Reopen previous test','The source changed during a test.'));
  }).catch(error);
}
function load(a,confirmed=false){
  if(!confirmed&&(dirty()||a.text!==editor.getText())){
    submitted=a;
    show('another',a,dirty(),a.text!==editor.getText());return;
  }
  const changed=a.text!==editor.getText();
  restore(a);s.view='forecast';
  if(changed)editor.setText(a.text,'timeline.restore');
  close();refresh();
}
function act(action){
  const [cmd,k,n]=action.split(':'),id=Number(k);
  if(dirty()&&['edit','add','settings','delete','drop'].includes(cmd)){
    show('editing');return;
  }
  switch(cmd){
    case 'close':close();break;
    case 'settings':show('settings');break;
    case 'source':close();showSource();break;
    case 'cases':library();break;
    case 'load':load(s.cases[id]);break;
    case 'restore':load(submitted,true);break;
    case 'recover':load(recoverable);break;
    case 'inspect':unavailable(s.cases[id],'Some saved changes no longer fit the dates in this plan.');break;
    case 'recalc':recalc();break;
    case 'save':dialogs().then(d=>{open(...d.save(s,d.readCases().length));modal.querySelector('input').select();}).catch(error);break;
    case 'remove':submitted=s.cases[Number(n)];show('remove',submitted);break;
    case 'confirm':dialogs().then(d=>{d.removeCase(submitted);return library();}).catch(error);break;
    case 'search':{
      const next=$('#fcSearch');next.hidden=!next.hidden;
      if(!next.hidden)next.focus();else{next.value=s.search='';filterRows('');}break;
    }
    case 'select':pick(id);break;
    case 'what':$('#fcTools').scrollIntoView();break;
    case 'edit':show('item',id);break;
    case 'add':show('item',undefined,'');break;
    case 'delete':show('drop',id);break;
    case 'drop':{
      // removeItemLine validates the row. The caller removes precisely that source line.
      if(!removeItemLine(s.base.text,id))throw Error('Milestone not found.');
      const lines=s.base.text.split('\n');lines.splice(id,1);commit(lines.join('\n'));break;
    }
    case 'date':show('date');break;
    case 'dateAt':target(id);break;
    case 'jump':target(dateAt(s.doc,s.level));break;
    case 'fixed':target(s.doc.fixed.day);break;
    case 'method':show('method');break;
    case 'step':test({...s.changes,[s.selected]:(s.changes[s.selected]||0)+id});break;
    case 'zero':test({...s.changes,[s.selected]:0});break;
    case 'reset':close();test({});break;
    case 'direction':s.later=!s.later;$('#impact').innerHTML=impact(s);break;
    case 'expand':s.all=!s.all;$('#impact').innerHTML=impact(s);break;
    case 'impact':s.selected=id;test({...s.changes,[id]:(s.changes[id]||0)+(s.later?1:-1)*increment(byId(s.base,id))});break;
    case 'route':show('route');break;
    case 'constraints':show('constraints');break;
    case 'try':close();test(s.results.route.moves);$('#fcBanner').scrollIntoView({block:'start'});break;
    case 'apply':show('apply');break;

  }
}
function submit(el){
  const v=Object.fromEntries(new FormData(el));
  for(const key in v)v[key]=v[key].trim();
  switch(el.dataset.form){
    case 'apply':commit(active()?s.doc.text:setConfig(s.doc.text,'style',s.view),true);break;
    case 'date':target(parseDate(v.target));break;
    case 'config':{
      let text=s.base.text;
      for(const [key,value] of Object.entries(v))text=setConfig(text,key,value);
      commit(text);break;
    }
    case 'edit':case 'add':changeItem(v);break;
    case 'save':dialogs().then(d=>{d.saveCase({...state(),name:v.name});close();announce('Scenario saved in this browser.');}).catch(error);break;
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
  try{keep(()=>act(b.dataset.action));}catch(err){error(err);}
});
$('#scenarioList').addEventListener('click',library);
$('#fcInfo').addEventListener('click',()=>show('method'));
$('#forecast').addEventListener('input',({target:el})=>{
  try{
    if(el.id==='fcSearch'){s.search=el.value;filterRows(s.search);}
    if(el.id==='shift')test({...s.changes,[s.selected]:+el.value},true);
    if(el.id==='scrub'){
      change.finish();   // the date now follows the finger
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
    if(s.base?.text!==text||fresh){
      // Apply's edit, a carried edit, then Undo/Redo memory; any other open test is offered back.
      const own=nextPlan?.text===text?nextPlan:null,kept=own||fresh?null:carried(text);
      const plan=own||kept||(fresh?null:seen.get(text))||null;
      const lose=()=>{recoverable={...state(),name:'Previous test'};announce('Source changed. Reopen the previous test in Scenarios.');};
      if(dirty()&&!own&&!kept)lose();
      const ask=fresh||!s.base?{text}:{text,target:s.target,level:s.level};
      try{restore(plan||ask);}catch{
        if(plan&&!own){recoverable={...plan,name:plan.name||'Previous test'};announce('That test no longer fits today. Reopen it in Scenarios.');}
        restore(ask);
      }
      nextPlan=null;fresh=false;
      if(!active()&&!dirty())s.view=null;
    }
    s.c={...colors,axisFont:faces(s.doc.model.type,s.doc.model).number};
    if(active()){analyse();if(s.doc.valid&&scope(s.doc).names.length>2)fetchPages();}
    for(const area of document.querySelectorAll('.forecast-ui'))area.dataset.font=s.doc.model.font;
    if(active()||dirty())display(s);
    else $('#fcBanner').replaceChildren();
  },
  model(original){
    return dirty()?{...s.doc.model,style:active()?original.style:s.view||original.style}:original;
  },
  source(text){
    if(s.base?.text!==text||!dirty()&&s.asOf==null)return text;
    const out=dirty()?active()?s.doc.text:setConfig(s.doc.text,'style',s.view):text;
    // Shared as of the day it reads as of.
    return s.asOf==null?out:setConfig(out,'today',dayToISO(s.asOf));
  },
  // A new plan or example: nothing carries over.
  forget(){seen.clear();nextPlan=null;recoverable=null;fresh=true;},
  link(){return active()&&s.doc?{view:'forecast',target:s.target,level:s.level}:{};},
  notes(){
    if(!active()||!s.doc)return '';
    const sc=scope(s.doc);
    return statusText(s.doc,s.target)+' · '+s.level+'% confidence by '+(dateAt(s.doc,s.level)==null?'—':fmtDay(dateAt(s.doc,s.level)))+' · '+sc.line+'\n\n'+
      [...sc.left.map(t=>'- Left out: '+t),...sc.through.map(t=>'- '+t)].map(t=>t+'\n').join('')+(sc.left.length||sc.through.length?'\n':'');
  },
  cover(measure,colors=s.c){
    if(active()&&s.doc?.valid)return brief(s.doc,s.base,s.span,s.target,s.level,colors,measure);
    return null;
  },
  // undefined: a page is needed and still loading.
  scopePage(measure,colors=s.c){
    const whole=active()&&s.doc?.valid?leftLine(scope(s.doc)):'';
    if(!whole||scopeFits(s.doc,whole,measure))return null;
    if(pages)return pages.scopePage(s.doc,colors,measure);
    fetchPages();
  }
};
}
