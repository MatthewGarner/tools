import {toolState} from './tool-state.js';
import {encodeHash} from '../assets/series.js';
import {linkExample} from './worked-example.js';
import {allFigures,figureMatches,additions} from './gallery-index.js';
import {commands,experiment,initial,lessons,guideMarkdown,isCore,isNote,referenceFor} from './guide-data.js';
import {loadGuide} from './guide-preview.js';
import {today} from './notation.js';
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
for(const [i,tool] of allFigures.entries()){
 const name=referenceFor(tool).name;
 const a=add($('#index'),'a','');a.href='#'+tool;
 add(a,'span',short(i));a.append(name);
 const option=new Option(name,tool);
 $('#family').add(option);
 index.set(tool,{a,option});
}
const find=$('#find'),list=$('#index');
function filter(){
 for(const [id,{a}] of index)a.hidden=!figureMatches(id,find.value);
 $('#empty').hidden=!!list.querySelector('a:not([hidden])');
}
find.oninput=filter;
find.onkeydown=event=>{
 if(event.isComposing)return;
 if(event.key==='Enter')list.querySelector('a:not([hidden])')?.click();
 if(event.key==='Escape'){find.value='';filter()}
};
const compact=matchMedia('(max-width:1170px)');
const search=$('#search'),examples=$('#examples');
function closeSearch(focus=false){
 search.setAttribute('aria-expanded','false');
 search.textContent='Find';
 examples.classList.remove('searching');
 find.value='';filter();
 if(focus)search.focus();
}
search.onclick=()=>{
 if(examples.classList.contains('searching'))return closeSearch(true);
 examples.classList.add('searching');
 search.setAttribute('aria-expanded','true');
 search.textContent='Close';
 find.focus();
};
examples.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.isComposing&&examples.classList.contains('searching')){
  e.preventDefault();closeSearch(true);
 }
});
list.onclick=e=>{
 if(!e.target.closest('a')||!compact.matches||e.metaKey||e.ctrlKey||e.shiftKey)return;
 closeSearch();
 $('#family').focus({preventScroll:true});
};
compact.onchange=()=>closeSearch();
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
    const draft={...sample,source:stored.source};
    if(isCore(tool))draft.view=stored.view;
    guideMarkdown(draft);figure=draft;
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
 option.text=referenceFor(figure.tool).name+(dirty?' · Edited':'');
 return dirty;
}
for(const tool of allFigures)mark(state(tool));
function store(){
 const {figure}=current;
 const dirty=mark(current);
 try{
  if(dirty)sessionStorage.setItem(storageKey(figure.tool),JSON.stringify(figure));
  else sessionStorage.removeItem(storageKey(figure.tool));
 }catch{noStorage()}
}
// Offer the same explicit handoff under whichever pane the reader sees.
function placeCopy(){
 const preview=mobile.matches&&workspace.dataset.pane==='preview';
 $(preview?'#authorNotes':'#hint').after($('#editorCopy'));
}
mobile.addEventListener('change',placeCopy);
placeCopy();
function pane(name){
 workspace.dataset.pane=name;
 placeCopy();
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

// Guide edits are examples. An explicit link opens a separate copy in
// the full editor, without the two-way draft token that a brief owns.
// Never let a late encoding replace a newer example or a parse error.
const launch=$('#openTool'),description=$('#transfer');
let revision=0;
function clearLink(){
 revision++;
 launch.removeAttribute('href');
 launch.setAttribute('aria-disabled','true');
 $('#editorCopy').hidden=!isCore(current.figure.tool);
 description.textContent='A copy opens in a new tab. Its URL includes your source and comments.';
}
async function offerCopy(figure){
 if(!isCore(figure.tool))return;
 const token=revision;
 try{
  const hash=await encodeHash(toolState(figure));
  if(token!==revision||figure!==current.figure)return;
  if(hash.length>24000)throw Error();
  launch.href='/'+figure.tool+'/#'+hash;
  launch.removeAttribute('aria-disabled');
 }catch{
  if(token===revision)description.textContent='Could not make a link. Copy the source into the full editor instead.';
 }
}
// The lesson keeps its reporting date, so its dates and answer hold. Once the
// source is the reader's own, a figure they take away shows the real day.
const day=({source})=>source===current.sample.source||source===current.trial?.source?'2027-01-05':today();
let slide,slideTicket=0;
function closeSlide(){
 slideTicket++;
 slide?.close();slide=null;
 $('#slidePanel').replaceChildren();
 $('#slidePanel').hidden=true;
 $('#slide').setAttribute('aria-expanded','false');
 $('#slide').textContent='Copy slide';
}
$('#slide').onclick=async()=>{
 if(!$('#slidePanel').hidden||!api){closeSlide();return}
 const ticket=++slideTicket,host=add($('#slidePanel'),'div','');
 clearStatus();
 $('#slidePanel').hidden=false;
 $('#slide').setAttribute('aria-expanded','true');
 $('#slide').textContent='Close slide';
 try{
  const {guideSlide}=await import('./guide-slide.js');
  if(ticket!==slideTicket)return;
  const opened=await guideSlide(host,{api,measure,embed:embedChapterFonts,read:()=>({figure:current.figure,day:day(current.figure)})});
  if(ticket===slideTicket)slide=opened;
 }catch{
  if(ticket!==slideTicket)return;
  closeSlide();
  $('#notice').textContent='The slide could not load. Try again.';
 }
};
function controls(){
 slide?.changed();
 // A rapid Undo can restore the last drawn object before the typing
 // timer fires. Invalidate its preview and link together.
 rendered=null;clearLink();
 const {figure,sample,past,future,trial}=current;
 $('#undo').disabled=!past.length;
 $('#redo').disabled=!future.length;
 $('#reset').disabled=same(figure,sample);
 const [,,action,description,result]=lessons[figure.tool];
 const available=experiment(figure);
 if(trial===figure&&past.length){
  button('#try','undo','Undo experiment');
  const prior=past.at(-1).source.split('\n');
  const line=figure.source.split('\n').findIndex((row,i)=>row!==prior[i])+1;
  $('#effect').textContent=result?result+' ':'';
  add($('#effect'),'button','See change on line '+line).onclick=()=>reveal(line);
 }else if(available){
  button('#try','play',action);
  $('#effect').textContent=description;
 }else{
  button('#try','code','View syntax');
  $('#effect').textContent='Your draft has changed. Reset the example to try the original exercise.';
 }
 // A pasted closing delimiter can require a longer opening fence.
 $('#opener').hidden=$('#closer').hidden=isNote(figure.tool);
 if(!isNote(figure.tool)){
  const code=guideMarkdown(figure).split('\n');
  $('#opener').textContent=code[0];$('#closer').textContent=code.at(-1);
 }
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
 if(current.trial===current.figure&&current.past.length){restore('past','future');return}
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
  if(before===current.figure){
   $(notice).textContent=success;
   if(notice==='#notice'){
    const setup=add($(notice),'a','Show diagrams in your notes →');
    setup.href='./notes.html';
   }
  }
 }catch{
  if(before!==current.figure)return;
  const area=$(fallback);area.hidden=false;area.value=text;area.focus();area.select();
  $(notice).textContent='Copy the selected text.';
 }
}
$('#copy').onclick=()=>copy(guideMarkdown(current.figure),'#notice','#manualCopy','Markdown copied.');
$('#copyCommands').onclick=()=>copy($('#commands').textContent,'#commandStatus','#manualCommands','Commands copied.');

