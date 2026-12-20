import {scanFences} from '../assets/figure-fence.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {markdown} from './diagrams/model.js';
import {fields,validate,limit,contenders} from './buses-model.js';

export const split=p=>p.west+' West / '+p.east+' East';
export const waiting=p=>p.wait===null?'No service':Number(p.wait.toFixed(1))+' min';
const title='Saturday buses · inputs';
const keys=Object.keys(fields);
export function settings(v){
 return [title,...keys.filter(key=>key!=='other'||v.other!==undefined).map(key=>fields[key][0]+' = '+v[key])].join('\n');
}

// Only the input block can change the worked calculation. Other prose,
// figures and saved results are independent copies, never applied as edits.
export function readValues(entries){
 const v={};
 for(const [key,value] of entries){
  if(!Object.hasOwn(fields,key)||Object.hasOwn(v,key))throw Error('Keep one value for each named input.');
  if(!/^\d+$/.test(value))throw Error(fields[key][0]+' needs a whole number.');
  v[key]=Number(value);
 }
 return validate(v);
}
export function inputLines(text){
 if(text.length>100000)throw Error('Paste just the Saturday buses inputs.');
 let source=text.trim();
 if(!source.startsWith(title)){
  const {blocks}=scanFences(source,info=>info.trim()==='text'?{tool:'text'}:null);
  const matches=blocks.map(b=>b.figure.source.trim()).filter(s=>s.startsWith(title));
  if(matches.length!==1)throw Error('Paste one Saturday buses input block or a note containing it.');
  source=matches[0];
 }
 const [header,...lines]=source.split(/\r\n?|\n/);
 if(header!==title)throw Error('Keep the Saturday buses heading.');
 return {header,lines:lines.filter(line=>line.trim())};
}
export function readSettings(text){
 return readValues(inputLines(text).lines.map(line=>{
  const [name,n,...extra]=line.split('=').map(s=>s.trim());
  if(extra.length||!n)throw Error('Use one name and one number on each input line.');
  return [keys.find(key=>fields[key][0]===name),n];
 }));
}

export function switchChart({input:v,allowed}){
 if(!allowed.length)return {why:'No split meets the current access rules.'};
 if(allowed.length===1)return {why:split(allowed[0])+' is the only split within the wait limit.'};
 const rows=allowed.length>6?contenders(allowed):allowed;
 if(rows.length===1)return {why:split(rows[0])+' leads at every chance of a busy market.'};
 if(rows.length>6)return {why:rows.length+' splits can lead or tie. This chart fits six. See all splits in the comparison.'};
 const why=(rows.length<allowed.length?'Showing the '+rows.length+' of '+allowed.length+' eligible splits that can lead or tie. ':'')+
  'Maximise average rides at this frequency'+(v.coverage?' within the wait limit':'')+'. The ride targets do not affect this comparison.';
 const source=[
  'title: Which split wins with '+v.total+(v.total===1?' departure?':' departures?'),
  '// '+why,'max: rides','chance: Busy '+v.chance+'% | Quiet',
  ...rows.map(r=>split(r)+' = '+r.busy+' | '+r.quiet)
 ].join('\n');
 return {source,why};
}

