import {display} from './values.js';
import {rect,pair,periods} from './chart.js';
import {steps,judgements} from './systems.js';

const bold={weight:650},center={anchor:'middle'},end={anchor:'end'};
const entry={size:14,weight:500};
const signed=v=>(v>0?'+':'')+display(v);

export function stock(c,m,y){
 const {p,span,accent,ink,block,smallText,tag,stroke}=c;
 const right=p+span,mid=p+span/2;
 y=pair(c,y,m.name,m.unit,bold,smallText)+14;
 const large={...center,size:c.small?30:38,weight:600,fill:accent};
 // The balance belongs inside the stock. Arrows mark direction only.
 // A narrow note gets the same topology, with totals below the arrows.
 const number=display(m.closing),width=Math.max(span*.38,c.measure(number,large)+30,108);
 const compact=width+2*Math.max(c.measure('Outflow',smallText)+20,...[m.inflow,m.outflow].map(v=>c.measure(display(v),bold)+18))>span;
 const w=compact?span-Math.min(110,span*.3):width;
 const left=mid-w/2;
 const style=compact&&c.measure(number,large)>w-16?{...large,size:19}:large;
 const h=c.len(number,w-16,style)+55;
 const cy=y+h/2;
 rect(c,left,y,w,h,c.wash);
 stroke('M'+left+' '+y+'v'+h+'h'+w+'v-'+h,accent,2);
 block(mid,y+12,'Closing',w-8,{...smallText,...center});
 block(mid,y+34,number,w-16,style);
 function flowArrow(a,b,name,value){
  const x=(a+b)/2;
  stroke('M'+a+' '+cy+'H'+b+'m-7 -5l7 5 -7 5',ink,2);
  if(!compact){
   c.text(x,cy-14,name,{...smallText,...center});
   c.text(x,cy+27,display(value),{...center,...bold});
  }else if(c.measure(display(value),bold)+5<=b-a){
   c.text(x,cy-14,display(value),{...center,...bold});
  }
 }
 flowArrow(p+1,left-8,'Inflow',m.inflow);
 flowArrow(left+w+8,right-1,'Outflow',m.outflow);
 y=pair(c,y+h+14,'Opening '+display(m.opening),'Net change '+signed(m.net),c.smallValue,c.valueTag)+13;
 function flows(kind,x,width){
  const rows=m.rows.filter(r=>r.kind===kind),input=kind==='in';
  const local={...c,p:x,span:width};
  c.ruleAt(y,x,x+width);
  let at=pair(local,y+10,input?'Inflow':'Outflow',display(input?m.inflow:m.outflow),tag,tag)+6;
  for(const row of rows)at=pair(local,at+3,row.name,display(row.value),entry,entry)+3;
  return at+10;
 }
 const col=span/2-12;
 if(col>=134&&m.rows.every(r=>c.measure(display(r.value),entry)<col*.5&&c.len(r.name,col-26,entry)<54))
  y=Math.max(flows('in',p,col),flows('out',right-col,col));
 else{
  y=flows('in',p,span);
  y=flows('out',p,span);
 }
 return c.note(y,'Closing balance = opening balance + inflow − outflow. All flows are totals for the same period.');
}

