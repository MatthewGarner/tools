// Keep the calendar scale common to every milestone. On phones the ruler
// runs below each label so a late finish does not compete with the wording.
import {article} from './article-drawing.js';
import {forecastPanel} from './instruments-forecast.js';
import {fmtDay,fmtItemDay} from '../timeline/parse.js';
import {monthIndex} from '../timeline/forecast/forecast.js';
import {decisionLead,leadDuration,primaryDecisionLead} from '../timeline/lrm.js';
import {takesText} from '../timeline/duration.js';
import {timingFacts} from '../timeline/timing.js';
import {dueLines} from '../timeline/deadline.js';
import {resolveVerdict} from '../assets/verdict-core.js';

export const leadLine=lead=>!lead?'':lead.state==='closed'?
 'Decision window closed on '+fmtDay(lead.day)+'. '+lead.it.label+' needs '+leadDuration(lead.leadDays)+' of lead time.':
 (lead.state==='today'?'Decision due today, ':'Decide by ')+fmtDay(lead.day)+' to allow '+leadDuration(lead.leadDays)+' before '+lead.it.label+'.';
export function timelineArticle(m,today,ctx,prediction){
 const {w,p,span,small,ink,muted,accent,paper,rule,answer,number,
  draw,text,block,header,measure,ruleAt,finish}=article(m,ctx);
 const title=m.title||'Milestones';
 const count=m.items.length+(m.unplaced?.length||0);
 const risks=m.items.filter(it=>it.status==='risk').length;
 const summary=m.title?count+' milestone'+(count===1?'':'s')+(risks?' · '+risks+' at risk':''):'Timeline';
 let y=header(summary,title,'As of '+fmtDay(today));
 const desc=[title,summary,'As of '+fmtDay(today)],caption={size:13,fill:muted};
 const lead=primaryDecisionLead(m,today);
 const rows=m.items.map(item=>{
  const {issue}=timingFacts(item,today);
  return {item,clock:decisionLead(item,today),issue,start:issue?null:item.started??item.startP50};
 });
 const days=rows.flatMap(({item:i,clock,start})=>[
  i.p50,i.p90,start,i.deadline?.day,i.startBy?.p90Day,clock?.day
 ]).filter(Number.isFinite);
 let lo=Math.min(...days),hi=Math.max(...days);
 if(!days.length)return m.unplaced?.length?receipt():null;
 if(lo===hi){lo-=3;hi+=3}
 // A year beside "As of" cannot safely stand in for a different year on
 // the ruler. Keep the latter explicit even with just one year of work.
 const year=day=>new Date(day*864e5).getUTCFullYear();
 const shortDates=year(lo)===year(hi)&&year(hi)===year(today);
 const dateLabel=value=>shortDates?value.replace(/ \d+$/,''):value;
 const date=(it,key='p50')=>dateLabel(fmtItemDay(it,key));
 const compact=w<580;
 if(prediction){
  const labelWidth=compact?span:Math.min(270,Math.round(span*.36));
  const chartX=compact?p:p+labelWidth+22;
  const panel=forecastPanel(prediction,w-p-chartX,{bg:paper,muted,border:rule,ink,accent,axisFont:number});
  const top=y;
  const [scope,assumption,deadlines]=panel.notes;
  const shared=prediction.stats.sharedWork;
  // Keep the qualification attached to the estimate. A rounded extreme
  // printed as two adjacent inequalities ("≥ <1%") changes the reading.
  const probability=panel.probability.replace(/^≥\s*/,'');
  const notes=shared?[scope,deadlines]:panel.notes;
  y+=compact?0:12;
  if(shared)y=block(p,y,assumption,labelWidth,{...caption,weight:650})+4;
  y=block(p,y,probability,labelWidth,
   {size:compact?44:50,weight:400,face:number,fill:accent});
  // Allow for the large number face’s descent before the smaller caption.
  y=block(p,y+6,panel.label,labelWidth,{size:16});
  y=block(p,y,panel.by,labelWidth,{size:16,weight:650,face:number});
  const chartTop=compact?y+16:top;
  draw(`<g transform="translate(${chartX} ${chartTop})">${panel.chart}</g>`);
  const emphasis={size:16,weight:650,face:number};
  y=Math.max(y,chartTop+195)+10;
  const confidence=measure(panel.confidence,emphasis)>span-3?panel.confidence.split(/ (?=by )/):[panel.confidence];
  for(const line of confidence)y=block(p,y,line,span,emphasis);
  y+=4;
  for(const note of [notes.join(' · '),...panel.details])y=block(p,y,note,span,caption);
  if(shared)desc.push(assumption);
  desc.push(probability,panel.label+' '+panel.by,panel.confidence,...notes,...panel.details);
  ruleAt(y+15);
  y+=31;
 }
 const rail=compact?0:Math.min(Math.round(span*.45),342);
 const col=compact?span:rail-18,left=p+rail+7,right=w-p-7;
 const X=day=>left+(right-left)*(day-lo)/(hi-lo);
 const tick={size:12,fill:muted,weight:550,face:number};
 // Bare months are plotted at their midpoint. Don't turn that plotting
 // convention into a publication date on the ruler.
 const monthly=rows.every(({item:i,clock})=>i.month?.p50&&i.month.p90&&i.started==null&&!clock&&!i.deadline);
 const midpoints=new Set();
 for(const {item} of rows)for(const key of ['p50','p90'])if(item.month?.[key])midpoints.add(item[key]);
 const first=monthly?monthIndex(lo):lo,last=monthly?monthIndex(hi):hi;
 const dayAt=n=>monthly?Date.UTC(Math.floor(n/12),n%12,15)/864e5:n;
 const tickLabel=day=>dateLabel(fmtDay(day,{month:monthly||midpoints.has(day)}));
 // Rounding a short calendar range to days can bunch two labels together.
 // Thin the whole ruler until every pair clears the actual measured type.
 let ticks=[dayAt(first)],stagger=false;
 for(let n=Math.min(last-first,Math.max(1,Math.floor((right-left)/(shortDates?88:135))));n>0;n--){
  ticks=Array.from({length:n+1},(_,i)=>dayAt(Math.round(first+(last-first)*i/n)));
  if(ticks.every((day,i)=>{
   if(!i)return true;
   const a=ticks[i-1],b=day;
   const occupied=measure(tickLabel(a),tick)*(i===1?1:.5)+measure(tickLabel(b),tick)*(i===n?1:.5);
   return X(b)-X(a)>=occupied+12;
  }))break;
  if(n===1)stagger=true;
 }
 function ruler(){
  if(!compact)text(p,y+12,'Milestone',{...tick,face:undefined});
  for(const [i,day] of ticks.entries()){
   const anchor=ticks.length===1?'middle':i===0?'start':i===ticks.length-1?'end':'middle';
   text(X(day),y+12+(stagger&&i?16:0),tickLabel(day),{...tick,anchor});
  }
  y+=stagger?38:22;
  ruleAt(y);
  return y;
 }
 function plot({item:it,clock,start},mid){
  draw(`<g data-line="${it.srcLine}">`);
  for(const t of ticks)draw(`<path d="M${X(t)} ${mid-5}v10" stroke="${rule}"/>`);
  ruleAt(mid,left,right);
  if(it.deadline)draw(`<path d="M${X(it.deadline.day)} ${mid-12}v24" stroke="${ink}" stroke-dasharray="3 2"/>`);
  if(it.startBy){
   const from=X(it.startBy.p90Day);
   draw(`<path d="M${from} ${mid}H${X(it.deadline.day)}" stroke="${accent}" stroke-dasharray="4 4"/><path d="M${from} ${mid-6}l6 6 -6 6 -6 -6Z" fill="${accent}"/>`);
  }else{
   const x=X(it.p50),end=X(it.p90);
   if(clock){
    const from=X(clock.day);
    draw(`<path d="M${from} ${mid}H${x}" stroke="${accent}" stroke-width="2" stroke-dasharray="4 4"/><path d="M${from} ${mid-5}l5 5 -5 5 -5 -5Z" fill="${accent}"/>`);
   }
   if(it.status==='fixed')draw(`<path d="M${x} ${mid-13}v26" stroke="${ink}" stroke-width="3"/>`);
   else{
    if(Number.isFinite(start)&&start<it.p50)draw(`<path d="M${X(start)} ${mid-5}v10m0 -5H${x}" stroke="${muted}" ${it.started==null?'stroke-dasharray="3 3"':''}/>`);
    if(!it.single){
     draw(`<path d="M${x} ${mid}H${end}" stroke="${accent}" stroke-width="11" opacity=".12"/><path d="M${x} ${mid}H${end}m0 -8v16" stroke="${accent}" stroke-width="2.5"/>`);
    }
    if(it.status==='done')draw(`<rect x="${x-6}" y="${mid-6}" width="12" height="12" fill="${ink}"/><path d="M${x-3.5} ${mid}l2.5 2.5 4.5 -5" stroke="${paper}" stroke-width="1.5" fill="none"/>`);
    else draw(`<circle cx="${x}" cy="${mid}" r="5" fill="${it.single?paper:accent}" stroke="${accent}" stroke-width="2"/>`);
   }
  }
  draw('</g>');
 }
 let lastRuler=ruler();
 for(const [i,row] of rows.entries()){
  const {item:it,clock,issue}=row;
  if(y-lastRuler>540&&rows.length-i>=2){y+=14;lastRuler=ruler()}
  const start=y;
  y+=12;
  const single=it.status==='fixed'?it.p50<today?'Fixed · overdue':'Fixed':it.status==='done'?'Done':'Range needed';
  const when=it.startBy?[]:it.single?[single+' · '+date(it)]:['P50 '+date(it),'P90 '+date(it,'p90')];
  const range=when.join('   ·   ');
  const dateStyle={...caption,face:number};
  const dateRows=measure(range,dateStyle)>col-3?when:[range];
  const lane=[it.lane,it.status==='risk'?'At risk':''].filter(Boolean).join(' · ');
  const due=dueLines(it,today);
  // Attach the target to its date before the comparison with the original odds.
  // Start-by rows already have their own "to finish by" clause.
  if(it.deadline&&(!it.startBy||it.deadline.passed||it.deadline.dueToday)){
   const target=due.pop();
   due[0]+=' ('+target+')';
  }
  const details=[...dateRows,issue?'Check start · '+fmtDay(it.started)+' · '+issue:
   it.started!=null?'Started '+fmtDay(it.started):it.derived&&it.startP50!=null?'Expected start '+fmtDay(it.startP50):'',
   it.takes?'Takes '+takesText(it.takes):'',it.after?.length?'After '+it.after.map(a=>a.label).join(', '):'',
   ...due,it.note].filter(Boolean);
  if(lane)y=block(p,y,lane,col,{...caption,fill:accent,weight:650});
  y=block(p,y,it.label,col,{size:small?16:17,weight:600})+2;
  for(const d of details)y=block(p,y,d,col,dateRows.includes(d)||due.includes(d)?dateStyle:caption);
  const clockText=clock&&(m.verdict!=null||it!==lead?.it)?'Decide by '+fmtDay(clock.day)+' · '+leadDuration(clock.leadDays)+' lead'+
   (clock.state==='closed'?' · Window closed':clock.state==='today'?' · Due today':''):'';
  if(clockText)y=block(p,y,clockText,col,{...dateStyle,fill:accent,weight:600});
  desc.push([lane,it.label,...details,clockText].filter(Boolean).join(' · '));
  if(compact){plot(row,y+18);y+=34}
  else plot(row,(start+y+12)/2);
  y+=11;
  ruleAt(y);
 }
 const legend=[shortDates&&year(lo),rows.some(({item:i})=>!i.single&&!i.startBy)?'P50 median · P90 90th percentile':''].filter(Boolean).join('   ·   ');
 return receipt(legend);

 function receipt(key){
  if(key){y=block(p,y+10,key,span,caption);desc.push(key)}
  // The forecast panel already names these exclusions. In a plain field,
  // list the missing milestones explicitly, outside the dated scale.
  if(!prediction&&m.unplaced?.length){
   const label='Not placed on the timeline';
   y=block(p,y+10,label,span,{...caption,weight:650,fill:accent});
   desc.push(label);
   for(const u of m.unplaced){
    const name=[u.lane,u.label].filter(Boolean).join(' · ');
    y=block(p,y+3,name);
    desc.push(name);
   }
  }
  const {line:verdict,fig}=resolveVerdict(m.verdict,{line:leadLine(lead),fig:lead?fmtDay(lead.day):''});
  if(verdict)y=answer(y+14,verdict,fig);
  return finish(y,[...desc,verdict].filter(Boolean).join('. '),'timeline');
 }
}
