import {display} from './values.js';
const end={anchor:'end'};
export const rect=(c,x,y,w,h,color,opacity=1)=>c.draw('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'" opacity="'+opacity+'"/>');

// Keep the question and the result together in a narrow note. Measure
// both sides before deciding whether the two labels can share a line.
export function pair(c,y,left,right,a=c.tag,b=c.smallText){
 const {p,span,measure,block}=c;
 const w=measure(right,b)+6;
 if(w+measure(left,a)+16>span)
  return block(p,block(p,y,left,span,a)+3,right,span,b);
 return Math.max(block(p,y,left,span-w-10,a),block(p+span,y,right,w,{...b,...end}));
}

// Both fan and behaviour charts connect supplied periods on a linear
// scale. Flatten the range when a series has no variation.
export function periods(c,rows,y,min,max){
 const {p,span,muted,rule,measure,text,stroke,block,smallText}=c,last=rows.at(-1);
 const axis=Math.max(measure(display(min),smallText),measure(display(max),smallText))+11;
 const labels=axis<span*.34;
 const a=p+(labels?axis:5),b=p+span-5;
 const X=i=>a+i*(b-a)/(rows.length-1);
 const h=Math.max(124,Math.min(254,(b-a)*.53));
 const Y=v=>y+h*(max===min?.5:(max-v)/(max-min));
 for(const v of new Set([min,max])){
  const top=Y(v);
  stroke('M'+a+' '+top+'H'+b,rule,1);
  if(labels)text(a-10,top+4,display(v),{...smallText,...end});
 }
 if(min<0&&max>0){
  stroke('M'+a+' '+Y(0)+'H'+b,muted,1,'3 4');
  if(labels&&Math.min(Y(0)-y,y+h-Y(0))>=21)text(a-10,Y(0)+4,'0',{...smallText,...end});
 }
 const points=k=>rows.map((r,i)=>X(i)+' '+Y(r.values[k]));
 function after(){
  const bottom=y+h+12;
  return Math.max(block(a,bottom,rows[0].name,(b-a)*.48,smallText),block(b,bottom,last.name,(b-a)*.48,{...smallText,...end}))+12;
 }
 return {a,b,X,Y,points,after};
}
