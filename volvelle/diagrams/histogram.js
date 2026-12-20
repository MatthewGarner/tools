import {check,parts} from './values.js';

// Store decimal edges as ordinary JSON strings. Adjacent bands can be
// narrower than a floating point step at the starting magnitude.
function scaled({raw,n}){
 check(/^[+-]?(?:\d+(?:\.\d{1,9})?|\.\d{1,9})$/.test(raw),
  'Use a plain decimal with up to nine places. Put the unit on its own line.',n);
 const [whole,fraction='']=raw.split('.');
 return BigInt(whole+fraction.padEnd(9,'0'));
}
function decimal(value){
 const digits=String(value<0n?-value:value).padStart(10,'0');
 const fraction=digits.slice(-9).replace(/0+$/,'');
 return (value<0n?'-':'')+digits.slice(0,-9)+(fraction?'.'+fraction:'');
}
export function histogram(lines,axes,{unit}){
 check(unit,'Add unit: with the quantity measured along the bands.');
 const fields={};
 for(const {n,text} of lines){
  const match=/^(start|width|counts):\s*(.*)$/.exec(text);
  check(match,'Use start:, width: and counts: for equal-width bands.',n);
  const [,key,raw]=match;
  check(!fields[key],'Keep just one '+key+': line.',n);
  fields[key]={n,raw};
 }
 for(const key of ['start','width','counts'])check(fields[key],'Add the '+key+': line.');
 const start=scaled(fields.start),width=scaled(fields.width);
 check(width>0n,'Band width must be positive.',fields.width.n);
 const {raw,n}=fields.counts,counts=parts(raw);
 check(counts.length<=32,'Use 1 to 32 counts separated by |.',n);
 const limit=10n**24n;
 check(start>=-limit&&start<=limit,'Keep the start within ±10¹⁵.',fields.start.n);
 check(start+BigInt(counts.length)*width<=limit,'Keep the last band edge within ±10¹⁵.',fields.width.n);
 let total=0,edge=start;
 const rows=counts.map((s,i)=>{
  check(/^\d+$/.test(s),'Give a non-negative whole count per band. Use 0 for an empty band.',n);
  const count=Number(s);
  total+=count;
  check(total<=1e9,'Keep the total at or below 1,000,000,000 observations.',n);
  const low=decimal(edge);
  edge+=width;
  return {n,low,high:decimal(edge),includeHigh:i===counts.length-1,count};
 });
 check(total>0,'Include at least one observation.',n);
 return {start:decimal(start),width:decimal(width),rows,total};
}

export function histogramCaption({total,rows}){
 return [total+(total===1?' observation':' observations'),
  ...rows.map(r=>'From '+r.low+' inclusive to '+r.high+(r.includeHigh?' inclusive':' exclusive')+
   ', '+r.count+(r.count===1?' observation':' observations'))];
}
