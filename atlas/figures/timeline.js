import {views} from '../notation.js';
import {parse as parseTimeline,parseDate,STYLES} from '../../timeline/parse.js';
import {setConfig as setTimeline} from '../../timeline/edit-targets.js';
import {forecast,limitations,initialTarget} from '../../timeline/forecast/forecast.js';
import {render as drawTimeline} from '../../timeline/render.js';
import {appearance,intent} from './common.js';
import {setConfigLine} from '../../assets/config-line.js';
import {withForecast} from '../instruments-forecast.js';
import {timelineDiff,timelineDiffView} from '../../timeline/diff.js';

// Timeline allows a lane named “Style” or “Title”. Its native writer protects
// those milestones. Keep an inline aside when replacing an existing setting.
function timelineSetting(source,key,value){
 const raw=String(value??'').trim();
 if(!raw||/[\r\n]/.test(raw))return setTimeline(source,key,raw);
 const items=new Set(parseTimeline(source).items.map(i=>i.srcLine));
 const re=new RegExp('^'+key+'\\s*:','i'),lines=source.split('\n');
 const i=lines.findLastIndex((s,k)=>!items.has(k)&&re.test(s.trim()));
 if(i<0)return setTimeline(source,key,raw);
 lines[i]=setConfigLine(lines[i],key,raw,re);
 return lines.join('\n');
}
const timeline={
 toolName:'Timeline',label:'Forecast',name:'Delivery forecast',
 question:'Will the evidence be ready for the review?',
 body:'The retention analysis and the invitation audit can run in parallel. We need both before we can make a recommendation at the end of February.',
 caption:'Ranges show median and 90th percentile finish dates. The fixed meeting gives us a deadline for preparing the decision.',
 guide:'Use a date range for a forecast. Add [fixed] to a calendar event and [lead: 3d] for the time needed to prepare.',
 source:`title: Evidence for the February review
today: 2027-01-05
style: field
Discovery: Retention analysis 2027-02-16 .. 2027-02-22
Trust: Invitation audit 2027-02-19 .. 2027-02-25
Team: Review meeting 2027-02-26 [fixed] [lead: 3d]`,
 forecastFields:['level','target'],
 editForecast(f,key,value){
  if(f.view!=='forecast')throw Error('Choose the Forecast view first.');
  const next={...f};
  if(value==='')delete next[key];
  else if(key==='level')next.level=/^\d+$/.test(value)?Number(value):NaN;
  else{
   const day=Date.parse(value);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==value)
    throw Error('Use a calendar date as YYYY-MM-DD.');
   next.target=day/86400000;
  }
  return next;
 },
 settings:[...appearance,'style','font','today','verdict'],setting:timelineSetting,
 views:views.timeline,
 diff:({m:before},{m},label)=>timelineDiffView(timelineDiff(before,m),label),
 inspect(f,asOf,comparing=false){
  const p=forecast(f.source,parseDate(asOf)??undefined),m=p.model;
  const view=f.view==='forecast'?'forecast':m.style,warnings=[...m.warnings];
  if(view==='review'&&!comparing)warnings.push('Review needs a baseline. Showing current dates only.');
  if(view==='forecast'){
   p.target=Number.isInteger(f.target)&&f.target>=p.today&&f.target<=parseDate('9999-12-31')?f.target:initialTarget(p);
   p.level=[50,60,70,75,80,85,90,95].includes(f.level)?f.level:80;
   if(f.target!=null&&p.target!==f.target)warnings.push('Forecast date outside the available range. Showing the default target.');
   warnings.push(...limitations(p));
  }
  return {m,p,view,warnings};
 },
 setView(f,id){
  if(id==='forecast')return {...f,view:id};
  if(!STYLES.includes(id))throw Error('Choose a Timeline view.');
  const {view,target,level,...rest}=f;
  return {...rest,source:timelineSetting(f.source,'style',id)};
 },
 render(f,ctx,{m,p,view}=timeline.inspect(f,ctx.today)){
  const mode=intent(ctx,600);
  const field=drawTimeline(m,{...ctx,today:p.today,intent:mode},ctx.diff,{edit:false,intent:mode});
  return view==='forecast'&&p.valid?withForecast(field,p,ctx):field;
 }
};
export default timeline;
