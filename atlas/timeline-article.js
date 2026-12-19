// Keep the calendar scale common to every milestone. On phones the ruler
// runs below each label so a late finish does not compete with the wording.
import {article} from './article-drawing.js';
import {forecastPanel} from './instruments-forecast.js';
import {fmtDay,fmtItemDay} from '../timeline/parse.js';
import {decisionLead,leadDuration,primaryDecisionLead} from '../timeline/lrm.js';
import {takesText} from '../timeline/duration.js';
import {dueLines} from '../timeline/deadline.js';
import {resolveVerdict} from '../assets/verdict-core.js';

export function timelineArticle(m,today,ctx,prediction){
 const {w,p,span,small,ink,muted,accent,paper,rule,serif,sans,
  draw,text,block,header,measure,ruleAt,finish}=article(m,ctx,'slate');
 const title=m.title||'Milestones';
 let y=header('Delivery forecast',title,'As of '+fmtDay(today));
 const desc=[title,'As of '+fmtDay(today)],caption={size:13,fill:muted};
 const lead=primaryDecisionLead(m,today);
 const rows=m.items.map(item=>({item,clock:decisionLead(item,today)}));
 const days=rows.flatMap(({item:i,clock})=>[
  i.p50,i.p90,i.started,i.startP50,i.deadline?.day,i.startBy?.p90Day,clock?.day
 ]).filter(Number.isFinite);
 let lo=Math.min(...days),hi=Math.max(...days);
 if(!days.length)return null;
 if(lo===hi){lo-=3;hi+=3}
 const sameYear=fmtDay(lo).slice(-4)===fmtDay(hi).slice(-4);
 const date=(it,key='p50')=>sameYear?fmtItemDay(it,key).slice(0,-5):fmtItemDay(it,key);
 const compact=w<580;
 if(prediction){
  const labelWidth=compact?span:Math.min(270,Math.round(span*.36));
  const chartX=compact?p:p+labelWidth+22;
  const panel=forecastPanel(prediction,w-p-chartX,{bg:paper,muted,border:rule,ink,accent});
  const top=y;
  y=block(p,y+(compact?0:12),panel.probability,labelWidth,
   {size:compact?48:54,weight:400,face:m.font==='DM Sans'?sans:serif,fill:accent});
  y=block(p,y,panel.label,labelWidth,{size:16});
  y=block(p,y,panel.by,labelWidth,{size:16,weight:650});
  const chartTop=compact?y+16:top;
  draw(`<g transform="translate(${chartX} ${chartTop})">${panel.chart}</g>`);
  y=block(p,Math.max(y,chartTop+195)+10,panel.confidence,span,{size:16,weight:650})+4;
  for(const note of [panel.notes.join(' · '),...panel.details])y=block(p,y,note,span,caption);
  desc.push(panel.probability,panel.label+' '+panel.by,panel.confidence,...panel.notes,...panel.details);
  ruleAt(y+15);
  y+=31;
 }
 const rail=compact?0:Math.min(Math.round(span*.45),342);
 const col=compact?span:rail-18,left=p+rail+7,right=w-p-7;
 const X=day=>left+(right-left)*(day-lo)/(hi-lo);
 const tick={size:12,fill:muted,weight:550};
 const tickLabel=day=>sameYear?fmtDay(day).slice(0,-5):fmtDay(day);
 // Rounding a short calendar range to days can bunch two labels together.
 // Thin the whole ruler until every pair clears the actual measured type.
 let ticks;
 for(let n=Math.min(hi-lo,Math.max(1,Math.floor((right-left)/(sameYear?88:135))));n>0;n--){
  ticks=Array.from({length:n+1},(_,i)=>Math.round(lo+(hi-lo)*i/n));
  if(ticks.every((day,i)=>{
   if(!i)return true;
   const a=ticks[i-1],b=day;
   const occupied=measure(tickLabel(a),tick)*(i===1?1:.5)+measure(tickLabel(b),tick)*(i===n?1:.5);
   return X(b)-X(a)>=occupied+12;
  }))break;
 }
 if(!compact)text(p,y+12,'Milestone',tick);
 for(const [i,day] of ticks.entries()){
  const anchor=i===0?'start':i===ticks.length-1?'end':'middle';
  text(X(day),y+12,tickLabel(day),{...tick,anchor});
 }
 y+=22;
 ruleAt(y);
 function plot(it,clock,mid){
  draw(`<g data-line="${it.srcLine}">`);
  for(const t of ticks)draw(`<path d="M${X(t)} ${mid-5}v10" stroke="${rule}"/>`);
  ruleAt(mid,left,right);
  if(it.deadline)draw(`<path d="M${X(it.deadline.day)} ${mid-12}v24" stroke="${ink}" stroke-dasharray="3 2"/>`);
  if(it.startBy){
   draw(`<path d="M${X(it.startBy.p90Day)} ${mid-6}l6 6 -6 6 -6 -6Z" fill="${accent}"/>`);
  }else{
   const x=X(it.p50),end=X(it.p90);
   if(clock){
    const from=X(clock.day);
    draw(`<path d="M${from} ${mid}H${x}" stroke="${accent}" stroke-width="2" stroke-dasharray="4 4"/><path d="M${from} ${mid-5}l5 5 -5 5 -5 -5Z" fill="${accent}"/>`);
   }
   if(it.status==='fixed')draw(`<path d="M${x} ${mid-13}v26" stroke="${ink}" stroke-width="3"/>`);
   else{
    const start=it.started??it.startP50;
    if(Number.isFinite(start)&&start<it.p50)draw(`<path d="M${X(start)} ${mid-5}v10m0 -5H${x}" stroke="${muted}" ${it.started==null?'stroke-dasharray="3 3"':''}/>`);
    if(!it.single){
     draw(`<path d="M${x} ${mid}H${end}" stroke="${accent}" stroke-width="11" opacity=".12"/><path d="M${x} ${mid}H${end}m0 -8v16" stroke="${accent}" stroke-width="2.5"/>`);
    }
    draw(`<circle cx="${x}" cy="${mid}" r="5" fill="${it.single?paper:accent}" stroke="${accent}" stroke-width="2"/>`);
   }
  }
  draw('</g>');
 }
 for(const {item:it,clock} of rows){
  const start=y;
  y+=12;
  const single=it.status==='fixed'?it.p50<today?'Fixed · overdue':'Fixed':it.status==='done'?'Done':'Range needed';
  const when=it.startBy?'':it.single?single+' · '+date(it):'P50 '+date(it)+'   ·   P90 '+date(it,'p90');
  const details=[when,it.status==='risk'?'At risk':'',
   it.started!=null?'Started '+fmtDay(it.started):it.derived&&it.startP50!=null?'Expected start '+fmtDay(it.startP50):'',
   it.takes?'Takes '+takesText(it.takes):'',it.after?.length?'After '+it.after.map(a=>a.label).join(', '):'',
   ...dueLines(it,today),it.note].filter(Boolean);
  if(it.lane)y=block(p,y,it.lane,col,{...caption,fill:accent,weight:650});
  y=block(p,y,it.label,col,{size:small?16:17,weight:600})+2;
  for(const d of details)y=block(p,y,d,col,caption);
  const clockText=clock?'Decide by '+fmtDay(clock.day)+' · '+leadDuration(clock.leadDays)+' lead'+
   (clock.state==='closed'?' · Window closed':clock.state==='today'?' · Due today':''):'';
  if(clockText&&(m.verdict!=null||it!==lead?.it))y=block(p,y,clockText,col,{...caption,fill:accent,weight:600});
  desc.push([it.lane,it.label,...details,clockText].filter(Boolean).join(' · '));
  if(compact){plot(it,clock,y+18);y+=34}
  else plot(it,clock,(start+y+12)/2);
  y+=11;
  ruleAt(y);
 }
 const year=sameYear?fmtDay(lo).slice(-4):'';
 const legend=[year,rows.some(({item:i})=>!i.single&&!i.startBy)?'P50 median · P90 90th percentile':''].filter(Boolean).join('   ·   ');
 if(legend)y=block(p,y+10,legend,span,caption);
 const automatic=lead?(lead.state==='closed'?'Decision window closed. ':'')+
  'Decide by '+fmtDay(lead.day)+' to allow '+leadDuration(lead.leadDays)+' before '+lead.it.label+'.':'';
 const verdict=resolveVerdict(m.verdict,{line:automatic,fig:''}).line;
 if(verdict)y=block(p,y+14,verdict,span,{size:small?23:27,weight:400,face:m.font==='DM Sans'?sans:serif,fill:accent});
 return finish(y,[...desc,year,verdict].filter(Boolean).join('. '),'timeline');
}
