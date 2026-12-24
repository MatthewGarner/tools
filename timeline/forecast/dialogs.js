/* The Forecast's dialogs, fetched when the first one opens (timeline/forecast/controller.js).
   Each builder returns open()'s arguments: [form name, title, body, submit label]. Pure HTML; no DOM. */
import {forecast,project,byId,label,movable,monthly,dayToISO,fmtDay,short,chance,dateAt,limitations,differences,laneChances,scope} from './forecast.js';
import {pct,score,range} from './chart.js';
import {esc,button,ib,row,field,icon,option} from './ui.js';
import {statusText} from './workspace.js';
export {readCases,saveCase,removeCase} from './library.js';

const days=(n,i)=>`${Math.abs(n)} ${i&&monthly(i)?'month':'day'}${Math.abs(n)===1?'':'s'}`;
export const settings=s=>{
  const m=s.base.model;
  return ['config','Timeline settings',field('title','Title',m.title)+field('today','Forecast as of',m.today==null?'':dayToISO(m.today),'type="date"')+
    '<p>Leave the date empty to use your local calendar.</p>'+field('verdict','Presentation headline',m.verdict,'placeholder="Automatic"'),'Update timeline'];
};
export function cases(s,historic){
  const at=s.target;
  function entry(doc,name,detail,cmd){
    const end=dateAt(doc,s.level),mass=chance(doc,at);
    const data=`<span>${esc(name)}<small>${esc(detail)}</small><i class="meter" style="width:${100*(mass??0)}%"></i></span>
      <strong>${esc(score(doc,at))}</strong><span>${end==null?'—':fmtDay(end)}</span>`;
    return cmd?button(cmd,data,'compare'):`<div class="compare">${data}</div>`;
  }
  return ['library','Scenarios',`<p>Compare each option against the same finish date. Select a saved scenario to reopen it with its own target.</p>
    <div class="compare key"><span>Scenario</span><span>${short(at)}</span><span>${s.level}% by</span></div>
    ${entry(s.base,'Original plan','')}
    ${s.doc!==s.base?entry(s.doc,s.draftName||'Current test','Preview'):''}
    ${s.cases.map((a,k)=>{
      let doc;
      try{doc=project(historic(a)?forecast(a.text,a.asOf):forecast(a.text),a.changes);}catch{
        return `<div class="split">${row('inspect:'+k,a.name,'Check estimates before reopening')}${ib('remove:cases:'+k,'close','Remove '+a.name)}</div>`;
      }
      const n=Object.values(a.changes).filter(Boolean).length;
      const info=[a.text!==s.base.text?'Different plan':'',n===1?'1 change':n+' changes',a.target!==at?'Saved for '+short(a.target):'',historic(a)?'As of '+short(a.asOf):''].filter(Boolean).join(' · ');
      return `<div class="split">${entry(doc,a.name,info,'load:'+k)}${ib('remove:cases:'+k,'close','Remove '+a.name)}</div>`;
    }).join('')}
    ${row('save','Save this scenario','Only on this device','plus')}`];
}
export function item(s,id,lane){
  const i=byId(s.base,id);
  if(!i)return ['add','Add a milestone',field('label','Name','','required')+field('lane','Workstream',lane)+
    field('estimate','Dates or dependency',dayToISO(s.doc.today+14)+' .. '+dayToISO(s.doc.today+28),'required')+
    '<p>Give a P50 and P90 date, a single date with [fixed], or use [after: Name] [takes: 1w..2w].</p>'+field('note','Note',''),'Add milestone'];
  const links=s.base.model.items.filter(a=>a.after?.some(v=>v.srcLine===i.srcLine));
  return ['edit','Edit milestone',`<input type="hidden" name="id" value="${id}">${field('label','Name',i.label,'required')}${field('lane','Workstream',i.lane)}
    ${i.derived?`<p>After ${esc(i.afterRefs.join(', '))}</p>`:''}
    ${field('estimate',i.derived?'Duration range':'Date or P50 .. P90 range',i.rawDates,'required')}
    <label>Status<select name="status">${[['','Open'],['risk','At risk'],...i.derived?[]:[['done','Done'],['fixed','Fixed']]].map(([k,v])=>option(k,v,i.status||'')).join('')}</select></label>
    ${field('note','Note',i.note)}
    ${links.length?`<p>Feeds ${esc(links.map(v=>v.label).join(', '))}</p>`:''}
    <div class="split">${button('source',icon('code')+'Edit dependencies in source','link')}${button('delete:'+id,'Remove','danger')}</div>`,'Save milestone'];
}
export const date=s=>['date','Test a finish date',`<p>Moving this date leaves fixed milestones and individual deadlines in place.</p>
    ${field('target','Finish by',dayToISO(s.target),`type="date" required min="${dayToISO(s.doc.today)}"`)}
    ${s.doc.model.items.filter(i=>i.status==='fixed'&&i.p50>=s.doc.today).map(i=>row('dateAt:'+i.p50,label(s.doc,i),fmtDay(i.p50))).join('')}
    ${[50,80,90,95].map(l=>{const d=dateAt(s.doc,l);return d!=null?row('dateAt:'+d,l+'% confidence',fmtDay(d)):'';}).join('')}`,'Use this date'];
