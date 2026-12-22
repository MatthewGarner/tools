import {parse,STATUS_LABEL} from '../../roadmap/parse.js';
import {workRows,changeWork,reviewWork} from './roadmap-model.js';
import {el} from './review.js';
import {selection,fields} from './selection.js';
export {css} from './selection.js';

export const inline='Edit work →';
export const slide=true;
export const start=selection({
 name:'Roadmap',noun:'Work item',parse,
 empty:'Add work in Edit source.',
 rows:source=>workRows(parse(source)),
 initial:items=>items.find(row=>row.item.waiters.length),
 editing({selected:{item,key,horizons},context,grid,change}){
  for(const [title,value] of [
   ['Needs',item.needRefs.join(', ')],
   ['Needed by',item.waiters.map(it=>it.title).join(', ')],
   ['Bet',item.bet?.name],
   ['Condition',item.cond&&item.cond.when+' '+item.cond.name]
  ]){
   if(!value)continue;
   const p=el(context,'p');el(p,'b',title+' · ');el(p,'span',value);
  }
  const {field,dirty,values}=fields(grid,change);
  field('title','Title',item.title);
  field('status','Status',item.status??'',[['','No status'],...Object.entries(STATUS_LABEL)]);
  field('lane','Lane',item.lane);
  field('horizon','Horizon',horizons[item.h],horizons.map(h=>[h,h]));
  field('note','Note',item.note??'').parentElement.className='wide';
  return {dirty,revise:source=>changeWork(source,key,values())};
 },
 summary:reviewWork
});