export function behaviour(c,m,y){
 const {p,span,accent,ink,muted,paper,block,measure,stroke,smallText}=c;
 const {rows,series}=m;
 const values=rows.flatMap(r=>r.values);
 const colors=[accent,ink,muted],dash=['','8 5','2 4'];
 y=block(p,y,m.unit,span,c.tag)+14;
 function marker(i,x,y){
  if(!i)c.dot(x,y,3.5,colors[i]);
  if(i===1)rect(c,x-3.5,y-3.5,7,7,colors[i]);
  if(i===2)stroke('M'+x+' '+(y-4)+'l4 7h-8Z',colors[i],1.7);
 }
 const {X,Y,points,after}=periods(c,rows,y,Math.min(...values),Math.max(...values));
 for(let i=0;i<series.length;i++){
  const d='M'+points(i).join('L');
  if(i)stroke(d,paper,4,dash[i]);
  stroke(d,colors[i],2.4,dash[i]);
  for(const [j,r] of rows.entries())marker(i,X(j),Y(r.values[i]));
 }
 y=after()+3;
 const widest=Math.max(...values.map(n=>measure(display(n),entry)))+12;
 const label=Math.max(75,Math.min(span*.4,Math.max(...rows.map(r=>measure(r.name,entry)))+20));
 const width=(span-label)/series.length;
 const col=i=>p+label+(i+1)*width;
 const compact=width<widest||series.some(name=>measure(name,{...entry,...bold})+42>width);
 function key(x,y,i){
  stroke('M'+x+' '+y+'h24',colors[i],2,dash[i]);
  marker(i,x+12,y);
 }
 const nameStyle=i=>({...entry,weight:650,fill:colors[i]});
 if(!compact){
  c.text(p,y+12,'Period',smallText);
  series.forEach((name,i)=>{
   key(col(i)-measure(name,nameStyle(i))-31,y+7,i);
   c.text(col(i),y+12,name,{...nameStyle(i),...end});
  });
  y+=23;
 }
 for(const r of rows){
  c.ruleAt(y);
  if(compact){
   y=block(p,y+10,r.name,span,bold)+6;
   series.forEach((name,i)=>{
    key(p,y+8,i);
    y=pair({...c,p:p+33,span:span-33},y,name,display(r.values[i]),nameStyle(i),entry)+4;
   });
   y+=5;
  }else{
   r.values.forEach((v,i)=>c.text(col(i),y+21,display(v),{...entry,...end,fill:colors[i]}));
   y=block(p,y+8,r.name,label-10,entry)+8;
  }
 }
 return c.note(y,'Each point is an observation. Lines join equally spaced periods in the order supplied.');
}

export function intervention(c,m,y){
 const {p,span,accent,ink,muted,paper,tag,smallText,stroke,block}=c;
 const main=m.rows.filter(r=>!['risk','watch'].includes(r.kind));
 const extras=m.rows.filter(r=>['risk','watch'].includes(r.kind));
 const split=span>=500&&extras.length;
 const width=split?span*.55:span;
 const x=p+9;
 let bottom=y,previous;
 for(const [i,r] of main.entries()){
  const cy=bottom+7;
  if(i){
   stroke('M'+x+' '+previous+'V'+(cy-12),accent,1.7);
   c.arrow(x,cy-12,1);
  }
  c.dot(x,cy,7,r.kind==='mechanism'?paper:accent,accent);
  bottom=block(x+20,bottom,steps[r.kind],width-29,tag)+3;
  bottom=block(x+20,bottom,r.name,width-29,{size:c.small?16:18,weight:r.kind==='mechanism'?450:600})+21;
  previous=cy+7;
 }
 const a=split?p+width+25:p,b=p+span-a;
 let side=split?y:bottom;
 for(const kind of ['risk','watch']){
  const items=extras.filter(r=>r.kind===kind);
  if(!items.length)continue;
  stroke('M'+a+' '+side+'h'+b,kind==='risk'?ink:muted,1.4,kind==='watch'?'4 4':'');
  side=block(a,side+10,steps[kind],b,{...smallText,fill:ink,...bold})+5;
  for(const r of items)side=block(a,side,r.name,b,{size:15,lh:21})+9;
  side+=10;
 }
 return c.note(Math.max(bottom,side),'The arrows describe a proposed mechanism. Check each link against what actually happens.');
}

