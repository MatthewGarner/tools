import {symbol,icon} from './art.js';
import {analyse,defaults} from './buses-model.js';

const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);

// Two worked positions on each chart. Opening the case carries exactly
// the selected position into the full calculation, with no board writes.
function club(){
 const cautious=$('#retention input:checked').value==='20';
 const x=cautious?76.8:182.4,y=cautious?101:53;
 $('#club .point').setAttribute('cx',x);
 $('#club .point').setAttribute('cy',y);
 $('#club .mark').setAttribute('d','M'+x+' '+y+'V85');
 $('#club .result').textContent=cautious?
  'Waiting beats launching by £9,600 in expected value. A pilot could change the call.':
  'Launching beats waiting by £19,200 in expected value. Is a pilot still worth it?';
 $('#club .follow').href='./launch.html'+(cautious?'#cautious':'');
}
function service(){
 const input={...defaults,west:Number($('#departures input:checked').value)};
 const {selected:p}=analyse(input);
 $('#service .extra').setAttribute('transform',input.west===1?'translate(-126 88)':'translate(0 0)');
 $('#service .result').textContent=p.mean+' expected rides. On the West loop the average wait is '+p.wait+' minutes.';
 $('#service .follow').href='./buses.html'+(input.west===defaults.west?'':'#'+new URLSearchParams(input));
}
function funding(){
 const tight=$('#budget input:checked').value==='10';
 $('#funding').classList.toggle('tight',tight);
 $('#funding .limit').setAttribute('transform',tight?'translate(-26 0)':'translate(0 0)');
 $('#funding .limit text').textContent=tight?'£10k':'£11k';
 $('#funding .result').textContent=tight?
  'Marketing leads at £26,000 expected net. Both editions together exceed the budget.':
  'Both editions lead at £27,000 expected net. Marketing is just £1,000 behind.';
}
function draw(){club();service();funding()}
$('#retention').onchange=club;
$('#departures').onchange=service;
$('#budget').onchange=funding;
window.addEventListener('pageshow',draw);
draw();

const input=$('#source'),file=$('#note-file');
let raw=input.value,ticket=0;
const warn=text=>{$('#warning').textContent=text};
async function compare(fromNote){
 const button=fromNote?$('#recalculate'):$('#compare');
 button.setAttribute('aria-busy','true');
 warn('');
 try{
  const [{openFunding},{editionTrial,readFundingNote}]=await Promise.all([
   import('../bets/funding-view.js'),import('../bets/funding-inputs.js')
  ]);
  const trial=fromNote?readFundingNote(raw):editionTrial($('#budget input:checked').value);
  openFunding(trial.model,trial.source,trial.rules);
 }catch(error){
  warn(error instanceof TypeError?'Could not load the funding calculator. Check your connection and try again.':error.message);
  $('#warning').scrollIntoView({block:'nearest'});
 }finally{button.removeAttribute('aria-busy')}
}
$('#compare').onclick=()=>compare(false);
$('#recalculate').onclick=()=>compare(true);
function update(value){
 ticket++;
 raw=value;
 if(input.value!==value)input.value=value;
 warn('');
}
input.oninput=()=>update(input.value);
$('#clear').onclick=()=>{update('');input.focus()};
$('#browse').onclick=()=>file.click();
file.onchange=async()=>{
 const selected=file.files[0],id=++ticket;
 if(!selected)return;
 file.value='';
 try{
  if(selected.size>800000)throw Error('Choose a shorter funding note.');
  const value=new TextDecoder('utf-8',{ignoreBOM:true,fatal:true}).decode(await selected.arrayBuffer());
  if(ticket===id)update(value);
 }catch(e){if(ticket===id)warn(e instanceof TypeError?'Choose a UTF-8 Markdown file.':e.message)}
};

let dispose;
async function review(sample){
 const id=++ticket;
 const opener=$(sample?'#demo':'#outcomes');
 opener.setAttribute('aria-busy','true');
 warn('Opening review…');
 try{
  const {prepare,showReview}=await import('./funding-review-page.js');
  const budget=Number($('#budget input:checked').value);
  const draft=await prepare(sample?null:raw,budget);
  if(ticket!==id)return;
  const slot=$('#assessment');
  warn('');
  $('#journeys').hidden=true;
  slot.hidden=false;
  dispose=showReview(slot,draft,own=>{
   dispose?.();dispose=null;
   slot.hidden=true;
   $('#journeys').hidden=false;
   if(location.hash==='#review')history.replaceState(null,'',location.pathname);
   if(own)$('#reopen').open=true;
   const back=own?input:opener;
   back.focus({preventScroll:true});
   back.scrollIntoView({block:'center'});
  });
 }catch(e){
  if(ticket!==id)return;
  $('#journeys').hidden=false;$('#assessment').hidden=true;
  warn(e instanceof TypeError?'Could not load the review. Try again.':e.message);
  $('#warning').scrollIntoView({block:'nearest'});
 }finally{opener.removeAttribute('aria-busy')}
}
$('#outcomes').onclick=()=>review(false);
$('#demo').onclick=()=>review(true);
if(location.hash==='#reopen')$('#reopen').open=true;
if(location.hash==='#review')review(true);
