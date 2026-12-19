// Two distinct scales. The top compares realised portfolio outcomes. The
// bottom compares uncertainty in the individual expected values, in source order.
import {article} from './article-drawing.js';
import {conditionReadings,sourceBets} from '../bets/layout.js';
import {amount,lossText,pv,p50Text,evv,stakeOf,oddsOf,payoffOf,concentrationLine,togetherNote} from '../bets/format.js';

function domain(samples){
 const lo=Math.min(0,...samples.map(s=>s.p10)),hi=Math.max(0,...samples.map(s=>s.p90));
 return lo===hi?()=>.5:v=>(v-lo)/(hi-lo);
}

export function betsArticle(m,sim,ctx){
 const {w,p,span,small,ink,muted,accent,paper,serif,
  draw,text,block,header,measure,ruleAt,finish}=article(m,ctx,'plum');
 const {baseline,stress}=conditionReadings(sim),scenarios=[baseline,stress];
 const rows=sourceBets(m,sim),valid=rows.filter(r=>r.rec.scoreable);
 const total=valid.reduce((sum,{b})=>sum+(b.stake[0]+b.stake[1])/2,0);
 const title=m.title||'Portfolio bets';
 const units=m.unit?'Values in '+m.unit:'';
 const stake=(valid.length===rows.length?'Total stake ':'Scored stake ')+amount(total);
 const desc=[title,units,stake];
 let y=header(units||'Allocation',title,stake);
 const note={size:13,fill:muted},name={size:small?15:16,weight:650};
 const scenarioScale=domain(scenarios.map(s=>s.result).filter(Boolean));
 const betScale=domain(valid.map(r=>r.rec.ev));
 // Cap the interval at its two reported percentiles. A split median
 // always has two marks, never one invented value between the modes.
 function interval(result,scale,x,top,width,portfolio){
  const X=v=>x+6+(width-12)*scale(v);
  const {p10,p50,p90,split}=result,mid=top+12;
  const tone=portfolio?accent:ink;
  ruleAt(mid,x,x+width);
  draw(`<path d="M${X(0)} ${mid-10}v20" stroke="${muted}" stroke-dasharray="2 2"/>`);
  draw(`<path d="M${X(p10)} ${mid}H${X(p90)}" stroke="${tone}" opacity=".14" stroke-width="10"/>`);
  draw(`<path d="M${X(p10)} ${mid-5}v10m0 -5H${X(p90)}m0 -5v10" stroke="${tone}" stroke-width="1.8"/>`);
  for(const n of split?[split.lo,split.hi]:[p50]){
   draw(`<circle cx="${X(n)}" cy="${mid}" r="5" stroke="${paper}" stroke-width="1.5" fill="${tone}"/>`);
  }
  const median=portfolio?p50Text(result):evv(result,p50);
  const number=portfolio?pv:evv;
  const facts='P10 '+number(result,p10)+'   ·   P50 '+median+'   ·   P90 '+number(result,p90);
  desc.push(facts);
  return block(x,top+26,facts,width,note);
 }
 const odds={size:small?39:48,face:serif,weight:400,fill:accent};
 const left=Math.max(measure('Loss risk',note),...scenarios.map(s=>measure(lossText(s.result)||'—',odds)))+(small?14:38);
 const chart=p+left;
 text(p,y+12,'Loss risk',note);
 text(chart,y+12,'Portfolio outcome',note);
 y+=21;
 for(const s of scenarios){
  ruleAt(y);
  draw(`<g data-condition="${s.key}">`);
  const pf=s.result,loss=lossText(pf)||'—';
  text(p,y+14+odds.size,loss,odds);
  desc.push(s.label,loss+' chance of loss');
  y=block(chart,y+10,s.label,span-left,name);
  if(pf)y=interval(pf,scenarioScale,chart,y+1,span-left,true);
  else y=block(chart,y+10,'Outcome not available',span-left,note)+14;
  y+=11;
  draw('</g>');
 }
 const explanation='In the stress test, wins and losses move together. Parameter ranges stay independent.';
 y=block(p,y,explanation,span,note);
 desc.push(explanation);
 const together=togetherNote(baseline.result,stress.result);
 if(together){y=block(p,y+4,together,span,note);desc.push(together)}
 y+=21;
 y=block(p,y,'Expected value by bet',span,{size:small?25:30,weight:400,face:serif})+7;
 desc.push('Expected value by bet');
 const side=w>=612,rail=side?Math.floor(span*.53):span;
 let last=null;
 for(const {group,b,rec} of rows){
  if(group!==last){
   ruleAt(y);
   y=block(p,y+10,group.name,span,{size:14,weight:650,fill:accent})+2;
   desc.push(group.name);
   last=group;
  }
  const top=y+7,width=side?rail-18:span;
  const terms='Stake '+stakeOf(b)+' · Odds '+oddsOf(b)+' · Payoff '+payoffOf(b);
  const stop=b.kill?'Stop rule · '+b.kill.text+(b.kill.by?' by '+b.kill.by:''):'';
  const audit=rec.audits.map(a=>a[0]+a.slice(1).toLowerCase().replace('p50','P50')).join(' · ');
  desc.push(b.name,terms,stop,audit);
  draw(`<g data-line="${b.srcLine}">`);
  y=block(p,top,b.name,width,name);
  y=block(p,y+2,terms,width,note);
  if(stop)y=block(p,y+1,stop,width,note);
  if(audit)y=block(p,y+2,audit,width,{...note,fill:accent,weight:650});
  if(rec.scoreable){
   const chartY=side?top+Math.max(0,(y-top-44)/2):y+3;
   y=Math.max(y,interval(rec.ev,betScale,side?p+rail:p,chartY,side?span-rail:span,false));
  }else{
   y=block(p,y+2,'Excluded from the simulation',width,note);
   desc.push('Excluded from the simulation');
  }
  draw('</g>');
  y+=11;
 }
 const concentration=concentrationLine(sim.concentration);
 if(concentration){
  ruleAt(y);
  y=block(p,y+13,concentration,span,{size:small?22:25,face:serif,weight:400,fill:accent});
  desc.push(concentration);
 }
 return finish(y,desc.filter(Boolean).join('. '),'bets');
}
