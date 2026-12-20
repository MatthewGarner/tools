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

const input=$('#source');
const warn=text=>{$('#warning').textContent=text};
async function compare(fromNote){
 const button=fromNote?$('#recalculate'):$('#compare');
 button.setAttribute('aria-busy','true');
 warn('');
 try{
  const [{openFunding},{parse},{editions,editionRules,readFundingNote}]=await Promise.all([
   import('../bets/funding-view.js'),import('../bets/parse.js'),import('../bets/funding-inputs.js')
  ]);
  const trial=fromNote?readFundingNote(input.value):{
   model:parse(editions),source:editions,rules:{...editionRules,budget:$('#budget input:checked').value}
  };
  openFunding(trial.model,trial.source,trial.rules);
 }catch(error){
  warn(error instanceof TypeError?'Could not load the funding calculator. Check your connection and try again.':error.message);
  $('#warning').scrollIntoView({block:'nearest'});
 }finally{button.removeAttribute('aria-busy')}
}
$('#compare').onclick=()=>compare(false);
$('#recalculate').onclick=()=>compare(true);
input.oninput=()=>warn('');
$('#clear').onclick=()=>{input.value='';warn('');input.focus()};
if(location.hash==='#reopen')$('#reopen').open=true;
