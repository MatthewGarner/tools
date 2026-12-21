import {pair,rect} from './chart.js';
import {display} from './values.js';

const countLabel={size:14,weight:650};
const center={anchor:'middle'},end={anchor:'end'};
// Group the whole part without passing decimal strings through Number.
function edge(value){
 const [whole,frac]=value.replace('-','−').split('.');
 return whole.replace(/\B(?=(\d{3})+$)/g,',')+(frac?'.'+frac:'');
}

// Columns touch at their exact edges. If the labels would collide, turn
// the *whole* histogram so the counts have a right-hand reading column.
export function histogram(c,m,y){
 const {p,span,text,smallText,measure,accent,ink,paper,muted,stroke}=c;
 const {rows,total}=m;
 const edges=[edge(m.start),...rows.map(r=>edge(r.high))];
 const labels=rows.map(r=>display(r.count));
 const peak=Math.max(...rows.map(r=>r.count));
 const widths=edges.map(v=>measure(v,smallText));
 const countWidth=Math.max(...labels.map(v=>measure(v,countLabel)));
 const start=p+widths[0]/2+2,stop=p+span-widths.at(-1)/2-2;
 const step=(stop-start)/rows.length;
 const vertical=step>=Math.max(countWidth,...widths)+6;
 const color=r=>r.count===peak?accent:ink;
 y=pair(c,y,m.unit,display(total)+(total===1?' observation':' observations'),c.tag,c.smallValue)+14;
 if(vertical){
  const h=Math.round(Math.min(248,Math.max(120,span*.40)));
  const bottom=y+h+20;
  for(const [i,r] of rows.entries()){
   const x=start+i*step,height=h*r.count/peak;
   if(r.count)rect(c,x,bottom-height,step,height,color(r),r.count===peak?1:.62);
   if(i)stroke('M'+x+' '+(bottom-height)+'V'+bottom,paper,1);
   text(x+step/2,bottom-height-7,labels[i],{...countLabel,...center,fill:color(r)});
  }
  stroke('M'+start+' '+bottom+'H'+stop,muted,1);
  for(const [i,v] of edges.entries()){
   const x=start+i*step;
   stroke('M'+x+' '+bottom+'v5',muted,1);
   text(x,bottom+22,v,{...smallText,...center});
  }
  y=bottom+41;
 }else{
  const labelWidth=Math.max(...widths);
  const numbered=span-labelWidth-countWidth<94;
  if(numbered){
   // Keep exact values even when decimal labels need most of a line.
   // Here the y axis is explicitly a band index, never an outcome.
   y=c.block(p,y,'Band 1 starts at '+m.start.replace('-','−')+'. Each band spans '+m.width+'.',span,smallText)+14;
  }
  const left=p+(numbered?measure('32',smallText):labelWidth)+13;
  const length=p+span-left-countWidth-14;
  const height=rows.length>16?25:31;
  for(const [i,r] of rows.entries()){
   const top=y+i*height,w=length*r.count/peak;
   c.ruleAt(top,left,p+span);
   if(r.count)rect(c,left,top,w,height,color(r),r.count===peak?1:.62);
   if(i&&r.count)stroke('M'+left+' '+top+'h'+w,paper,1);
   text(p+span,top+height/2+5,labels[i],{...countLabel,...end,fill:color(r)});
   if(numbered)text(left-12,top+height/2+5,i+1,{...smallText,...end});
  }
  if(!numbered)for(const [i,v] of edges.entries()){
   const at=y+i*height;
   text(left-12,at+4,v,{...smallText,...end});
   stroke('M'+left+' '+at+'h-6',muted,1);
  }
  y+=rows.length*height;
  c.ruleAt(y,left,p+span);
  stroke('M'+left+' '+y+'v-'+rows.length*height,muted,1);
  y+=23;
 }
 return c.note(y,'Each band includes its lower edge. The last band includes both edges.');
}
