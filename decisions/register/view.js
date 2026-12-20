import {esc} from '../../volvelle/text.js';
import {day,scoreText} from '../../volvelle/diagrams/forecast.js';
import {stateOn,candidates,compare,forecastSource} from './model.js';

const kinds={linked:'Decision',launch:'Launch decision',funding:'Funding review',forecast:'Forecast'};
const sections={overdue:'Past due',today:'Due today',pending:'Awaiting receipts',upcoming:'Coming up',reviewed:'Reviewed or resolved',future:'Recorded later'};
const paths={
 linked:['Linked decisions','/decisions/linked/#open'],
 launch:['Linked decisions','/decisions/linked/#open'],
 funding:['Funding review','/decisions/#reopen'],
 forecast:['Forecasts','/volvelle/diagrams.html#forecast']
};
const how={
 linked:'Open the original note and its linked inputs to add evidence in Decision record.',
 launch:'Open the original reading club note to revisit its live assumptions. The dated choice stays fixed.',
 funding:'Open the original funding note to record cumulative receipts.',
 forecast:'Paste this fixed forecast into Forecasts to record a result on a separate copy.'
};
export const plural=(n,noun)=>n+' '+noun+(n===1?'':'s');
export function description(r){
 return kinds[r.kind]+' · '+day(r.made)+' · '+(r.kind==='forecast'?r.chance+'% for '+day(r.due):r.choice+(r.due?' · Review '+day(r.due):''));
}
function reason(r,state){
 if(state==='future')return 'Recorded after the selected date.';
 if(r.kind==='forecast'){
  const outcome=state==='reviewed'?' · '+r.result:' · Check the result';
  return r.chance+'% chance of yes'+outcome;
 }
 if(r.kind==='funding')return r.pending?'Awaiting '+r.pending:r.closed+' resolved · Actual net '+r.actual;
 return r.choice+' · '+(state==='reviewed'?r.reflection:r.condition||r.reason);
}
function facts(r,state){
 if(state==='future')return [['Record date',day(r.made)]];
 if(r.kind==='forecast')return [
  ['Predicted',r.chance+'% chance of yes on '+day(r.due)],['Made',day(r.made)],
  ...(state==='reviewed'?[['Outcome',r.result+' · recorded '+day(r.recorded)],['Evidence',r.evidence]]:
   [['Check','Verify the event on the target date. No result was recorded by the selected date.']])
 ];
 if(r.kind==='funding')return [
  ['Funded',r.choice],['Receipts',plural(r.closed,'position')+' resolved'+(r.pending?'. Still open · '+r.pending:'')],
  ['Expected net',r.expected],['Actual net',r.actual],
  ['Scope','Both amounts cover the same resolved positions. No receipts are assumed for pending or unfunded bets.'],
  ['Evidence',r.evidence],['Fund again?',r.answer],['Next time',r.next],
  ['Reviewed',day(r.made)+'. The funding note gives no next review date.']
 ];
 return [
  ['Chose',r.choice+' · '+day(r.made)],['Reason',r.reason],
  ['Expected values',r.expected],['Review on',day(r.due)],
  ...(r.condition?[['Reconsider if',r.condition]]:[]),
  ...(state==='reviewed'?[['Evidence',r.evidence],['Sound at the time?',r.answer+' · '+r.reflection],['Reviewed',day(r.reviewed)]]:[])
 ];
}
export function fixedText(r,asOf){
 if(r.kind==='forecast')return forecastSource(r,asOf);
 return [r.title,...facts(r,stateOn(r,asOf)).map(([label,value])=>label+' · '+value)].join('\n');
}
function dateShown(r,state){
 if(state==='reviewed')return r.reviewed||r.recorded||r.made;
 return state==='future'?r.made:r.due||r.made;
}
function record(item,index,state){
 const {record:r,origin}=item;
 const [link,href]=paths[r.kind];
 const stamp=day(dateShown(r,state));
 return `<details class="record" data-index="${index}">
 <summary><time>${stamp}</time>
 <span class="title"><small>${kinds[r.kind]}</small><strong>${esc(r.title)}</strong></span>
 <span class="why">${esc(reason(r,state))}</span></summary>
 <div class="reading">
 <dl>${facts(r,state).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')}</dl>
 <p class="muted">Fixed copy · ${esc(origin)}</p>
 <p>${how[r.kind]} Nothing is sent when you follow the link.</p>
 <div class="bar">
 <a href="${href}" target="_blank" rel="noopener">Open ${link} ↗</a>
 ${state==='future'?'':'<button class="copy">'+(r.kind==='forecast'?'Copy forecast source':'Copy fixed details')+'</button>'}
 <button class="remove">Remove from register</button>
 </div>
 <p class="feedback" role="status"></p></div></details>`;
}
export function timeline(items,asOf,queue){
 const visible=queue?['overdue','today','pending']:Object.keys(sections);
 const html=visible.map(state=>{
  const group=items.map((item,i)=>({...item,i})).filter(({record:r})=>stateOn(r,asOf)===state);
  if(!group.length)return '';
  group.sort(({record:a},{record:b})=>dateShown(a,state).localeCompare(dateShown(b,state))*(state==='reviewed'?-1:1));
  return '<h3 class="group">'+sections[state]+' <span>'+group.length+'</span></h3>'+
   group.map(item=>record(item,item.i,state)).join('');
 }).join('');
 return html||'<p>Nothing needs a review on this date. See All records for upcoming and completed work.</p>';
}
function exclusions(group,items,asOf){
 const records=items.map(i=>i.record);
 const decisions=records.filter(r=>r.kind!=='forecast').length;
 const future=records.filter(r=>r.kind==='forecast'&&r.made>asOf).length;
 const other=items.length-decisions-future-group.rows.length;
 const list=group.rows.filter(row=>row.exclude).map(row=>
  day(row.target)+' · '+items[row.path].origin+' · '+row.exclude);
 if(future)list.push(plural(future,'forecast')+' made after '+day(asOf));
 if(other)list.push(plural(other,'forecast')+' with a different event or lead time');
 if(decisions)list.push(plural(decisions,'decision or funding review')+'. Only forecast rows are scored.');
 return list.length?'<details><summary>Outside this comparison</summary><ul>'+list.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul></details>':'';
}

