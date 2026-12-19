import {toolState,inspect,setView} from './library.js';

// A Markdown view attribute can override a native style header. Materialise
// only that override in the outgoing copy so the specialist sees the same view.
export function nativeFigure(f){
 if(!f.view||f.view==='ripple'||f.view===inspect(f).view)return f;
 return setView(f,f.view);
}

// External lenses live outside the DSL. Paths' Ripple is Atlas-only, and
// native styles (like Roadmap's register) already travel in the source.
export function nativeEdit(figure,incoming){
 if(incoming.tool!==figure.tool)throw Error('Choose a figure from the same tool.');
 if(sameModel(nativeFigure(figure),incoming))return figure;
 const next={...figure,source:incoming.source};
 if(['roadmap','case','paths'].includes(figure.tool)&&figure.view!=='ripple')delete next.view;
 if(['why','bets','timeline'].includes(figure.tool)){
  for(const key of ['view','target','level']){
   if(incoming[key]===undefined)delete next[key];
   else next[key]=incoming[key];
  }
 }
 return next;
}
export const sameModel=(a,b)=>a.tool===b.tool&&JSON.stringify(toolState(a))===JSON.stringify(toolState(b));

export function changedLines(a,b){
 const original=a.split('\n'),incoming=b.split('\n');
 let start=0,end=0;
 const count=Math.min(original.length,incoming.length);
 while(start<count&&original[start]===incoming[start])start++;
 while(start+end<count&&original.at(-1-end)===incoming.at(-1-end))end++;
 const slice=lines=>lines.slice(start,lines.length-end);
 return {line:start+1,removed:slice(original),added:slice(incoming)};
}
