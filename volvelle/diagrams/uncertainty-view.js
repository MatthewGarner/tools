import {display,rate} from './uncertainty.js';

const end={anchor:'end'},center={anchor:'middle'};
const strong={size:15,weight:650};
const smallNum={size:14,weight:550};
const rect=(c,x,y,w,h,color,opacity=1)=>c.draw('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'" opacity="'+opacity+'"/>');

// Keep the question and the result together in a narrow note. Measure
// both sides before deciding whether the two labels can share a line.
function pair(c,y,left,right,a=c.tag,b=c.smallText){
 const {p,span,measure,block}=c;
 const w=measure(right,b)+6;
 if(w+measure(left,a)+16>span)
  return block(p,block(p,y,left,span,a)+3,right,span,b);
 return Math.max(block(p,y,left,span-w-10,a),block(p+span,y,right,w,{...b,...end}));
}

export function distribution(c,m,y){
 const {p,span,ruleAt,measure,text,accent,ink,muted,smallText}=c;
 y=pair(c,y,'Mean '+display(m.mean),'Median '+display(m.median),{size:c.small?18:21,weight:650,fill:accent},strong)+3;
 const below=m.rows.filter(r=>r.value<0).at(-1);
 y=pair(c,y,m.unit,below?below.cumulative+'% below zero':'',smallText,c.tag)+12;
 ruleAt(y);
 const longest=Math.ceil(Math.max(measure('Outcome',smallText),...m.rows.map(r=>measure(display(r.value),strong))))+8;
 const freq=Math.ceil(Math.max(measure('Chance',smallText),...m.rows.map(r=>measure(r.percent+'%',strong))))+6;
 const cum=Math.ceil(Math.max(measure('At or below',smallText),...m.rows.map(r=>measure(r.cumulative+'%',smallNum))))+18;
 const withCum=span-longest-freq-cum>=165;
 const stop=p+span-(withCum?cum:0);
 const width=stop-p-longest-freq-20;
 const stack=width<66;
 const maximum=Math.max(...m.rows.map(r=>r.percent));
 y+=21;
 text(p,y,'Outcome',smallText);
 text(stop,y,'Chance',{...smallText,...end});
 if(withCum)text(p+span,y,'At or below',{...smallText,...end});
 y+=12;
 for(const r of m.rows){
  const on=r.value===m.median;
  const color=on?accent:ink;
  let mid=y+18;
  const label=display(r.value),chance=r.percent+'%';
  if(stack){
   y=pair(c,y+3,label,chance,{...strong,fill:color},strong);
   mid=y+10;
  }else{
   text(p,mid+5,label,{...strong,fill:color});
   text(stop,mid+5,chance,{...strong,...end,fill:color});
   if(withCum)text(p+span,mid+5,r.cumulative+'%',{...smallNum,...end,fill:muted});
  }
  const x=stack?p:p+longest+6,w=stack?span:width;
  ruleAt(mid,x,x+w);
  if(r.percent>0)rect(c,x,mid-5,Math.max(.6,r.percent/maximum*w),10,color);
  y=mid+18;
 }
 return c.note(y+5,'Bar length shows the chance of each outcome. The median is the first outcome where cumulative probability reaches 50%. The mean weights outcomes by their chances.');
}

// All periods use the same scale. Linear joins preserve ordered quantiles
// between knots. A smoothed curve could suggest crossings in narrow bands.
export function fan(c,m,y){
 const {p,span,accent,muted,ink,paper,rule,measure,text,stroke,block,smallText}=c;
 const {rows,levels}=m,mid=levels.indexOf(50),last=rows.at(-1);
 const min=Math.min(...rows.map(r=>r.values[0])),max=Math.max(...rows.map(r=>r.values.at(-1)));
 y=pair(c,y,m.unit,'Final median '+display(last.values[mid]))+16;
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
 for(let j=0;j<mid;j++){
  const low=points(j),high=points(levels.length-1-j);
  c.draw('<path d="M'+low.concat(high.slice().reverse()).join('L')+'Z" fill="'+accent+'" opacity="'+(j ? .21 : .13)+'"/>');
  if(!j)for(const path of [low,high])stroke('M'+path.join('L'),accent,1,'3 4');
 }
 stroke('M'+points(mid).join('L'),ink,2.5);
 for(const [i,r] of rows.entries())if(!i||r===last||(b-a)/(rows.length-1)>15)
  c.dot(X(i),Y(r.values[mid]),r===last?4.5:3,r===last?ink:paper,ink);
 y+=h+12;
 y=Math.max(block(a,y,rows[0].name,(b-a)*.48,smallText),block(b,y,last.name,(b-a)*.48,{...smallText,...end}))+12;
 const widest=Math.ceil(Math.max(...rows.flatMap(r=>r.values.map(v=>measure(display(v),smallNum))),measure('P90',smallText)))+13;
 const left=Math.max(span*.25,Math.min(span*.46,span-levels.length*widest));
 if(span-left>=levels.length*widest){
  const advance=(span-left)/levels.length;
  const x=i=>p+left+(i+1)*advance;
  c.ruleAt(y);y+=8;
  text(p,y+13,'Period',smallText);
  levels.forEach((k,i)=>text(x(i),y+13,'P'+k,{...smallText,...end}));
  y+=23;
  for(const row of rows){
   c.ruleAt(y);y+=8;
   row.values.forEach((v,i)=>text(x(i),y+13,display(v),{...smallNum,...end,weight:i===mid?700:500,fill:i===mid?ink:muted}));
   y=block(p,y,row.name,left-8,smallNum)+8;
  }
 }else{
  for(const row of rows){
   c.ruleAt(y);
   y=pair(c,y+9,row.name,'P50  '+display(row.values[mid]),strong,c.tag)+3;
   for(let j=0;j<mid;j++)y=block(p,y,'P'+levels[j]+'–P'+levels.at(-1-j)+'   '+display(row.values[j])+' to '+display(row.values.at(-1-j)),span,smallText);
   y+=8;
  }
 }
 return c.note(y,'Solid line · P50 (median). The outer band runs from P10 to P90.'+(mid===2?' The darker band covers P25 to P75.':'')+' Periods are equally spaced. These ranges describe each period separately.');
}

// Keep every regret visible, including exact zeroes and tied winners.
// When a wide matrix would squeeze names, turn each row into a ledger.
export function regret(c,m,y){
 const {p,span,accent,ink,block,ruleAt,measure,smallText}=c;
 y=block(p,y,'Lowest worst regret · '+display(m.minimax)+' '+m.unit,span,c.tag)+4;
 y=block(p,y,m.winners.join(' · '),span,{size:c.small?20:25,weight:600,balance:true})+15;
 const peak=Math.max(...m.rows.map(r=>r.worst));
 const columns=[...m.states,'Worst'];
 // Measure headings per column. Even a short word like Festival can
 // lose its final letter to a second line under an equal split.
 const minWidths=columns.map((name,i)=>Math.ceil(Math.max(
  42,...name.split(/\s+/).map(s=>measure(s,smallText)+12),
  ...m.rows.map(r=>measure(display(r.regrets[i]??r.worst),strong)+12))));
 const sum=minWidths.reduce((s,w)=>s+w,0);
 const label=Math.max(66,Math.min(span*.3,span-sum));
 const widths=minWidths.map(w=>w+(span-label-sum)/columns.length);
 const compact=span-label<sum||m.states.some((s,i)=>c.lines(s,widths[i]-8,smallText).length>3);
 if(!compact){
  const x=i=>p+label+widths.slice(0,i).reduce((s,w)=>s+w,0);
  ruleAt(y);y+=10;
  const h=Math.max(...columns.map((s,i)=>c.len(s,widths[i]-8,smallText)));
  columns.forEach((s,i)=>block(x(i)+widths[i]/2,y,s,widths[i]-8,{...smallText,...center}));
  block(p,y,'Option',label-6,smallText);y+=h+7;
  for(const r of m.rows){
   ruleAt(y);
   const title={...smallNum,fill:r.winner?accent:ink,weight:r.winner?700:500};
   const height=c.len(r.name,label-6,title)+20;
   block(p,y+10,r.name,label-6,title);
   r.regrets.forEach((v,i)=>{
    const width=widths[i];
    if(v)rect(c,x(i)+2,y+3,width-4,height-6,ink,.04+.12*v/peak);
    c.text(x(i)+width/2,y+height/2+5,display(v),{...smallNum,...center});
   });
   const right=x(m.states.length),width=widths.at(-1);
   if(r.winner)rect(c,right+2,y+3,width-4,height-6,accent);
   c.text(right+width/2,y+height/2+5,display(r.worst),{...smallNum,...center,weight:700,fill:r.winner?c.paper:ink});
   y+=height;
  }
 }else{
  for(const r of m.rows){
   ruleAt(y);
   y=pair(c,y+10,r.name,'Worst '+display(r.worst),{...strong,fill:r.winner?accent:ink},r.winner?c.tag:strong)+7;
   r.regrets.forEach((v,i)=>{
    const start=y;
    y=pair(c,y+4,m.states[i],display(v),smallText,smallNum)+4;
    if(v)rect(c,p,start,span*v/peak,y-start,ink,.09);
   });
   y+=10;
  }
 }
 return c.note(y,'Each cell shows '+m.unit+' lost against the '+(m.min?'lowest':'highest')+' result in that state. Zero matches the best. The highlighted choice minimises the largest gap, without assigning probabilities.');
}

export function calibration(c,m,y){
 const {p,span,accent,paper,rule,muted,text,smallText,ruleAt,stroke}=c;
 y=pair(c,y,display(m.total)+' resolved',rate(m.observed)+' yes')+9;
 const side=Math.min(280,span-59);
 const across=span-side>=340;
 const offset=across?p:p+(span-side-59)/2;
 const a=offset+40,top=y+34;
 const X=p=>a+side*p/100,Y=p=>top+side*(1-p/100);
 text(offset,y+11,'Observed',smallText);
 for(const v of [0,25,50,75,100]){
  stroke('M'+a+' '+Y(v)+'h'+side,rule,1);
  stroke('M'+X(v)+' '+top+'v'+side,rule,1);
  if(v%50===0){
   text(a-8,Y(v)+4,v+'%',{...smallText,...end});
   text(X(v),top+side+21,v+'%',{...smallText,...center});
  }
 }
 stroke('M'+a+' '+Y(0)+'L'+X(100)+' '+Y(100),muted,1.5,'4 4');
 text(X(50),top+side+45,'Predicted',{...smallText,...center});
 for(const r of m.rows)stroke('M'+X(r.percent)+' '+Y(r.percent)+'V'+Y(r.observed),accent,1.4);
 for(const r of m.rows)c.dot(X(r.percent),Y(r.observed),4,accent,paper);
 const bottom=top+side+62;
 const start=across?a+side+42:p,width=p+span-start;
 let at=across?y+6:bottom;
 at=pairAt(at,'Predicted','Observed',smallText,smallText)+7;
 function pairAt(pos,label,value,optA,optB){
  return pair({...c,p:start,span:width},pos,label,value,optA,optB);
 }
 for(const r of m.rows){
  ruleAt(at,start);
  at=pairAt(at+9,r.percent+'%',display(r.yes)+' / '+display(r.count)+' · '+rate(r.observed),smallNum,{...smallNum,fill:accent})+10;
 }
 y=Math.max(bottom,at);
 return c.note(y,'The diagonal marks agreement. Above it, more cases came true than predicted. Below it, fewer did. Each dot shows one group. Small groups can vary widely.');
}
