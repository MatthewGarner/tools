// A shared zero and connectors show where the next change starts.
// Keep the same scale on phones, with the labels above each bar.
export function waterfall(c,m,y){
 const {p,span,measure,block,ruleAt,stroke,dot,ink,accent,muted,rule,paper}=c;
 const {rows}=m;
 const low=Math.min(0,...rows.map(r=>r.to)),high=Math.max(0,...rows.map(r=>r.to));
 const money={face:c.number,size:16,weight:650,anchor:'end'};
 const figures=rows.map(r=>r.amount);
 const valueWidth=Math.ceil(Math.max(...figures.map(s=>measure(s,money)),...rows.map(r=>measure('→ '+r.balance,c.smallValue))))+8;
 const nameWidth=Math.round(span*.28);
 const wide=span-nameWidth-valueWidth>=260&&span>=520;
 const left=p+(wide?nameWidth+15:0)+7,right=p+span-(wide?valueWidth+15:0)-7;
 const X=v=>left+(right-left)*(high===low?.5:(v-low)/(high-low));
 y=block(p,y,m.unit,span,c.tag)+9;
 ruleAt(y);
 let last;
 for(const r of rows){
  const pen=r.step?accent:ink;
  const title={size:15,weight:r.step?500:650};
  const amount={...money,fill:pen};
  const value=wide||!r.step?r.amount:r.amount+' → '+r.balance;
  const gap=measure(value,amount)+18;
  const split=!wide&&gap+measure(r.name,title)>span;
  const width=wide?nameWidth:split?span:span-gap;
  const start=y+10;
  const labelEnd=block(p,start,r.name,width,title);
  let end=block(p+span,split?labelEnd:start,value,wide?valueWidth:span,amount);
  if(wide&&r.step)end=block(p+span,end,'→ '+r.balance,valueWidth+12,{...c.smallValue,anchor:'end'});
  end=Math.max(end,labelEnd);
  const cy=wide?(start+end)/2:end+14;
  const from=X(r.from),to=X(r.to),zero=X(0);
  const top=wide?y:cy-12,bottom=wide?end+10:cy+13;
  stroke('M'+zero+' '+top+'V'+bottom,rule,1.4);
  if(last){
   if(wide)stroke('M'+last.x+' '+last.y+'V'+cy,muted,1,'3 4');
   else stroke('M'+last.x+' '+top+'V'+cy,muted,1.3,'2 3');
  }
  if(!wide)stroke('M'+left+' '+cy+'H'+right,rule,1);
  const size=r.step?9:15;
  if(from!==to)c.draw('<rect x="'+Math.min(from,to)+'" y="'+(cy-size/2)+'" width="'+Math.abs(to-from)+'" height="'+size+'" fill="'+pen+'"/>');
  if(r.step&&Math.abs(to-from)>12){
   const d=Math.sign(to-from);
   stroke('M'+(to-6*d)+' '+(cy-3)+'l'+(3*d)+' 3 '+(-3*d)+' 3',paper,1.6);
  }
  if(Math.abs(to-from)<2)dot(to,cy,3,paper,pen);
  last={x:to,y:cy};
  y=bottom;
 }
 return c.note(y,'The first and last bars start at zero. Each change starts at the previous balance. The arrow shows the new balance.');
}