function diagnostics(list){
 const box=$('#diagnostics');box.replaceChildren();
 for(const {message,line} of list){
  if(!line){add(box,'p',message);continue}
  const jump=add(box,'button','Line '+line+' · '+message.replace(/^line \d+\s*[:·]\s*/i,''));
  jump.onclick=()=>reveal(line);
 }
}
// The tool's reading of the plan is for its writer. It stays beside the
// drawing until they ask for the line in the figure itself.
function authorNotes(list=[]){
 const box=$('#authorNotes'),items=box.querySelector('ul');
 // Showing a line redraws this list. Keep a keyboard user on its button.
 const held=box.contains(document.activeElement);
 box.hidden=!list.length;items.replaceChildren();
 box.querySelector('p').textContent=list.some(note=>note.inFigure)?'Only the line you chose is in your figure.':'Your figure leaves these out.';
 for(const {message,line,inFigure} of list){
  const item=add(items,'li','');
  add(item,'span',message);
  if(line)add(item,'button','Line '+line).onclick=()=>reveal(line);
  if(inFigure!==undefined)add(item,'button',inFigure?'Remove from figure':'Show in figure').onclick=()=>edit(api.change(current.figure,'verdict',inFigure?'':'auto'));
 }
 if(held)items.querySelector('button')?.focus();
}
function reference(info){
 const fields=$('#fields');
 fields.replaceChildren();view.replaceChildren();
 const list=(name,values)=>{
  if(!values?.length)return;
  add(fields,'dt',name);add(fields,'dd',values.join(', '));
 };
 if(!info){
  const {tool}=current.figure;
  list('Markdown',isNote(tool)?(tool==='decision'?['volvelle-metrics','volvelle tree']:['volvelle-metrics']):['volvelle-'+tool]);
  list('Limits',[referenceFor(tool).limits]);
  list('Style',['palette','paper','ink','accent']);
  return;
 }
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
 plot.removeAttribute('tabindex');
 $('#pan').hidden=true;
 slide?.drawn();
 try{
  if(!figure.source.trim())throw Error('Write a line of source or reset the example to begin.');
  if(api.calculations){
   const entries=api.calculations(figure.source);
   diagnostics(entries.flatMap((entry,i)=>{
    const issue=entry.error||entry.result?.issue||(entry.unverified&&'Check the linked inputs.');
    return issue?[{message:'Block '+(i+1)+' · '+issue}]:[];
   }));
   const hosts=entries.map(entry=>{
    const host=document.createElement('div');
    api.draw(host,entry);
    return host;
   });
   plot.replaceChildren(...hosts);
   return;
  }
  const out=api.render(figure,{width,article:true,today:day(figure),measure,dark});
  diagnostics(out.diagnostics||[]);authorNotes(out.notes);
  if(out.view)view.value=out.view;
  const svg=new DOMParser().parseFromString(out.svg,'image/svg+xml').documentElement;
  if(svg.localName!=='svg')throw Error('Check your source. The drawing could not be read.');
  // Keep pasted content isolated and let wide native views pan at full size.
  const image=new Image();
  image.alt=svg.getAttribute('aria-label')||svg.querySelector('title')?.textContent||referenceFor(figure.tool).name;
  image.width=svg.viewBox.baseVal.width||width;
  image.height=svg.viewBox.baseVal.height;
  if(image.width>width+1){plot.tabIndex=0;$('#pan').hidden=false}
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedChapterFonts(out.svg));
  plot.replaceChildren(image);
  offerCopy(figure);
 }catch(error){
  clearLink();authorNotes();
  plot.replaceChildren();add(plot,'p','Edit the source or reset the example to see this figure.');
  let issues=[];
  if(api.check)try{issues=api.check(figure,{today:day(figure)}).diagnostics}catch{}
  const line=/^Line (\d+) · /.exec(error.message)?.[1];
  diagnostics(issues.length?issues:[{message:error.message,line:Number(line)}]);
 }
}
new ResizeObserver(()=>schedule()).observe(workspace);
new MutationObserver(()=>schedule()).observe(document.documentElement,{attributeFilter:['data-theme']});

