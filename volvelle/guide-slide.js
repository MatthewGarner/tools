// The guide's side of Copy for slide. Loaded on request, so reading a lesson
// costs nothing. The panel and its rules are the ones the note plugin uses.
import {isCore,isNote} from './guide-data.js';
import {choice} from './form-parts.js';
import {onWhite,slidePanel,css} from './slide-panel.js';

const guideCSS=`
.slide{display:block;border-top:1px solid var(--rule);padding:14px 0 6px;margin-bottom:18px}
.slide .fields{gap:10px 24px}
.slide label{font-size:14px;color:var(--muted)}
.slide select{display:block;height:44px;margin-top:4px;padding:0 10px;font-size:16px;color:var(--ink);border:1px solid var(--rule);border-radius:5px}
.slide .title{color:inherit;font-size:16px}
.slide .title input{accent-color:var(--accent)}
.slide .sub,.slide .status{font-size:15px;color:var(--muted)}
.slide .status{color:var(--accent)}
.slide .status:empty{display:none}
.slide footer{min-height:0;padding:0;gap:0 24px}
.slide+.slide{border:0;padding-top:0}
`;
const styled=brand=>!!(brand?.paper||brand?.palette||brand?.accent);
// Text in a detached image can run slightly wider than it measures here.
const allowance=1.015;

// read() returns the figure on the page now, with the day it is drawn for.
export async function guideSlide(host,{api,read,measure,embed}){
 const {tool}=read().figure;
 const wide=(text,font)=>measure(text,font)*allowance;
 let draw,brand,picker;
 if(isNote(tool)){
  const {canSlide,drawEntry}=await import('./calculation-drawing.js');
  const entries=()=>api.calculations(read().figure.source);
  const fields=host.ownerDocument.createElement('div');fields.className='slide';
  // A note can hold several calculations. Start with the lesson's own.
  function pick(list){
   const names=list.map((entry,i)=>[String(i),entry.title||entry.model?.title||entry.model?.root||'Block '+(i+1)]);
   const own=Math.max(0,list.findLastIndex(entry=>entry.tool===tool));
   const held=picker&&picker.options.length===names.length?picker.value:String(own);
   fields.replaceChildren();
   picker=choice(fields,'Figure',names,held);
   picker.onchange=()=>panel.refresh();
   fields.hidden=names.length<2;
   return list[Number(held)];
  }
  try{const entry=pick(entries());brand=entry.now?.model??entry.model}catch{}
  host.append(fields);
  draw=({background,title})=>{
   const entry=pick(entries());
   if(!canSlide(entry))throw Error('Check the linked inputs before copying this figure.');
   return ({width})=>drawEntry(entry,{width,title,measure:wide,dark:background==='dark',white:onWhite(background)});
  };
 }else if(isCore(tool)){
  brand=api.readBrand(read().figure);
  draw=({background,title})=>{
   const {figure,day}=read();
   const shown=onWhite(background)?api.withBrand(figure,{...api.readBrand(figure),paper:'#ffffff'}):figure;
   return size=>api.render(shown,{...size,title,dark:background==='dark',today:day,measure});
  };
 }else{
  const {parse,render}=await import('./diagrams/index.js');
  const model=()=>parse('volvelle-'+tool,read().figure.source);
  try{brand=model().brand}catch{}
  draw=({background,title})=>{
   const m=model(),shown=onWhite(background)?{...m,brand:{...m.brand,paper:'#ffffff'}}:m;
   return ({width})=>({svg:render(shown,width,background==='dark'?'dark':'light',wide,title)});
  };
 }
 const style=host.ownerDocument.createElement('style');
 style.textContent=css+guideCSS;
 host.prepend(style);
 const panel=slidePanel(host,tool,styled(brand),draw,embed);
 let stale=false,timer;
 return {
  // The buttons must never copy the figure from before an edit.
  changed(){stale=true;clearTimeout(timer);panel.hold()},
  drawn(){
   if(!stale)return;
   clearTimeout(timer);
   timer=setTimeout(()=>{stale=false;panel.refresh()},250);
  },
  close(){clearTimeout(timer)}
 };
}
