import {demandSection} from './check-note.js';
import {checkDemand,supported} from './robustness.js';
import {workingSettings,comparisonText} from './trial.js';
import {analyse,fields,average,cautious} from '../../volvelle/buses-model.js';
import {note,split,waiting} from '../../volvelle/buses-note.js';

// Keep the two actual timetables fixed while changing demand. A different
// fleet needs a new comparison. Choosing the alternative exchanges the pair.
export function nextInput(input,changes){
 const next={...input,...changes};
 if(!Object.hasOwn(changes,'other')){
  if(next.total!==input.total)delete next.other;
  else if(next.west===input.other)next.other=input.west;
 }
 return next;
}
function compare(m,qualifying){
 const {input:v,selected:a,plans}=m;
 const leaders=[qualifying.toSorted(average)[0]??m.best,qualifying[0]??m.robust];
 const b=plans[v.other]??leaders.find(p=>p&&p!==a)??plans.filter(p=>p!==a).sort((l,r)=>
  Number(r.meets)-Number(l.meets)||Number(r.access)-Number(l.access)||average(l,r))[0];
 const days=['busy','quiet'].map((key,i)=>({
  key,chance:i?100-v.chance:v.chance,from:a[key],to:b[key],delta:b[key]-a[key]
 }));
 const odds=test=>days.reduce((sum,d)=>sum+(test(d.delta)?d.chance:0),0);
 return {alternative:b,days,more:odds(n=>n>0),same:odds(n=>!n),fewer:odds(n=>n<0),
  delta:days.reduce((sum,d)=>sum+d.chance*d.delta,0)/100};
}

