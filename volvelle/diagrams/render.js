import {causal,sequence,worlds,options} from './perspectives-view.js';
import {cascade,capability,allocation,matrix} from './strategy-view.js';
import {histogram} from './histogram-view.js';
import {waterfall} from './waterfall-view.js';
import {stock,behaviour,intervention,hypotheses,critical} from './systems-view.js';
import {distribution,fan,regret,calibration} from './uncertainty-view.js';
import {article} from '../article-drawing.js';
import {names} from './fences.js';
import {caption,format,interval} from './model.js';
import {forecast} from './forecast-view.js';
import {boundary} from './boundary-view.js';
import {day} from './forecast.js';

const delta=n=>n<0?'−'+format(-n):n>0?'+'+format(n):'0';
const ordinal=i=>i<26?String.fromCharCode(65+i):'A'+String.fromCharCode(65+i-26);
const center={anchor:'middle'};
const end={anchor:'end'};
const bold={weight:650};
const glyph={'+':'+','-':'−','*':'×','/':'÷'};

// Node callers have no canvas. Leave room for the wide letters and common
// substitution fonts. Browser mounts pass the host's actual text metrics.
function estimate(s,font){
 const size=Number(font.match(/([\d.]+)px/)[1]);
 return Array.from(s).reduce((sum,ch)=>sum+size*(
  /[.,:;!il' |]/.test(ch)?.37:/[MWmw@%]/.test(ch)?1:/[A-Z]/.test(ch)?.81:
  /[a-z0-9]/.test(ch)?.65:1.1),0);
}
// Every diagram ends with a line on how to read it. “note:” replaces that
// line with the writer's own, and “note: off” leaves the drawing to speak.
function brush(c,own){
 const {draw,lines,muted,accent,ink,paper}=c;
 const len=(s,width,opts={})=>lines(s,width,opts).length*(opts.lh??(opts.size??15)+5);
 const stroke=(d,color=ink,weight=1.5,dash='')=>draw(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash||'none'}"/>`);
 const dot=(x,y,r,fill,color=fill)=>draw(`<circle cx="${x}" cy="${y}" r="${r}" stroke="${color}" stroke-width="1.5" fill="${fill}"/>`);
 const arrow=(x,y,down,color=accent)=>stroke(`M${x-4} ${y-down*6}l4 ${down*6} 4 ${-down*6}`,color,1.8);
 const small={size:13,fill:muted},tag={size:13,fill:accent,...bold};
 const note=(y,s)=>{
  if(own?.toLowerCase()==='off')return y;
  if(own)s=own;
  c.ruleAt(y);return c.block(c.p,y+12,s,c.span,small)};
 return {...c,len,stroke,dot,arrow,smallText:small,tag,note,smallValue:{...small,face:c.number},valueTag:{...tag,face:c.number}};
}

function loop(c,m,y){
 const {p,span,small,block,len,stroke,arrow,text,dot,tag,paper,accent}=c;
 const label={size:small?15:18,...center,...bold,balance:true};
 const cell=span*.43,x1=p+cell/2,x2=p+span-cell/2,cx=p+span/2;
 const half=Math.ceil(m.rows.length/2);
 const nodes=m.rows.map((r,i)=>({...r,x:i<half?x1:x2,h:len(r.name,cell,label)}));
 const left=nodes.slice(0,half),right=nodes.slice(half).reverse();
 const gap=m.rows.some(r=>r.delay)?78:64;
 const h=Math.max(...[left,right].map(side=>side.reduce((a,r)=>a+r.h,0)+gap*(side.length-1)),small?104:150);
 const top=y+46,bottom=top+h;
 for(const side of [left,right]){
  const extra=(h-side.reduce((a,r)=>a+r.h,0))/(side.length-1||1);
  let at=top+(side.length===1?extra/2:0);
  for(const r of side){
   r.top=at-8;r.bottom=at+r.h+8;
   block(r.x,at,r.name,cell,label);
   at+=r.h+extra;
  }
 }
 function sign(x,cy,r){
  const s=r.negative?'−':'+';
  dot(x,cy,11,paper,accent);
  text(x,cy+5,s,{...tag,...center,size:16});
  if(r.delay)text(x,cy+26,'delay',{...tag,...center,halo:true});
 }
 for(const [i,r] of nodes.entries()){
  const next=nodes[(i+1)%nodes.length];
  const down=r.x===x1?1:-1;
  // At a turn the arrow returns to the outside edge of the opposite label.
  const a=down>0?r.bottom:r.top,b=next.x===x1?next.top:next.bottom;
  if(r.x===next.x){
   stroke(`M${r.x} ${a}V${b}`,accent);
   sign(r.x,(a+b)/2-(r.delay?9:0),r);
   arrow(r.x,b,down);
  }else{
   const turn=down>0?bottom+36:top-36;
   const bend=Math.min(30,(x2-x1)/4);
   stroke(`M${r.x} ${a}V${turn-down*24}Q${r.x} ${turn} ${r.x+down*bend} ${turn}H${next.x-down*bend}Q${next.x} ${turn} ${next.x} ${turn-down*24}V${b}`,accent);
   sign(cx,turn,r);
   arrow(next.x,b,-down);
  }
 }
 const cy=top+h/2,r=Math.min(34,span*.057);
 dot(cx,cy,r,c.wash,paper);
 text(cx,cy+r*.38,m.balancing?'B':'R',{...center,size:Math.min(32,r*1.13),face:c.serif,weight:550,fill:accent});
 return c.note(bottom+(left.at(-1).delay?78:61),'Follow the arrows. + moves the next variable in the same direction, − in the opposite direction. '+
  (m.balancing?'An odd number of reversals pushes back against a change.':'A change feeds back in the same direction.'));
}

function fermi(c,m,y){
 const {p,span,small,text,ink,accent,muted,block,stroke,rule,measure}=c;
 const [root,...rows]=m.rows;
 const result={size:small?35:48,face:c.number,weight:400,fill:accent};
 y=block(p,y,interval(root),span,result);
 y=block(p,y+3,m.unit||root.name,span,bold)+13;
 c.ruleAt(y);
 const step=Math.min(small?16:25,span*.18/Math.max(...rows.map(r=>r.depth)));
 const spine=[null,y],values=rows.map(r=>r.raw?r.raw.replace(/\s*\.\.\s*/,' – '):interval(r));
 const val={face:c.number,size:small?14:16,...end,...bold};
 const amount=Math.min(span*.41,Math.max(...values.map(v=>measure(v,val)))+6);
 const operators=new Map(m.rows.filter(r=>r.op).map(r=>[r.b,glyph[r.op]]));
 for(const [i,r] of rows.entries()){
  const x=p+6+(r.depth-1)*step,op=operators.get(r.name);
  const name={size:small?14:16,weight:r.op?650:450};
  const labelWidth=span-(x-p)-amount-37;
  const stack=labelWidth<75||measure(values[i],val)>amount-3;
  const width=stack?span-(x-p)-28:labelWidth;
  const top=y+14,mid=top+9;
  stroke(`M${x} ${spine[r.depth]}V${mid}h9`,rule,2);
  spine[r.depth]=mid;
  if(op)text(x+15,mid+5,op,{...center,size:17,fill:accent,...bold});
  else c.dot(x+15,mid,2.5,accent);
  y=block(x+26,top,r.name,width,name);
  if(stack)y=block(x+26,y+2,values[i],width,{...val,anchor:'start',fill:r.op?accent:muted});
  else text(p+span,top+val.size*.9,values[i],{...val,fill:r.op?accent:ink});
  if(r.op)spine[r.depth+1]=y+2;
  y+=2;
 }
 return c.note(y+16,'Combine the endpoints of each factor to find the lower and upper limits. These are bounds, with no probabilities attached.');
}

// Uncluttered layered drawings for compact graphs. A prerequisite spanning
// stages or a crowded level gets an explicit ledger, with every edge named.
function graph(c,m,y){
 const {p,span,small,stroke,block,len,arrow,tag,smallText,accent,ink,text,muted}=c;
 const influence=m.family==='influence',groups=[];
 for(const r of m.rows)(groups[r.depth-1]??=[]).push(r);
 const byName=new Map(m.rows.map(r=>[r.name,r]));
 const dense=m.rows.some(r=>r.inputs.some(name=>byName.get(name).depth!==r.depth-1))||
  groups.some(group=>group.length>Math.min(4,Math.floor(span/110))||group.reduce((n,r)=>n+r.inputs.length,0)>6);
 function info(r){return influence?({chance:'Uncertain',decision:'Decision',value:'Outcome'})[r.kind]:r.reach?r.reach+' downstream':'Final step'}
 function key(r){return (influence?r.kind==='decision':r.depth===1)?accent:ink}
 if(dense){
  for(const group of groups){
   c.ruleAt(y);
   y=block(p,y+10,'Stage '+group[0].depth,span,c.valueTag)+5;
   for(const r of group){
    y=block(p+16,y,r.name,span-16,{...bold,fill:key(r)});
    y=block(p+16,y+2,info(r)+(r.inputs.length?' · From '+r.inputs.join(', '):''),span-16,!influence&&r.reach?c.smallValue:smallText)+11;
   }
  }
 }else{
  const layout=new Map(),label={...bold,size:small?14:16,...center,balance:true};
  for(const group of groups){
   // Order siblings by the barycentre of their inputs to avoid crossings.
   const target=r=>r.inputs.reduce((sum,name)=>sum+layout.get(byName.get(name)).x,0)/(r.inputs.length||1);
   group.sort((a,b)=>target(a)-target(b));
   const cell=Math.min(span/group.length,Math.max(180,span*.53));
   const labelWidth=cell*(influence?.76:.91)-8;
   const height=Math.max(...group.map(r=>len(r.name,labelWidth,label)))+(influence?50:30);
   for(const [i,r] of group.entries()){
    const x=p+span/2+(i-(group.length-1)/2)*cell;
    layout.set(r,{x,top:y,w:cell-12,h:height,width:labelWidth});
   }
   y+=height+(small?36:43);
  }
  // Put the stems underneath the labels and split endpoints on a shared target.
  for(const r of m.rows){
   const to=layout.get(r);
   const inbound=r.inputs.map(name=>layout.get(byName.get(name))).sort((a,b)=>a.x-b.x);
   for(const [i,from] of inbound.entries()){
    const start=from.top+from.h,finish=to.top-4;
    const turn=(start+finish)/2;
    const colour=key(r);
    const offset=(i-(inbound.length-1)/2)*Math.min(18,to.w/8);
    const x=to.x+offset;
    stroke(`M${from.x} ${start}C${from.x} ${turn} ${x} ${turn} ${x} ${finish}`,colour,1.5,r.kind==='decision'?'4 4':'');
    arrow(x,finish,1,colour);
   }
  }
  for(const [r,{x,top,w,h,width}] of layout){
   const color=key(r),cy=top+h/2;
   if(r.kind==='chance')c.draw(`<ellipse cx="${x}" cy="${cy}" rx="${w/2}" ry="${h/2}" stroke="${muted}" fill="none"/>`);
   if(r.kind==='decision')c.draw(`<rect x="${x-w/2}" y="${top}" width="${w}" height="${h}" fill="${c.wash}" stroke="${accent}"/>`);
   if(r.kind==='value')stroke(`M${x-w/2} ${cy}L${x-w/2+16} ${top}h${w-32}l16 ${h/2}-16 ${h/2}h${32-w}Z`,color);
   if(!influence)stroke(`M${x-w/2} ${top}h${w}`,color,2);
   const at=cy-(len(r.name,width,label)+20)/2;
   block(x,at,r.name,width,{...label,fill:color});
   text(x,cy+(len(r.name,width,label)+12)/2,info(r),{...(!influence&&r.reach?c.smallValue:smallText),...center});
  }
  y-=small?22:29;
 }
 return c.note(y,influence?
  'Inputs to a decision show what is known then. Other connections show possible influences. The diagram assigns no probabilities.':
  'Each step needs every incoming dependency. Downstream counts include indirect steps, counting each only once.');
}

function frontier(c,m,y){
 const {p,span,small,stroke,block,tag,smallText,accent,ink,text,muted}=c;
 const {rows,axes}=m,efficient=rows.filter(r=>!r.dominated);
 const axis=a=>a.name+' · '+(a.min?'lower':'higher')+' is better';
 y=block(p,y,axis(axes[1]),span,tag)+20;
 const h=small?155:215,pad=15;
 const minX=Math.min(...rows.map(r=>r.x)),maxX=Math.max(...rows.map(r=>r.x));
 const minY=Math.min(...rows.map(r=>r.y)),maxY=Math.max(...rows.map(r=>r.y));
 const left=p+Math.max(...[minY,maxY].map(v=>c.measure(format(v),smallText)))+11,right=p+span;
 const norm=(n,a,b)=>b===a?.5:(n-a)/(b-a);
 const X=v=>left+pad+(right-left-2*pad)*norm(v,minX,maxX);
 const Y=v=>y+h-pad-(h-2*pad)*norm(v,minY,maxY);
 for(const v of new Set([minY,maxY])){
  text(left-10,Y(v)+4,format(v),{...smallText,...end});
  c.ruleAt(Y(v),left,right);
 }
 stroke(`M${left} ${y}v${h}H${right}`,muted,1);
 const sorted=efficient.toSorted((a,b)=>a.x-b.x);
 stroke('M'+sorted.map(r=>X(r.x)+' '+Y(r.y)).join('L'),accent,1.6,'4 4');
 const labels=rows.map((r,i)=>({x:X(r.x),y:Y(r.y),key:ordinal(i)}));
 for(const [i,r] of rows.entries()){
  const {x,y:cy,key}=labels[i],color=r.dominated?muted:accent;
  if(r.dominated)stroke(`M${x-4} ${cy-4}l8 8m-8 0l8 -8`,color,2);
  else c.dot(x,cy,5,color);
  // Above its point, clear of the frontier line that joins the points.
  if(labels.every((l,j)=>j===i||Math.abs(cy-15-l.y)>14||Math.abs(x-l.x)>16))
   text(x,cy-10,key,{...tag,...center,fill:color,halo:true});
 }
 y+=h+18;
 const ticks=new Set([minX,maxX]);
 const stacked=c.measure(format(minX),smallText)+c.measure(format(maxX),smallText)+10>right-left;
 if(ticks.size===1)text(X(minX),y,format(minX),{...smallText,...center});
 else{
  text(left,y,format(minX),smallText);
  if(stacked)y+=17;
  text(right,y,format(maxX),{...smallText,...end});
 }
 y=block(p+span,y+7,axis(axes[0]),span,{...tag,...end})+15;
 const columns=span>490?2:1;
 for(let i=0;i<rows.length;i+=columns){
  let bottom=y;
  for(const [j,r] of rows.slice(i,i+columns).entries()){
   const w=span/columns,x=p+22+w*j;
   text(x-22,y+14,ordinal(i+j),{...tag,fill:r.dominated?muted:accent});
   const line=block(x,y,r.name,w-29,{...bold,fill:r.dominated?ink:accent});
   bottom=Math.max(bottom,block(x,line+2,r.x+'  /  '+r.y+' · '+(r.dominated?'Dominated':'Frontier'),w-29,c.smallValue));
  }
  y=bottom+10;
 }
 return c.note(y+4,'A point is on the frontier if no other option matches or beats both scores and beats at least one. The dashed line connects listed options only.');
}

function scenarios(c,m,y){
 const {p,span,stroke,block,tag,smallText,accent,text,muted,measure}=c;
 const values=m.rows.map(r=>r.delta);
 const low=Math.min(...values),high=Math.max(...values);
 const X=n=>p+7+(span-14)*(low===high?.5:(n-low)/(high-low));
 const zero=X(0);
 if(m.unit)y=block(p,y,m.unit,span,tag)+8;
 for(const [i,r] of m.rows.entries()){
  const value=format(r.value)+(i?'  ('+delta(r.delta)+')':'  ·  Baseline');
  const row={size:15,...bold},val={...row,...end,face:c.number,fill:i?accent:muted};
  const together=measure(r.name,row)+measure(value,val)+15<span;
  y=block(p,y,r.name,together?span-measure(value,val)-10:span,row);
  if(together)text(p+span,y-6,value,val);
  else y=block(p,y+1,value,span,{...val,anchor:'start'});
  y+=12;
  c.ruleAt(y);stroke(`M${zero} ${y-7}v14`,muted,1.6);
  const x=X(r.delta);
  if(r.delta!==0)stroke(`M${zero} ${y}H${x}`,accent,5);
  c.dot(x,y,4,i?accent:c.paper,i?accent:muted);
  y+=22;
 }
 return c.note(y,'Each bar shows the change from the first scenario. Left is lower and right is higher. No likelihood is implied.');
}

function sensitivity(c,m,y){
 const {p,span,ink,accent,paper,block,measure,text,stroke,draw,valueTag:tag,smallText}=c;
 const wide=span>=465,labelSpace=wide?Math.min(180,span*.27):0;
 const left=p+labelSpace,right=p+span,track=right-left;
 const values=m.rows.flatMap(r=>r.cases.map(item=>item.value));
 const min=Math.min(m.base,...values),max=Math.max(m.base,...values);
 const x=v=>left+6+(track-12)*(min===max?.5:(v-min)/(max-min));
 const axis=x(m.base);
 const numbers=new Intl.NumberFormat('en-GB',{maximumFractionDigits:9});
 const show=n=>numbers.format(n).replace('-','−');
 const label={...bold,size:wide?16:15};
 const base='Base '+show(m.base);
 const together=measure(base,tag)+measure(m.unit,smallText)+32<span;
 y=block(p,y,m.unit,together?span-measure(base,tag)-30:span,smallText);
 if(!together)y+=18;
 const bx=right-measure(base,tag);
 if(bx>p+20){
  stroke(`M${bx-11} ${y-15}v14`,ink);
  text(right,y-6,base,{...tag,...end,fill:ink});
 }else y=block(p,y,base,span,tag);
 y+=9;c.ruleAt(y);
 for(const r of m.rows){
  y+=wide?17:13;
  const spanLabel='Span '+show(r.span);
  const pair=!wide&&measure(spanLabel,tag)+measure(r.name,label)+14<span;
  const nameWidth=wide?labelSpace-16:pair?span-measure(spanLabel,tag)-12:span;
  let bottom=block(p,y,r.name,nameWidth,label);
  if(pair)text(right,bottom-6,spanLabel,{...tag,...end});
  else bottom=block(p,bottom+2,spanLabel,wide?labelSpace-16:span,tag);
  const cy=wide?y+8:bottom+13;
  // Sort complete cases, never just their numbers. An increase in cost
  // may reduce the outcome. The base can also lie outside both cases.
  const [a,b]=r.cases.toSorted((u,v)=>u.value-v.value);
  const lo=x(a.value),hi=x(b.value);
  c.ruleAt(cy,left,right);
  const bar=(start,stop,fill)=>{
   if(stop>start)draw(`<rect x="${start}" y="${cy-5}" width="${stop-start}" height="10" fill="${fill}"/>`);
  };
  bar(lo,Math.min(axis,hi),ink);
  bar(Math.max(axis,lo),hi,accent);
  stroke(`M${axis} ${cy-10}v20`,ink);
  // The hairline keeps the reference visible even on a monochrome print.
  if(lo<axis&&axis<hi)stroke(`M${axis} ${cy-5}v10`,paper,2);
  if(hi-lo<1)c.dot((lo+hi)/2,cy,4,paper,ink);
  // Centre the case labels on their own ends, including when both cases
  // lie on the same side. Spread only the labels if the bar is too short.
  const half=(track-12)/2,opts={...c.smallValue,fill:ink};
  const [first,second]=[a,b].map(item=>item.label+' → '+show(item.value));
  const w1=Math.min(half,measure(first,opts)+5),w2=Math.min(half,measure(second,opts)+5);
  const start=Math.max(left,lo-w1/2),stop=Math.min(right,hi+w2/2);
  const spare=stop-start-w1-w2-12;
  const x1=Math.max(left,Math.min(right-w1-w2-12,start+Math.min(0,spare/2)));
  const x2=Math.max(stop,x1+w1+12+w2);
  y=Math.max(bottom,block(x1,cy+13,first,w1,opts),block(x2,cy+13,second,w2,{...opts,...end}))+9;
 }
 return c.note(y,'Change one assumption at a time. Each bar joins the two supplied outcomes, widest span first. The vertical tick marks the base. No probabilities are implied.');
}

function evidence(c,m,y){
 const {p,span,stroke,block,tag,smallText,accent,ink,muted}=c;
 const wide=span>=460;
 function group(kind,heading,at,x,width){
  const rows=m.rows.filter(r=>r.kind===kind);
  if(!rows.length)return at;
  const color=kind==='+'?accent:kind==='-'?ink:muted;
  stroke(`M${x} ${at}h${width}`,color,1.5,kind==='?'?'4 4':'');
  at=block(x,at+12,heading,width,{...tag,fill:color})+12;
  for(const r of rows){
   c.text(x,at+14,kind==='-'?'−':kind,{fill:color,size:17,...bold});
   at=block(x+20,at,r.name,width-20,{size:16,lh:22});
   if(r.source||kind!=='?')at=block(x+20,at+5,r.source||'Source unrecorded',width-20,smallText);
   at+=17;
  }
  return at;
 }
 if(wide&&['+','-'].every(k=>m.rows.some(r=>r.kind===k))){
  const w=span/2-13;
  y=Math.max(group('+','Supports',y,p,w),group('-','Challenges',y,p+w+26,w));
 }else{
  y=group('+','Supports',y,p,span);
  y=group('-','Challenges',y,p,span);
 }
 y=group('?','Open questions',y,p,span);
 return c.note(y,'Each observation reflects the author’s judgement. The number of observations says nothing about their strength.');
}

export function render(model,width=680,mode='light',measure=estimate,title=true){
 if(!Number.isFinite(width))throw Error('Choose a finite width.');
 const c=brush(article(model.brand,{width,measure,type:model.type,dark:mode==='dark',untitled:!title}),model.note);
 const side=model.family==='loop'?model.balancing?'Balancing':'Reinforcing':
  model.family==='frontier'?model.rows.filter(r=>!r.dominated).length+' on the frontier':
  model.family==='forecast'?'As of '+day(model.asOf):'';
 const y=c.header(names[model.family],model.title,side);
 const draw={loop,fermi,network:graph,influence:graph,frontier,boundary,scenarios,waterfall,sensitivity,forecast,evidence,
  distribution,histogram,fan,regret,calibration,cascade,capability,allocation,matrix,causal,sequence,worlds,options,
  stock,behaviour,intervention,hypotheses,critical}[model.family];
 const own=model.note&&model.note.toLowerCase()!=='off'?' '+model.note:'';
 return c.finish(draw(c,model,y),caption(model)+own,model.family);
}