export function showComparison(host,items,asOf){
 const records=items.map(i=>i.record);
 const groups=candidates(records,asOf).sort((a,b)=>b.rows.length-a.rows.length);
 if(!groups.length){
  host.innerHTML='<p>No forecasts were made by this date. Choose notes with dated Volvelle forecasts.</p>';return;
 }
 host.innerHTML=`<p>Compare only predictions with the same event definition and lead time. Check the evidence yourself before including a forecast.</p>
 <label class="group-picker">Event and lead time<select id="group"><option value="">Choose forecasts…</option>
 ${groups.map((g,i)=>'<option value="'+i+'">'+plural(g.days,'day')+' · '+esc(g.event)+'</option>').join('')}</select></label>
 <div id="selection"></div>`;
 const select=host.querySelector('#group'),target=host.querySelector('#selection');
 select.onchange=()=>{
  target.replaceChildren();
  if(!select.value)return;
  const g=groups[Number(select.value)];
  const allowed=g.rows.filter(r=>!r.exclude).sort((a,b)=>a.target.localeCompare(b.target));
  target.innerHTML=`<h3>${esc(g.event)}</h3>
   <p>${plural(g.days,'day')} ahead · ${allowed.length} eligible out of ${g.rows.length} matching forecasts.</p>
   ${exclusions(g,items,asOf)}
   ${allowed.length>=2?'<button id="all-eligible">Select eligible forecasts</button>':''}
   ${allowed.length?'<div class="report sub"><span>Target and evidence</span><span class="chance">Chance</span><span class="result">Result</span></div>':''}
   <div class="checklist">${allowed.map(row=>`<div class="report"><label class="check">
    <input type="checkbox" value="${row.path}" aria-label="${day(row.target)}, ${row.percent}%, ${row.status}. ${esc(row.evidence)} · ${esc(items[row.path].origin)}"><span><strong>${day(row.target)}</strong>
    <span>${esc(row.evidence)}</span><span class="sub">${esc(items[row.path].origin)}</span></span></label>
    <span class="chance">${row.percent}%</span><span class="result">${row.status}</span></div>`).join('')}</div>
   ${allowed.length<2?'<p>Choose another group or add more resolved forecasts. Comparing requires at least two.</p>':
    '<div id="compare-actions"><label class="check"><input id="confirm" type="checkbox">I checked that these events are comparable.</label><button id="compare" class="primary" disabled>Compare selected</button></div><div id="score" role="status"></div>'}`;
  if(allowed.length<2)return;
  const inputs=[...target.querySelectorAll('.report input')];
  const all=target.querySelector('#all-eligible'),ok=target.querySelector('#confirm');
  const run=target.querySelector('#compare'),out=target.querySelector('#score');
  const selected=()=>new Set(inputs.filter(i=>i.checked).map(i=>Number(i.value)));
  function update(reset=true){
   if(reset)ok.checked=false;
   out.replaceChildren();
   const n=selected().size;
   run.textContent='Compare selected ('+n+')';
   run.disabled=!ok.checked||n<2;
   all.textContent=n===inputs.length?'Clear selection':'Select eligible forecasts';
  }
  inputs.forEach(i=>i.onchange=()=>update());
  all.onclick=()=>{
   const check=selected().size<inputs.length;
   inputs.forEach(i=>i.checked=check);update();
  };
  ok.onchange=()=>update(false);
  run.onclick=()=>{
   const {count,brier,rows,chart}=compare(records,asOf,g,selected());
   const total=rows.filter(r=>r.status==='yes').length;
   const mean=rows.reduce((n,r)=>n+r.percent,0)/count;
   const bar=(label,n)=>'<div class="rate"><span>'+label+'</span><span class="track"><i style="width:'+n+'%"></i></span><b>'+Number(n.toFixed(1))+'%</b></div>';
   out.innerHTML=`<small>Selected forecasts only</small><p><strong>${scoreText(brier)}</strong> Brier score</p>
   ${bar('Average forecast',mean)}${bar('Observed yes',total/count*100)}
   <p>${total} of ${count} came true.${allowed.length>count?' Unselected forecasts · '+(allowed.length-count)+'.':''}${items.length>allowed.length?' Other records excluded · '+(items.length-allowed.length)+'.':''}</p>
   <p>Average the squared difference between each probability and its outcome (yes = 1, no = 0). Lower is better. A small or selected sample can mislead.</p>
   <details><summary>Individual errors</summary><ul>${rows.map(r=>'<li>'+day(r.target)+' · ('+r.percent/100+' − '+(r.status==='yes'?1:0)+')² = '+scoreText(r.loss)+'</li>').join('')}</ul></details>
   ${chart?'<details><summary>Calibration plot · Markdown</summary><pre>'+esc(chart)+'</pre></details>':''}`;
  };
  update();
 };
}
