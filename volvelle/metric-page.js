import {symbol,icon} from './art.js';
import {calculate,metricsIn} from './metrics.js';
import {drawMetric} from './metric-view.js';

const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);
const source=$('#source'),chart=$('#figures'),slider=$('#staff'),history=[];
const defaults=source.defaultValue;
let previous=source.value,drag=false,typing=false;
const label=$('#status');
function draw(){
 chart.replaceChildren();
 label.textContent='';
 $('#undo').disabled=!history.length;
 const n=source.value.match(/^Volunteers = (\d+) person$/m)?.[1];
 const example=n&&source.value===defaults.replace('12 person',n+' person')&&+n>=1&&+n<=24;
 $('.control').hidden=!example;
 if(example){slider.value=n;$('#count').value=n}
 try{
  const records=metricsIn(source.value);
  if(!records.length||records.length>32)throw Error('Use one to 32 volvelle-metrics blocks.');
  const entries=calculate(new Map([['',records]]));
  if(example){
   const hours=entries[1].result.value;
   $('#balance').textContent=hours?'Now · '+Math.abs(hours)+' hours '+(hours>0?'spare':'short'):'Now · Exactly covered';
  }
  for(const entry of entries){
   const host=document.createElement('div');chart.append(host);
   drawMetric(host,entry);
  }
 }catch(error){label.textContent=error.message}
}
function save(group){
 if(!group){history.push(previous);if(history.length>40)history.shift()}
 previous=source.value;
 draw();
}
slider.oninput=()=>{
 source.value=defaults.replace('12 person',slider.value+' person');
 save(drag);drag=true;
};
slider.onchange=()=>{drag=false};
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
