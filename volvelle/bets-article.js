// Two distinct scales. The top compares realised portfolio outcomes. The
// bottom compares uncertainty in the individual expected values, in source order.
import {article} from './article-drawing.js';
import {resolveVerdict} from '../assets/verdict-core.js';
import {averageStake} from '../assets/averages.js';
import {conditionReadings,sourceBets} from '../bets/layout.js';
import {amount,lossText,pv,p50Text,averageText,signNote,evv,stakeOf,oddsOf,payoffOf,concentrationLine,togetherNote} from '../bets/format.js';

function domain(samples){
 const lo=Math.min(0,...samples.map(s=>s.p10)),hi=Math.max(0,...samples.map(s=>s.p90));
 return lo===hi?()=>.5:v=>(v-lo)/(hi-lo);
}

function readings(result,portfolio){
 const {p10,p50,p90}=result;
 const median=portfolio?p50Text(result):evv(result,p50);
 const number=portfolio?pv:evv;
 return ['P10 '+number(result,p10),'P50 '+median,'P90 '+number(result,p90)];
}

const sentence=s=>s.split(' · ').map(t=>t.slice(0,1)+t.slice(1).toLowerCase()).join(' · ');

export function concentrationReading(m,sim){
 let line=concentrationLine(sim.concentration);
 if(!line)return {line:'',fig:''};
 // Qualify the line when rounding hides another stake or when an
 // incomplete bet is outside the simulation's denominator.
 if(sim.concentration.share<1)line=line.replace(/100% of total stake\.$/,'over 99% of total stake.');
 if(sourceBets(m,sim).some(r=>!r.rec.scoreable))line=line.replace(/of total stake\.$/,'of scored stake.');
 return {line,fig:line.match(/\d+%/)?.[0]};
}
export function betsArticle(m,sim,ctx){
 const {w,p,span,small,ink,muted,accent,paper,serif,number,answer,
  draw,text,block,header,measure,ruleAt,finish}=article(m,ctx);
 const {baseline,stress}=conditionReadings(sim),scenarios=[baseline,stress];
 const rows=sourceBets(m,sim),valid=rows.filter(r=>r.rec.scoreable);
 const total=valid.reduce((sum,{b})=>sum+averageStake(b),0);
 const title=m.title||'Portfolio of bets';
 const units=m.unit?'Values in '+m.unit:'';
 const ranged=valid.some(({b})=>b.stake[0]!==b.stake[1]);
 const scored=valid.length!==rows.length;
 const stakeLabel=ranged?(scored?'Average scored stake':'Average total stake'):scored?'Scored stake':'Total stake';
 // A tenth of a large unit can dwarf the entire authored stake. Keep
 // significant digits here: rounding just until nonzero can double it.
 const amountText=total>0&&total<.1?String(Number(total.toPrecision(3))):amount(total);
 const stake=!valid.length?'No bets scored':stakeLabel+' '+amountText;
 const desc=[title,units,stake];
 let y=header(units||'Allocation',title,stake);
 const note={size:13,fill:muted},name={size:small?15:16,weight:650};
 const values={...note,face:number};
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
  const [low,median,high]=readings(result,portfolio),average=portfolio?sentence(averageText(result)):'';
  const facts=[low,median,high].join(' · ');
  desc.push(facts,average);
  // Five figures share a line when they fit. Otherwise the averages follow.
  const all=facts+' · '+average;
  if(average&&measure(all,values)<=width-3)return block(x,top+26,all,width,values);
  const under=y=>{
   if(!average)return y;
   if(measure(average,values)<=width-3)return block(x,y,average,width,values);
   const [mean,worst]=average.split(' · ');
   return block(x,block(x,y,mean,width,values),worst,width,values);
  };
  if(measure(facts,values)<=width-3)return under(block(x,top+26,facts,width,values));
  // Keep percentile and amount together. A split median is one fact.
  const end=block(x,top+26,median,width,{...values,weight:650,fill:ink});
  const tails=low+' · '+high;
  if(measure(tails,values)<=width-3)return under(block(x,end,tails,width,values));
  return under(block(x,block(x,end,low,width,values),high,width,values));
 }
 const odds={size:small?36:44,face:number,weight:400,fill:accent};
 const left=Math.max(measure('Loss risk',note),...scenarios.map(s=>measure(lossText(s.result)||'—',odds)))+(small?14:38);
 const chart=p+left;
 const stacked=scenarios.some(s=>{
  if(measure(s.label,name)>span-left-3)return true;
  if(!s.result)return false;
  const [low,median,high]=readings(s.result,true);
  return Math.max(measure(median,{...values,weight:650}),measure(low+' · '+high,values))>span-left-3;
 });
 y=Math.max(block(p,y,'Loss risk',left-4,note),block(chart,y,'Portfolio outcome',span-left,note))+3;
 for(const s of scenarios){
  ruleAt(y);
  draw(`<g data-condition="${s.key}">`);
  const pf=s.result,loss=lossText(pf)||'—';
  text(p,y+14+odds.size,loss,odds);
  desc.push(s.label,pf?loss+' chance of loss':'Outcome not available');
  const bottom=y+odds.size+18;
  y=block(chart,y+(stacked?15:10),s.label,span-left,name);
  if(pf)y=stacked?interval(pf,scenarioScale,p,Math.max(y,bottom)+2,span,true):
   interval(pf,scenarioScale,chart,y+1,span-left,true);
  else y=block(chart,y+4,'Outcome not available',span-left,note);
  y=Math.max(y,bottom)+11;
  draw('</g>');
 }
 const explanation=valid.length?'In the stress test, wins and losses move together. Parameter ranges stay independent.':
  'Check the stake, odds and payoff for each bet.';
 y=block(p,y,explanation,span,note);
 desc.push(explanation);
 const together=m.verdict==null&&[signNote(baseline.result),togetherNote(baseline.result,stress.result)].filter(Boolean).join(' ');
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
  if(measure(terms,values)<=width-3)y=block(p,y+2,terms,width,values);
  else{
   y=block(p,y+2,'Stake '+stakeOf(b)+' · Odds '+oddsOf(b),width,values);
   y=block(p,y,'Payoff '+payoffOf(b),width,values);
  }
  if(stop)y=block(p,y+1,stop,width,note);
  if(audit)y=block(p,y+2,audit,width,{...note,fill:accent,weight:650});
  if(rec.scoreable){
   const chartY=side?top+Math.max(0,(y-top-44)/2):y+3;
   y=Math.max(y,interval(rec.ev,betScale,side?p+rail:p,chartY,side?span-rail:span,false));
  }else{
   const missing=['stake','odds','payoff'].filter(key=>!b[key]);
   const reason='Excluded from the simulation'+(missing.length?' · Check '+missing.join(', '):'');
   y=block(p,y+2,reason,width,note);
   desc.push(reason);
  }
  draw('</g>');
  y+=11;
 }
 const {line:verdict,fig}=resolveVerdict(m.verdict,concentrationReading(m,sim));
 if(verdict){
  ruleAt(y);
  y=answer(y+13,verdict,fig,small?22:25);
  desc.push(verdict);
 }
 return finish(y,desc.filter(Boolean).join('. '),'bets');
}
