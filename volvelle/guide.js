import {load,fence} from './v1.js';
import {catalog,ids,guide} from './catalog.js';
import {commands,experiment,initial,lessons} from './guide-data.js';
import {symbol,icon} from './art.js';
import {loadChapterFonts,embedChapterFonts} from '../assets/chapter-font-loader.js';

const $=s=>document.querySelector(s);
const editor=$('#source'),plot=$('#plot'),workspace=$('.workspace'),view=$('#view');
const canvas=document.createElement('canvas').getContext('2d');
const measure=(text,font)=>{canvas.font=font;return canvas.measureText(text).width};
const drafts=new Map(),index=new Map();
const short=n=>String(n+1).padStart(2,'0');
function cursor(){ $('#line').textContent='Line '+editor.value.slice(0,editor.selectionStart).split('\n').length }
const storageKey=tool=>'volvelle:guide:1:'+tool;
const same=(a,b)=>a.source===b.source&&a.view===b.view;
let current,api,sequence=0,frame,queued,rendered;
const mobile=matchMedia('(max-width:800px)');
const button=(selector,name,label)=>$(selector).innerHTML=icon(name)+label;
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-icon').innerHTML=icon('theme',22);
button('#copy','copy','Copy Markdown');

function add(node,tag,label){
 const el=document.createElement(tag);
 el.textContent=label;node.append(el);return el;
}
for(const [i,tool] of ids.entries()){
 const name=catalog[tool].name;
 const a=add($('#index'),'a','');a.href='#'+tool;
 add(a,'span',short(i));a.append(name);
 const option=new Option(name,tool);
 $('#family').add(option);
 index.set(tool,{a,option});
}
function noStorage(){
 $('#storage').textContent='Tab storage is unavailable. Copy your Markdown before leaving this page.';
}
function state(tool){
 if(!drafts.has(tool)){
  const sample=initial(tool);
  let figure=sample;
  try{
   const stored=JSON.parse(sessionStorage.getItem(storageKey(tool)));
   if(stored&&typeof stored.source==='string'){
    const draft={tool,id:sample.id,source:stored.source,view:stored.view};
    fence(draft);figure=draft;
   }
  }catch{noStorage()}
  drafts.set(tool,{figure,sample,past:[],future:[]});
 }
 return drafts.get(tool);
}
function mark({sample,figure}){
 const {a,option}=index.get(figure.tool);
 const dirty=!same(sample,figure);
 a.classList.toggle('dirty',dirty);
 option.text=catalog[figure.tool].name+(dirty?' · Edited':'');
 return dirty;
}
for(const tool of ids)mark(state(tool));
function store(){
 const {figure}=current;
 const dirty=mark(current);
 try{
  if(dirty)sessionStorage.setItem(storageKey(figure.tool),JSON.stringify(figure));
  else sessionStorage.removeItem(storageKey(figure.tool));
 }catch{noStorage()}
}
function pane(name){
 workspace.dataset.pane=name;
 $('#showPreview').setAttribute('aria-pressed',name==='preview');
 $('#showEditor').setAttribute('aria-pressed',name==='editor');
 schedule();
}
$('#showPreview').onclick=()=>pane('preview');
$('#showEditor').onclick=()=>pane('editor');
function reveal(line){
 pane('editor');
 const rows=editor.value.split('\n');
 editor.focus();
 if(!rows[line-1])return;
 const start=rows.slice(0,line-1).reduce((n,row)=>n+row.length+1,0);
 editor.setSelectionRange(start,start+rows[line-1].length);cursor();
}