export function figures({input:v,plans,selected:p}){
 const frontier=[
  'title: Access and rides with '+v.total+(v.total===1?' departure':' departures'),
  '// Zero on the first axis leaves one route unserved. All splits are shown before applying any limits.',
  'max: Departures on the less frequent route','max: Expected rides',
  ...plans.map(row=>split(row)+' = '+row.service+', '+row.mean)
 ].join('\n');
 const scenarios=[
  'title: Saturday rides with '+split(p),'unit: rides',
  'Average = '+p.mean,'Busy market ('+v.chance+'%) = '+p.busy,
  'Quiet market ('+(100-v.chance)+'%) = '+p.quiet
 ].join('\n');
 return {frontier,scenarios};
}
function metric({input:v,selected:p}){
 return markdownBlock('volvelle-metrics',[
  'title: Expected rides with '+split(p),
  'Expected rides = Busy share + Quiet share',
  'Busy share = Busy rides * Busy chance','Quiet share = Quiet rides * Quiet chance',
  'Busy rides = '+p.busy+' rides','Quiet rides = '+p.quiet+' rides',
  'Busy chance = '+v.chance/100,'Quiet chance = One - Busy chance','One = 1'
 ].join('\n'));
}
export function proofText({input:v,minimum,proof}){
 const cap=minimum?minimum.total-1:limit;
 const scope=cap===1?'With one departure':'With up to '+cap+' departures';
 if(proof.reason==='one')return 'One departure is the smallest service we considered.';
 if(proof.reason==='wait')return 'To keep average waits at or below '+v.wait+' minutes, each route needs at least '+proof.required/2+' departures. That means '+proof.required+' in total.';
 if(proof.reason==='rides')return scope+', the highest average'+(v.coverage?' within the wait limit':'')+' is '+proof.ceiling+' rides. The target is '+v.target+'.';
 return scope+', splits that meet the '+(v.coverage?'average and wait limits':'average target')+' have at most a '+proof.ceiling+'% chance of reaching '+v.target+' rides. You asked for at least '+v.odds+'%.';
}
export function outcome({input:v,selected:p}){
 if(!p.access&&p.wait===null)return 'The '+(p.west?'East line':'West loop')+' has no service.';
 if(!p.access)return 'The longer average wait exceeds '+v.wait+' minutes.';
 if(p.mean<v.target)return 'The average falls short of '+v.target+' rides.';
 if(p.odds<v.odds)return 'The chance of reaching '+v.target+' rides falls short of '+v.odds+'%.';
 return v.coverage?'This split meets all three limits.':'This split meets both ride targets.';
}
export function comparison({best,robust,allowed}){
 if(!best)return 'No split can keep both waits within the limit.';
 if(allowed.length===1)return split(best)+' is the only split within the wait limit. Regret is zero because there is no alternative.';
 const lead=split(best)+(allowed.some(p=>p!==best&&p.mean===best.mean)?' shares the highest average':' leads on average');
 if(best===robust)return lead+' and minimises worst regret. It gives up at most '+best.regret+' rides.';
 return lead+'. '+split(robust)+' cuts worst regret from '+best.regret+' rides to '+robust.regret+'.';
}
export function note(model,{pair=[],limits=[],inputs=settings(model.input)}={}){
 const {input:v,selected:p,minimum,plans}=model;
 const {frontier,scenarios}=figures(model);
 const boundary=switchChart(model);
 const day=(name,w,e)=>name+' · West carries '+w.rides+' of '+w.demand+' requested rides. East carries '+e.rides+' of '+e.demand+'.';
 return [
  '# Saturday buses',
  'Choose a split for a fictional four-hour service before the market opens. We have at most '+limit+' departures.',
  '## '+split(p),
  p.mean+' expected rides. The chance of reaching '+v.target+' rides is '+p.odds+'%. '+outcome(model),
  'West has '+p.loop.capacity+' seats ('+waiting(p.loop)+'). East has '+p.line.capacity+' seats ('+waiting(p.line)+'). Times are average scheduled waits.',
  day('Busy market',p.loop.busy,p.line.busy),
  day('Quiet market',p.loop.quiet,p.line.quiet),
  markdown('volvelle-scenarios',scenarios),
  'Try another busy chance from 0 to 1 in this metric. The two ride totals already include the seat limits.',
  metric(model),
  ...pair,
  '## Same market, different splits',
  'Before applying ride targets, we compare the splits allowed by the wait rule. '+comparison(model),
  'We compare every split under the same two market conditions. More departures on the less frequent route shorten the longer average wait. Zero leaves one route unserved. The frontier includes all splits before applying the limits.',
  markdown('volvelle-frontier',frontier),
  'For each possible Saturday, regret counts rides lost against the best split '+(v.coverage?'within the wait limit ':'')+'for the same total. We take the larger loss. A day with zero chance does not count.',
  plans.map(r=>'- '+split(r)+' · '+r.busy+' busy, '+r.quiet+' quiet · '+r.odds+'% chance of target · '+(r.access?'worst regret '+r.regret+' rides':'outside wait limit')).join('\n'),
  '## When does the best split change?',
  boundary.why,
  ...(boundary.source?[markdown('volvelle-boundary',boundary.source)]:[]),
  '## Smallest service',
  'Average at least '+v.target+' rides and carry that many with at least '+v.odds+'% probability. '+(v.coverage?'Both routes must run, each with an average wait of at most '+v.wait+' minutes.':'There is no wait limit. A split can leave one route unserved.'),
  (minimum?split(minimum)+' meets the limits with '+minimum.total+(minimum.total===1?' departure.':' departures.'):'No split meets the limits within '+limit+' departures.')+' '+proofText(model),
  ...limits,
  '## Reproduce this comparison',
  'The diagrams above are independent snapshots. Paste this note into Edit inputs on the Saturday buses page in Tools to recalculate from the block below. Other edits stay in the note.',
  markdownBlock('text',inputs),
  'Start with each route’s demand at four departures on that route. Add or subtract the stated demand per departure, with a floor of zero. For each route, rides are the smaller of demand and seats per departure × departures. Spare seats cannot move between routes. Unserved demand is lost. Set Check waits to 0 to allow a route without service.',
  'Calculate both routes together for a busy and a quiet Saturday, then weight those totals by their probabilities. A regular four-hour service gives an average scheduled wait of 120 ÷ departures in minutes for random arrivals. This excludes delays and missed buses.',
  'Try every whole split up to '+limit+' departures. At the smallest feasible total, prefer more expected rides, then less worst regret, then shorter waits on the less frequent route, then fewer West departures.'
 ].join('\n\n')+'\n';
}