export function method(s){
  const {doc,target}=s;
  return ['','How the forecast works',`<p>The shaded area is the chance that all modelled workstreams finish by ${fmtDay(target)}. Scrub the date or use the arrow keys. The height shows when a finish is most likely.</p>
  <p>P50 is the middle estimate. P90 is the date with a 90% chance of completion. Timeline fits a normal curve to each range, conditional on open work still being unfinished on ${fmtDay(doc.today)}.</p>
  <p>Within each workstream the least likely open range governs each date. Separate streams are multiplied as independent, unless their finishes are worked out from the same open work. That work is then early or late for all of them. Fixed events set reference dates. An individual deadline in Decisions uses the same curve for its own milestone; where its range began before today, the figure as written, including days already past, is shown beside it.</p>
  ${limitations(doc).filter(n=>!n.startsWith('Left out')).map(n=>`<p><strong>${esc(n)}</strong></p>`).join('')}
  <div class="split line key"><span>Workstream</span><span>By ${fmtDay(target)}</span></div>
  ${laneChances(doc,target).map(l=>`<div class="split line"><span>${esc(l.name)}</span><strong>${pct(l.p)}</strong></div>`).join('')}
  ${doc.valid?`<div class="split line total"><span>All modelled together</span><strong>${esc(score(doc,target))}</strong></div>`:''}
  ${(doc.stats.excluded||[]).map(x=>`<div class="split line"><span>${esc(x.name)}<small>${esc(x.label)} is a single date, ${esc(fmtDay(x.day))}</small></span><span>Not modelled</span></div>`).join('')}
  ${scope(doc).groups.filter(g=>!g.reason.startsWith('A single date')).map(g=>`<p><strong>Left out: ${esc(g.reason.toLowerCase())}</strong></p>${g.items.map(t=>`<div class="line">${esc(t)}</div>`).join('')}`).join('')}`];
}
export function route(s){
  const a=s.results.route;
  return ['',a.meets?'A path to '+s.level+'%':'Best path tested',`<p>${score(s.doc,s.target)} → ${pct(a.score)} by ${fmtDay(s.target)}. ${a.meets?'':'The search fell short of '+s.level+'%.'}</p>
  ${a.steps.map(({id,amount,score},k)=>{
    const i=byId(s.doc,id);
    return `<div class="split line"><span>${k+1}. ${esc(label(s.doc,i))}<small>${days(amount,i)} ${i.derived?'shorter':'earlier'}</small></span><strong>${pct(score)}</strong></div>`;
  }).join('')}
  <p>${s.doc.model.items.some(i=>i.deadline)?'This tests the combined finish date. Check individual deadlines in Decisions. ':''}Each step recalculates dependencies and the combined chance. The search tries up to four moves among the eight estimates that gain most. A move is at most one week (one calendar month for a monthly estimate), or less where an estimate cannot move that far. It cannot assess cost, staffing or feasibility.</p>
  ${row('constraints','Choose what can move',s.excluded.length?s.excluded.length+' excluded':'All editable estimates allowed','lock')}
  ${a.steps.length?button('try','Try these changes','solid wide'):button('jump','See the confidence date','outline wide')}`];
}
export const constraints=s=>['constraints','What can move?',`<p>Uncheck estimates to hold their inputs steady during the search. A linked finish can still move with its predecessors.</p>
      ${s.base.model.items.filter(movable).map(i=>`<label class="constraint"><input type="checkbox" name="change" value="${i.srcLine}" ${s.excluded.includes(i.srcLine)?'':'checked'}>${esc(label(s.base,i))}</label>`).join('')}`,'Recalculate path'];
/* A saved test that no longer fits: its own source is untouched, so list what it changed. */
export function unavailable(a,why,title='Cannot open this scenario'){
  const f=forecast(a.text);
  const list=Object.entries(a.changes).filter(([,n])=>n).map(([k,n])=>{
    const i=byId(f,k);
    return `<div class="line">${esc(i?label(f,i):'Line '+(+k+1))}<small>${days(n,i)} ${n<0?(i?.derived?'shorter':'earlier'):(i?.derived?'longer':'later')}</small></div>`;
  }).join('');
  return ['',title,`<p>${why} Your saved scenario is unchanged.</p><div class="line key">Saved changes</div>${list}
    ${row('restore','Open the plan for today without these changes','Your saved scenario stays as it was')}`];
}
export function apply(s){
  if(s.asOf!=null)return ['','Recalculate first',`<p>The figures in this test are as of ${fmtDay(s.asOf)}. Recalculate it for today before applying it.</p>${row('recalc','Recalculate for today')}`];
  return ['apply','Review changes',`<p>${statusText(s.base,s.target)} → ${statusText(s.doc,s.target)}. Applying will update the source. Undo restores the original estimates and this test.</p>
    ${differences(s.base,s.doc).map(({item,before,type})=>`<div class="line">${esc(label(s.doc.model.items.includes(item)?s.doc:s.base,item))}<small>${esc(type)}: ${esc(before?range(before)+' → ':'')}${esc(range(item))}</small></div>`).join('')}
    ${s.doc.model.warnings.map(w=>`<p>${esc(w)}</p>`).join('')}`,'Apply to plan'];
}
export const another=(a,dirty,other)=>['','Open another scenario?',`<p>${dirty?'This will replace the active test. Save it first if you need it later. ':''}${other?'This scenario uses another plan. Opening it replaces the editor text in one undoable edit.':''}</p>${row('restore','Open '+a.name)}`];
export const editing=()=>['','Editing a scenario',`<p>Apply or reset the changes to edit your plan. You can save this test and return to it later.</p>
      ${row('apply','Review & apply')}${row('save','Save scenario')}${row('reset','Reset changes')}`];
export const save=(s,n)=>['save','Save scenario',`<p>${statusText(s.doc,s.target)} · Only in this browser and its backups.</p>${field('name','Name','Scenario '+(n+1),'required maxlength="100"')}`,'Save'];
export const remove=a=>['','Remove saved scenario?',row('confirm','Remove '+a.name,'From this device','close')];
export const drop=(s,id)=>['','Remove milestone?',`<p>Dependent milestones may become unplaced. Undo can restore the current plan.</p>${row('drop:'+id,'Remove '+label(s.base,byId(s.base,id)))}`];
