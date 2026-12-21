import {symbol} from './art.js';
const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('#copy').onclick=async()=>{
 const block=$('pre code');
 try{
  await navigator.clipboard.writeText(block.textContent);
  $('#status').textContent='Markdown copied.';
 }catch{
  $('#source-example').open=true;
  const range=document.createRange();range.selectNodeContents(block);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  $('#status').textContent='Copy the selected block.';
 }
};

// Show exactly the source the visitor will paste. Copying and setup work
// even when the diagram reader is unavailable.
async function example(){
 const {load,blocks}=await import('./v1.js');
 const [tree]=blocks($('pre code').textContent);
 const api=await load(tree.tool);
 const host=$('#example'),img=new Image();
 const ctx=document.createElement('canvas').getContext('2d');
 const measure=(text,font)=>{ctx.font=font;return ctx.measureText(text).width};
 img.alt='Weekend cover. Book cover returns £740 in expected value. Rotate returns £250.';
 function draw(){
  const dark=document.documentElement.dataset.theme==='dark';
  const out=api.render(tree,{width:host.clientWidth,article:true,dark,measure});
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(out.svg);
 }
 draw();
 host.replaceChildren(img);
 let width=host.clientWidth;
 new ResizeObserver(()=>{if(host.clientWidth!==width){width=host.clientWidth;draw()}}).observe(host);
 new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
}
example().catch(()=>{$('#source-example').open=true});

const editor=$('#note'),file=$('#file'),start=$('#prepare'),output=$('#output');
let original,name,styled,version=0;
const status=text=>{$('#feedback').textContent=text};
function update(text,filename){
 version++;
 original=text;
 name=filename||'Volvelle';
 if(text!==editor.value)editor.value=text;
 start.disabled=!text.trim();
 $('#review').hidden=true;
 output.value='';styled='';
 status('');
}
editor.oninput=()=>update(editor.value);
$('#clear').onclick=()=>{update('');editor.focus()};
$('#sample').onclick=()=>update('# Weekend cover\n\n'+$('pre code').textContent+
 '\n\n## Review the busy-day estimate\n\n```volvelle-metrics\nid: demand\ntitle: Ten recent Saturdays\nBusy share = Busy / Days\nBusy = 6 days\nDays = 10 days\n```\n\n```volvelle-boundary\ntitle: Book cover or rotate?\nmax: £\nchance: Busy 60% | Quiet\nBook cover = 1500 | -400\nRotate = 250\n```\n');
$('#browse').onclick=()=>file.click();
file.onchange=async()=>{
 const selected=file.files[0],ticket=++version;
 start.disabled=!original?.trim();
 if(!selected)return;
 file.value='';
 try{
  if(selected.size>2_000_000)throw Error('Choose a note up to 2 MB or paste a section.');
  const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await selected.arrayBuffer());
  if(ticket===version)update(raw,selected.name.replace(/\.[^.]*$/,''));
 }catch(e){if(ticket===version)status(e instanceof TypeError?'Choose a UTF-8 Markdown file.':e.message)}
};
start.onclick=async()=>{
 const ticket=version;
 start.disabled=true;status('Reading figures…');
 const current=()=>ticket===version;
 try{
  const {previewNote}=await import('./style-note.js');
  if(!current())return;
  await previewNote(original,current,({markdown,figures})=>{
   const changed=figures.filter(f=>f.changed).length;
   output.value=markdown;styled=markdown;
   $('#count').textContent=changed+' of '+figures.length+' '+(figures.length===1?'figure':'figures')+' changed';
   $('#review').hidden=false;
   status('');
   $('#review').scrollIntoView({block:'nearest'});
  });
  if(current())status('');
 }catch(e){if(current())status(e.message)}
 finally{if(current())start.disabled=false}
};
$('#copy-note').onclick=async()=>{
 try{await navigator.clipboard.writeText(styled);status('Copied the styled note.')}
 catch{output.parentElement.open=true;output.select();status('Copy the selected text.')}
};
$('#save-note').onclick=async()=>{
 const {download}=await import('../assets/app-common.js');
 if(!$('#review').hidden)download(name+'-styled.md',new Blob([styled],{type:'text/markdown;charset=utf-8'}));
};
function openStyle(){if(location.hash==='#style')$('#style').open=true}
window.addEventListener('hashchange',openStyle);
openStyle();
update(editor.value);
