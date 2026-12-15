import {button,ib,row,icon,esc,option} from './ui.js';
import {dateAt,fmtDay,short,byId,label,bounds,movable,monthly,increment,signed,limitations,scope} from './forecast.js';
import {density,cursor,rows,gap,score,pct,pos,range} from './chart.js';
import {writtenText} from '../deadline.js';
import {localDay} from '../clock.js';

export const $=selector=>document.querySelector(selector);
const plur=(n,word)=>n+' '+word+(n===1?'':'s');
export const statusText=(doc,target)=>doc.valid?score(doc,target)+' by '+short(target):'No forecast';
function heading(s){
  const {doc,base,target}=s;
  $('#fcTitle').innerHTML=`<span>${esc(doc.model.title||'Untitled timeline')}</span>${icon('down',23)}`;
  $('#fcToday').innerHTML=icon('calendar',15)+'As of '+fmtDay(doc.today);
  const asOf=s.asOf!=null;
  $('#fcBanner').innerHTML=doc===base&&!asOf?'':`<div class="fc-draft">${icon('branch')}<span>${esc(s.draftName||'Test scenario')}&nbsp;· ${plur(Object.values(s.changes).filter(Boolean).length,'change')}&nbsp;· ${statusText(doc,target)}${doc===base?'':` (${gap(base,doc,target)||'unavailable'})`}${asOf?'&nbsp;· Figures as of '+esc(fmtDay(s.asOf)):''}&nbsp;· Share and export include changes</span> <div class="push"></div>${asOf?button('recalc','Recalculate for '+short(localDay()),'solid'):''}${doc===base?'':button('reset','Reset')}${button('save','Save scenario')}${asOf?'':button('apply','Review &amp; apply','solid')}</div>`;
  const warnings=doc.model.warnings.length;
  const notes=limitations(doc).slice(doc.valid?0:1);
  $('#fcMessage').hidden=s.view!=='forecast'||!(warnings||notes.length);
  $('#fcMessage').innerHTML=(warnings?button('source',icon('info')+esc(plur(warnings,'source warning')+' · Review source')):'')+
    (notes.length?button('method',icon('info')+esc(notes[0])+(notes.length>1?' · '+plur(notes.length-1,'more note'):'')):'');
}
function forecastView(s){
  const {doc,base,level,span,target,selected}=s;
  const n=doc.stats.lanes.length,total=scope(doc).total;
  const head=doc.valid?`<section class="overview">
    <div class="answer"><div class="kicker">Chance of finishing ${ib('method','info','Forecast assumptions')}</div>
      <div id="prob"></div>
      ${button('date',`by <strong id="by"></strong>${icon('down')}`,'by')}
      <div id="anchor"></div>
    </div>
    <div class="figure">
      <div class="caption"><span>Finish distribution</span><span>${base===doc?'Drag to test a date':'– – Original forecast'}</span></div>
      <div id="plot"><input id="scrub" type="range" aria-label="Forecast date" min="${Math.max(doc.today,span.start)}" max="${span.end}" value="${target}"></div>
    </div>
    <div class="confidence">
      <span class="fit">${button('method',icon('layers',16)+(total>n?n+' of '+plur(total,'workstream')+' modelled':plur(n,'workstream')))}</span>
      <label><select id="level" aria-label="Confidence level">${[50,60,70,75,80,85,90,95].map(v=>option(v,v+'%',level)).join('')}</select> confidence by</label>
      ${button('jump','<strong id="confDay"></strong>'+icon('arrow',15),'jump')} <span id="distance"></span>
      ${button('what',icon('branch')+'What if?','mobile','aria-label="Test a change"')}
    </div></section>`:`<div class="empty"><h2>Build a forecast</h2><p>${esc(limitations(doc)[0])}</p>${button('add','Add milestone','solid')}${button('source','Edit source')}</div>`;
  return head+`<section id="milestones">
    <div class="split tablehead"><h2>Milestones <sup>${doc.model.items.length}</sup></h2>
      <div class="legend"><i></i>P50<span></span>P90 <b></b> Fixed</div>
      <div class="push"></div>${ib('search','search','Filter milestones')}${button('add',icon('plus',16)+'Add','outline')}</div>
    <input type="search" id="fcSearch" placeholder="Filter by name, workstream or note" aria-label="Filter by name, workstream or note" ${s.search?'':'hidden'} value="${esc(s.search)}">
    <div class="data" id="fcRows">${rows(base,doc,span,selected)}</div>
    <p id="noHits" hidden>No matching milestones.</p>
  </section>`;
}
export function filterRows(search){
  let count=0;
  for(const node of document.querySelectorAll('#fcRows [data-match]')){
    node.hidden=!node.dataset.match.includes(search.toLowerCase().trim());
    if(!node.hidden)count++;
  }
  $('#noHits').hidden=!!count;
}
function plot(s){
  const {doc,base,span,c}=s,w=$('#plot').clientWidth;
  s.plotWidth=w;
  const {svg,grid}=density(doc,base,span,w,c);
  $('#plot').insertAdjacentHTML('afterbegin',`<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 ${w} 195">${svg}<g id="cursor"></g></svg>`);
  const input=$('#scrub'),offset=pos(span,+input.min);
  input.style.left=offset;input.style.width=`calc(100% - ${offset})`;
  $('#fcRows').insertAdjacentHTML('beforeend',`<div class="ruler">${grid.map(([d])=>`<i style="left:${pos(span,d)}"></i>`).join('')}<b></b></div>`);
  s.confDay=dateAt(doc,s.level);
  scrub(s);
}
export function scrub(s){
  const {doc,target,span,plotWidth:w,level,confDay}=s;
  $('#prob').textContent=score(doc,target);
  $('#prob').classList.toggle('long',score(doc,target).length>3);
  $('#by').textContent=fmtDay(target);
  const anchor=doc.model.items.find(i=>i.status==='fixed'&&i.p50===target);
  $('#anchor').innerHTML=anchor?`<b></b> ${esc(anchor.label)}`:doc.fixed?button('fixed','Back to '+short(doc.fixed.day)+icon('undo',14)):'Custom date';
  $('#filled').setAttribute('width',w*parseFloat(pos(span,target))/100);
  $('#cursor').innerHTML=cursor(span,target,w,s.c);
  $('#scrub').setAttribute('aria-valuetext',fmtDay(target)+', '+score(doc,target));
  $('#confDay').textContent=confDay==null?'—':fmtDay(confDay);
  const days=confDay-target;
  $('#distance').textContent=confDay==null?'':days?plur(Math.abs(days),'day')+(days>0?' later':' earlier'):'On target';
  $('#fcRows').style.setProperty('--marker',pos(span,target));
  const test=$('#test-score');
  if(test)test.textContent=statusText(doc,target)+(doc===s.base?'':' · '+gap(s.base,doc,target));
  if(doc!==s.base)heading(s);
}
export function impact(s){
  const {doc,level,results,later}=s;
  if(!doc.valid)return '';
  if(!results)return '<p class="loading">Testing each estimate…</p>';
  if(results.error)return `<p>${esc(results.error)}</p>`;
  const {ranked,route}=results;
  const key=later?'loss':'gain';
  const list=ranked.filter(r=>r[key]!=null).sort((a,b)=>Math.abs(b[key])-Math.abs(a[key]));
  const max=Math.max(1,...list.map(r=>Math.abs(r[key])));
  const broad=ranked.some(r=>r.step===1),mixed=broad&&ranked.some(r=>r.step===7);
  const move=mixed?'Moving':broad?'A month':'A week';
  const more=list.length>3;
  const show=s.all?list:list.slice(0,3);
  const targetMet=route.meets&&!route.steps.length;
  return `${targetMet?button('jump',icon('check')+level+'% reached · See date','outline wide'):button('route',icon('route')+'Explore a path to '+level+'%','solid wide')}
    <div class="split"><h3>${move} ${later?'later':'earlier'}</h3>
    ${button('direction',later?'Try earlier':'Try later','link')}</div>
    <p>${mixed?"One month for monthly ranges, one week otherwise. ":""}Impact on the chance of finishing by ${short(s.target)}, in percentage points.</p>
    ${show.map(r=>{
      const i=byId(doc,r.id);
      const name=label(doc,i);
      return button('impact:'+r.id,`<span>${esc(name)}</span> <strong>${signed(r[key])}</strong><i style="width:${100*Math.abs(r[key])/max}%"></i>`,'impact '+(later?'loss':''),`title="Test ${esc(name)} a ${r.step===1?'month':'week'} ${later?'later':'earlier'}"`);
    }).join('')||`<p>No estimate can move a full ${mixed?'step':'week'} ${later?'later':'earlier'}.${later||targetMet?'':' Explore a path to try shorter moves.'}</p>`}
    ${more?button('expand',s.all?'Show fewer':'All '+list.length+' estimates '+icon('down',14),'link'):''}
    `;
}
function test(s){
  const {base,doc,selected,changes}=s;
  const i=byId(doc,selected),before=byId(base,selected);
  if(!i)return `<h2>What if?</h2>${button('add','Add a milestone','outline wide')}`;
  const [lo,hi]=bounds(base,before),n=changes[selected]||0;
  const due=i.deadline,step=increment(i),unit=monthly(i)?'month':'week';
  const feeds=doc.model.items.filter(a=>a.after?.some(v=>v.srcLine===selected));
  return `<div class="split"><h2>What if?</h2>${ib('cases','branch','Scenario library')}</div>
    <label class="choose"><select id="choice" aria-label="Milestone to test">${doc.model.items.map(v=>option(v.srcLine,label(doc,v),selected)).join('')}</select></label>
    ${movable(i)?`<div class="split shift-title"><span>${i.derived?'Change duration':'Move estimate'}</span><strong id="shiftValue">${n?signed(n)+' '+(monthly(i)?'month':'day')+(Math.abs(n)===1?'':'s'):'No change'}</strong></div>
    <input type="range" min="${lo}" max="${hi}" value="${n}" id="shift" aria-label="Change in ${monthly(i)?'months':'days'}">
    <div class="quick">${button('step:-'+step,'−1 '+unit,'outline',n-step<lo?'disabled':'')}${button('zero','Reset','',!n?'disabled':'')}${button('step:'+step,'+1 '+unit,'outline',n+step>hi?'disabled':'')}</div>`:
    `<p>${i.status==='fixed'||i.status==='done'?'This date is '+i.status+'.':'Use an open range with matching date precision to test a shift.'}</p>`}
    <div class="detail">
      ${button('edit:'+selected,esc(range(i))+icon('edit',15),'link')}
      ${i.after?.length?`<p>After ${esc(i.after.map(a=>a.label).join(', '))} · ${esc(i.rawDates)}</p>`:''}
      ${feeds.length?`<p>Feeds ${esc(feeds.map(v=>v.label).join(', '))}</p>`:''}
      ${due?`<p>${due.passed?'Deadline passed':due.dueToday?'Due today,':pct(due.p)+' by'} ${short(due.day)} · ${esc(due.targetLabel)}${due.gapDays?' less '+due.gapDays+'d':''}${writtenText(i)?`<small>${esc(writtenText(i))}</small>`:''}</p>`:''}
      ${i.note?`<p class="note">${esc(i.note)}</p>`:''}
      <strong id="test-score">${statusText(doc,s.target)}${doc!==base?' · '+gap(base,doc,s.target):''}</strong>
    </div>`;
}
function clocks(s){
  const items=s.doc.clocks;
  return items.length?`<section class="clocks"><div class="kicker">Decision dates</div>
    ${items.map(a=>row('edit:'+a.it.srcLine,label(s.doc,a.it),(a.state==='closed'?'Decision passed · ':'Decide by ')+fmtDay(a.day),'clock')).join('')}</section>`:'';
}
function rail(s){
  const {doc}=s;
  return `<section id="fcTest">${test(s)}</section>
    ${doc.valid?`<section id="impact">${impact(s)}</section>`:''}${clocks(s)}`;
}
// Focus and caret survive a redraw.
function focused(){
  const el=document.activeElement;
  if(!el||!$('#forecast')?.contains(el))return null;
  const key=el.id?'#'+CSS.escape(el.id):el.dataset.action?`[data-action="${CSS.escape(el.dataset.action)}"]`:null;
  return key&&{el,key,at:[...$('#forecast').querySelectorAll(key)].indexOf(el),caret:el.selectionStart!=null?[el.selectionStart,el.selectionEnd]:null};
}
export function display(s,keepSlider=false){
  const was=focused();
  paint(s,keepSlider);
  if(was&&!was.el.isConnected){
    const all=$('#forecast').querySelectorAll(was.key),next=all[Math.min(was.at,all.length-1)];
    if(next&&!next.disabled){next.focus({preventScroll:true});if(was.caret&&next.setSelectionRange)next.setSelectionRange(...was.caret);}
  }
}
function paint(s,keepSlider){
  const {view,doc}=s;
  heading(s);
  if(view!=='forecast')return;
  const slider=keepSlider&&doc.valid?$('#shift'):null;
  $('#fcSurface').innerHTML=forecastView(s);
  if(slider){
    // Preserve pointer capture on the native range during a drag.
    const shell=document.createElement('div');
    shell.innerHTML=test(s);
    const children=Array.from(shell.children);
    const parent=$('#fcTest');
    for(const child of [...parent.children])if(child!==slider)child.remove();
    let past=false;
    for(const child of children){
      if(child.id==='shift')past=true;
      else parent.insertBefore(child,past?null:slider);
    }
    if($('#impact'))$('#impact').innerHTML=impact(s);
  }else $('#fcTools').innerHTML=rail(s);
  if(view==='forecast'){
    filterRows(s.search);
    if(doc.valid)plot(s);
  }
}
