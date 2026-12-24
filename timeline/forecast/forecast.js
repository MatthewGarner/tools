import {parse,dayToISO,parseDate,fmtDay} from '../parse.js';
import {editDates,editTakes} from '../edit-targets.js';
import {jointAt,laneFits,fixedDeadline,lateProb} from '../mergebias.js';
import {decisionLead} from '../lrm.js';
import {localDay} from '../clock.js';
import {pc} from '../deadline.js';

export {parse,dayToISO,parseDate,fmtDay,lateProb,pc};
export const short=day=>fmtDay(day).slice(0,-5);
export const signed=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
export const byId=(doc,id)=>doc.model.items.find(i=>i.srcLine===Number(id));
// A repeated name gains its workstream, then its place in source order.
const laneOf=i=>String(i.lane||'').toLowerCase().replace(/\s+/g,' ').trim();
export function label(doc,i){
  const all=[...doc.model.items,...doc.model.unplaced||[]].sort((a,b)=>a.srcLine-b.srcLine),same=all.filter(v=>v.label===i.label),at=v=>v.srcLine===i.srcLine;
  if(same.length<2)return i.label;
  const lane=same.filter(v=>laneOf(v)===laneOf(i)),named=i.label+(i.lane?' · '+i.lane:'');
  if(all.some(v=>!at(v)&&v.label===named))return named+' ('+(same.findIndex(at)+1)+')';
  return named+(lane.length>1?' ('+(lane.findIndex(at)+1)+')':'');
}
export const movable=i=>!!i&&!i.startBy&&i.status!=='done'&&i.status!=='fixed'&&
  i.month.p50===i.month.p90&&!i.single;
export const monthly=i=>!i.derived&&i.month.p50&&i.month.p90;
export const increment=i=>monthly(i)?1:7;
export const monthIndex=d=>{const dt=new Date(d*864e5);return dt.getUTCFullYear()*12+dt.getUTCMonth();};
function shiftMonth(day,n){
  const date=new Date(day*864e5);
  date.setUTCMonth(date.getUTCMonth()+n);
  return date.getTime()/864e5;
}
export const delta=(a,b)=>a==null||b==null?null:Math.round((a-b)*1000)/10;

