import {split,waiting} from '../../volvelle/buses-note.js';
import {changes,leading,verdict,nextTie,leaderText} from './trial.js';
const $=id=>document.getElementById(id);
// These sentences are generated solely from service counts and rates.
// Keep numeric runs separately styleable, including inside a headline.
// Split names stay intact, just like the labels in the decision copy.
export function readout(node,value){
 const text=String(value);
 if(node.textContent===text)return;
 if(node.matches('button,output')){node.textContent=text;return}
 const parts=text.split(/(\d+(?:\.\d+)?%?)/g);
 node.replaceChildren(...parts.map((part,i)=>{
  if(!(i%2))return part;
  const number=document.createElement('span');
  number.className='quantity';
  number.textContent=part;
  return number;
 }));
}
const write=(id,text)=>readout($(id),text);
const words=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];

function branch(){
 const button=document.createElement('button');
 button.innerHTML='<span><span class="route"></span><span class="detail"></span></span><span class="value"></span>';
 return button;
}

export function showReview(m,live,inspect){
 const {input:v,allowed,plans,selected,best}=m;
 const winners=leading(m);
 write('departures',words[v.total]+(v.total===1?' departure?':' departures?'));
 write('draft',live?'Trial':'Live');
 $('draft').hidden=!!live;
 $('review-trial').hidden=!live;
 write('inspecting',(live?'Trial':'Live')+' selection · '+split(selected)+(selected.access?'':' · Outside wait limit'));
 write('seat-total',v.seats);
 write('verdict',verdict(m));
 write('tip',nextTie(m));
 const rule=v.coverage?'Up to '+v.wait+' min average wait per route.':'Wait limit off. One route can go unserved.';
 write('see-target','Can we carry '+v.target+' riders? ↓');
 const rows=plans.filter(p=>p.service||!v.coverage);
 // Keep a large fleet's whole ranked ledger one tap away. At the top,
 // show a compact sample, never suggest a partial list is exhaustive.
 const compact=rows.length>5;
 const shown=compact?rows.toSorted((a,b)=>Number(b.access)-Number(a.access)||b.mean-a.mean).slice(0,3):rows;
 const sample=v.coverage?'Showing three splits serving both routes. ':'Showing the top three splits. ';
 write('scope',(compact?sample:'')+(allowed.length>1?rule+' Ride targets are checked below.':''));
 const root=$('splits');
 if(root.childElementCount!==shown.length)root.replaceChildren(...shown.map(branch));
 for(const [i,p] of shown.entries()){
  const button=root.children[i],leads=winners.includes(p);
  const note=!p.access?'Needs '+waiting(p)+' wait':leads?(winners.length>1?'Joint leader':allowed.length===1?'Only eligible split':'Most rides on average'):
   p.service?waiting(p)+' longest average wait':(p.west?'No East service':'No West service');
  button.classList.toggle('leads',leads);
  button.classList.toggle('blocked',!p.access);
  button.querySelector('.route').textContent=split(p);
  readout(button.querySelector('.detail'),note);
  button.querySelector('.value').textContent=p.access?p.mean+(p.mean===1?' ride':' rides'):'—';
  button.onclick=()=>inspect(p.west);
  button.setAttribute('aria-label',split(p)+' · '+note+(p.access?' · '+p.mean+' expected rides':'')+'. Select and inspect timetable.');
 }
 $('survey-copy').hidden=allowed.length<2;
 write('survey-rule',allowed.length<2?'A survey cannot change the choice. Fewer than two splits meet the wait rule.':
  'The '+allowed.length+' eligible splits face the same Saturday. Seats, demand and waits stay fixed. Ride targets and extra estimates stay out of this copy.');
 write('saved-scope','Diagrams are independent snapshots. '+(live?'The full note and link keep the trial and the live timetable. ':'')+'Paste a saved note into Edit inputs to recalculate from the input block.');
 $('trial-bar').hidden=!live;
 $('trial-select').hidden=true;
 write('trial-next','');
 if(!live)return;
 const edits=changes(m,live);
 write('live-result','Live best · '+leaderText(live));
 write('trial-result','Trial best · '+leaderText(m));
 $('changed').replaceChildren(...edits.map(line=>{
  const item=document.createElement('li');readout(item,line);return item;
 }));
 $('differences').hidden=!edits.length;
 $('apply-trial').disabled=!edits.length||!selected.access;
 if(!edits.length)write('trial-next','This trial now matches the live timetable.');
 else if(!best)write('trial-next','Relax the wait limit or add departures below before applying.');
 else if(!selected.access){
  write('trial-next',split(selected)+' is outside the wait limit. Select an eligible split to apply this trial.');
  if(winners.length===1){
   $('trial-select').hidden=false;
   write('trial-select','Select '+split(best));
  }
 }
}
