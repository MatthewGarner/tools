import {symbol,icon} from './art.js';
import {calculate,metricsIn} from './metrics.js';
import {drawMetric} from './metric-view.js';

const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);
const source=$('#source'),chart=$('#figures'),slider=$('.control input[type=range]'),history=[];
const pinned=$('#pinned');
const defaults=source.defaultValue;
let previous=source.value,drag=false,typing=false,reader,loading;
const label=$('#status');
const sample=(n,pin)=>pinned?
 defaults.replace('6 days',n+' days').replace('live [[#busy]]',(pin?'pinned':'live')+' [[#busy]]'):
 defaults.replace('12 person',n+' person');
function draw(){
 const shown=Array.from(chart.children,node=>node.shadowRoot?.querySelector('details')?.open);
 chart.replaceChildren();
 label.textContent='';
 $('#undo').disabled=!history.length;
 const n=source.value.match(pinned?/^Busy = (\d+) days$/m:/^Volunteers = (\d+) person$/m)?.[1];
 const pin=source.value.includes('pinned [[#busy]]');
 const example=n&&source.value===sample(n,pin)&&+n>=+slider.min&&+n<=+slider.max;
 $('.control').hidden=!example;
 if(example){slider.value=n;$('#count').value=n;if(pinned)pinned.checked=pin}
 try{
  // A plain metric does not need a decision engine. Redraw from the latest
  // text when both imports arrive, never from a draft the author replaced.
  if(!reader&&source.value.includes('volvelle-decision')){
   loading??=Promise.all([import('./metric-decision.js'),import('./metric-decision-view.js')])
    .then(([model,view])=>{reader={...model,...view};draw()})
    .catch(()=>{loading=null;label.textContent='The decision reader could not load. Your Markdown is still available.'});
   return;
  }
  const records=(reader?.calculationsIn??metricsIn)(source.value);
  if(!records.length||records.length>32)throw Error('Use one to 32 volvelle-metrics or volvelle-decision blocks.');
  const entries=(reader?.resolveCalculations??calculate)(new Map([['',records]]));
  if(example&&pinned){
   const {before,now}=entries[1];
   const changed=before.choice!==now.choice;
   $('#balance').textContent=pin?'Pinned at 30% · '+now.choice:
    n*10+'% busy · '+(changed?before.choice+' → '+now.choice:now.choice+' still leads');
  }else if(example){
   const hours=entries[1].result.value;
   $('#balance').textContent=hours?'Now · '+Math.abs(hours)+' hours '+(hours>0?'spare':'short'):'Now · Exactly covered';
  }
  for(const [i,entry] of entries.entries()){
   const host=document.createElement('div');host.dataset.type=entry.tool??'metrics';chart.append(host);
   (reader?.drawCalculation??drawMetric)(host,entry);
   if(shown[i])host.shadowRoot.querySelector('details')?.setAttribute('open','');
  }
 }catch(error){label.textContent=error.message}
}
function save(group){
 if(!group){history.push(previous);if(history.length>40)history.shift()}
 previous=source.value;
 draw();
}
slider.oninput=()=>{
 source.value=sample(slider.value,pinned?.checked);
 save(drag);drag=true;
};
slider.onchange=()=>{drag=false};
if(pinned)pinned.onchange=()=>{
 source.value=sample(slider.value,pinned.checked);
 save(false);
};
source.oninput=()=>{save(typing);typing=true};
source.onblur=()=>{typing=false};
$('#undo').onclick=()=>{
 if(!history.length)return;
 source.value=previous=history.pop();
 draw();
};
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(source.value);label.textContent='Markdown copied with links and comments.'}
 catch{source.focus();source.select();label.textContent='Copy the selected Markdown.'}
};
draw();