// One continuous lane model for the area, queried date and inverse.
// Explicit [before:] chances stay separate on the item's own deadline.
export function forecast(text,clock=localDay()){
  const model=parse(text,{today:clock}),today=model.today??clock;
  const stats=laneFits(model,today),lanes=stats.lanes;
  const valid=lanes.some(l=>l.p50>today);
  const fixed=fixedDeadline(model,today);
  const clocks=model.items.map(i=>decisionLead(i,today)).filter(Boolean).sort((a,b)=>a.day-b.day);
  return {text,model,today,stats,valid,fixed,clocks};
}
export const chance=(f,day)=>f.valid&&day>=f.today?jointAt(f.stats.lanes,day,f.today):null;
export const laneChances=(f,day)=>f.valid&&day>=f.today?f.stats.lanes.map(l=>({name:l.name,p:lateProb(l,day,f.today)})):[];
export function dateAt(f,level){
  if(!f.valid||!(0<level&&level<100))return null;
  let lo=f.today,hi=lo+30;
  while(hi<parseDate('9999-12-31')&&chance(f,hi)<level/100)hi=Math.min(parseDate('9999-12-31'),lo+2*(hi-lo));
  if(chance(f,hi)<level/100)return null;
  while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2);
    if(chance(f,mid)>=level/100)hi=mid;else lo=mid;
  }
  return hi;
}
export function initialTarget(f){
  return f.fixed?.day??dateAt(f,50)??Math.max(f.today+30,...f.model.items.map(i=>i.p90));
}
// What the combined chance counts and leaves out, for every surface.
export function scope(f){
  const {lanes,excluded=[],covered=[]}=f.stats,n=lanes.length,total=n+excluded.length+covered.length;
  const startBy=f.model.items.filter(i=>i.startBy),unplaced=f.model.unplaced||[];
  const ws=k=>k+' workstream'+(k===1?'':'s');
  const groups=[
    {reason:'A single date, so no range to model',items:excluded.map(x=>x.named?`${x.name} (${x.label}, ${fmtDay(x.day)})`:x.label+', '+fmtDay(x.day))},
    {reason:'A start-by estimate, with no finish forecast',items:startBy.map(i=>label(f,i))},
    {reason:'Not placed on the timeline',items:unplaced.map(i=>label(f,i))}].filter(g=>g.items.length);
  const left=groups.map(g=>g.reason+': '+g.items.join('; '));
  const through=covered.map(v=>`${v.name} counts through ${v.through.join(', ')}`);
  const loose=startBy.length+unplaced.length;
  const line=(total>n?`${n} of ${ws(total)} modelled`:`${ws(n)} modelled`)+(covered.length?` · ${covered.length} counted through a dependency`:'')+
    (loose?` · ${loose} milestone${loose===1?'':'s'} left out`:'');
  return {modelled:n,total,line,groups,left,through,names:[...excluded.map(x=>x.name),...startBy.map(i=>label(f,i)),...unplaced.map(i=>label(f,i))]};
}
// What the combined chance assumes, in the words every surface prints.
export const assumption=f=>f.stats.sharedWork?'Lower bound with shared work':f.stats.linked?'Includes shared dependencies':'Assumes independent workstreams';
export const few=(names,k=3)=>names.length>k+1?names.slice(0,k).join(', ')+' and '+(names.length-k)+' more':names.join(', ');
export function limitations(f){
  const {lanes,sharedWork,stale}=f.stats,sc=scope(f);
  const notes=[];
  if(!f.valid)notes.push(lanes.length?'All middle dates have passed. Refresh the estimates to calculate a new forecast.':'Add an open finish range to estimate a probability.');
  if(sc.names.length)notes.push('Left out of the combined chance: '+few(sc.names)+'.');
  if(f.fixed?.bareMonth||lanes.some(l=>l.bareMonth))notes.push('Whole months are modelled at mid-month. Day-level results are approximate.');
  if(stale)notes.push('Some open work is past its P90. Check those estimates before relying on this result.');
  if(sharedWork)notes.push('Workstreams wait on the same work, and at least one has written dates that do not follow it. Treat the combined chance as a lower bound.');
  if(sc.through.length)notes.push(sc.through.join('. ')+'.');
  return notes;
}
export function bounds(f,i){
  if(!movable(i))return [0,0];
  if(monthly(i)){
    let min=0,max=0;
    while(min>-3&&shiftMonth(i.p50,min-1)>Math.max(f.today,(i.started??-Infinity)-1))min--;
    while(max<3&&shiftMonth(i.p90,max+1)<=parseDate('9999-12-31'))max++;
    return [min,max];
  }
  if(i.derived)return [Math.max(-28,Math.floor(-i.takes.p50)+1),Math.max(0,Math.min(28,Math.floor(3650-i.takes.p90)))];
  return [Math.min(0,Math.max(-28,f.today+1-i.p50,(i.started??-Infinity)-i.p50)),Math.max(0,Math.min(28,parseDate('9999-12-31')-i.p90))];
}
export function shifted(base,changes){
  const lines=base.text.split('\n');
  for(const [k,n] of Object.entries(changes)){
    if(!n)continue;
    const i=byId(base,k),[min,max]=bounds(base,i);
    if(!i||!Number.isInteger(n)||n<min||n>max)throw Error('Choose a shift inside the available range.');
    const line=lines[i.srcLine];
    const value=monthly(i)?[i.p50,i.p90].map(d=>dayToISO(shiftMonth(d,n)).slice(0,7)).join(' .. ')
      :i.derived?[i.takes.p50,i.takes.p90].map(d=>+(d+n).toFixed(6)+'d').join('..')
      :dayToISO(i.p50+n)+' .. '+dayToISO(i.p90+n);
    const next=(i.derived?editTakes:editDates)(line,i.rawDates,value);
    if(next===line)throw Error('Check this estimate in the source editor.');
    lines[i.srcLine]=next;
  }
  return lines.join('\n');
}
export function project(base,changes){
  if(!Object.values(changes).some(Boolean))return base;
  const doc=forecast(shifted(base,changes),base.today);
  // A scenario must not increase its score by dropping work from the model.
  if(doc.model.items.length!==base.model.items.length || doc.stats.lanes.length!==base.stats.lanes.length ||
    doc.model.items.some((item,index)=>item.identity!==base.model.items[index].identity))
    throw Error('That change would alter the work included in the forecast. Review it in the source.');
  return doc;
}
export function differences(base,current){
  const index=new Map(base.model.items.map(i=>[i.identity,i]));
  const rows=[];
  for(const item of current.model.items){
    const before=index.get(item.identity);
    if(!before)rows.push({item,type:'Added'});
    else if(item.p50!==before.p50||item.p90!==before.p90||item.rawDates!==before.rawDates||item.status!==before.status)
      rows.push({item,before,type:item.rawDates!==before.rawDates?'Changed':item.status!==before.status?'Status':'Downstream'});
    index.delete(item.identity);
  }
  return rows.concat(Array.from(index.values(),item=>({item,type:'Removed'})));
}

