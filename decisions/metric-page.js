import {workingCopy} from '../assets/browser-work.js';
import {withoutStyle} from '../volvelle/block-style.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {calculate,metricsIn} from '../volvelle/metrics.js';
import {calculationFigures,readNotes,boundaryTitle,overview} from './calculations.js';

// Metric trees and decision boundaries. A decision belongs to the Decision tree
// page: a note that holds one is handed over whole.
const $=selector=>document.querySelector(selector);
const source=$('#source'),chart=$('#figures'),slider=$('.control input[type=range]'),history=[];
const defaults=source.defaultValue;
const locationBar=document.createElement('div');
locationBar.className='location-bar';
$('.working small').replaceWith(locationBar);
const copy=workingCopy('metrics',locationBar);
function persist(scope){
 const text=active();
 const name=text.match(/^title:\s*(.+)$/m)?.[1]||path||'Calculations';
 copy.save(name,{path,notes:[...notes]},scope);
}
function restoreForm(form,fields){
 form.before(locationBar);
 if(fields)for(const [name,v] of Object.entries(fields)){
  const item=form.elements.namedItem(name);
  if(item&&typeof v==='string'&&item.matches('input,select'))item.value=v;
 }
 form.addEventListener('input',()=>copy.save('Unfinished estimate',{form:Object.fromEntries(new FormData(form))},'tab'));
}
let path='',notes=new Map([['',source.value]]),originals=notes;
let drag=false,typing=false,local,currentEntries=[],example=false;
const active=()=>notes.get(path);
const decides=text=>/volvelle[ -]tree/.test(text);
const label=$('#status');
const back=document.createElement('button');
back.hidden=true;back.textContent='Back to figure ↑';label.before(back);
const figures=calculationFigures({
 chart,notes:()=>notes,path:()=>path,local:()=>local,
 save(text,{focus,review}={}){save(text,false,review);if(focus!==undefined)jump(focus)},
 apply(next,where,{focus}={}){
  remember(false);
  path=where;notes=next;
  persist();source.value=active();draw();
  if(focus!==undefined)jump(focus);
 },
 open:openNote,select:selectLines,redraw:()=>draw(),
 say:text=>{label.textContent=text},
 warn:text=>{const out=$('.working').hidden?label:$('#warning');out.textContent=text},
 addNotes:()=>useNotes('extend'),
 openDecision:text=>toTree(new Map(notes).set(path,text)),
 reviewHost:$('.working')
});
let waiting;
function jump(i){waiting=figures.jump(i)?undefined:i}
function selectLines(from,to,index){
 const raw=source.value.split('\n');
 const at=line=>raw.slice(0,line).reduce((n,row)=>n+row.length+1,0);
 source.focus({preventScroll:true});
 source.setSelectionRange(at(from),at(to)+(raw[to]??'').length);
 source.scrollIntoView({block:'center'});
 source.scrollTop=Math.max(0,from-2)*parseFloat(getComputedStyle(source).lineHeight);
 if(index!==undefined){back.hidden=false;back.onclick=()=>{jump(index);back.hidden=true}}
 label.textContent=from===to?'Source line '+(from+1)+'.':'Source lines '+(from+1)+'–'+(to+1)+'.';
}
// A new estimate starts from an empty note and replaces the example.
async function newEstimate(start){
 const {buildEstimate}=await import('./estimate-form.js');
 local??=await import('./local-note-panel.js');
 buildEstimate({start,choice:false,entries:[],notes:new Map([['Estimate','']]),path:'Estimate',commit(next){
  path='Estimate';
  notes=originals=new Map([[path,next]]);
  source.value=next;copy.forget();persist('browser');draw();
  requestAnimationFrame(()=>$('#current').focus());
  return true;
 }});
 const form=start.querySelector('form');
 restoreForm(form,start._fields);
 if(start._fields)form.dispatchEvent(new Event('input'));
}
const sample=n=>defaults.replace('12 person',n+' person');
function openNote(name,index){
 if(name!==path){
  path=name;
  source.value=active();
  if(copy.active)persist();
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
function save(text,group=false,reviewIndex){
 remember(group);
 notes=new Map(notes).set(path,text);
 if(!group&&source.value!==text.replace(/\r\n?/g,'\n'))source.value=text;
 persist();
 draw(reviewIndex);
}

function workspace(){
 $('.working').hidden=$('.guide .scope').hidden=!!example;
 $('.lead').hidden=$('.example-intro').hidden=$('.control').hidden=!example;
 $('#copy').textContent=example?'Copy all':'Copy note';
 $('#warning').textContent='';
 $('#jump').hidden=true;
 document.querySelector('.working .context')?.remove();
 if(example)return;
 const select=$('#note');
 select.parentElement.hidden=notes.size===1;
 $('#edits').textContent=notes.size===1&&active()!==originals.get(path)?'Edited · Download to update your own file':'';
 $('#up-undo').hidden=!history.length;
 $('#up-undo').textContent=history.at(-1)?.originals!==originals?'Undo opening':'Undo edit';
 // A single note may also contain private prose. Keep the calculations-only
 // export beside its explanation, and surface it up top for multiple files.
 (notes.size===1?$('#clear-notes'):$('#save')).before($('#combine'));
 select.replaceChildren();
 for(const [name,text] of notes){
  const edited=originals.get(name)!==text;
  select.add(new Option((name||'Draft')+(edited?' · Edited':''),name));
 }
 select.value=path;
 $('#current').textContent=path||'Your calculations';
 $('#overview').textContent='Edit the Markdown to add a metric.';
}

// The page a decision belongs to. It takes every open note as one document.
const handOver=document.createElement('button');
handOver.type='button';handOver.id='to-tree';handOver.className='main-action';handOver.textContent='Open in Decision tree →';handOver.hidden=true;
$('#warning').after(handOver);
async function toTree(held){
 try{
  const {openNotesAsTree}=await import('./open-tree.js');
  await openNotesAsTree(held,path);
 }catch(error){$('#warning').textContent=error.message}
}
handOver.onclick=()=>toTree(notes);

function draw(review){
 currentEntries=[];
 label.textContent='';
 back.hidden=true;
 $('#undo').disabled=!history.length;
 const n=source.value.match(/^Volunteers = (\d+) person$/m)?.[1];
 example=!path&&n&&withoutStyle(source.value)===sample(n)&&+n>=+slider.min&&+n<=+slider.max;
 workspace();
 if(example)$('.lead').append(locationBar);
 else if(!$('.working').contains(locationBar))$('.working').prepend(locationBar);
 if(example){slider.value=n;$('#count').value=n}
 handOver.hidden=true;
 try{
  if([...notes.values()].some(decides)){
   handOver.hidden=false;chart.replaceChildren();
   $('#connections').hidden=true;$('#combine').hidden=true;
   $('#overview').textContent='These notes hold a decision. Decision tree edits it with its estimates in one document.';
   return;
  }
  const documents=readNotes(notes,metricsIn);
  const resolved=calculate(documents).map(e=>({...e,tool:'metrics'}));
  const drawn=figures.draw({documents,resolved,example,review});
  currentEntries=resolved;
  if(!drawn)return;
  const {entries,extras}=drawn;
  if(!entries.length&&!extras.length)throw Error('Use volvelle-metrics or volvelle-boundary blocks to see calculations here.');
  $('#connections').hidden=$('#combine').hidden=!entries.length;
  $('.guide .scope').classList.toggle('boundary-only',!entries.length);
  if(waiting!==undefined){const i=waiting;waiting=undefined;figures.jump(i)}
  if(example){
   const hours=entries[1].result.value;
   $('#balance').textContent=hours?'Now · '+Math.abs(hours)+' hours '+(hours>0?'spare':'short'):'Now · Exactly covered';
   return;
  }
  const first=entries.find(e=>e.model?.title),titles=extras.map(boundaryTitle);
  if(first)$('#current').textContent=extras.length&&path?path:first.model.title;
  else if(titles.length)$('#current').textContent=titles.length===1?'Compare outcomes':path||'Compare outcomes';
  const jumpTo=$('#jump');
  jumpTo.hidden=entries.length+extras.length<3;
  jumpTo.replaceChildren(new Option('Calculations ('+(entries.length+extras.length)+')',''));
  [...entries.map(e=>e.model?.title||e.model?.root||'Check source'),...titles].forEach((t,i)=>jumpTo.add(new Option((i+1)+' · '+t,String(i))));
  jumpTo.onchange=()=>{
   if(jumpTo.value!=='')jump(+jumpTo.value);
   jumpTo.value='';
  };
  const line=overview(drawn,notes.size);
  $('#overview').textContent=line.text;
  $('#warning').textContent=line.issue;
 }catch(error){(example?label:$('#warning')).textContent=error.message}
}

// A styled example still has the same controls. Replace only their model
// literals so an edit cannot remove the author's palette or fonts.
slider.oninput=()=>{save(source.value.replace(/^Volunteers = \d+ person$/m,'Volunteers = '+slider.value+' person'),drag);drag=true};
slider.onchange=()=>{drag=false};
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
 if(!path&&active()===defaults&&!copy.saved)copy.forget();
 else persist();
 source.value=active();
 draw();
};
$('#up-undo').onclick=()=>$('#undo').click();
$('#estimate').onclick=()=>figures.addEstimate();
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(active());label.textContent='Markdown copied with links and comments.'}
 catch{source.focus();source.select();label.textContent='Copy the selected Markdown.'}
};
$('#note').onchange=e=>openNote(e.target.value);
$('#edit').onclick=()=>source.focus();
$('#clear-notes').onclick=()=>{
 if(!confirm(copy.saved?'Close these calculations and their undo history? Your browser copy stays in Your work.':'Clear the open copies and their undo history? Download any edits you want to keep first.'))return;
 copy.forget();
 history.length=0;path='';source.value=defaults;
 notes=originals=new Map([['',defaults]]);
 draw();$('#open-notes').focus();
};

