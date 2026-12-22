import {noteQueues} from './paint-queue.js';
import {FONT_FACES,embedFontCSS} from '../../assets/chapter-fonts.js';
import {faces} from '../../volvelle/typography.js';

// A standalone diagram or a calculation may be the only block in a note.
// All three readers share one local stylesheet for the lifetime of the note.
const fonts=new WeakMap(),fontCSS=VOLVELLE_FONT_CSS;
// Each isolated SVG has to carry its own fonts. Match the actual visible
// text against the same unicode ranges the browser uses for these faces.
const faceRules=fontCSS.split('\n').map((rule,i)=>{
 const {unicodeRange}=FONT_FACES[i];
 const ranges=unicodeRange.replaceAll('U+','').replaceAll(',','').replace(/[\dA-F]{4}/g,'\\u$&');
 return {rule,covers:new RegExp('['+ranges+']','u')};
});
export function posterFonts(text){
 // Retain both faces in each used range. Native alternatives can inherit
 // a font from a group or use a system stack without a literal family name.
 return faceRules.filter(f=>f.covers.test(text)).map(f=>f.rule).join('\n');
}
export const embedNoteFonts=svg=>embedFontCSS(svg,posterFonts(svg));
export function acquireFonts(doc){
 let entry=fonts.get(doc);
 if(!entry){
  const style=doc.createElement('style');
  style.textContent=fontCSS;
  doc.head.append(style);
  const ready=Promise.allSettled(['DM Sans','Instrument Serif'].map(f=>doc.fonts.load('16px "'+f+'"','aČ')));
  entry={style,ready,count:0,cache:new Map(),...noteQueues(doc)};
  fonts.set(doc,entry);
 }
 entry.count++;
 return entry;
}
export function releaseFonts(doc){
 const face=fonts.get(doc);
 // A host may replace all its sections in one synchronous edit.
 if(!--face.count)doc.defaultView.queueMicrotask(()=>{
  if(!face.count){face.style.remove();face.cache.clear();fonts.delete(doc)}
 });
}

export function readerType(frame,type){
 const {sans,serif,number}=faces(type);
 frame.style.setProperty('--vvl-body',sans);
 frame.style.setProperty('--vvl-display',serif);
 frame.style.setProperty('--vvl-number',number);
}