function trial(base,changes,target){
  try{return chance(project(base,changes),target);}catch{return null;}
}

// Score each change against the same current draft, always re-running the
// real parser so every derived finish moves and authored dates stay authored.
export function rankChanges(base,changes,target,level){
  const now=project(base,changes),original=chance(now,target);
  if(original==null)return [];
  const rows=[];
  for(const i of base.model.items.filter(movable)){
    const id=i.srcLine,offset=changes[id]||0;
    const [min,max]=bounds(base,i);
    const at=n=>trial(base,{...changes,[id]:offset+n},target);
    const step=increment(i);
    const early=offset-step>=min?at(-step):null,late=offset+step<=max?at(step):null;
    // Recovery ranks by the largest earlier move allowed, up to one step.
    const reach=Math.min(step,offset-min),best=reach>0?(reach===step?early:at(-reach)):null;
    rows.push({id,step,early,late,gain:delta(early,original),loss:delta(late,original),reach,reachGain:best==null?null:best-original});
  }
  return rows.sort((a,b)=>(b.gain??-Infinity)-(a.gain??-Infinity)||(a.loss??0)-(b.loss??0));
}

// Search actual day steps, never adding separately calculated gains.
// Returns a possible sequence, not a claim of feasibility or optimality.
export function recovery(base,changes,target,level,ranked,excluded=[]){
  const moves={...changes},steps=[];
  const candidates=ranked.filter(r=>r.reachGain>0&&!excluded.includes(r.id)).sort((a,b)=>b.reachGain-a.reachGain).slice(0,8);
  let score=chance(project(base,moves),target);
  for(let n=0;n<4&&score<level/100;n++){
    let best;
    for(const {id,step} of candidates){
      const from=moves[id]||0,limit=Math.min(step,from-bounds(base,byId(base,id))[0]);
      if(!limit)continue;
      const p=trial(base,{...moves,[id]:from-limit},target);
      if(p!=null&&p>score&&(!best||p>best.p))best={id,p,from,limit};
    }
    if(!best)break;
    const {id,from,limit}=best;
    let d=limit;
    if(best.p>=level/100){
      for(let j=1;j<limit;j++)if(trial(base,{...moves,[id]:from-j},target)>=level/100){d=j;break;}
    }
    moves[id]=from-d;score=chance(project(base,moves),target);
    steps.push({id,amount:d,score});
  }
  return {moves,steps,score,meets:score>=level/100};
}
