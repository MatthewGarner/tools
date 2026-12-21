import {analysisControls} from './analysis-controls.js';
import {withoutStyle} from '../volvelle/block-style.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {calculate,metricsIn} from '../volvelle/metrics.js';
import {drawMetric,metricCanvas} from '../volvelle/metric-view.js';

const $=selector=>document.querySelector(selector);
const source=$('#source'),chart=$('#figures'),slider=$('.control input[type=range]'),history=[];
const pinned=$('#pinned');
const defaults=source.defaultValue;
let startAnalysis=pinned&&['#simulation','#target','#experiments'].includes(location.hash)?location.hash.slice(1):'';
let path='',notes=new Map([['',source.value]]),originals=notes;
let drag=false,typing=false,reader,loading,local,festival,currentEntries=[];
const active=()=>notes.get(path);
const label=$('#status');
const back=document.createElement('button');
back.hidden=true;back.textContent='Back to figure ↑';label.before(back);
function jump(i){
 const article=chart.children[i]?.shadowRoot?.querySelector('article');
 if(!article)return;
 article.tabIndex=-1;article.focus({preventScroll:true});
 article.scrollIntoView({block:'start'});
}
function sourceControl(host,index,entries,draft){
 const snapshot=notes,here=path,markdown=active();
 const current=()=>snapshot===notes&&here===path&&host.isConnected;
 const box=host.shadowRoot.querySelector('article');
 const link=document.createElement('button');
 link.textContent='Find in source ↓';
 link.style.display='block';
 link.onclick=()=>{
  if(!current())return;
  const {blocks,lines}=scanFences(source.value,calculationInfo);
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
 if(draft){
  const start=document.createElement('button');
  start.textContent='Link a value';
  start.onclick=()=>{if(current())trace(entries[index])};
  row.append(start);
 }
 row.append(link);
 if(!entries[index].error){
  const style=document.createElement('button');
  style.textContent='Style figure';
  style.onclick=async()=>{
   try{
    const {styleCalculations}=await import('../volvelle/style-calculations.js');
    await styleCalculations({entries,index,markdown,render:reader?.drawCalculation??drawMetric,
     current,
     commit:next=>{
      if(next===markdown)return;
      save(next);
      label.textContent='Updated figure style. Undo restores the previous Markdown.';
      jump(index);
     }});
   }catch(e){label.textContent=e.message}
  };
  row.append(style);
 }
 if(entries[index].tool==='decision'&&entries[index].now&&!entries[index].unverified){
  const history=document.createElement('button');
  history.textContent='Decision record';
  history.onclick=async()=>{
   try{
    const {showRecord}=await import('./decision-journal.js');
    if(!current())return;
    showRecord({notes,path,entry:entries[index],current,commit(draft){
     save(draft);
     source.focus({preventScroll:true});
     source.setSelectionRange(source.value.length,source.value.length);
     source.scrollTop=source.scrollHeight;
     label.textContent='Added to this copy. Download the note to keep it, or undo to restore the previous text.';
     label.scrollIntoView({block:'center'});
    }});
   }catch(e){label.textContent=e.message;label.scrollIntoView({block:'center'})}
  };
  row.prepend(history);
 }
 box.append(row);
}
const sample=(n,pin)=>pinned?
 defaults.replace('6 days',n+' days').replace('live [[#busy]]',(pin?'pinned':'live')+' [[#busy]]'):
 defaults.replace('12 person',n+' person');
function openNote(name,index){
 if(name!==path){
  path=name;
  source.value=active();
  draw();
 }
 if(index!==undefined)jump(index);
 else $('#current').focus();
}

function remember(group){
 if(!group){
  history.push({path,notes,originals});
  if(history.length>40)history.shift();
 }
}
function save(text,group=false){
 remember(group);
 notes=new Map(notes).set(path,text);
 if(!group&&source.value!==text.replace(/\r\n?/g,'\n'))source.value=text;
 draw();
}

function workspace(example){
 $('.working').hidden=$('.guide .scope').hidden=!!example;
 $('.lead').hidden=$('.example-intro').hidden=$('.control').hidden=!example;
 $('#copy').textContent=example?'Copy all':'Copy note';
 $('#warning').textContent='';
 if(example)return;
 const select=$('#note');
 select.replaceChildren();
 for(const [name,text] of notes){
  const edited=originals.get(name)!==text;
  select.add(new Option((name||'Draft')+(edited?' · Edited':''),name));
 }
 select.value=path;
 $('#current').textContent=path||'Your calculations';
 $('#overview').textContent='Edit the Markdown to add a metric or linked decision.';
}

function draw(){
 const shown=Array.from(chart.children,node=>Array.from(node.shadowRoot?.querySelectorAll('details')??[],d=>d.open));
 if(reader)for(const host of chart.children)reader.clearRanges(host);
 chart.replaceChildren();
 currentEntries=[];
 label.textContent='';
 back.hidden=true;
 $('#undo').disabled=!history.length;
 const n=source.value.match(pinned?/^Busy = (\d+) days$/m:/^Volunteers = (\d+) person$/m)?.[1];
 const pin=source.value.includes('pinned [[#busy]]');
 const example=!path&&n&&withoutStyle(source.value)===sample(n,pin)&&+n>=+slider.min&&+n<=+slider.max;
 workspace(example);
 if(example){slider.value=n;$('#count').value=n;if(pinned)pinned.checked=pin}
 try{
  // A plain metric does not need a decision engine. Redraw from the latest
  // text when both imports arrive, never from a draft the author replaced.
  if(!reader&&[...notes.values()].some(text=>text.includes('volvelle-decision'))){
   loading??=Promise.all([import('../volvelle/metric-decision.js'),import('../volvelle/metric-decision-view.js')])
    .then(([model,view])=>{reader={...model,...view};draw()})
    .catch(()=>{loading=null;label.textContent='The decision reader could not load. Your Markdown is still available.'});
   return;
  }
  const documents=new Map();
  for(const [name,text] of notes){
   try{
    const records=(reader?.calculationsIn??metricsIn)(text);
    if(records.length>32)throw Error('Use up to 32 calculations in one note.');
    documents.set(name,records);
   }catch(e){throw Error((name?name+' · ':'')+e.message)}
  }
  if(!documents.get(path).length)throw Error('Use volvelle-metrics or volvelle-decision blocks to see calculations here.');
  const all=reader?reader.resolveCalculations(documents):calculate(documents).map(e=>({...e,tool:'metrics'}));
  const entries=all.filter(e=>e.path===path),links=example?null:local?.connections(all);
  currentEntries=all;
  // Let an author attach the first input. The unfinished block remains
  // invalid for export, decision records and the ordinary reader.
  const drafts=new Map();
  if(reader)for(const e of all){
   const draft=reader.decisionDraft(e);
   if(draft)drafts.set(e,draft);
  }
  if(example&&pinned){
   const {before,now}=entries[1];
   const changed=before.choice!==now.choice;
   $('#balance').textContent=pin?'Pinned at 30% · '+now.choice:
    n*10+'% busy · '+(changed?before.choice+' → '+now.choice:now.choice+' still leads');
  }else if(example){
   const hours=entries[1].result.value;
   $('#balance').textContent=hours?'Now · '+Math.abs(hours)+' hours '+(hours>0?'spare':'short'):'Now · Exactly covered';
  }else{
   const first=entries.find(e=>e.title||e.model?.title||drafts.has(e));
   if(first)$('#current').textContent=first.title||first.model?.title||drafts.get(first).title;
   const refs=entries.flatMap(e=>[...(e.refs??e.model?.rows.values()??[])].filter(r=>r.mode));
   const pins=refs.filter(r=>r.mode==='pinned').length;
   const issues=all.filter(e=>!drafts.has(e)&&(e.error||e.result?.issue||e.unverified));
   $('#overview').textContent=entries.length+' calculation'+(entries.length===1?'':'s')+' · '+
    notes.size+' note'+(notes.size===1?'':'s')+' open'+(refs.length>pins?' · '+(refs.length-pins)+' live':'')+(pins?' · '+pins+' pinned':'');
   if(issues.length)$('#warning').textContent='Check links and calculations in '+[...new Set(issues.map(e=>e.path||'this note'))].join(', ')+'. Add missing source notes or edit their links.';
  }
  const snapshot=notes,here=path;
  const go=(e)=>{
   const i=all.filter(x=>x.path===e.path).indexOf(e);
   if(snapshot===notes&&i>=0)openNote(e.path,i);
  };
  const demo=festival&&path==='Festival'&&active()===festival.festivalNote?festival.festivalTests:null;
  const trial={notes:Object.fromEntries(notes),documents,
   ...analysisControls(demo||example,startAnalysis),
   examples:example&&pinned?[{id:'busy',row:'Busy',low:2,high:8},{id:'busy',row:'Observed',low:10,high:20}]:null,
   linkInput(entry,row){
    if(snapshot===notes&&here===path)trace(entries.find(e=>e.model===entry.model),row.name);
   },
   label:'Apply to Markdown',scope:'Only the open notes are included. One number will change in this copy.',
   trace(info,ref){
    const target=all.find(e=>e.path===(ref.note||path)&&e.model?.id===ref.id&&!e.error);
    if(!target)return;
    const button=document.createElement('button');
    button.textContent='Go to '+(target.model.title||ref.id)+' →';
    button.onclick=()=>go(target);
    info.append(button);
    if(!example&&local)local.modeButton(info,ref,{notes,entries:all,
     current:()=>snapshot===notes&&here===path&&info.isConnected,
     commit(entry,draft){
      save(draft.markdown);
      label.textContent='Link updated on line '+draft.line+'. Undo restores the previous mode.';
      jump(entries.indexOf(entry));
     }});
   },
   offer:()=>draft=>{
    if(snapshot!==notes||here!==path)throw Error('The Markdown changed. Review the latest source.');
    save(draft.markdown);
    label.textContent='Updated line '+draft.noteLine+'. Undo restores the original text.';
    chart.children[draft.block]?.shadowRoot?.querySelector('.try')?.focus({preventScroll:true});
   }
  };
  for(const [i,entry] of entries.entries()){
   const host=document.createElement('div');host.dataset.type=entry.tool??'metrics';chart.append(host);
   const users=links?.users.get(entry);
   const shownEntry=users?{...entry,usedBy:[]}:entry;
   const draft=drafts.get(entry);
   if(draft){
    const {box,add}=metricCanvas(host);
    add(box,'small','Decision · Awaiting first link');
    add(box,'h3',draft.title);
    add(box,'p','Link a probability or payoff to an open metric. Compare the result with your saved values before applying.');
   }else if(reader)reader.drawCalculation(host,shownEntry,{trial});
   else drawMetric(host,shownEntry,null,trial);
   const footer=host.shadowRoot.querySelector('footer');
   if(users&&footer)local.showUsers(footer,users,path,go);
   sourceControl(host,i,entries,draft);
   if(startAnalysis&&(example||demo)&&entry.tool==='decision'){
    startAnalysis='';
    host.shadowRoot.querySelector('.compare-inputs')?.click();
   }
   host.shadowRoot.querySelectorAll('details').forEach((d,j)=>{d.open=!!shown[i]?.[j]});
  }
 }catch(error){(example?label:$('#warning')).textContent=error.message}
}

// A styled example still has the same controls. Replace only their model
// literals so a slider edit cannot remove the author's palette or fonts.
function updateExample(){
 return pinned?source.value.replace(/^Busy = \d+ days$/m,'Busy = '+slider.value+' days')
  .replace(/(live|pinned) \[\[#busy\]\]/,(pinned.checked?'pinned':'live')+' [[#busy]]'):
  source.value.replace(/^Volunteers = \d+ person$/m,'Volunteers = '+slider.value+' person');
}
slider.oninput=()=>{save(updateExample(),drag);drag=true};
slider.onchange=()=>{drag=false};
if(pinned)pinned.onchange=()=>save(updateExample());
source.oninput=()=>{
 save(local?local.editText(active(),source.value):source.value,typing);
 typing=true;
 // Direct pastes get the same link controls as files. Keep the reader's
 // example path free of file, import and export dependencies.
 if(!local&&$('.control').hidden)useNotes('edit');
};
source.onblur=()=>{typing=false};
$('#undo').onclick=()=>{
 if(!history.length)return;
 ({path,notes,originals}=history.pop());
 source.value=active();
 draw();
};
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(active());label.textContent='Markdown copied with links and comments.'}
 catch{source.focus();source.select();label.textContent='Copy the selected Markdown.'}
};
$('#note').onchange=e=>openNote(e.target.value);
$('#edit').onclick=()=>source.focus();
$('#clear-notes').onclick=()=>{
 if(!confirm('Discard the open copies and their undo history? Download any edits you want to keep first.'))return;
 history.length=0;path='';source.value=defaults;
 notes=originals=new Map([['',defaults]]);
 draw();$('#open-notes').focus();
};

function pair(){
 const {blocks}=scanFences(defaults,calculationInfo);
 const metric=defaults.slice(0,blocks[0].after);
 const rest=defaults.slice(blocks[1].index);
 return {metric,decision:rest.replaceAll('[[#'+(pinned?'busy':'staffing')+']]','[[Demand#'+(pinned?'busy':'staffing')+']]')};
}

async function useNotes(action){
 const snapshot=notes,here=path;
 const current=()=>snapshot===notes&&here===path;
 try{
  local??=await import('./local-note-panel.js');
  const {openNotes,saveNote,combinedCopy}=local;
  if(!current())return;
  if(action==='edit')return draw();
  if(action==='save')return saveNote(path,active());
  if(action==='combine')return combinedCopy(currentEntries,path);
  openNotes({notes,path,example:action==='extend'||$('.control').hidden?null:pair(),apply(updated,focus){
   if(!current())throw Error('The draft changed. Open your notes again.');
   remember(false);
   originals=path?new Map([...updated,...originals]):updated;
   notes=updated;path=focus;
   source.value=active();
   draw();
  }});
 }catch(e){($('.working').hidden?label:$('#warning')).textContent=e.message}
}
$('#open-notes').onclick=$('#add').onclick=()=>useNotes('open');
$('#save').onclick=()=>useNotes('save');
$('#combine').onclick=()=>useNotes('combine');
// A starter makes a single local note and hands it to the existing editor.
function starter(){
 const form=$('#starter');
 $('main').classList.add('starting');
 form.hidden=false;
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('button'),notice=form.querySelector('[role=alert]');
  button.disabled=true;
  try{
   const [{startDecision},panel]=await Promise.all([import('./starter.js'),import('./local-note-panel.js')]);
   const fields=Object.fromEntries([...new FormData(form)].map(([name,value])=>[name,value.trim()]));
   const draft=startDecision(fields);
   local=panel;
   path='Decision';
   notes=originals=new Map([[path,draft]]);
   source.value=draft;
   form.hidden=true;
   $('main').classList.remove('starting');
   form.reset();
   draw();
   $('#current').focus();
  }catch(error){
   notice.textContent=error instanceof TypeError?'The starter could not load. Try again.':error.message;
  }finally{button.disabled=false}
 };
}

// Open only on fresh entry. Hash changes must never replace open notes.
async function firstDraw(){
 if(pinned&&location.hash==='#new')return starter();
 const copy=location.hash.startsWith('#reading-club-copy=');
 const venue=location.hash==='#festival';
 if(!pinned||(!copy&&!venue&&location.hash!=='#reading-club'))return draw();
 const fragment=location.hash,main=$('main'),message=document.createElement('p');
 message.className='transfer';
 message.setAttribute('role','status');
 const subject=venue?'festival':'reading club';
 message.textContent='Opening the '+subject+' decision…';
 main.before(message);main.hidden=true;
 try{
  const [panel,model]=await Promise.all([
   import('./local-note-panel.js'),
   venue?import('./experiment-festival.js'):copy?import('./launch-transfer.js'):import('../volvelle/launch-model.js')
  ]);
  if(location.hash!==fragment)throw Error('The link changed. Reopen the '+subject+' decision.');
  const draft=venue?model.festivalNote:copy?await model.receiveReadingClub():model.readingClubSample();
  local=panel;
  if(venue){festival=model;startAnalysis='experiments'}
  path=venue?'Festival':'Reading club';
  notes=originals=new Map([[path,draft]]);
  source.value=draft;
  message.remove();
 }catch(error){
  message.textContent='The '+subject+' note could not open. '+error.message;
  const open=document.createElement('a');
  open.href='./#open';open.textContent='Open downloaded Markdown →';
  message.append(' ',open);
  return;
 }
 main.hidden=false;
 draw();
}
firstDraw();
function route(){
 // Following the link from the same page need not reload the document.
 if(location.hash==='#open'&&!$('dialog[open]'))useNotes('open');
}
window.addEventListener('hashchange',route);
route();

// Trace only the calculations in this tab. Keep figures, files and edits
// in the existing workspace. An inspected neighbour never becomes a draft.
$('#connections').onclick=()=>trace();
async function trace(start,row){
 const snapshot=notes,here=path,entries=currentEntries;
 const current=()=>snapshot===notes&&path===here&&source.value===active().replace(/\r\n?/g,'\n');
 try{
  const {inspectNotes}=await import('./connections.js');
  if(!current())return;
  inspectNotes({notes,path,entries,current,start,row,addNotes:()=>useNotes('extend'),
   reveal(name,index,line){
    openNote(name,index);
    if(!line)return;
    const raw=source.value.split('\n');
    const offset=raw.slice(0,line-1).reduce((n,row)=>n+row.length+1,0);
    source.focus({preventScroll:true});
    source.setSelectionRange(offset,offset+raw[line-1].length);
    source.scrollIntoView({block:'center'});
    source.scrollTop=Math.max(0,line-3)*parseFloat(getComputedStyle(source).lineHeight);
    back.hidden=false;back.onclick=()=>{jump(index);back.hidden=true};
    label.textContent='Source line '+line+'.';
   },
   apply(draft){
    remember(false);
    path=draft.note;
    notes=new Map(notes).set(path,draft.markdown);
    source.value=active();
    draw();
    label.textContent='Updated the '+(draft.id?'value':'link')+' on line '+draft.noteLine+'. Undo restores the previous source.';
    jump(draft.block);
   }
  });
 }catch(error){if(current())$('#warning').textContent=error.message}
}