function pair(){
 const {blocks}=scanFences(defaults,calculationInfo);
 const metric=defaults.slice(0,blocks[0].after);
 const rest=defaults.slice(blocks[1].index);
 return {metric,decision:rest.replaceAll('[[#staffing]]','[[Demand#staffing]]')};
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
   // Adding a private file must never extend an existing durable draft.
   persist('tab');
   source.value=active();
   draw();
   if([...notes.values()].some(decides))toTree(notes);
  }});
 }catch(e){($('.working').hidden?label:$('#warning')).textContent=e.message}
}
$('#open-notes').onclick=$('#add').onclick=()=>useNotes('open');
$('#save').onclick=()=>useNotes('save');
$('#combine').onclick=()=>useNotes('combine');
function originalFromCopy(restored,here){
  path=here;
  notes=originals=restored;
  source.value=active();
}
// Open only on fresh entry. Hash changes must never replace open notes.
async function firstDraw(){
 const stored=copy.recover();
 if(stored&&!stored.form){
  try{
   if(!Array.isArray(stored.notes)||!stored.notes.length||stored.notes.length>32||
     stored.notes.some(row=>!Array.isArray(row)||row.length!==2||row.some(v=>typeof v!=='string')))throw Error();
   const restored=new Map(stored.notes);
   if(!restored.has(stored.path)||restored.size!==stored.notes.length)throw Error();
   local=await import('./local-note-panel.js');
   const {notePath}=await import('../volvelle/local-notes.js');
   for(const name of restored.keys())if(name&&notePath(name)!==name)throw Error();
   originalFromCopy(restored,stored.path);
   return draw();
  }catch{copy.unavailable();return draw()}
 }
 if(location.hash==='#new'||stored?.form){
  const start=document.createElement('section');
  start._fields=stored?.form;
  start.className='new-estimate';
  $('main').prepend(start);
  return newEstimate(start).catch(error=>{start.remove();draw();label.textContent='Unable to open the calculation. '+error.message});
 }
 draw();
}
firstDraw().catch(()=>{copy.unavailable();draw()});
function route(event){
 // Following the link from the same page need not reload the document.
 if(location.hash==='#open'&&!$('dialog[open]')&&(event||!copy.active))useNotes('open');
}
window.addEventListener('hashchange',route);
route();

// Trace only the calculations in this tab. An inspected neighbour never
// becomes a draft.
$('#connections').onclick=()=>figures.trace();