function controls(){
 const {figure,sample,past,future,trial}=current;
 $('#undo').disabled=!past.length;
 $('#redo').disabled=!future.length;
 $('#reset').disabled=same(figure,sample);
 const [,after,action,description]=lessons[figure.tool];
 const available=experiment(figure);
 if(trial===figure){
  button('#try','undo','Undo experiment');
  const line=figure.source.split('\n').findIndex(s=>s.includes(after))+1;
  $('#effect').textContent='See what changed on';
  add($('#effect'),'button','line '+line).onclick=()=>reveal(line);
 }else if(available){
  button('#try','play',action);
  $('#effect').textContent=description;
 }else{
  button('#try','code','View syntax');
  $('#effect').textContent='Your draft has changed. Reset the example to try the original exercise.';
 }
 // A pasted closing delimiter can require a longer opening fence.
 const code=fence(figure).split('\n');
 $('#opener').textContent=code[0];$('#closer').textContent=code.at(-1);
 cursor();
}
function clearStatus(){
 for(const s of ['#notice','#commandStatus'])$(s).textContent='';
 for(const s of ['#manualCopy','#manualCommands']){$(s).hidden=true;$(s).value=''}
}
function swap(next,writing=false){
 current.figure=next;
 if(!writing){
  current.typed=0;
  editor.value=next.source;
  editor.scrollTop=0;
 }
 clearStatus();controls();store();schedule(writing);
}
function edit(next,writing=false){
 if(same(current.figure,next))return;
 // One undo step for a burst of typing. Every experiment, view change or
 // reset is separate, including the fence attributes that belong to it.
 const now=Date.now();
 if(!writing||now-current.typed>800){
  current.past.push(current.figure);
  if(current.past.length>40)current.past.shift();
 }
 current.future.length=0;current.typed=now;
 swap(next,writing);
}
function restore(from,to){
 if(!current[from].length)return;
 current[to].push(current.figure);
 swap(current[from].pop());
}
$('#undo').onclick=()=>restore('past','future');
$('#redo').onclick=()=>restore('future','past');
$('#reset').onclick=()=>edit(current.sample);
editor.oninput=()=>edit({...current.figure,source:editor.value},true);
editor.addEventListener('selectionchange',cursor);
editor.onblur=()=>{current.typed=0};
editor.onkeydown=e=>{
 if(!(e.metaKey||e.ctrlKey)||e.altKey||e.isComposing)return;
 const key=e.key.toLowerCase();
 if(key==='z'||key==='y'){
  e.preventDefault();
  if(key==='y'||e.shiftKey)restore('future','past');else restore('past','future');
 }
};
$('#try').onclick=()=>{
 if(current.trial===current.figure){restore('past','future');return}
 const next=experiment(current.figure);
 if(!next||same(current.figure,next)){
  $('#settings').open=true;$('#settings summary').focus();return;
 }
 current.trial=next;
 edit(next);
 if(mobile.matches)pane('preview');
};
view.onchange=()=>{
 try{edit(api.change(current.figure,'view',view.value))}
 catch(e){diagnostics([{message:e.message}]);schedule()}
};
async function copy(text,notice,fallback,success){
 const before=current.figure;
 clearStatus();
 try{
  await navigator.clipboard.writeText(text);
  if(before===current.figure)$(notice).textContent=success;
 }catch{
  if(before!==current.figure)return;
  const area=$(fallback);area.hidden=false;area.value=text;area.focus();area.select();
  $(notice).textContent='Copy the selected text.';
 }
}
$('#copy').onclick=()=>copy(fence(current.figure),'#notice','#manualCopy','Markdown copied with source, settings and comments.');
$('#copyCommands').onclick=()=>copy($('#commands').textContent,'#commandStatus','#manualCommands','Commands copied.');

