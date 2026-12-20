import {parse,parseDate,dayToISO,fmtItemDay,isPointDate} from '../../timeline/parse.js';
import {forecast,scope} from '../../timeline/forecast/forecast.js';
import {decisionLead} from '../../timeline/lrm.js';
import {milestoneRows,changeMilestone,reviewDates,iso,startRange} from './timeline-model.js';
import {el} from './review.js';
import {selection,fields} from './selection.js';
export {css} from './selection.js';

export const inline='Edit dates →';
export const start=selection({
 name:'Timeline',noun:'Milestone',parse,
 empty:'Add a milestone in Edit source.',
 rows:source=>milestoneRows(parse(source)),
 editing({selected:{item,key,users},context,grid,change,figure}){
  const lead=decisionLead(item);
  for(const [name,value] of [
   ['After',item.afterRefs?.join(', ')],
   ['Used by',users.join(', ')],
   ['Decide by',lead&&dayToISO(lead.day)],
   ['Start by',item.startBy&&startRange(item)],
   ['Estimated finish',item.derived&&!item.startBy&&fmtItemDay(item)+' – '+fmtItemDay(item,'p90')],
   ['Forecast',figure.view==='forecast'&&[Number.isInteger(figure.target)&&figure.target>=parseDate('1000-01-01')&&figure.target<=parseDate('9999-12-31')&&'Target '+dayToISO(figure.target),
    figure.level&&figure.level+'% confidence'].filter(Boolean).join(' · ')]
  ]){
   if(!value)continue;
   const row=el(context,'p');el(row,'b',name+' · ');el(row,'span',value);
  }
  if(figure.view==='forecast'){
   const {through,left}=scope(forecast(figure.source));
   for(const note of through)el(context,'p',note+'.');
   for(const note of left)el(context,'p','Left out · '+note);
  }
  const {field,dirty,values}=fields(grid,change);
  field('label','Milestone name',item.label);
  if(item.status==='fixed'){
   const days=item.leadDays;
   field('lead','Decision lead',days?(days%7?days+'d':days/7+'w'):'').placeholder='e.g. 3d';
  }else field('started','Actual start',item.started===null?'':dayToISO(item.started)).placeholder='If observed';
  let hint;
  if(item.derived){
   field('takes','Duration · P50 to P90',item.rawDates).parentElement.className='wide';
   hint=item.startBy?'This is a start-by window. The deadline minus the duration gives the start date.':'The finish range follows the duration and the work it depends on.';
  }else if(isPointDate(item)){
   const fixed=item.status==='fixed';
   field('p50',fixed?'Fixed event date':'Completed on',iso(item,'p50')).parentElement.className='wide';
   hint=fixed?'The event date minus the lead time gives the decision date.':'This records when the work finished.';
  }else{
   const pair=el(grid,'div');pair.className='pair';
   pair.append(field('p50','P50 · median',iso(item,'p50')).parentElement,
    field('p90','P90 · 90%',item.single?'':iso(item,'p90')).parentElement);
   hint='Estimated chance of finishing by each date. Use YYYY-MM or YYYY-MM-DD.';
  }
  el(grid,'p',hint).className='wide sub';
  return {dirty,revise:source=>changeMilestone(source,key,values())};
 },
 summary:reviewDates
});