async function open(tool){
 const ticket=++sequence;
 closeSlide();
 api=null;rendered=null;current=state(tool);
 current.typed=0;
 $('#family').value=tool;
 for(const [id,{a}] of index){
  if(id===tool)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 }
 if(index.get(tool).a.hidden){find.value='';filter()}
 const link=index.get(tool).a;
 if(link.offsetTop<list.scrollTop||link.offsetTop+link.offsetHeight>list.scrollTop+list.clientHeight)
  list.scrollTop=link.offsetTop-list.clientHeight/2;
 const entry=referenceFor(tool);
 document.title=entry.name+' · Volvelle language guide';
 $('#folio').textContent='Language guide · '+short(allFigures.indexOf(tool))+' / '+short(allFigures.length-1);
 $('#heading').textContent=entry.name;
 $('#question').textContent=entry.question;
 $('#hint').textContent=entry.hint;
 $('#context').textContent=entry.context;
 $('#coreRules').hidden=$('#automation').hidden=!isCore(tool);
 $('#grammar').textContent=isCore(tool)?'':entry.hint;
 $('#language').href=entry.reference;
 linkExample($('#worked'),tool,additions[tool]?.[3]);
 $('#previewSupport').hidden=isCore(tool);
 $('#sourceTitle').textContent=isNote(tool)?'Markdown':'Source';
 plot.classList.toggle('calculations',isNote(tool));
 $('#commands').textContent=commands(tool);
 editor.value=current.figure.source;editor.scrollTop=0;
 editor.rows=Math.max(9,Math.min(18,current.figure.source.split('\n').length+2));
 $('#viewLabel').hidden=true;$('#fields').replaceChildren();
 plot.replaceChildren();add(plot,'p','Drawing '+entry.name.toLowerCase()+'…').dataset.drawing='';
 diagnostics([]);authorNotes();clearStatus();controls();
 try{
  const [loaded]=await Promise.all([loadGuide(tool),loadChapterFonts()]);
  if(ticket!==sequence)return;
  api=loaded;reference(api.describe?.());schedule();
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
 const tool=allFigures.includes(requested)?requested:allFigures[0];
 if(current?.figure.tool!==tool){
  if(current)window.scrollTo(0,0);
  open(tool);
 }
}
$('#family').onchange=()=>{closeSearch();location.hash=$('#family').value};
$('.mg-skip').onclick=e=>{e.preventDefault();$('#lesson').focus()};
window.addEventListener('hashchange',route);
route();