function diagnostics(list){
 const box=$('#diagnostics');box.replaceChildren();
 for(const {message,line} of list){
  if(!line){add(box,'p',message);continue}
  const jump=add(box,'button','Line '+line+' · '+message.replace(/^line \d+\s*:\s*/i,''));
  jump.onclick=()=>reveal(line);
 }
}
function reference(info){
 const fields=$('#fields');
 fields.replaceChildren();view.replaceChildren();
 const list=(name,values)=>{
  if(!values?.length)return;
  add(fields,'dt',name);add(fields,'dd',values.join(', '));
 };
 const keys=Object.keys(info.views);
 for(const key of keys)view.add(new Option(info.views[key],key));
 $('#viewLabel').hidden=keys.length<2;
 list('View names',keys);
 list('Settings',info.settings);
 list('Item edits',info.itemFields?.map(key=>'line.N.'+key));
 list('Decision edits',info.decisionFields?.map(key=>'decision.ID.'+key));
 list('Forecast edits',info.forecastFields);
 if(info.itemFields)add(fields,'dd','N counts lines from 1 inside the fence.').style.gridColumn='1 / -1';
 if(info.decisionFields)add(fields,'dd','Use the decision name in place of ID.').style.gridColumn='1 / -1';
}
function schedule(typing=false){
 clearTimeout(queued);cancelAnimationFrame(frame);
 const later=()=>{frame=requestAnimationFrame(render)};
 if(typing)queued=setTimeout(later,90);else later();
}
function render(){
 if(!api)return;
 const {figure}=current;
 const width=plot.clientWidth||workspace.clientWidth;
 const dark=document.documentElement.dataset.theme==='dark';
 if(!width||rendered?.width===width&&rendered.dark===dark&&rendered.figure===figure)return;
 rendered={width,dark,figure};
 const day='2027-01-05';
 plot.removeAttribute('tabindex');
 $('#pan').hidden=true;
 try{
  if(!figure.source.trim())throw Error('Write a line of source or reset the example to begin.');
  const out=api.render(figure,{width,article:true,today:day,measure,dark});
  diagnostics(out.diagnostics);
  view.value=out.view;
  const svg=new DOMParser().parseFromString(out.svg,'image/svg+xml').documentElement;
  if(svg.localName!=='svg')throw Error('Check your source. The drawing could not be read.');
  // Keep pasted content isolated and let wide native views pan at full size.
  const image=new Image();
  image.alt=svg.getAttribute('aria-label')||svg.querySelector('title')?.textContent||catalog[figure.tool].name;
  image.width=svg.viewBox.baseVal.width||width;
  image.height=svg.viewBox.baseVal.height;
  if(image.width>width+1){plot.tabIndex=0;$('#pan').hidden=false}
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedChapterFonts(out.svg));
  plot.replaceChildren(image);
 }catch(error){
  plot.replaceChildren();add(plot,'p','Edit the source or reset the example to see this figure.');
  let issues=[];
  try{issues=api.check(figure,{today:day}).diagnostics}catch{}
  diagnostics(issues.length?issues:[{message:error.message}]);
 }
}
new ResizeObserver(()=>schedule()).observe(workspace);
new MutationObserver(()=>schedule()).observe(document.documentElement,{attributeFilter:['data-theme']});

async function open(tool){
 const ticket=++sequence;
 api=null;rendered=null;current=state(tool);
 current.typed=0;
 $('#family').value=tool;
 for(const [id,{a}] of index){
  if(id===tool)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 }
 const entry=catalog[tool];
 document.title=entry.name+' · Volvelle language guide';
 $('#folio').textContent='DSL guide · '+short(ids.indexOf(tool))+' / '+short(ids.length-1);
 $('#heading').textContent=entry.name;
 $('#question').textContent=entry.question;
 $('#hint').textContent=guide[tool];
 $('#context').textContent=entry.body+' This example uses 5 January 2027 as its reporting date.';
 $('#language').href='/DSL.md#'+tool;
 $('#commands').textContent=commands(tool);
 editor.value=current.figure.source;editor.scrollTop=0;
 editor.rows=Math.max(9,Math.min(18,current.figure.source.split('\n').length+2));
 $('#viewLabel').hidden=true;$('#fields').replaceChildren();
 plot.replaceChildren();add(plot,'p','Drawing '+entry.name.toLowerCase()+'…');
 diagnostics([]);clearStatus();controls();
 try{
  const [loaded]=await Promise.all([load(tool),loadChapterFonts()]);
  if(ticket!==sequence)return;
  api=loaded;reference(api.describe());schedule();
 }catch{
  if(ticket!==sequence)return;
  plot.replaceChildren();
  add(plot,'p','The drawing could not load. You can still edit or copy the source.');
  add(plot,'button','Try again').onclick=()=>open(tool);
 }
}
function route(){
 const requested=location.hash.slice(1);
 if(requested==='lesson'&&current)return;
 const tool=ids.includes(requested)?requested:ids[0];
 if(current?.figure.tool!==tool)open(tool);
}
$('#family').onchange=()=>{location.hash=$('#family').value};
$('.mg-skip').onclick=e=>{e.preventDefault();$('#lesson').focus()};
window.addEventListener('hashchange',route);
route();
