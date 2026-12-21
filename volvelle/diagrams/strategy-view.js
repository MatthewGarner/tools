import {guard} from '../../assets/schemes.js';
import {mix} from '../../assets/series.js';
import {display} from './values.js';
import {rect,pair} from './chart.js';
import {balance,gapLabel,rubric,outcome} from './strategy.js';

const mid={anchor:'middle'},end={anchor:'end'},bold={weight:650};
const label={size:14,...bold};

// Each bend asks what the preceding choice requires. The unchosen
// alternative stays at that step, even when a phone stacks the pair.
export function cascade(c,m,y){
 const {p,span,accent,ink,muted,block,stroke,dot,smallText,tag}=c;
 const wide=span>=446,bend=wide?Math.min(20,span*.025):0;
 const split=p+span*.65;
 let last;
 for(const [i,r] of m.rows.entries()){
  const x=p+7+i*bend,cy=y+8,left=x+18,w=p+span-left;
  if(last){
   stroke('M'+last.x+' '+(last.y+4)+' V'+(y-9)+' H'+x+' V'+cy,accent,1.5);
  }
  dot(x,cy,i?4:6,i?c.paper:accent,accent);
  last={x,y:cy};
  if(!i){
   y=block(left,block(left,y,r.label,w,tag)+3,r.name,w,{size:wide?22:18,lh:wide?30:24,...bold,balance:true})+25;
   continue;
  }
  const width=wide?split-left-24:w;
  const next=block(left,y,r.label,width,tag)+4;
  let bottom=block(left,next,r.name,width,{size:wide?18:16,fill:ink});
  if(wide){
   const alt=block(split,y,'Set aside',p+span-split,smallText)+4;
   bottom=Math.max(bottom,block(split,alt,r.alternative,p+span-split,{size:15,fill:muted}));
  }else bottom=block(left,bottom+5,'Set aside · '+r.alternative,w,smallText);
  y=bottom+24;
 }
 return c.note(y-6,'Each choice supports the one above it. Read back up to check whether the pieces fit.');
}

// Preserve the column names when a full matrix won't fit a note. Very
// narrow cells become named rows instead of anonymous numeric indices.
function layout(c,names,min,side){
 const {p,span,smallText,len}=c;
 const width=span-side>=min*names.length?side:0;
 const cell=(span-width)/names.length;
 const stacked=cell<min||names.some(s=>len(s,cell-8,smallText)>54);
 return {width,cell,stacked,center:i=>p+width+(i+.5)*cell};
}
function table(c,y,names,rows,min,paint){
 const {p,span,block,smallText,ruleAt}=c;
 const {width,cell,stacked,center}=layout(c,names,min,Math.min(180,span*.34));
 if(!stacked){
  y=Math.max(...names.map((name,i)=>block(center(i),y,name,cell-8,{...smallText,...mid})))+9;
 }
 for(const r of rows){
  ruleAt(y);
  if(stacked){
   y=block(p,y+10,r.name,span,label)+4;
   for(const [i,name] of names.entries()){
    if(span-min<74){
     y=block(p,y+5,name,span,smallText);
     paint(r.values[i],p+span/2,y+16,span,32);
     y+=32;
     continue;
    }
    const h=Math.max(34,c.len(name,span-min-12,smallText)+10);
    block(p,y+6,name,span-min-12,smallText);
    paint(r.values[i],p+span-min/2,y+h/2,min,32);
    y+=h;
   }
   y+=8;
  }else{
   const bottom=block(p,y+10,r.name,width?width-9:span,label);
   if(!width)y=bottom+3;
   const h=width?Math.max(42,bottom-y+9):37;
   r.values.forEach((v,i)=>paint(v,center(i),y+h/2,cell,h));
   y+=h;
  }
 }
 return y+14;
}

export function capability(c,m,y){
 const {p,span,accent,ink,muted,smallText,stroke,text}=c;
 y=pair(c,y,gapLabel(m),'Current / needed',{...label,face:c.number},smallText)+12;
 // Each shade has a second, non-colour encoding. A question mark
 // remains distinct from zero and never enters a gap count.
 const shades=[c.paper,...[.16,.38,.68].map(t=>mix(c.paper,accent,t))];
 const colors=shades.map(s=>guard(ink,[s]));
 function paint({current,required,gap},x,cy,w,h){
  const dx=w/2-2,dy=h/2-3;
  if(gap)rect(c,x-dx,cy-dy,2*dx,2*dy,shades[gap]);
  const color=gap===null?muted:colors[gap];
  text(gap===null?x:x-6,cy+5,(current??'?')+'/'+required,{...mid,...label,face:c.number,fill:color});
  const mark=x+13;
  if(gap===null)stroke('M'+(x-dx)+' '+(cy-dy)+'h'+(2*dx)+'v'+(2*dy)+'h-'+(2*dx)+'Z',muted,1,'3 4');
  else if(gap)c.draw('<path d="M'+mark+' '+(cy-2)+'h8l-4 6Z" fill="'+color+'"/>');
  else stroke('M'+mark+' '+cy+'l3 3 5 -6',color,1.5);
 }
 const min=Math.max(54,c.measure('3/3',label)+31);
 y=table(c,y,m.columns,m.rows,min,paint);
 y=c.block(p,y,rubric,span,smallText)+11;
 return c.note(y,'Stronger shading marks a larger gap. A tick meets the target. A question mark means the level is unknown.');
}

