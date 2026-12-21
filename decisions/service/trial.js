import {inputLines,split} from '../../volvelle/buses-note.js';
import {fields} from '../../volvelle/buses-model.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {serviceSettings,readServiceSettings,serviceParams,readServiceParams,letter,varied} from './robustness.js';

// A pending trial keeps a complete live timetable, including its selected
// pair and alternative estimates. They may no longer fit the trial fleet.
// Both sets belong to one authoritative input block. Never infer either
// from the printed results, or accept a partial trial over the live values.
const divider='Trial inputs (not yet applied)';
export function workingSettings(input,live){
 return live?[serviceSettings(live),divider,serviceSettings(input)].join('\n'):serviceSettings(input);
}
export function readWorkingSettings(text){
 const {header,lines}=inputLines(text);
 const i=lines.indexOf(divider);
 if(i<0)return {input:readServiceSettings(text)};
 return {
  live:readServiceSettings([header,...lines.slice(0,i)].join('\n')),
  input:readServiceSettings(lines.slice(i+1).join('\n'))
 };
}
export function workingParams(input,live){
 const params=serviceParams(live??input);
 if(live)params.set('trial',serviceParams(input).toString());
 return params;
}
export function readWorkingParams(params){
 if(!params.has('trial'))return {input:readServiceParams(params)};
 const original=new URLSearchParams(params);
 original.delete('trial');
 if(params.getAll('trial').length!==1)throw Error('Use one trial per comparison.');
 return {live:readServiceParams(original),input:readServiceParams(new URLSearchParams(params.get('trial')))};
}

// The wait rule determines who competes. A separate question asks which
// of those timetables also meet the average and reliability targets.
export function leading(m){
 return m.allowed.filter(p=>p.mean===m.best.mean);
}
const rides=n=>n+(n===1?' ride':' rides');
const perRoute=n=>n+(n===1?' departure':' departures')+' per route';
export function verdict(m){
 const {input:v,allowed,best}=m,winners=leading(m);
 if(!best)return 'No split works. A '+v.wait+' min limit needs '+perRoute(Math.ceil(120/v.wait))+'.';
 if(allowed.length===1)return 'Only '+split(best)+' keeps both waits within '+v.wait+' min.';
 if(winners.length>1)return winners.length+' splits tie at '+rides(best.mean)+' on average.';
 const next=Math.max(...allowed.filter(r=>r!==best).map(r=>r.mean));
 return rides(Number((best.mean-next).toFixed(2)))+' ahead of the next best split.';
}

// An average is linear in the chance of Busy. The nearest intersection
// with the current leader is a real tie on the upper envelope. Compare
// ratios before formatting and distinguish exact whole percentages.
export function nextTie(m){
 const {best,allowed,input:{chance}}=m;
 if(!best||leading(m).length!==1)return '';
 let edge;
 for(const other of allowed){
  const gap=best.quiet-other.quiet,n=100*gap,d=gap+other.busy-best.busy;
  if(!d||n/d<0||n/d>100)continue;
  const distance=Math.abs(n-d*chance);
  if(!edge||distance*Math.abs(edge.d)<edge.distance*Math.abs(d))edge={n,d,distance,other};
 }
 if(!edge)return '';
 const {other,n,d}=edge;
 const p=n/d;
 const at=n%d===0?'at a '+p+'%':'between '+Math.floor(p)+'% and '+Math.ceil(p)+'%';
 return split(other)+' draws level '+at+' chance of a busy market.';
}
export function leaderText(m){
 const winners=leading(m);
 return !winners.length?'No eligible split':(winners.length>1?'Tie · '+winners.length+' splits':split(m.best))+' · '+rides(m.best.mean);
}
export function changes({input:current},{input:base}){
 const edits=[];
 for(const [key,[label]] of Object.entries(fields))if(current[key]!==base[key])
  edits.push(label+' · '+base[key]+' → '+current[key]);
 const describe=e=>e?varied.map(key=>e[key]).join(', ')+'%':'none';
 for(let i=0;i<Math.max(base.estimates?.length??0,current.estimates?.length??0);i++){
  const a=describe(base.estimates?.[i]),b=describe(current.estimates?.[i]);
  if(a!==b)edits.push('Estimate '+letter(i)+' (West busy, quiet, East, busy chance) · '+a+' → '+b);
 }
 return edits;
}
export function comparisonText(m,live){
 return [
  '## Live and trial timetables',
  'Highest average over four hours under each wait rule, before ride targets. Both results use the base demand estimate for that timetable.',
  'Live · '+leaderText(live)+'\n\nTrial · '+leaderText(m),
  changes(m,live).map(line=>'- '+line).join('\n'),
  'The trial is separate. Reopen both sets of inputs in Saturday buses to apply it or return to the live timetable.'
 ];
}

// Keep the same uncertainty in every option. The specialised seat and
// wait calculations have already been done. Only market chance stays
// live inside this independent decision, with fees measured in rides.
export const survey={name:'Market survey',n:null,accuracy:.8,secondAccuracy:.8,setup:2,perUnit:0,days:0};
export const surveyRule='The example survey predicts a busy or quiet market correctly '+survey.accuracy*100+'% of the time in either case. Waiting for the report costs '+survey.setup+' rides.';
export function surveyDecision(m){
 const {input:v,allowed}=m;
 if(allowed.length<2)throw Error('A survey needs at least two eligible splits.');
 return [
  '# Should we survey riders?',
  'Choose the highest average over four hours. The '+v.total+' departures, '+v.seats+' seats per departure and demand estimates are fixed. '+
   (v.coverage?'Only splits within '+v.wait+' minutes of average wait on both routes compete.':'There is no wait limit.')+
   ' Ride targets and extra estimates are excluded. '+surveyRule,
  markdownBlock('volvelle-decision',[
   'title: Saturday buses','max: rides','Choose',
   ...allowed.flatMap(p=>['  '+split(p),'    Market','      Busy (p='+v.chance+'% live [[#market]]): '+p.busy,'      Quiet (p=rest): '+p.quiet])
  ].join('\n')),
  'Every split faces the same Saturday. Change the chance from 0 to 1 below. This copy is independent of the timetable.',
  markdownBlock('volvelle-metrics','id: market\ntitle: Chance of a busy market\nChance = '+v.chance/100)
 ].join('\n\n')+'\n';
}