const highest=(rows,value)=>Math.max(0,...rows.map(value));
const waitNeeded=(v,p)=>v.coverage?Math.max(v.wait,Math.ceil(p.wait)):v.wait;
function changesFor({input:v,all,minimum}){
 if(minimum)return [];
 const changes=[];
 function offer(patch){
  const plan=analyse({...v,...patch}).minimum;
  if(!plan)throw Error('The proposed change does not satisfy the service limits.');
  changes.push({patch,plan});
 }
 const accessible=all.filter(p=>p.access);
 const target=highest(accessible,p=>supported(p,v.odds,v.chance));
 if(target)offer({target});
 const odds=highest(accessible,p=>p.mean>=v.target?p.odds:0);
 if(odds)offer({odds});
 const running=all.filter(p=>!v.coverage||p.service);
 const enough=running.filter(p=>p.mean>=v.target&&p.odds>=v.odds);
 if(enough.length)offer({wait:Math.min(...enough.map(p=>waitNeeded(v,p)))});

 // More seats cannot lower either day's rides. Check the boundary by
 // exhaustive split search at each step, never extrapolate beyond the cap.
 const cap=fields.seats[2];
 const fits=seats=>!!analyse({...v,seats}).minimum;
 if(accessible.length&&v.seats<cap&&fits(cap)){
  let lo=v.seats,hi=cap;
  while(hi-lo>1){
   const mid=Math.floor((lo+hi)/2);
   if(fits(mid))hi=mid;
   else lo=mid;
  }
  offer({seats:hi});
 }
 if(changes.length)return changes;

 // When no single lever suffices, leave capacity alone. Preserve the
 // requested reliability if at all possible, then relax waiting as little
 // as possible, then maximise the shared integer target at those limits.
 const positive=running.filter(p=>p.mean>=1);
 if(!positive.length)return [];
 const keepOdds=Math.min(v.odds,highest(positive,p=>p.quiet>=1?100:v.chance));
 const viable=positive.filter(p=>supported(p,keepOdds,v.chance)>=1);
 const wait=Math.min(...viable.map(p=>waitNeeded(v,p)));
 const rides=highest(viable.filter(p=>waitNeeded(v,p)<=wait),p=>supported(p,keepOdds,v.chance));
 const proposed={odds:keepOdds,wait,target:Math.min(v.target,rides)};
 offer(Object.fromEntries(Object.entries(proposed).filter(([key,value])=>v[key]!==value)));
 return changes;
}
export function assess(input){
 const m=analyse(input);
 const qualifying=m.plans.filter(p=>p.meets).sort(cautious);
 const pair=compare(m,qualifying);
 const atMinimum=m.minimum&&m.all.filter(p=>p.total===m.minimum.total&&p.meets).sort(cautious);
 return {...m,input:{...m.input,other:pair.alternative.west},pair,qualifying,
  reliable:atMinimum?.[0],changes:changesFor(m),study:checkDemand(m)};
}
export function describeChange(patch){
 const labels={target:n=>n+' rides',odds:n=>n+'% minimum chance',wait:n=>n+' min wait limit',seats:n=>n+' seats per departure'};
 return Object.entries(patch).map(([key,n])=>labels[key](n)).join(' · ');
}
export const signed=n=>n>0?'+'+n:String(n);
export function result(delta){
 return delta===0?'The same average':Math.abs(delta)+(delta>0?' more':' fewer')+(Math.abs(delta)===1?' ride':' rides')+' on average';
}
const rides=n=>n+(n===1?' ride':' rides');
function trade(high,low){
 const difference=Number((high.mean-low.mean).toFixed(2));
 return split(low)+' gives up '+rides(difference)+' on average to cut worst regret from '+high.regret+' to '+rides(low.regret)+'.';
}
export function advice(m){
 const least=m.qualifying[0];
 if(!least){
  const v=m.input;
  if(!m.allowed.length)return 'The wait limit alone needs at least '+(2*Math.ceil(120/v.wait))+' departures.';
  const target=highest(m.allowed,p=>supported(p,v.odds,v.chance));
  if(!target)return 'No split at this total can meet even a one-ride target under the current limits.';
  return 'At this total, the highest target that meets your limits is '+rides(target)+'. That is '+rides(v.target-target)+' short.';
 }
 if(m.allowed.length===1)return split(least)+' meets every limit. Regret is zero because the wait limit rules out every other split.';
 if(m.qualifying.length===1)return 'Only '+split(least)+' meets all the limits. Its worst regret is '+rides(least.regret)+'.';
 const leader=m.qualifying.toSorted(average)[0];
 const tied=m.qualifying.filter(p=>p.mean===leader.mean);
 if(tied.length>1)return tied.length+' qualifying splits tie at '+rides(leader.mean)+' on average. The lowest worst regret among all qualifying splits is '+rides(least.regret)+'.';
 if(leader===least)return 'Among qualifying splits, '+split(leader)+' has the highest average ('+rides(leader.mean)+') and lowest worst regret ('+rides(least.regret)+').';
 return split(leader)+' gives the best qualifying average. '+trade(leader,least);
}
export function pairOdds(p){
 return [[p.more,'more rides'],[p.same,'no change'],[p.fewer,'fewer rides']].filter(([n])=>n)
  .map(([n,label])=>n+'% chance of '+label).join(' · ');
}
export function crossover({days:[busy,quiet]}){
 if(busy.delta*quiet.delta>=0)return '';
 // Only quote an exact tie when the whole-percent slider can reach it.
 const n=100*Math.abs(quiet.delta),d=Math.abs(busy.delta-quiet.delta);
 if(n%d===0)return 'The averages tie at '+(n/d)+'% busy.';
 return 'The higher average changes hands between '+Math.floor(n/d)+'% and '+Math.ceil(n/d)+'% busy.';
}
export function working(p){
 const terms=p.days.map(d=>d.chance+'% × '+(d.delta<0?'('+d.delta+')':d.delta));
 return terms.join(' + ')+' = '+signed(p.delta)+(Math.abs(p.delta)===1?' ride.':' rides.');
}
export function limitsText({minimum,reliable,changes,input:v,proof}){
 if(minimum)return minimum===reliable?'This split also minimises worst regret at '+rides(minimum.regret)+'.':trade(minimum,reliable);
 if(!changes.length)return 'Even with the longest permitted waits, no split averages one ride at this capacity. Check the demand estimates before setting a new target.';
 if(Object.keys(changes[0].patch).length>1)return 'No single change works. Keep the seats, preserve as much of the required chance as possible, then relax waits as little as necessary.';
 const first=changes[0].patch;
 if(first.target&&proof.reason==='rides'&&first.target<Math.floor(proof.ceiling))return 'Busy days cover only '+v.chance+'%. The quiet day must also reach the target, so the most you can require with these seats is '+rides(first.target)+'.';
 return changes.length===1?'This is the smallest change to one setting that works.':'Any one of these changes works. Each is the smallest possible change to that setting.';
}
export function serviceNote(m,live){
 const {input:v,selected:a,pair:p}=m,b=p.alternative;
 const longest=p=>p.service?waiting(p):(p.west?'No East':'No West');
 const row=(label,first,second)=>'| '+label+' | '+first+' | '+second+' |';
 const pair=[
  '## One Saturday, two allocations',
  [
   row('Measure',split(a),split(b)),'| --- | ---: | ---: |',
   ...p.days.map(d=>row((d.key==='busy'?'Busy rides':'Quiet rides')+' ('+d.chance+'%)',d.from,d.to)),
   row('Average',a.mean,b.mean),row('Chance of '+v.target+'+',a.odds+'%',b.odds+'%'),
   row('Longest wait',longest(a),longest(b)),row('Meets limits',a.meets?'Yes':'No',b.meets?'Yes':'No')
  ].join('\n'),
  'Switching to '+split(b)+' · '+result(p.delta)+'. '+pairOdds(p)+'. Both splits face the same market on each day.',
  [working(p),crossover(p)].filter(Boolean).join(' '),
  advice(m)
 ];
 const limits=[limitsText(m),'Regret is measured against the best split for each possible day with the same total and wait rule. To minimise that loss, only consider splits meeting every limit.',...m.changes.map(({patch,plan})=>'- '+describeChange(patch)+' → '+split(plan)+' ('+plan.mean+' average, '+plan.odds+'% chance).')];
 const banner=live?'> Trial only · The figures below use the trial. Your live timetable is unchanged.\n\n':'';
 return banner+note(m,{pair:live?[...comparisonText(m,live),...pair]:pair,limits:[...limits,...demandSection(m)],inputs:workingSettings(v,live?.input)});
}