export function allocation(c,m,y){
 const {p,span,block,stroke,tag,ink,muted,accent,smallText,ruleAt}=c;
 const limit=Math.max(1e-6,...m.resources.flatMap(r=>[r.used,r.capacity]));
 const names=m.resources.map(r=>r.name);
 const maxValue=Math.max(...m.rows.flatMap(r=>r.values.map(v=>c.measure(display(v),label))));
 const amount=r=>display(r.used)+' of '+display(r.capacity);
 // Reserve one label column for all resources. Sizing each track by
 // its own digits would put equal quantities at different positions.
 const w=Math.max(...m.resources.map(r=>c.measure(amount(r),c.smallValue)))+5;
 const compact=span-w<125;
 const length=compact?span-4:span-w-23;
 const separate=m.resources.some(r=>{
  const size=Math.max(r.capacity,r.used);
  return size>0&&length*size/limit<18;
 });
 y=(separate?pair(c,y,m.unit,'Each bar uses its own scale',tag,smallText):block(p,y,m.unit,span,tag))+12;
 for(const r of m.resources){
  const over=r.remaining<0;
  y=pair(c,y,r.name,balance(r),bold,over?c.valueTag:c.smallValue)+4;
  if(compact)y=block(p,y,amount(r),span,c.smallValue)+4;
  const scale=separate?Math.max(r.capacity,r.used,1e-6):limit;
  const cut=p+2+length*r.capacity/scale,cy=y+11;
  rect(c,p+2,cy-5,length,10,c.wash);
  if(r.used&&r.capacity)rect(c,p+2,cy-5,length*Math.min(r.used,r.capacity)/scale,10,ink,.64);
  if(over)rect(c,cut,cy-5,length*(-r.remaining)/scale,10,accent);
  stroke('M'+cut+' '+(cy-9)+'v18',ink,2);
  if(!compact)c.text(p+span,cy+4,amount(r),{...c.smallValue,...end,fill:muted});
  y+=35;
 }
 ruleAt(y);
 y=block(p,y+13,'Work by resource',span,tag)+9;
 const min=Math.max(48,maxValue+12);
 y=table(c,y,names,m.rows,min,(v,x,cy)=>{
  const value=display(v);
  c.text(x,cy+5,value,{...mid,size:14});
 });
 return c.note(y,'The tick marks capacity. Add each resource separately. A surplus elsewhere cannot cancel an overrun.');
}

export function matrix(c,m,y){
 const {p,span,accent,ink,block,smallText,tag,text,ruleAt}=c;
 const names=m.criteria.map(v=>v.name);
 const weight=i=>display(m.criteria[i].weight)+'%';
 const score={size:18,...bold};
 const last=Math.max(64,...m.rows.map(r=>c.measure(display(r.score),score)+16));
 const min=Math.max(62,...names.map((_,i)=>c.measure(weight(i),smallText)+12));
 const grid=layout({...c,span:span-last},names,min,Math.min(190,Math.max(108,span*.3)));
 const wide=grid.width&&!grid.stacked;
 y=block(p,y,outcome(m),span,{...label,fill:accent})+5;
 y=block(p,y,'Higher is better · '+m.min+' to '+m.max,span,smallText)+15;
 if(wide){
  const line=Math.max(...names.map((name,i)=>block(grid.center(i),y,name,grid.cell-6,{...smallText,...mid})))+2;
  text(p,line+12,'Option',smallText);
  names.forEach((_,i)=>text(grid.center(i),line+12,weight(i),{...tag,...mid}));
  text(p+span,line+12,'Score',{...smallText,...end});
  y=line+23;
 }
 const amount=(r,i)=>r.values[i]+' × '+weight(i);
 const tail=Math.max(...m.rows.flatMap(r=>r.values.map((_,i)=>c.measure(amount(r,i),smallText))))+12;
 const blocked=m.rows.filter(r=>r.veto);
 for(const r of [...m.rows.filter(r=>!r.veto),...blocked]){
  if(r===blocked[0]){
   ruleAt(y);
   y=block(p,y+11,'Excluded by a veto',span,label)+10;
  }
  ruleAt(y);
  const fill=r.veto?c.muted:m.leaders.includes(r.name)?accent:ink;
  function marker(i,x,cy,w){
   const pos=(r.values[i]-m.min)/(m.max-m.min);
   c.stroke('M'+x+' '+cy+'h'+w,c.rule,2);
   c.dot(x+w*pos,cy,2.7,fill);
  }
  const value=display(r.score);
  if(wide){
   const bottom=block(p,y+11,r.name,grid.width-9,{...label,fill});
   const h=Math.max(54,bottom-y+10);
   r.values.forEach((v,i)=>{
    const at=grid.center(i),w=Math.min(68,grid.cell-17);
    text(at,y+h/2,v,{...mid,fill});
    marker(i,at-w/2,y+h/2+11,w);
   });
   text(p+span,y+h/2+6,value,{...score,...end,fill});
   y+=h;
  }else{
   y=pair(c,y+10,r.name,value,{...label,fill},{...score,fill})+5;
   for(const [i,name] of names.entries()){
    const w=Math.min(78,span*.21);
    const size=span-w-tail-14;
    if(size<70){
     y=pair(c,y,name,amount(r,i),smallText,smallText);
     marker(i,p+4,y+5,span-8);
     y+=16;
    }else{
     const top=y;
     y=block(p,y,name,size,smallText);
     marker(i,p+size+14,(y+top)/2-1,w);
     text(p+span,(y+top)/2+3,amount(r,i),{...smallText,...end});
     y+=4;
    }
   }
   y+=8;
  }
  if(r.veto)y=block(p,y,'Veto · '+r.veto,span,smallText)+13;
 }
 return c.note(y+4,'Dots show ratings. The score adds each rating multiplied by its weight. A veto excludes an option without changing its score.');
}
