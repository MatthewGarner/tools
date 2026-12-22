import {day,scoreNote,scoreText,statusLabel} from './forecast.js';

const end={anchor:'end'},bold={weight:650};
export function forecast(c,m,y){
 const {p,span,number,smallValue,block,text,measure,ruleAt,smallText,ink,accent,muted,rule,dot,stroke}=c;
 const right=p+span;
 const date=value=>value.slice(0,4)===m.asOf.slice(0,4)?day(value).slice(0,-5):day(value);
 y=block(p,y,'Yes = '+m.yes,span,{size:c.small?15:17,lh:c.small?20:23})+12;
 const score=m.scored?scoreText(m.brier):'—';
 const big={face:number,size:c.small?32:40,weight:450,fill:accent};
 // Near-zero scores can be long. Wrap the explanation below the number,
 // even if the typeface is wider than expected.
 const offset=measure(score,big)+19;
 const summary='Brier score · lower is better',detail=m.scored+' of '+m.rows.length+' scored';
 const next=span-offset>=measure(summary,{...bold,size:14})+5;
 const x=next?p+offset:p;
 const bottom=block(p,y,score,span,big);
 const subtitle=block(x,next?y+2:bottom,summary,right-x,{...bold,size:14});
 y=Math.max(bottom,block(x,subtitle+1,detail,right-x,smallValue))+14;
 ruleAt(y);
 const made=r=>'Made '+date(r.made);
 const result=r=>statusLabel(r)+(r.loss==null?'':' · '+scoreText(r.loss));
 const outcome={size:14,...bold,...end,face:number},target={...bold,face:number};
 const col1=Math.max(100,...m.rows.flatMap(r=>[measure(date(r.target),target),measure(made(r),smallValue)]))+14;
 const col2=Math.max(155,...m.rows.map(r=>measure(result(r),outcome)))+14;
 const prob={size:14,...bold,halo:true};
 const rail=Math.max(180,measure('99.99%',prob)*2+34);
 const wide=span>=col1+col2+rail+18;
 const left=p+(wide?col1:0)+7,stop=right-(wide?col2:0)-7;
 const width=stop-left;
 if(wide){
  text(p,y+22,'Target day',smallText);
  text(right,y+22,'Result · squared error',{...smallText,...end});
 }
 text(left-7,y+22,'No · 0%',smallValue);
 text(stop+7,y+22,'100% · Yes',{...smallValue,...end});
 y+=32;
 for(const r of m.rows){
  const close=r.loss!=null;
  const label=!wide&&close?statusLabel(r)+' · error² '+scoreText(r.loss):result(r);
  const status={...outcome,fill:close||r.status==='overdue'?accent:muted};
  const recorded=r.recorded?'Logged '+date(r.recorded)+' · '+r.evidence:'';
  const dateWidth=measure(date(r.target),target)+5;
  const fits=wide||dateWidth+measure(label,outcome)+16<=span;
  const at=block(p,y+8,date(r.target),wide?col1:span,target);
  const after=block(right,fits?y+8:at,label,wide?col2:span,status);
  const mid=wide?y+26:after+14;
  const forecastX=left+width*r.percent/100;
  stroke(`M${left} ${mid}H${stop}`,rule,1.5);
  stroke(`M${left+width/2} ${mid-3}v6`,rule);
  if(close){
   const actual=r.status==='yes'?stop:left;
   stroke(`M${actual} ${mid}H${forecastX}`,accent,4);
   stroke(`M${actual} ${mid-9}v18`,ink,2);
  }
  dot(forecastX,mid,5.5,close?accent:c.paper,accent);
  // Prefer the clear side of the dot. At the extremes, a paper halo
  // cuts through the stroke without displacing the probability.
  const room=measure(r.percent+'%',prob)+13;
  const flip=forecastX-left>room&&(stop-forecastX<room||(close?r.status==='yes':r.percent>50));
  text(forecastX+(flip?-11:11),mid+5,r.percent+'%',{...prob,anchor:flip?'end':'start'});
  if(wide){
   y=Math.max(block(p,at,made(r),col1,smallValue),
    recorded?block(right,after,recorded,col2-4,{...smallValue,...end}):after)+10;
  }else{
   y=block(p,mid+16,made(r)+(recorded?' · '+recorded:''),span,smallValue)+7;
  }
  ruleAt(y);
 }
 if(m.note)return c.note(y,m.note);
 const legend='The dot is the original chance of yes. The line to the result shows the error.';
 y=block(p,y+12,legend,span,{...smallText,fill:ink});
 return block(p,y+5,scoreNote(m),span,smallText);
}
