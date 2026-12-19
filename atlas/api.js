// Public, synchronous figure API. Importable in a browser or Node without a DOM.
import {inspect,renderFigure,setting,setView,tools,views,settings,today,metadata} from './library.js';
import {readBrief,blocks,readSource} from './library.js';
import {decodeHash} from '../assets/series.js';
import {cleanDraft} from './connections.js';
import {comparison} from './comparison.js';
import {ripple,rippleSvg} from './ripple.js';
import {reviseDecision} from '../paths/edit-targets.js';
import {flatten,reviseItem} from './controls.js';
export {fence,blocks,markdown,readBrief,readSource,parseFence,toolState,inspect,tools,setView} from './library.js';
export {specimen} from './catalog.js';

export const format='atlas/1';
const decisionKeys=['question','signal','reading','learn','enough','owner','answer-by','when','assume'];
const fields={map:['x','y'],roadmap:['title','status','lane','note'],why:['label','status']};
export function describe(tool){
 if(!tools.includes(tool))throw Error('Unknown tool “'+tool+'”.');
 return {format,tool,views:{...views[tool],...(tool==='paths'?{ripple:'Ripple'}:{})},settings:[...settings[tool]],
  ...(tool==='paths'?{decisionFields:[...decisionKeys]}:{}),...(fields[tool]?{itemFields:[...fields[tool]]}:{})};
}

// In browsers pass measure(text, font) from a loaded canvas. Headless exports
// use a conservative estimate so labels wrap even without system fonts.
export const estimate=(text,font='')=>{
 const size=Number(/([\d.]+)px/.exec(font)?.[1])||13;
 let units=0;
 for(const ch of String(text))units+=/[ iIl.,:;]/.test(ch)?.32:/[MW@]/.test(ch)?.96:/[^\x00-\xff]/.test(ch)?1.04:/[A-Z]/.test(ch)?.74:.59;
 return units*size;
};
function colors(dark){
 const palette=(a,b)=>(dark?b:a).split(' ');
 const [bg,card,border,ink,muted,accent,accentInk,brand,brandText,err,track]=palette(
  '#FBFBFA #F4F4F1 #D9D9D5 #111111 #6B6B68 #1F4FD8 #1A44C2 #E2231A #D62015 #B3403A #EDF0EE',
  '#121212 #1A1A19 #2E2E2C #F1F1EE #8F8F8A #7C97FF #93A8FF #FF4B3E #FF4B3E #E07A72 #232E37');
 const status=([done,doing,risk,blocked])=>({done,doing,risk,blocked});
 return {bg,card,border,ink,muted,accent,accentInk,brand,brandText,err,track,grid:'transparent',
  status:status(palette('#1D7A3E #1F4FD8 #9A6A00 #B3403A','#3FA163 #7C97FF #B9880F #D96A61')),
  statusInk:status(palette('#1C753C #1A44C2 #8E6200 #B3403A','#55AC75 #93A8FF #BE9122 #DD7B73'))};
}
export function scopeSvg(svg,prefix){
 if(!prefix)return svg;
 if(!/^[a-zA-Z][\w-]*$/.test(prefix))throw Error('Choose a short SVG prefix.');
 return svg.replace(/(\sid="|url\(#|\shref="#|\sxlink:href="#|aria-labelledby="|aria-describedby=")([\w:.-]+)/g,
  (_,attr,id)=>attr+prefix+'-'+id);
}
function snapshot(f,day,baseline){
 metadata(f);
 let result=inspect(f,day,!!baseline);
 if(f.view&&f.view!=='ripple'&&f.view!==result.view)result=inspect(setView(f,f.view),day,!!baseline);
 return comparison(f,result,baseline,day);
}
function diagnostics({m,p,warnings}){
 const native=p?.warnings||m.warnings||[];
 return warnings.map((message,i)=>{
  const w=native[i],line=Number(w?.line||/^line (\d+)/i.exec(message)?.[1]);
  return {severity:'warning',code:w?.code||'source',...(line>0?{line}:{}),message};
 });
}
export function check(f,{today:day=today(),baseline}={}){
 const result=snapshot(f,day,baseline);
 return {tool:f.tool,view:f.view||result.view,warnings:result.warnings,diagnostics:diagnostics(result)};
}
export function render(f,{width=960,dark=false,today:day=today(),measure=estimate,colors:theme=colors(dark),prefix=f.id,baseline}={}){
 if(!Number.isFinite(width)||width<=0||width>32768)throw Error('Choose a positive figure width up to 32768.');
 const ctx={width,dark,today:day,measure,colors:theme,theme:dark?'dark':'light'};
 const result=snapshot(f,day,baseline);
 const svg=f.tool==='paths'&&f.view==='ripple'?
  rippleSvg(ripple({m:result.m,p:result.p,day}),ctx):renderFigure(f,ctx,result).svg;
 return {svg:scopeSvg(svg,prefix),warnings:result.warnings,view:f.view||result.view,diagnostics:diagnostics(result)};
}

// Every edit returns a new figure. Names refer to the native decision ID or
// the one-based source line, never the visible order after layout.
export function change(f,key,value){
 if(typeof value!=='string'||/[\r\n]/.test(value))throw Error('Supply a single line of text.');
 if(key==='view')return setView(f,value);
 const d=/^decision\.([a-z0-9-]+)\.([\w-]+)$/i.exec(key);
 if(d&&f.tool==='paths'&&decisionKeys.includes(d[2])){
  const decision=inspect(f).m.decisionByName[d[1].toLowerCase()];
  if(!decision)throw Error('Unknown decision “'+d[1]+'”.');
  return {...f,source:reviseDecision(f.source,decision,{[d[2]]:value})};
 }
 const item=/^line\.(\d+)\.(\w+)$/.exec(key);
 if(item&&fields[f.tool]?.includes(item[2])){
  const m=inspect(f).m;
  const nodes=f.tool==='why'?flatten(m.outcomes):m.items;
  const i=nodes.findIndex(n=>n.srcLine===Number(item[1])-1);
  if(i===-1)throw Error('No item on the specified source line.');
  return {...f,source:reviseItem(f,i,item[2],value)};
 }
 const next={...f,source:setting(f.source,key,value,f.tool)};
 if(key==='style'&&f.view!=='ripple'){delete next.view;delete next.level;delete next.target;}
 return next;
}

export {cleanDraft};
export {links,connect,disconnect,adopt,choices} from './connections.js';

// URLs contribute only their fragment. Importing a shared link never requests
// the linked page or persists any of its contents.
export async function readDocument(raw,tool){
 const text=raw.trim();
 if(text.startsWith('{'))return cleanDraft(JSON.parse(text));
 const link=/^(?:https?:\/\/[^/]+)?\/atlas\/?#open\/(\S+)$/i.exec(text);
 if(link)return cleanDraft(await decodeHash(link[1]));
 const brief=readBrief(raw);
 if(brief)return cleanDraft({format,...brief.meta,figures:brief.figures});
 const figures=blocks(raw);
 if(!figures.length){
  const f=await readSource(raw,tool);
  if(!tools.includes(f.tool))throw Error('Supply a tool name for plain DSL.');
  figures.push(f);
 }
 return cleanDraft({format,brief:figures.length>1,figures});
}
