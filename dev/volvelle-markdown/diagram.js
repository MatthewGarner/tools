import {acquireFonts,releaseFonts,embedNoteFonts,readerType} from './fonts.js';
import {engine} from '../../volvelle/engine.js';
import {names} from '../../volvelle/diagrams/fences.js';
import {parse,readSource,markdown} from '../../volvelle/diagrams/model.js';
import {surface} from '../../volvelle/diagrams/mount.js';
import {recordPanel,reviewRecord} from '../../volvelle/diagrams/forecast-controls.js';
import recordCSS from '../../volvelle/diagrams/forecast.css';
import {boundaryPanel,reviewBoundary} from '../../volvelle/diagrams/boundary-controls.js';
import boundaryCSS from '../../volvelle/diagrams/boundary.css';
import {render} from '../../volvelle/diagrams/render.js';
import {slidePanel,onWhite,css as slideCSS} from '../../volvelle/slide-panel.js';
import {draftPanel} from './editor.js';
import {el} from './review.js';
import draftCSS from './tree.css';

// These grammars have one view and no implicit connections. They share
// the same guarded edit, history and style files as the nine core readers.
export function paintDiagram(host,figure,fail,review){
 const {tool,source}=figure;
 const name=names[tool.slice('volvelle-'.length)];
 const doc=host.ownerDocument;
 const frame=doc.createElement('div'),root=frame.attachShadow({mode:'open'});
 host.replaceChildren(frame);
 const record=tool==='volvelle-forecast',boundary=tool==='volvelle-boundary';
 el(root,'style',draftCSS+(record?recordCSS:boundary?boundaryCSS:'')+(review?slideCSS:'')+`
 :host{display:block;max-width:100%;min-width:0;background:var(--paper,Canvas);color:var(--ink,CanvasText)}
 svg[data-volvelle-layout]{width:100%;height:auto;min-width:260px}
 summary{cursor:pointer;line-height:44px;font-size:16px}
 details[open]>summary{font-weight:600}
 :host>details>summary{padding:0 clamp(16px,4.4%,40px);color:var(--accent,currentColor);font:600 15px/44px var(--vvl-body)}
 .to-slide{float:right;border:0;padding:0;margin:0 clamp(16px,4.4%,40px);background:none;color:var(--accent,currentColor);min-height:44px;font:600 15px var(--vvl-body);cursor:pointer}
 .to-slide[hidden]{display:none}
 .to-slide:hover{text-decoration:underline;text-underline-offset:4px}
 .slide{clear:both}
 .draft .source-key{display:inline-block;margin:0 16px 0 0}
 .draft:has(.forecast-actions fieldset:not([hidden]))>:not(.forecast-actions){display:none}
 .draft:has(.boundary-trial[data-preview])>details{display:none}
 :focus-visible{outline:2px solid currentColor}
 @media print{.draft,.slide,.to-slide,summary{display:none}}
 `);
 const panel=el(root,'div'),issue=el(root,'div');
 issue.setAttribute('role','alert');
 // A dark note in a light OS (or a custom paper) must not leave the
 // result editor using the OS colours. Reuse the chart's contrast guards.
 const {first,watch,ready}=acquireFonts(doc);
 const slot=surface(panel,undefined,(chart,mode)=>{
  frame.style.colorScheme=mode;
  frame.style.setProperty('--paper',chart.querySelector('rect').getAttribute('fill'));
  for(const role of ['ink','accent'])frame.style.setProperty('--'+role,chart.getAttribute('data-'+role));
 },(ruler,previous,draw)=>watch(frame,ruler,previous,draw));
 // Only a note host passes a review. A published page has no slide to fill.
 const slideToggle=review?el(root,'button','Copy for slide →'):null;
 const edit=el(root,'details'),slides=el(root,'div');
 el(edit,'summary','Edit '+(name.startsWith('Fermi')?name:name.toLowerCase()));
 const validate=text=>parse(tool,text);
 const style=engine(tool,{
  settings:['palette','ink','paper','accent'],
  inspect({source}){
   let m={};
   try{m=validate(source).brand}catch{/* Let the source editor recover a broken figure. */}
   return {m,warnings:[]};
  }
 });
 let draft,trial;
 const redraw=width=>{
  try{
   const model=validate(draft?.read().source??source);
   readerType(frame,model.type);
   slot.set(model,width);issue.textContent='';
  }
  catch(e){slot.set(null);issue.textContent=e.message;edit.open=true}
 };
 // The slide holds the note's saved figure, never an open draft.
 function showSlide(on){
  slides.replaceChildren();
  slideToggle.setAttribute('aria-expanded',String(on));
  slideToggle.textContent=on?'Close slide':'Copy for slide →';
  if(!on)return;
  const ruler=doc.createElement('canvas').getContext('2d');
  const measure=(value,font)=>{ruler.font=font;return ruler.measureText(value).width*1.015};
  let model,problem;
  try{model=validate(source)}catch(e){problem=e}
  const brand=model?.brand??{};
  slidePanel(slides,tool.slice('volvelle-'.length),!!(brand.paper||brand.palette||brand.accent),({background,title})=>{
   if(problem)throw problem;
   const shown=onWhite(background)?{...model,brand:{...brand,paper:'#ffffff'}}:model;
   return ({width})=>({svg:render(shown,width,background==='dark'?'dark':'light',measure,title)});
  },embedNoteFonts);
 }
 if(slideToggle){
  slideToggle.type='button';slideToggle.className='to-slide';
  slideToggle.setAttribute('aria-expanded','false');
  slideToggle.onclick=()=>{flush();showSlide(!slides.firstChild)};
 }
 // Printing or opening an editor must work even before its turn arrives.
 function flush(){
  if(first.pending(frame)){first.delete(frame);redraw()}
 }
 edit.ontoggle=()=>{
  flush();
  if(slideToggle){showSlide(false);slideToggle.hidden=edit.open}
  if(!edit.open){trial?.cancel();return}
  if(draft)return;
  draft=draftPanel(edit,panel,figure,review?.(tool),{
   name,engine:style,validate,redraw,readSource:text=>readSource(tool,text),
   ...(record?{controls:recordPanel,summary:reviewRecord}:{}),
   ...(boundary?{controls:(box,options)=>trial=boundaryPanel(box,{...options,preview:slot.set}),summary:reviewBoundary}:{}),
   portable:text=>markdown(tool,text)
  });
  edit.querySelector('.draft details').open=true;
 };
 first.schedule(frame,redraw,ready);
 doc.defaultView.addEventListener('beforeprint',flush);
 return ()=>{
  doc.defaultView.removeEventListener('beforeprint',flush);
  edit.ontoggle=null;slot.dispose();releaseFonts(doc);frame.remove();
 };
}
