import {blockStyle,withBlockStyle,withoutStyle} from '../block-style.js';
import {isDark,measure,download} from '../../assets/app-common.js';
import {loadChapterFonts,embedChapterFonts} from '../../assets/chapter-font-loader.js';
import {SCHEME_NAMES} from '../../assets/palette-names.js';
import {icon,symbol} from '../art.js';
import {parse,render,markdown,names,readSource} from './index.js';
import {surface} from './mount.js';
import {examples,prompts} from './examples.js';
import {recordPanel} from './forecast-controls.js';
import {boundaryPanel} from './boundary-controls.js';

const $=s=>document.querySelector(s);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);
for(const key of ['undo','copy','svg'])$('#'+key).insertAdjacentHTML('afterbegin',icon(key==='svg'?'download':key));
const source=$('#source'),picker=$('#pick'),status=$('#status'),error=$('#error'),palette=$('#palette');
const plot=$('#drawing'),drawing=surface(plot,measure);
const drafts=new Map();
for(const [family,name] of Object.entries(names)){
 const link=document.createElement('a');
 link.href='#'+family;link.textContent=name;
 $('nav').append(link);
 picker.add(new Option(name,family));
}
for(const key of SCHEME_NAMES)palette.add(new Option(key[0].toUpperCase()+key.slice(1),key));

let draft,model,info,editing=false;
const records=recordPanel($('#records'),{
 read:()=>draft.value,
 commit:({source})=>{change(source);records.sync();lock()},
 lock
});
const boundary=boundaryPanel($('#boundary'),{
 read:()=>draft.value,
 commit:({source})=>change(source),
 preview:drawing.set,lock
});
const phone=matchMedia('(max-width:800px)');
function placeBoundary(){
 // Keep the slider close to the plot and ahead of export actions.
 if(phone.matches)plot.after($('#boundary'));
 else $('.source').prepend($('#boundary'));
}
placeBoundary();
phone.addEventListener('change',placeBoundary);
function lock(){
 const busy=(info==='volvelle-forecast'&&records.dirty())||(info==='volvelle-boundary'&&boundary.dirty());
 source.disabled=$('#try').disabled=busy;
 $('.edit').hidden=busy;
 $('#undo').disabled=busy||!draft.history.length;
 $('#reset').disabled=busy||draft.value===examples[info];
 $('#style').disabled=palette.disabled=$('#svg').disabled=$('#copy').disabled=busy||!model;
}
function draw(){
 const {value}=draft;
 status.replaceChildren();error.textContent='';
 try{
  model=parse(info,value);
  plot.style.minHeight='';
  plot.removeAttribute('data-paused');
  drawing.set(model);
  palette.value=model.brand.palette||'house';
 }catch(e){
  model=null;
  // Clearing an incomplete diagram halfway through a phone edit must not
  // move the keyboard and caret by an entire screen.
  plot.style.minHeight=plot.clientHeight+'px';
  plot.dataset.paused='Preview paused while you edit';
  drawing.set(null);
  error.textContent=e.message;
 }
 source.setAttribute('aria-invalid',String(!model));
 const original=examples[info],trial=$('#try');
 const [,,action,before,after,feedback]=prompts[picker.value];
 const plain=withoutStyle(value);
 const applied=feedback&&plain===original.replace(before,after);
 trial.hidden=plain!==original&&!applied;
 trial.textContent=applied?feedback.restore:action+' →';
 trial.onclick=()=>{
  const revised=applied?original:original.replace(before,after);
  change(plain===value?revised:withBlockStyle(revised,blockStyle(value,info),info));
 };
 $('#trial-feedback').textContent=applied?feedback.result:'';
 $('#records').hidden=info!=='volvelle-forecast';
 if(!$('#records').hidden&&!records.dirty())records.sync();
 $('#boundary').hidden=info!=='volvelle-boundary';
 if(!$('#boundary').hidden)boundary.resume();
 lock();
}
function choose(){
 const id=location.hash.slice(1);
 const family=Object.hasOwn(names,id)?id:'loop';
 picker.value=family;
 for(const link of $('nav').children){
  if(link.hash==='#'+family)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 }
 info='volvelle-'+family;
 if(!drafts.has(info))drafts.set(info,{value:examples[info],history:[]});
 draft=drafts.get(info);editing=false;
 const [intent,syntax]=prompts[family];
 $('#intent').textContent=intent;
 $('#syntax').textContent=syntax;
 $('#fence').textContent=info;
 source.rows=Math.max(6,examples[info].split('\n').length+1);
 source.value=draft.value;
 document.title=names[family]+' · Volvelle';
 draw();
}
function change(value,group=false){
 if(value===draft.value)return;
 if(!group){
  draft.history.push(draft.value);
  if(draft.history.length>40)draft.history.shift();
 }
 draft.value=value;
 if(source.value!==value)source.value=value;
 draw();
}
source.oninput=()=>{change(source.value,editing);editing=true};
source.onblur=()=>{editing=false};
source.onpaste=e=>{
 const input=e.clipboardData?.getData('text/plain');
 if(!input)return;
 try{
  const body=readSource(info,input);
  if(body===input)return;
  if(source.selectionStart!==0||source.selectionEnd!==source.value.length)
   throw Error('Select the whole source before pasting a complete diagram.');
  e.preventDefault();
  editing=false;change(body);
 }catch(err){
  e.preventDefault();status.textContent=err.message+' Your draft is unchanged.';
 }
};
$('#undo').onclick=()=>{if(draft.history.length)change(draft.history.pop(),true)};
$('#reset').onclick=()=>change(examples[info]);
$('#style').onclick=async()=>{
 const original=draft,source=draft.value;
 const current=()=>draft===original&&draft.value===source&&!$('#style').disabled;
 try{
  const {stylePanel}=await import('../note-style-panel.js');
  await stylePanel({figures:[{source,tool:info}],current,
   drawProof(host,next,{width,dark}){
    host.innerHTML=render(parse(info,next.source),width,dark?'dark':'light',measure);
   },
   commit:profile=>change(withBlockStyle(source,profile,info))
  });
 }catch(e){status.textContent=e.message}
};
palette.onchange=()=>{
 const line='palette: '+palette.value;
 const field=/^[ \t]*palette:.+$/m;
 change(field.test(draft.value)?draft.value.replace(field,line):line+'\n'+draft.value);
};
picker.onchange=()=>{location.hash=picker.value};
$('.edit').onclick=e=>{e.preventDefault();source.focus()};
window.addEventListener('hashchange',choose);
$('#copy').onclick=async()=>{
 const text=markdown(info,draft.value);
 try{
  await navigator.clipboard.writeText(text);
  status.textContent='Markdown copied, including any comments.';
 }catch{
  status.textContent='Copy this block into your note.';
  const field=document.createElement('textarea');
  field.setAttribute('aria-label','Copy this Markdown');
  field.readOnly=true;field.value=text;status.append(field);field.select();
 }
};
$('#svg').onclick=async()=>{
 const selected=model,mode=isDark()?'dark':'light';
 try{
  await loadChapterFonts();
  const svg=embedChapterFonts(render(selected,960,mode,measure));
  download('volvelle-'+selected.family+'.svg',new Blob([svg],{type:'image/svg+xml'}));
 }catch{status.textContent='Could not prepare the SVG. Copy Markdown to keep your diagram.'}
};
choose();
loadChapterFonts().then(()=>{
 if(info==='volvelle-boundary'&&boundary.dirty())boundary.resume();
 else if(model)drawing.set(model);
}).catch(()=>{
 status.textContent='Using local fallback fonts.';
});
