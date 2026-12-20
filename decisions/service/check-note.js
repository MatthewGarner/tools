import {split,waiting} from '../../volvelle/buses-note.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {serviceSettings} from './robustness.js';

const departures=n=>n+(n===1?' departure':' departures');
const rides=n=>n+(n===1?' ride':' rides');
const names=items=>items.map(r=>r.name).join(', ').replace(/, ([^,]+)$/,' and $1');
const minimumForWait=v=>2*Math.ceil(120/v.wait);
export const wait=p=>p.service?'The longest average wait is '+waiting(p)+'.':(p.west?'East':'West')+' has no service.';
export const badge=({study:s})=>s.minimum?departures(s.minimum.total)+' for all '+s.selected.results.length:'No common split';
export const title=({study:s})=>s.minimum?split(s.minimum):'No common split';
export function reason({study:s,input:v}){
 if(!s.shown)return 'The wait limit alone needs '+departures(minimumForWait(v))+'. We can run at most '+s.limit+'.';
 if(!s.minimum)return 'We checked every split up to '+departures(s.limit)+'. '+split(s.shown)+' gives the highest shared target under the other limits. '+wait(s.shown);
 const proof=s.bound?'With fewer departures, the highest possible target is '+rides(s.bound.target)+'.':
  s.minimum.total===1?'We start at one departure.':'Fewer departures cannot meet the wait limit.';
 return departures(s.minimum.total)+(s.minimum.total===1?' is':' are')+' enough for all '+s.selected.results.length+' estimates. '+proof+' '+wait(s.minimum);
}
export function binding({study:{shown},input:v}){
 if(!shown)return '';
 const limits=shown.results.filter(r=>r.target===shown.target);
 const busy=limits.filter(r=>r.chance>=v.odds);
 const both=limits.filter(r=>r.chance<v.odds);
 if(!shown.target)return 'Even a one-ride target fails in '+names(limits)+'.';
 if(limits.length===1){
  const [e]=limits;
  return e.name+' caps the target at '+rides(shown.target)+'. '+(both.length?
   'A '+e.chance+'% busy chance falls below the '+v.odds+'% requirement, so the quiet day must reach the target too.':
   'The average is '+rides(e.plan.mean)+'. A higher whole target would exceed that average.');
 }
 return 'The ceiling of '+rides(shown.target)+' comes from '+[
  busy.length&&'the average in '+names(busy),both.length&&'quiet-day rides in '+names(both)
 ].filter(Boolean).join(' and ')+'.';
}
export function rules({input:v}){
 return 'Each estimate must average at least '+rides(v.target)+'. '+
  (v.odds===100?'Every possible day must reach that target. ':v.odds?'The chance of reaching it must be at least '+v.odds+'%. ':'There is no minimum chance. ')+
  (v.coverage?'Keep both average waits within '+v.wait+' minutes.':'The wait limit is off. A route may go unserved.');
}
export function assumptions({input:v}){
 return 'Added estimates keep their four values as the base changes. All rows use '+v.seats+' seats per trip and the same extra riders per trip ('+v.westGain+' West, '+v.eastGain+' East).';
}
export const method=[
 'We test each whole split from one to twelve departures against every estimate. A busy chance weights busy and quiet rides within that estimate only. We assign no probabilities to the estimates and never average across them.',
 'Choose the fewest departures that pass everywhere, then the smallest worst regret. Regret counts rides lost against the best split for that estimate and day with the same total and wait rule. Ignore days with zero chance. Ties favour the highest minimum average, then more service on the less frequent route, then fewer West departures.',
 'A whole ride target cannot exceed the average rounded down. If the required chance exceeds the chance of a busy market, the quiet day must meet the target too. The smallest of these ceilings across estimates limits each split.'
];
export function details({study:s,input:v}){
 if(!s.shown)return [];
 const p=s.shown;
 const regret=names(p.results.filter(r=>r.plan.regret===p.regret));
 const rows=[
  'For '+split(p)+', worst regret is '+rides(p.regret)+' ('+regret+'). The lowest average is '+rides(p.mean)+'.',
  ...p.results.map(({name,plan:r,chance,target})=>name+' · '+chance+'% × '+r.busy+' busy + '+(100-chance)+'% × '+r.quiet+' quiet = '+rides(r.mean)+' on average. '+r.odds+'% chance of '+v.target+'+. Maximum target '+target+'.')
 ];
 if(s.sameFleet&&s.minimum.total!==v.total)rows.push('Keeping '+departures(v.total)+', '+split(s.sameFleet)+' meets every estimate with the lowest worst regret ('+rides(s.sameFleet.regret)+').');
 return rows;
}

function section(m){
 const {study:s,input:v}=m;
 const header='## One timetable across demand estimates';
 const line=cells=>'| '+cells.join(' | ')+' |';
 const data=[line(['Estimate','West busy','West quiet','East','Busy chance']),'| --- | ---: | ---: | ---: | ---: |',
  ...[v,...v.estimates].map((e,i)=>line([s.selected.results[i].name,e.busy,e.quiet,e.east,e.chance+'%']))];
 const schedules=[s.selected];
 if(s.shown&&s.shown!==s.selected)schedules.push(s.shown);
 const results=[
  line(['Split','Estimate','Average rides','Chance of '+v.target+'+','Meets limits']),
  '| --- | --- | ---: | ---: | --- |',
  ...schedules.flatMap(p=>p.results.map(({name,plan:r})=>line([split(p),name,r.mean,r.odds+'%',r.meets?'Yes':'No'])))
 ];
 return [
  header,'The first row uses the base estimate. Demand is measured at four departures on each route.',
  data.join('\n'),assumptions(m),rules(m),title(m)+'. '+reason(m),binding(m),
  results.join('\n'),...details(m),...method
 ].filter(Boolean);
}
export function demandNote(m){
 return [
  '# Saturday buses · demand check',...section(m),
  'For each route, adjust demand by the change in departures from four times the gain per trip, with a floor of zero. Rides are capped by that route’s seats. Average scheduled wait over four hours is 120 minutes divided by departures on the route.',
  '## Reopen the demand check',
  'Paste this note into Edit inputs on the Saturday buses page in Tools. Only the input block below is used.',
  markdownBlock('text',serviceSettings(m.input))
 ].join('\n\n')+'\n';
}
export function demandSection(m){
 return m.study?['The comparisons above use only the base estimate.',...section(m)]:[];
}
