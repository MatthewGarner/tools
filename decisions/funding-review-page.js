import {esc} from '../volvelle/text.js';
import {amount,appendReview,assess,comparison,judgements,openReview,signed} from '../volvelle/funding-review.js';
import {editionTrial} from '../bets/funding-inputs.js';
import {candidates,chooseFunding} from '../bets/funding.js';
import {fundingRecord} from '../bets/funding-record.js';
import {parse} from '../volvelle/diagrams/model.js';
import {surface} from '../volvelle/diagrams/mount.js';
import {download,slugify} from '../assets/app-common.js';

let css;
function style(){
 if(!css)css=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=new URL('./funding-review.css',import.meta.url);
  link.onload=resolve;
  link.onerror=()=>{link.remove();css=null;reject(Error('Could not load the review styles. Try again.'))};
  document.head.append(link);
 });
 return css;
}

export async function prepare(source,budget){
 const demo=source===null;
 if(demo){
  const {model,source:board,rules}=editionTrial(budget);
  const result=chooseFunding(candidates(model),rules);
  const reason=budget===11?'The licence unlocks both editions. We accepted the risk of a loss for £1k more in expected return.':
   'Both editions together exceeded the cap. Marketing offered the best expected return within it.';
  source=fundingRecord({model,result,reason,source:board});
 }
 const review=openReview(source);
 await style();
 return {demo,review};
}

