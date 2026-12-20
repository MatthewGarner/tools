import {withoutStyle} from './block-style.js';
import {symbol,icon} from './art.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';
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
const back=document.createElement('button');
back.hidden=true;back.textContent='Back to figure ↑';label.before(back);
function jump(i){
 const article=chart.children[i]?.shadowRoot?.querySelector('article');
 if(!article)return;
 article.tabIndex=-1;article.focus({preventScroll:true});
 article.scrollIntoView({block:'start'});
}
function sourceControl(host,index,markdown,entries){
 const box=host.shadowRoot.querySelector('article');
 const link=document.createElement('button');
 link.textContent='Find in source ↓';
 link.style.display='block';
 link.onclick=()=>{
  if(source.value!==markdown)return;
  const {blocks,lines}=scanFences(markdown,calculationInfo);
  const block=blocks[index],line=block.start+1;
  source.focus({preventScroll:true});
  source.setSelectionRange(lines[line].index,Math.max(lines[line].index,lines[block.end].index-1));
  back.hidden=false;back.onclick=()=>{jump(index);back.hidden=true};
  label.textContent='Source lines '+(line+1)+'–'+block.end+'.';
  source.scrollIntoView({block:'center'});
  source.scrollTop=Math.max(0,line-2)*parseFloat(getComputedStyle(source).lineHeight);
 };
 const row=document.createElement('div');
 row.style.cssText='display:flex;gap:0 18px;flex-wrap:wrap';
 row.append(link);
 if(!entries[index].error){
  const style=document.createElement('button');
  style.textContent='Style figure';
  style.onclick=async()=>{
   try{
    const {styleCalculations}=await import('./style-calculations.js');
    await styleCalculations({entries,index,markdown,render:reader?.drawCalculation??drawMetric,
     current:()=>source.value===markdown&&style.isConnected,
     commit:next=>{
      if(next===markdown)return;
      source.value=next;
      save(false);
      label.textContent='Updated figure style. Undo restores the previous Markdown.';
      jump(index);
     }});
   }catch(e){label.textContent=e.message}
  };
  row.append(style);
 }
 box.append(row);
}
const sample=(n,pin)=>pinned?
 defaults.replace('6 days',n+' days').replace('live [[#busy]]',(pin?'pinned':'live')+' [[#busy]]'):
 defaults.replace('12 person',n+' person');
function draw(){
 const shown=Array.from(chart.children,node=>Array.from(node.shadowRoot?.querySelectorAll('details')??[],d=>d.open));
 if(reader)for(const host of chart.children)reader.clearRanges(host);
 chart.replaceChildren();
 label.textContent='';
 $('#undo').disabled=!history.length;
 const n=source.value.match(pinned?/^Busy = (\d+) days$/m:/^Volunteers = (\d+) person$/m)?.[1];
 const pin=source.value.includes('pinned [[#busy]]');
 const example=n&&withoutStyle(source.value)===sample(n,pin)&&+n>=+slider.min&&+n<=+slider.max;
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
  const markdown=source.value;
  const trial={markdown,documents:new Map([['',records]]),
   examples:example&&pinned?[{id:'busy',row:'Busy',low:2,high:8},{id:'busy',row:'Observed',low:10,high:20}]:null,
   label:'Apply to Markdown',scope:'Only the figures in this editor are included. One number will change.',
   trace(info,ref){
    if(ref.note)return;
    const index=entries.findIndex(e=>e.model?.id===ref.id&&!e.error);
    if(index<0)return;
    const button=document.createElement('button');
    button.textContent='Go to '+(entries[index].model.title||ref.id)+' →';
    button.onclick=()=>jump(index);
    info.append(button);
   },
   offer:()=>draft=>{
    if(source.value!==markdown)throw Error('The Markdown changed. Review the latest source.');
    source.value=draft.markdown;
    save(false);
    label.textContent='Updated line '+draft.noteLine+'. Undo restores the original text.';
    chart.children[draft.block]?.shadowRoot?.querySelector('.try')?.focus({preventScroll:true});
   }
  };
  for(const [i,entry] of entries.entries()){
   const host=document.createElement('div');host.dataset.type=entry.tool??'metrics';chart.append(host);
   if(reader)reader.drawCalculation(host,entry,{trial});
   else drawMetric(host,entry,null,trial);
   sourceControl(host,i,markdown,entries);
   host.shadowRoot.querySelectorAll('details').forEach((d,j)=>{d.open=!!shown[i]?.[j]});
  }
 }catch(error){label.textContent=error.message}
}
function save(group){
 if(!group){history.push(previous);if(history.length>40)history.shift()}
 previous=source.value;
 draw();
}
// A styled example still has the same controls. Replace only their model
// literals so a slider edit cannot remove the author's palette or fonts.
function updateExample(){
 return pinned?source.value.replace(/^Busy = \d+ days$/m,'Busy = '+slider.value+' days')
  .replace(/(live|pinned) \[\[#busy\]\]/,(pinned.checked?'pinned':'live')+' [[#busy]]'):
  source.value.replace(/^Volunteers = \d+ person$/m,'Volunteers = '+slider.value+' person');
}
slider.oninput=()=>{
 source.value=updateExample();
 save(drag);drag=true;
};
slider.onchange=()=>{drag=false};
if(pinned)pinned.onchange=()=>{
 source.value=updateExample();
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
