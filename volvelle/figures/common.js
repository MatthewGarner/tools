import {setConfigLine} from '../../assets/config-line.js';
export const appearance=['title','palette','accent','paper','ink'];
export const intent=(ctx,limit=520)=>ctx.compact||ctx.width<limit?'live-narrow':'live-wide';
// Readers can distinguish an intentional native view from a fallback when
// the article layout cannot faithfully represent the full model.
export const fallback=(svg,reason)=>svg.replace('<svg ','<svg data-volvelle-fallback="'+reason+'" ');
export const warnings=items=>(items||[]).map(w=>w.message||String(w));

// A child called “Title: 50” is a payoff, and a bet called “Unit” is a bet.
// Edit only the leading settings so an ignored key or a child cannot shadow one.
export function headerSettings(keys,flushLeft=false){
 const header=new RegExp('^('+keys.join('|')+')\\s*:','i');
 return (source,key,value)=>{
  const lines=source.split('\n');
  const start=lines.findIndex(line=>line.trim()&&!line.trim().startsWith('//')&&!header.test(flushLeft?line:line.trim()));
  if(start<0)return setConfigLine(source,key,value,header);
  const lead=setConfigLine(lines.slice(0,start).join('\n'),key,value,header);
  return (lead?lead+'\n':'')+lines.slice(start).join('\n');
 };
}

// Author notes in reading order, without repeats. A line number is one-based,
// like a source warning.
export function noteList(entries){
 const seen=new Set(),out=[];
 for(const {code,message,line} of entries){
  if(!message||seen.has(message))continue;
  seen.add(message);
  out.push({code,message,...(line>0?{line}:{})});
 }
 return out;
}
