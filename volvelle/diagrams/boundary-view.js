import {choice,ranges,explanation} from './boundary.js';

const end={anchor:'end'},mid={anchor:'middle'},bold={weight:650};
export function boundary(c,m,y){
 const {p,span,ink,rule,muted,paper,accent,smallText,tag,measure,text,block,stroke,dot,ruleAt}=c;
 const right=p+span;
 const header={size:14,...bold},body={size:14},numeric={...body,face:c.number};
 const goal=m.min?'Minimise ':'Maximise ';
 const long=m.probability.exact.length>15;
 const at=long?m.probability.short:m.probability.label;
 const current=m.rows.find(row=>row.name===m.winners[0]);
 const lettering=m.rows.some(r=>measure(r.name,tag)>Math.min(105,span*.225));
 const label=i=>lettering?String.fromCharCode(65+i):m.rows[i].name;
 const compactChoice=names=>choice(names.map(name=>label(m.rows.findIndex(r=>r.name===name))));
 const headline=m.winners.length>1?compactChoice(m.winners):current.name;
 const result={face:c.serif,size:c.small?29:36,weight:450,balance:true};
 const amount='Expected '+m.unit+' · '+current.expectedText.replace('/',' / ');
 const together=measure(headline,result)+measure(amount,numeric)+20<span;
 y=block(p,y,'At '+at+' for '+m.first,span,c.valueTag);
 const answer=block(p,y+2,headline,span,result);
 y=Math.max(answer,block(together?right:p,together?y+result.size*.42:answer,amount,span,
  {...numeric,...(together?end:{})}))+11;
 if(long)y=block(p,y,'p = '+m.probability.exact.replace('/',' / '),span,c.smallValue)+7;
 ruleAt(y);
 const axis=goal+'expected '+m.unit;
 const tie=m.switches.length===1?m.switches[0]:null;
 const mark=tie?'Tie at '+(tie.exact.length>15?tie.short:tie.label):'';
 const markWidth=measure(mark,c.valueTag);
 const markBeside=measure(axis,smallText)+markWidth+34<=span;
 y=block(p,y+10,axis,span,smallText);
 if(tie&&markWidth+19<=span){
  const start=markBeside?right-markWidth:p+16;
  if(!markBeside)y+=20;
  dot(start-11,y-10,4.5,paper,accent);
  text(start,y-6,mark,c.valueTag);
 }
 // Reserve a margin for the vertical scale. Very wide values go in
 // labelled rows, leaving the full width available to compare lines.
 const tickWidth=Math.max(...m.ticks.map(t=>measure(t.label,smallText)))+11;
 const stacked=tickWidth>span*.28;
 if(stacked)y=block(p,y+3,'High · '+m.ticks.at(-1).label,span,c.smallValue);
 const left=p+(stacked?5:tickWidth);
 const stop=right-22-Math.max(...m.rows.map((_,i)=>measure(label(i),tag)));
 const width=stop-left,height=Math.max(145,Math.min(246,width*.5),m.rows.length*25);
 const top=y+15,bottom=top+height;
 const X=chance=>left+chance*width,Y=fraction=>bottom-height*fraction;
 const dash=['','7 4','2 4','10 4 2 4','4 3','13 5'];
 for(const t of m.ticks){
  const cy=Y(t.at);
  ruleAt(cy,left,stop);
  if(!stacked)text(left-10,cy+4,t.label,{...smallText,...end});
 }
 const x=X(m.probability.chance);
 stroke(`M${x} ${top-4}V${bottom+4}`,ink,1.3,'3 4');
 const line=(r,f)=>Y(r.y0+f*(r.y1-r.y0));
 const labels=m.rows.map((r,i)=>{
  const cy=Y(r.y1);
  stroke(`M${left} ${Y(r.y0)}L${stop} ${cy}`,muted,1.5,dash[i]);
  return {i,cy,selected:m.winners.includes(r.name)};
 }).sort((a,b)=>a.cy-b.cy);
 // Unrelated intersections remain ordinary crossings. Only the winning
 // envelope gets an accent, and only switches or endpoint ties get rings.
 for(const interval of m.intervals){
  const row=m.rows.find(r=>r.name===interval.winners[0]);
  const a=interval.from.chance,b=interval.to.chance;
  stroke(`M${X(a)} ${line(row,a)}L${X(b)} ${line(row,b)}`,accent,3.5);
 }
 const dots=m.switches.map(point=>{
  const r=m.rows.find(row=>row.name===point.winners[0]);
  return {x:X(point.chance),y:line(r,point.chance),current:point.fraction===m.probability.fraction};
 });
 const close=dots.some((dot,i)=>i&&Math.hypot(dot.x-dots[i-1].x,dot.y-dots[i-1].y)<11);
 for(const d of dots)dot(d.x,d.y,d.current?9:5,paper,accent);
 dot(x,Y(current.current),6,accent,paper);
 // Fan out endpoint names when the lines meet or sit very close.
 let last=top-19;
 for(const row of labels)row.cyText=last=Math.max(row.cy,last+19);
 last=bottom+19;
 for(const row of labels.reverse()){
  row.cyText=last=Math.min(row.cyText,last-19);
  stroke(`M${stop+3} ${row.cy}L${stop+16} ${row.cyText}`,row.selected?accent:rule);
  text(stop+22,row.cyText+4,label(row.i),{...tag,fill:row.selected?accent:ink});
 }
 y=bottom+23;
 for(const t of [0,.5,1]){
  stroke(`M${X(t)} ${bottom+3}v4`,muted);
  text(X(t),y,t*100+'%',{...smallText,...(t===0?{}:t===1?end:mid)});
 }
 if(stacked)y=block(p,y+5,'Low · '+m.ticks[0].label,span,c.smallValue);
 y=block(p+span/2,y+7,'Chance of '+m.first,span,{...smallText,...mid})+13;
 ruleAt(y);

 const name=i=>(lettering?label(i)+' · ':'')+m.rows[i].name;
 const now='At '+(long?m.probability.short:m.probability.exact);
 const headings=[m.first,m.second,now];
 const values=r=>[r.firstText,r.secondText,r.expectedText];
 const widths=headings.map((h,i)=>Math.max(measure(h,i===2?c.smallValue:smallText),...m.rows.map(r=>measure(values(r)[i],header)))+8);
 const nameWidth=span-widths.reduce((a,b)=>a+b,0)-36;
 const table=nameWidth>=Math.min(140,Math.max(63,...m.rows.map((_,i)=>measure(name(i),header)+8)));
 if(table){
  const columns=[right-widths[2]-widths[1]-24,right-widths[2]-12,right];
  text(p,y+22,'Option',smallText);
  headings.forEach((h,i)=>text(columns[i],y+22,h,{...(i===2?c.smallValue:smallText),...end}));
  y+=31;
  for(const [i,r] of m.rows.entries()){
   const selected=m.winners.includes(r.name);
   const labelStyle=selected?{...header,fill:accent}:body;
   values(r).forEach((v,j)=>text(columns[j],y+16,v,{...(j===2?labelStyle:body),...end}));
   y=block(p,y+3,name(i),nameWidth,labelStyle)+5;
  }
 }else{
  for(const [i,r] of m.rows.entries()){
   const labelStyle={...header,fill:m.winners.includes(r.name)?accent:ink};
   const value=now+' · '+r.expectedText.replace('/',' / ');
   const needed=measure(value,{...labelStyle,face:c.number})+6;
   const fits=span-needed>Math.min(100,measure(name(i),header)+10);
   const bottom=block(p,y+9,name(i),fits?span-needed-8:span,labelStyle);
   const aligned={...labelStyle,...end,face:c.number};
   if(needed>span){
    y=block(right,bottom,now,span,aligned);
    y=block(right,y,r.expectedText.replace('/',' / '),span,aligned);
   }else y=Math.max(bottom,block(right,fits?y+9:bottom,value,fits?needed:span,aligned));
   y=block(p,y+1,m.first+' '+r.firstText+' · '+m.second+' '+r.secondText,span,c.smallValue)+5;
  }
 }
 y+=7;ruleAt(y);
 const rows=ranges(m,true);
 text(p,y+22,'Chance',smallText);
 text(right,y+22,'Best option',{...smallText,...end});
 y+=32;
 for(const r of rows){
  const tied=r.winners.length>1;
  const what=compactChoice(r.winners);
  const style={...header,fill:tied?ink:accent,...end};
  const beside=measure(r.span,numeric)+measure(what,style)+24<=span;
  const lower=block(p,y,r.span,span,numeric);
  y=Math.max(lower,block(right,beside?y:lower,what,span,style))+6;
  if(r.detail)y=block(p,y,r.detail,span,smallText)+6;
 }
 const note=(close?'Nearby switches overlap. Use the exact ranges. ':'')+explanation(m);
 return c.note(y+4,note);
}
