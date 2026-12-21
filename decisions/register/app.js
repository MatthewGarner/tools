import {workingCopy} from '../../assets/browser-work.js';
import {download} from '../../assets/app-common.js';
import {esc} from '../../volvelle/text.js';

const $=s=>document.querySelector(s);
const status=message=>{$('#status').textContent=message};
const today=()=>{
 const now=new Date();
 return new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
let items=[],asOf=today(),previous=null,example=false,view='queue',pending=null;
let model,render,loading=false;
const store=workingCopy('register',$('.heading').parentNode);
$('#privacy').before(store.panel);
async function resume(){
 const saved=store.recover();
 if(!saved)return;
 try{
  [model,render]=await Promise.all([import('./model.js'),import('./view.js')]);
  const {asOf:date,entries}=model.openRegister(saved.text);
  items=entries.map(record=>({record,origin:'Saved register'}));
  view=['queue','all','compare'].includes(saved.view)?saved.view:'queue';
  asOf=date;draw(false);
 }catch{store.unavailable()}
}
function focus(el){
 el.focus({preventScroll:true});
 const rect=el.getBoundingClientRect();
 if(rect.top<0||rect.bottom>innerHeight)el.scrollIntoView({block:'start'});
}
function ready(){
 const editing=!!pending||!$('#pasting').hidden;
 const empty=!items.length;
 document.body.classList.toggle('loaded',!empty);
 $('#home').hidden=!empty;
 $('#intro').hidden=!empty||editing;
 $('#register').hidden=empty||editing;
 $('#example-label').hidden=!example;
 $('#pick').hidden=$('#paste').hidden=example||editing;
 $('#pick').textContent=empty?'Open notes or register':'Add notes';
 $('#paste').textContent=empty?'Paste Markdown':'Paste';
 $('#undo').hidden=!previous||editing;
 $('#save').hidden=empty||editing;
 $('#close').hidden=empty&&!example||editing;
 $('#close').textContent=example?'Leave example':'Close register';
 $('#as-of').hidden=empty||editing;
 $('#date').value=asOf;
 $('#privacy').textContent=empty?'Choose individual records before adding them. Files stay on this device. Selected records stay in this tab unless you save a browser copy.':
  'Fixed copies. Download a register to move it to another device. Originals stay unchanged.';
 $('#preview').hidden=!pending;
}
function draw(changed=true,scope){
 if(changed&&!example&&model){
  if(items.length)store.save(items[0].record.title,{text:model.saveRegister(items.map(i=>i.record),asOf),view},scope);
  else store.forget();
 }
 ready();
 $('#contents').replaceChildren();
 if(!items.length)return;
 const queue=items.filter(i=>model.inQueue(model.stateOn(i.record,asOf))).length;
 const titles={queue:'Review',all:'All records',compare:'Forecasts'};
 for(const b of document.querySelectorAll('[data-view]')){
  const key=b.dataset.view;
  b.textContent=titles[key]+(key==='compare'?'':' ('+(key==='queue'?queue:items.length)+')');
  b.setAttribute('aria-pressed',key===view);
 }
 $('#section-title').textContent={queue:'What needs a review?',all:'Every record',compare:'Learn from comparable forecasts'}[view];
 if(view==='compare')render.showComparison($('#contents'),items,asOf);
 else $('#contents').innerHTML=render.timeline(items,asOf,view==='queue');
}
function remember(){previous={items,asOf,view}}
function leavePreview(){
 $('#pasting').hidden=true;
 $('#source').value='';
 pending=null;
 $('#available').replaceChildren();$('#excluded').replaceChildren();
 ready();
}
function select(){
 const inputs=[...document.querySelectorAll('#available input')];
 const checked=inputs.filter(i=>i.checked);
 const overflow=checked.length+items.length>model.limit;
 $('#add').disabled=!checked.length||overflow;
 $('#add').textContent=overflow?'Choose up to '+(model.limit-items.length):'Add selected ('+checked.length+')';
 $('#select-all').textContent=checked.length===inputs.length?'Clear selection':'Select all records';
 return checked.map(i=>pending.rows[Number(i.value)]);
}
function preview(rows,skipped,savedDate){
 leavePreview();
 pending={rows,savedDate};
 $('#available').innerHTML=rows.map(({record,origin,notice},i)=>
  '<label><input type="checkbox" value="'+i+'"><span><strong>'+esc(record.title)+'</strong>'+
   '<span>'+esc(render.description(record))+'</span><span class="sub">'+esc(origin)+'</span>'+(notice?'<span>'+esc(notice)+'</span>':'')+'</span></label>').join('');
 $('#excluded').innerHTML=skipped.length?'<h3>Left out</h3><ul>'+skipped.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'';
 $('#select-all').hidden=$('#add').hidden=!rows.length;
 $('#summary').textContent=render.plural(rows.length,'record')+' available. '+skipped.length+' left out.'+
  (items.length?' Adding records keeps your earlier copies.':'');
 select();
 ready();
 focus($('#preview-title'));
}
async function open(files=[],sample=false,initialView='queue'){
 if(loading)return;
 loading=true;
 status('Reading selected copies…');
 for(const b of document.querySelectorAll('#pick,#paste,#sample,#pasting button,#close,#undo'))b.disabled=true;
 try{
  const [reader,logic,display,sampleModule]=await Promise.all([
   import('./read.js'),import('./model.js'),import('./view.js'),sample?import('./sample.js'):null
  ]);
  model=logic;render=display;
  let savedDate;
  if(sample){
   const data=sampleModule.samples();
   files=data.notes.map(([name,text])=>({name,text:()=>text}));
   savedDate=data.asOf;
  }
  const rows=[],skipped=[];
  for(const file of files){
   const name=file.name.split(/[\\/]/).at(-1);
   try{
    const max=/\.json$/i.test(name)?32:1;
    if(file.size>max*1024*1024)throw Error('Choose a file under '+max+' MB.');
    const result=reader.inspect(await file.text());
    if(files.length===1&&result.asOf)savedDate=result.asOf;
    for(const {record,line} of result.found)rows.push({record,origin:name+(line?' · line '+line:'')});
    for(const {line,reason} of result.skipped)skipped.push(name+(line?' · line '+line:'')+' · '+reason);
   }catch(e){skipped.push(name+' · '+e.message)}
   if(rows.length>model.limit*2)throw Error('Choose fewer notes at a time.');
  }
  status('');
  if(sample){
   if(skipped.length||!rows.length)throw Error('The example could not load.');
   items=rows;asOf=savedDate;previous=null;view=initialView;example=true;
   draw();focus($(view==='compare'?'#section-title':'h1'));
  }else{
   const options=model.additions(items,rows);
   preview(options.available,[...skipped,...options.skipped],savedDate);
  }
 }catch(e){status(e.message)}
 finally{
  loading=false;
  for(const b of document.querySelectorAll('#pick,#paste,#sample,#pasting button,#close,#undo'))b.disabled=false;
 }
}
$('#pick').onclick=()=>$('#files').click();
$('#files').onchange=e=>{
 const files=[...e.target.files];
 e.target.value='';
 if(files.length)open(files);
};
$('#sample').onclick=()=>open([],true);
$('#paste').onclick=()=>{
 status('');$('#pasting').hidden=false;
 ready();focus($('#source'));
};
$('#pasting').onsubmit=e=>{
 e.preventDefault();
 const text=$('#source').value;
 open([{name:'Pasted Markdown',text:()=>text}]);
};
$('#cancel-paste').onclick=$('#cancel').onclick=()=>{leavePreview();status('');focus($('#pick'))};
$('#available').onchange=select;
$('#select-all').onclick=()=>{
 const choose=select().length!==pending.rows.length;
 for(const input of document.querySelectorAll('#available input'))input.checked=choose;
 select();
};
$('#add').onclick=()=>{
 const chosen=select();
 if(!chosen.length||chosen.length+items.length>model.limit)return;
 remember();
 if(!items.length&&pending.savedDate)asOf=pending.savedDate;
 items=[...items,...chosen];
 view=items.some(i=>model.inQueue(model.stateOn(i.record,asOf)))?'queue':'all';
 // Adding imported evidence always needs a fresh retention choice.
 leavePreview();draw(true,'tab');status('Added '+render.plural(chosen.length,'record')+'.');focus($('#section-title'));
};
$('#date').onchange=e=>{
 if(!model.validDate(e.target.value)){e.target.value=asOf;status('Choose a valid date.');return}
 asOf=e.target.value;draw();status('');
};
$('#views').onclick=e=>{
 const button=e.target.closest('button[data-view]');
 if(!button||button.dataset.view===view)return;
 view=button.dataset.view;draw();status('');
};
$('#contents').addEventListener('click',async e=>{
 const details=e.target.closest('.record');
 if(!details||loading)return;
 const index=Number(details.dataset.index);
 if(e.target.matches('.remove')){
  if(items.length===1&&store.saved&&(!confirm('Remove the last record and its saved register from this browser?')||!store.remove()))return;
  remember();
  items=items.filter((_,i)=>i!==index);
  draw();status('Removed one fixed copy. The original is unchanged.');focus($('#undo'));
 }else if(e.target.matches('.copy')){
  const output=details.querySelector('.feedback');
  const text=render.fixedText(items[index].record,asOf);
  try{
   await navigator.clipboard.writeText(text);
   output.textContent='Copied a fixed snapshot.';
  }catch{
   output.textContent='Copy the selected text.';
   const field=document.createElement('textarea');
   field.readOnly=true;field.value=text;field.setAttribute('aria-label','Fixed copy');
   output.append(field);field.select();
  }
 }
});
$('#undo').onclick=()=>{
 ({items,asOf,view}=previous);previous=null;
 draw();status('Restored the previous register.');focus(items.length?$('#section-title'):$('#pick'));
};
$('#close').onclick=()=>{
 if(!example&&!confirm(store.saved?'Close the register? Your browser copy stays in Your work.':'Close the register? Only downloaded copies will remain.'))return;
 store.forget();
 items=[];previous=null;example=false;asOf=today();view='queue';
 if(['#example','#forecasts'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);
 draw();status('');focus($('h1'));
};
const dialog=$('dialog');
$('#save').onclick=()=>{
 $('#archive').textContent=model.saveRegister(items.map(i=>i.record),asOf);
 $('#included').textContent='The JSON file keeps '+render.plural(items.length,'fixed record')+' and the selected date. Reopen it here later, even offline.';
 dialog.showModal();
};
$('#cancel-save').onclick=()=>dialog.close();
$('#download').onclick=()=>{
 download('decision-register-'+asOf+'.json',new Blob([$('#archive').textContent],{type:'application/json'}));
 dialog.close();
};
dialog.onclose=()=>$('#archive').textContent='';
if(location.hash==='#example')open([],true);
else if(location.hash==='#forecasts')open([],true,'compare');
else resume();