export function hypotheses(c,m,y){
 const {p,span,accent,ink,paper,muted,smallText,tag,ruleAt,block,text}=c;
 const {columns,rows}=m,letter=i=>String.fromCharCode(65+i);
 const matrix=span<108+columns.length*34;
 const width=matrix?span:Math.min(span*.64,Math.max(columns.length*36,span*.51));
 const label=span-width;
 const col=width/columns.length;
 const x=i=>p+label+(i+.5)*col;
 function mark(x,cy,v){
  if(v==='-')c.dot(x,cy,11,accent);
  if(v==='+')c.dot(x,cy,11,paper,ink);
  text(x,cy+5,v==='-'?'−':v,{...center,size:15,weight:650,fill:v==='-'?paper:v==='+'?ink:muted});
 }
 const key=matrix||columns.some(name=>name.split(/\s+/).some(word=>c.measure(word,tag)+11>col)||c.len(name,col-8,tag)>54);
 if(key){
  for(const [i,name] of columns.entries()){
   text(p,y+13,letter(i),tag);
   y=block(p+23,y,name,span-23,entry)+5;
  }
  y+=8;
 }
 ruleAt(y);
 if(!matrix){
  const headers=key?columns.map((_,i)=>letter(i)):columns;
  const h=Math.max(...headers.map(name=>c.len(name,col-8,tag)));
  text(p,y+11+h/2,'Finding',smallText);
  headers.forEach((name,i)=>block(x(i),y+7,name,col-8,{...tag,...center}));
  y+=h+14;
 }
 for(const r of rows){
  ruleAt(y);
  const bottom=block(p,y+12,r.name,matrix?span:label-10,entry);
  const cy=matrix?bottom+37:(y+bottom+12)/2;
  r.values.forEach((v,i)=>{
   if(matrix)text(x(i),bottom+17,letter(i),{...tag,...center});
   mark(x(i),cy,v);
  });
  y=matrix?cy+21:bottom+12;
 }
 ruleAt(y);
 const symbols=['+','-','0','?'];
 const advance=Math.max(...symbols.map(s=>c.measure(judgements[s],smallText)))+42;
 const count=advance*4<=span?4:advance*2<=span?2:1;
 const step=Math.min(span/count,advance+20);
 for(let i=0;i<4;i+=count){
  for(let j=0;j<count;j++){
   const at=p+j*step,v=symbols[i+j];
   mark(at+12,y+20,v);
   text(at+31,y+25,judgements[v],smallText);
  }
  y+=36;
 }
 y+=6;
 return c.note(y,'A challenge flags a possible contradiction. These judgements have no weights. Read across each finding before drawing conclusions.');
}

export function critical(c,m,y){
 const {p,span,accent,ink,muted,tag,smallText,block,stroke}=c;
 const {rows,duration}=m;
 y=pair(c,y,'Earliest finish',display(duration)+' '+m.unit,smallText,{...c.valueTag,size:18})+10;
 const split=span>=510;
 const label=split?Math.max(245,span*.46):span;
 const left=split?p+label+16:p+6,right=p+span-6;
 const X=v=>left+(duration?v/duration:0)*(right-left);
 const opts={...c,span:label};
 for(const r of rows){
  const color=r.critical?accent:ink;
  c.ruleAt(y);
  const top=y;
  const times=display(r.start)+(r.duration?' → '+display(r.finish):'');
  y=pair(opts,y+10,r.name,times,{size:15,weight:650,fill:color},{...entry,face:c.number});
  const slack=r.critical?'Critical':'Slack '+display(r.slack);
  y=pair(opts,y+2,r.inputs.length?'After '+r.inputs.join(', '):'Can start now',slack,smallText,r.critical?tag:c.smallValue);
  const cy=split?(top+y+10)/2:y+13;
  const a=X(r.start),b=X(r.finish);
  c.ruleAt(cy,left,right);
  if(r.slack>0){
   const x=X(r.finish+r.slack);
   stroke('M'+b+' '+cy+'H'+x,muted,1.6,'3 3');
   stroke('M'+x+' '+(cy-4)+'v8',muted);
  }
  if(r.duration)rect(c,a,cy-5,Math.max(b-a,.8),10,color);
  else c.draw('<path d="M'+a+' '+(cy-6)+'l6 6 -6 6 -6 -6Z" fill="'+color+'"/>');
  y=split?y+10:cy+17;
 }
 return c.note(y,'Bars run from earliest start to finish. Diamonds mark milestones. Dashes show slack. A critical task has none. All prerequisites must finish first. Parallel work assumes enough resources.');
}