const today=()=>{
 const d=new Date();
 return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
const field=(key,label,value)=>`<label>${label}<input type="text" inputmode="decimal" data-key="${key}" value="${esc(value)}" ${key==='received'?'placeholder="Pending"':''} autocomplete="off"></label>`;

export function showReview(slot,{demo,review},leave){
 const {unit,best,budget,title,previous,unfunded}=review;
 const money=n=>amount(n,unit),net=n=>signed(n,unit);
 const reason=review.text.split('## Chosen set')[0].match(/^My reasoning · (.+)$/m)?.[1]?.replace(/\\([\\|*_`[\]<>])/g,'$1');
 const betInputs=best.selected.map((r,i)=>{
  const values=previous?.values[i]||{spent:demo&&r.i===2?5:r.stake,received:demo?[0,0,20,32][r.i]:''};
  return `<fieldset data-bet="${i}"><legend>${esc(r.label)}</legend>
   <div class="meta">Stake ${esc(money(r.stake))} · Expected net ${esc(net(r.net))}</div>
   <div class="numbers">${field('spent','Spent',values.spent)}${field('received','Gross receipts',values.received)}</div>
   <div class="line-result"></div></fieldset>`;
 }).join('');
 const guide=previous?'Carried forward from '+previous.date+'. Use cumulative totals, including the amounts already recorded.':
  demo?best.size===3?'Translation missed its target. Audio brought in £20k but cost £1k extra. Try changing the receipts.':'Marketing brought in £32k. Try changing the receipts.':
   'Use cumulative totals for this set. Change spending if it differed from the original stake.';
 slot.innerHTML=`<div class="actions"><button id="back">← All cases</button>${demo?'<button id="own">Use my note →</button>':''}</div>
 <div class="review-grid">
  <div class="reading">
   <small>${demo?'Example':'Funding review'} / ${esc(title)}</small>
   <h1 tabindex="-1">Was it a good call?</h1>
   <p class="intro">${esc(guide)}</p>
   ${review.custom?`<p class="original-choice">You funded ${esc(best.selected.map(r=>r.label).join(', '))} for an expected ${esc(net(best.net))} net. The model favoured ${esc(review.recommended.selected.map(r=>r.label).join(', ')||'keeping the budget')} at ${esc(net(review.recommended.net))}. ${review.gap?'You gave up '+esc(money(review.gap))+' in expected return.':'The expected returns tied.'}</p>`:''}
   <div class="score" role="status"></div>
   <div id="bridge"></div>
   <p class="counter"></p>
   <details><summary>How the comparison works</summary>
    <p>For each resolved bet, expected gross is the original mean chance of success times the mean payoff. Expected net deducts the planned stake. Actual net deducts actual spending from receipts.</p>
    <p>The receipts bar adds the difference between actual and expected gross. The spending bar subtracts any extra cost or adds a saving. Amounts in the chart use up to six decimal places.</p>
    <p>Original budget ${esc(money(budget))}. The chart excludes pending bets. We have no observed outcome for ${unfunded.length?esc(unfunded.join(', ')):'any other funding choice'}.</p>
   </details>
  </div>
  <form autocomplete="off">
   <button type="button" id="jump"><span></span><b>Chart ↑</b></button>
   <section id="receipts">
    <small>01 &nbsp; / &nbsp; Outcome</small>
    <h2>What came back?</h2>
    <p>Enter amounts in <strong>${esc(unit)}</strong>. Leave receipts blank for a pending result. Enter 0 for no return.</p>
    ${betInputs}
    <label class="confirm"><input type="checkbox" name="confirmed" required><span>${demo?'Use this funded set for the example.':'These are the bets and stakes I approved.'}</span></label>
    <p class="hint">${review.verified?'The chosen figure matches the original inputs.':'These bets were reconstructed from the inputs alone. Check them against the actual decision.'}</p>
   </section>
   <section>
    <small>02 &nbsp; / &nbsp; Judgement</small>
    <h2>Would you do it again?</h2>
    ${reason?'<blockquote><b>Reason at the time</b><br>'+esc(reason)+'</blockquote>':''}
    <label>Evidence for this result<textarea name="evidence" required rows="2" placeholder="What changed? Where did you learn it?"></textarea></label>
    <fieldset class="choices"><legend>Given what you knew then, would you fund the same set?</legend>
    <div>${judgements.map(name=>'<label><input type="radio" required name="judgement" value="'+name+'"><span>'+name+'</span></label>').join('')}</div></fieldset>
    <label>What would you do next time?<textarea name="next" required rows="2" placeholder="Which assumption or decision rule would you keep or change?"></textarea></label>
    <label>Review date<input type="date" name="date" required></label>
    <p class="hint">This adds a dated section to a copy in this tab. Your original file stays unchanged.</p>
    <button class="btn primary" id="append">Add review to a copy →</button>
    <p role="alert" id="problem"></p>
   </section>
  </form>
  <section id="record" hidden>
   <small>Review added to a copy</small>
   <h2 tabindex="-1"></h2>
   <p class="summary"></p>
   <p class="hint">Copy just the review to the end of your note, or download the whole updated note. The file includes any original comments.</p>
   <div class="actions"><button class="btn primary" id="copy-review">Copy review</button><button id="save-review">Download full note</button></div>
   <p role="status" id="copied"></p>
   <details><summary>Review the Markdown</summary><textarea readonly rows="12" aria-label="Added Markdown"></textarea></details>
   <button id="restore">↶ Undo addition</button>
  </section>
 </div>`;
 const $=s=>slot.querySelector(s);
 const form=$('form'),fields=form.elements,record=$('#record');
 const chart=surface($('#bridge'));
 const bets=[...form.querySelectorAll('[data-bet]')];
 const values=()=>bets.map(b=>({spent:b.querySelector('[data-key=spent]').value,received:b.querySelector('[data-key=received]').value}));
 const status=$('.score'),counter=$('.counter'),jump=$('#jump span');
 $('#jump').onclick=()=>{status.scrollIntoView({block:'start'});status.tabIndex=-1;status.focus({preventScroll:true})};
 function show(){
  $('#problem').textContent='';
  try{
   const reading=assess(review,values());
   const {rows,actual,expected,count,gap,complete,costChange,incomeChange}=reading;
   const delta=n=>money(Math.abs(n))+(n<0?' below':n>0?' above':'');
   rows.forEach((r,i)=>{
    bets[i].querySelector('.line-result').textContent=r.closed?
     'Net '+net(r.actual)+' · '+(r.gap?delta(r.gap)+' forecast':'On forecast'):'Pending · excluded from both totals';
   });
   const scope=complete?'Net return':count+' of '+rows.length+' resolved';
   jump.textContent=count?scope+' · '+net(actual):'Waiting for receipts';
   status.innerHTML=count?`<span>${scope}</span><strong>${esc(net(actual))}</strong><span>${gap?esc(delta(gap))+' the forecast of '+esc(net(expected)):'In line with the forecast'}</span>`:
    `<span>Expected net for this set</span><strong>${esc(net(best.net))}</strong><span>Waiting for receipts</span>`;
   counter.textContent=count?'Receipts '+net(incomeChange)+' · Spending effect '+net(costChange)+'.'+(!complete?' Both totals cover resolved bets only.':''):'';
   const md=comparison(review,reading);
   chart.set(md?parse('volvelle-waterfall',md.split('\n').slice(1,-1).join('\n')):null);
  }catch(e){
   chart.set(null);
   for(const b of bets)b.querySelector('.line-result').textContent='';
   status.textContent=jump.textContent=e.message;
   counter.textContent='';
  }
 }
 // The chart appears on the first receipt. On a phone keep the active
 // input under the reader's finger as content above the form changes.
 for(const input of form.querySelectorAll('[data-key]'))input.oninput=()=>{
  const before=input.getBoundingClientRect().top;
  show();
  const shift=input.getBoundingClientRect().top-before;
  if(shift&&document.activeElement===input)window.scrollBy(0,shift);
 };
 form.oninput=()=>{$('#problem').textContent=''};
 fields.date.value=today();
 if(previous)fields.date.min=new Date(Date.parse(previous.date)+86400000).toISOString().slice(0,10);
 if(demo){
  fields.evidence.value=best.size===3?'The six-month statement shows no translation sales and £20k in audio receipts.':'The six-month marketing report records £32k in receipts.';
  fields.next.value=best.size===3?'Check paid pre-orders before buying the licence.':'Keep the spending cap and check the campaign estimate against prior editions.';
 }
 let added;
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   added=appendReview(review,{confirmed:fields.confirmed.checked,date:fields.date.value,values:values(),
    next:fields.next.value,evidence:fields.evidence.value,judgement:fields.judgement.value});
   form.hidden=true;record.hidden=false;
   $('#record h2').textContent=fields.date.value;
   $('#record .summary').textContent=fields.judgement.value+' · '+fields.next.value;
   $('#record textarea').value=added.section;
   $('#copied').textContent='';
   $('#record h2').focus();
   record.scrollIntoView({block:'start'});
  }catch(err){$('#problem').textContent=err.message}
 };
 $('#restore').onclick=()=>{
  added=null;record.hidden=true;form.hidden=false;
  $('#record textarea').value='';
  $('#append').focus();
 };
 $('#copy-review').onclick=async()=>{
  try{await navigator.clipboard.writeText(added.section);$('#copied').textContent='Review copied.'}
  catch{$('#record details').open=true;$('#record textarea').select();$('#copied').textContent='Copy the selected review.'}
 };
 $('#save-review').onclick=()=>download(slugify(title,'funding')+'-review.md',new Blob([added.markdown],{type:'text/markdown;charset=utf-8'}));
 $('#back').onclick=()=>leave(false);
 if(demo)$('#own').onclick=()=>leave(true);
 show();
 $('h1').focus({preventScroll:true});
 window.scrollTo(0,0);
 return ()=>{chart.dispose();slot.replaceChildren()};
}
