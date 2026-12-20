// The form previews an edit to the existing working Markdown. Only Apply
// commits it, through the same history as the other launch assumptions.
import {amount,cohortSource,launch,pilotCohort} from '../volvelle/launch-model.js';

const count=n=>n.toLocaleString('en-GB',{maximumFractionDigits:2});
const fields=({start,monthly,counts})=>JSON.stringify([start,monthly,counts]);
function counts(text){
 const cells=text.trim().split(/[,\t\r\n]/.test(text)?/[,\t\r\n]/:/ +/);
 if(cells.length!==12||cells.some(s=>!/^\d+$/.test(s.trim())))
  throw Error('Enter 12 whole numbers. Separate them with commas or paste a row or column.');
 return cells.map(Number);
}

export function mountCohort(panel,commit){
 const $=s=>panel.querySelector(s);
 const form=$('form'),title=$('summary'),start=$('#cohort-start');
 const net=$('#cohort-net'),series=$('#cohort-counts');
 const apply=$('#use-cohort'),direct=$('#direct'),status=$('#cohort-status');
 const result=$('#cohort-result'),mode=$('#cohort-mode'),error=$('#cohort-error');
 let current,shown;
 function populate(cohort){
  start.value=cohort.start;
  net.value=cohort.monthly;
  series.value=cohort.counts.join(', ');
 }
 function preview(){
  status.textContent='';
  $('#cohort-plan').hidden=true;
  try{
   const data={start:start.value,monthly:net.valueAsNumber,counts:counts(series.value)};
   const live=current.cohort&&fields(data)===fields(current.cohort);
   const next=live?current:launch(cohortSource(current,data));
   const {payments,average,counts:paid,monthly}=next.cohort;
   const {now}=next.test;
   result.hidden=false;
   error.textContent='';
   mode.textContent=live?'Average first-year margin':current.cohort?'Preview · previous cohort still live':'Preview · direct estimate still in use';
   $('#cohort-plan').hidden=!live||!next.decision.plan;
   $('#cohort-title').textContent=amount(next.values.high)+' per new member';
   const chart=$('#cohort-chart');
   chart.setAttribute('aria-label','Paying members in months 1 to 12, starting '+data.start+'. '+paid.join(', ')+'.');
   chart.replaceChildren(...paid.map((n,i)=>{
    const bar=document.createElement('i');
    bar.style.height=n/paid[0]*100+'%';
    bar.title='Month '+(i+1)+' · '+count(n);
    return bar;
   }));
   $('#cohort-initial').textContent='Month 1 · '+count(paid[0]);
   $('#cohort-final').textContent='Month 12 · '+count(paid[11]);
   $('#cohort-math').textContent=count(payments)+' payments ÷ '+count(paid[0])+' original members = '+count(average)+' payments each on average. At '+amount(monthly)+' net per payment, the strong case gives '+amount(next.test.x)+' after launch costs.';
   $('#cohort-impact').textContent=(now.action?now.action+(live?' leads':' would lead')+' by '+amount(Math.abs(now.expected)):(live?'Both options tie':'Both options would tie'))+'. '+(next.values.high<next.values.low?'This is below your weak margin. Check the two assumptions.':'');
   apply.disabled=!!live;
   apply.textContent=live?'Cohort in use':current.cohort?'Update cohort':'Use this cohort';
   return next;
  }catch(e){
   // Keep the phone form in place while someone replaces all twelve counts.
   mode.textContent=$('#cohort-title').textContent?'Last valid preview · edit pending':'Preview unavailable';
   $('#cohort-impact').textContent='Finish the edit to update this preview.';
   apply.disabled=true;
   error.textContent=e.message+' The decision has not changed.';
  }
 }
 populate(pilotCohort);
 form.addEventListener('input',preview);
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const next=preview();
  if(!next||next===current)return;
  commit(next);
  status.textContent='The strong margin now follows this cohort.';
 });
 direct.onclick=()=>{
  commit(launch(cohortSource(current,null)));
  status.textContent='Direct estimate restored. The cohort is no longer in the working note.';
 };
 panel.addEventListener('toggle',()=>{if(panel.open)preview()});
 if(location.hash==='#cohort')panel.open=true;
 return model=>{
  current=model;
  const {cohort}=model;
  title.textContent=cohort?'Strong retention · Live cohort from '+cohort.start:'Use a retention cohort for the strong case';
  direct.hidden=!cohort;
  if(cohort){
   direct.textContent='Restore '+amount(cohort.direct)+' estimate';
   if(fields(cohort)!==shown)populate(cohort);
  }
  shown=cohort&&fields(cohort);
  if(panel.open)preview();
 };
}
