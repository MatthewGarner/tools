// Both the synchronous studio registry and v1's on-demand loader use these
// operations. Dependencies specific to one language live in its adapter.
import {format,metadata,today,views} from './notation.js';
import {setConfigLine} from '../assets/config-line.js';
import {typeKeys,typography,setTypeface} from './typography.js';
import {brandKeys,brandSettings,validateBrand} from './brand.js';

// In browsers pass measure(text, font) from a loaded canvas. Headless exports
// use a conservative estimate so labels wrap even without system fonts.
export const estimate=(text,font='')=>{
 const size=Number(/([\d.]+)px/.exec(font)?.[1])||13;
 // A headless host cannot consult installed typefaces. The compact Latin
 // estimate for our bundled faces would undercount spaces in a code face
 // and the wider lower-case letters of a custom display face.
 if(/px (?:'(?!DM Sans'|Instrument Serif')|(?:ui-)?(?:sans-serif|serif|monospace|rounded)$|system-ui$)/.test(font)){
  const mono=/px (?:'Courier|'.*Mono|(?:ui-)?monospace$)/i.test(font);
  let width=0;
  for(const ch of String(text))width+=/[^\x00-\xff]/.test(ch)?1.08:mono?.64:/[ iIl.,:;]/.test(ch)?.41:/[MW@mw]/.test(ch)?1:/[A-Z]/.test(ch)?.84:.7;
  return width*size;
 }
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
function diagnostics({m,p,warnings}){
 const native=p?.warnings||m.warnings||[];
 return warnings.map((message,i)=>{
  const w=native[i],line=Number(w?.line||/^line (\d+)/i.exec(message)?.[1]);
  return {severity:'warning',code:w?.code||'source',...(line>0?{line}:{}),message};
 });
}

export function engine(tool,adapter){
 const {settings,itemFields,decisionFields}=adapter;
 function describe(){
  return {format,tool,views:{...views[tool],...(tool==='paths'?{ripple:'Ripple'}:{})},settings:[...settings,...typeKeys],
   ...(adapter.forecastFields?{forecastFields:[...adapter.forecastFields]}:{}),
   ...(decisionFields?{decisionFields:[...decisionFields]}:{}),...(itemFields?{itemFields:[...itemFields]}:{})};
 }
 function validate(f){
  if(f?.tool!==tool||typeof f.source!=='string')throw Error('Supply a '+tool+' figure and its source.');
 }
 function inspect(f,day=today(),comparing=false){
  validate(f);
  const result=adapter.inspect(f,day,comparing);
  const type=typography(f.source);
  return {...result,type,warnings:type.warnings.length?[...result.warnings,...type.warnings]:result.warnings};
 }
 function setting(source,key,value){
  if(typeKeys.includes(key))return setTypeface(source,key,value);
  if(!settings.includes(key))throw Error('Unknown '+tool+' setting “'+key+'”.');
  if(/[\r\n]/.test(value))throw Error('Use a single setting on one line.');
  const headers=new RegExp('^('+settings.join('|')+')\\s*:','i');
  if(adapter.setting)return adapter.setting(source,key,value,headers);
  return setConfigLine(source,key,value,headers);
 }
 function setView(f,id){
  validate(f);
  if(tool==='paths'&&id==='ripple')return {...f,view:id};
  if(!Object.hasOwn(views[tool],id))throw Error('Unknown '+tool+' view “'+id+'”.');
  if(adapter.setView)return adapter.setView(f,id);
  const {view,...rest}=f;
  return {...rest,source:setting(f.source,'style',id)};
 }
 function readBrand(f){
  return brandSettings(inspect(f),f.source);
 }
 function withBrand(f,profile){
  validate(f);
  const next=validateBrand(profile),previous=readBrand(f);
  let source=f.source;
  for(const key of brandKeys){
   if(next[key]!==previous[key])source=setting(source,key,next[key]||'');
  }
  if(f.source.includes('\r\n'))source=source.replace(/\r?\n/g,'\r\n');
  return {...f,source};
 }
 function renderFigure(f,ctx,result=inspect(f,ctx.today)){
  const {warnings,view}=result;
  const c={...ctx,diff:result.diff,edit:false,interactive:!!ctx.live,intent:'native',slide:false};
  const svg=adapter.render(f,{...c,type:result.type},result);
  if(!svg||/="(?:NaN|Infinity)"/.test(svg))throw Error('Check the source before rendering this figure.');
  return {svg,warnings,view};
 }
 function snapshot(f,day,baseline){
  validate(f);
  metadata(f);
  let result=inspect(f,day,!!baseline);
  if(f.view&&f.view!=='ripple'&&f.view!==result.view)result=inspect(setView(f,f.view),day,!!baseline);
  return compare(f,result,baseline,day);
 }
 function compare(f,result,baseline,day){
  if(!baseline)return result;
  if(!adapter.diff||typeof baseline.source!=='string')throw Error('Supply a supported comparison source.');
  const previous=inspect({tool,source:baseline.source},day);
  const safety=adapter.safety?.(previous.m,result.m);
  const warning=safety&&!safety.safe?safety.warning:adapter.comparisonWarning?.(result);
  if(warning)return {...result,warnings:[...result.warnings,warning]};
  return {...result,diff:adapter.diff(previous,result,baseline.label||'Baseline')};
 }
 function check(f,{today:day=today(),baseline}={}){
  const result=snapshot(f,day,baseline);
  return {tool:f.tool,view:f.view||result.view,warnings:result.warnings,diagnostics:diagnostics(result)};
 }
 function render(f,{width=960,dark=false,today:day=today(),measure=estimate,colors:theme=colors(dark),prefix=f.id,baseline,article=false}={}){
  if(!Number.isFinite(width)||width<=0||width>32768)throw Error('Choose a positive figure width up to 32768.');
  const ctx={width,dark,today:day,measure,colors:theme,theme:dark?'dark':'light',article:article&&!baseline};
  const result=snapshot(f,day,baseline);
  let svg=f.tool==='paths'&&f.view==='ripple'?
   adapter.ripple(result,day,{...ctx,type:result.type}):renderFigure(f,ctx,result).svg;
  // Some boards use a fixed canvas even in a fluid host. Reuse the same
  // projection for their narrow drawing, including any forecast or simulation.
  // Decide from the actual SVG so each adapter still owns its geometry.
  if(ctx.article&&width>=520&&Number(svg.match(/\bviewBox="0 0 ([\d.]+)/)?.[1])>width+1){
   svg=renderFigure(f,{...ctx,width:519},result).svg.replace('<svg ','<svg data-volvelle-layout="compact" ');
  }
  return {svg:scopeSvg(svg,prefix),warnings:result.warnings,view:f.view||result.view,diagnostics:diagnostics(result)};
 }
 function reviseItem(f,index,field,value){
  const {m}=inspect(f);
  return adapter.revise(f,m,index,field,value);
 }
 // Names refer to a native decision ID or one-based DSL line, never the
 // order in which items happen to appear after layout.
 function change(f,key,value){
  validate(f);
  if(typeof value!=='string'||/[\r\n]/.test(value))throw Error('Supply a single line of text.');
  if(key==='view')return setView(f,value);
  if(adapter.forecastFields?.includes(key)){
   const next=adapter.editForecast(f,key,value);
   metadata(next);
   return next;
  }
  const d=/^decision\.([a-z0-9-]+)\.([\w-]+)$/i.exec(key);
  if(d&&decisionFields?.includes(d[2]))return {...f,source:adapter.editDecision(f,d[1].toLowerCase(),d[2],value)};
  const item=/^line\.(\d+)\.(\w+)$/.exec(key);
  if(item&&itemFields?.includes(item[2])){
   const {m}=inspect(f),nodes=adapter.nodes?adapter.nodes(m):m.items;
   const i=nodes.findIndex(n=>n.srcLine===Number(item[1])-1);
   if(i===-1)throw Error('No item on the specified source line.');
   return {...f,source:adapter.revise(f,m,i,item[2],value)};
  }
  const next={...f,source:setting(f.source,key,value)};
  if(key==='style'&&f.view!=='ripple'){delete next.view;delete next.level;delete next.target;}
  return next;
 }
 return {describe,check,render,change,readBrand,withBrand,inspect,setting,setView,renderFigure,reviseItem,compare};
}
