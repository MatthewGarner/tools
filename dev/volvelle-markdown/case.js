import {parse} from '../../case/parse.js';
import {labelFor} from '../../case/labels.js';
import {briefSections,changeBrief,reviewBrief} from './case-model.js';
import {el} from './review.js';
import {selection,fields} from './selection.js';
export {css} from './selection.js';

const choices=options=>options.map(v=>[v,v?v[0].toUpperCase()+v.slice(1):'Unstated']);
const select={status:choices(['open','decided','parked']),basis:choices(['','observation','assumption','model','judgement'])};

export const inline='Edit brief →';
export const start=selection({
 name:'Decision brief',noun:'Section',parse,
 empty:'Add a question in Edit source.',
 rows:source=>briefSections(parse(source)),
 editing({selected:{key,record,keys,model},context,grid,change,update}){
  const {field,dirty,values}=fields(grid,change);
  const review=key==='review';
  if(record.kind==='review'){
   for(const name of ['change','implication','decision'])if(record[name]){
    const line=el(context,'p');
    el(line,'b',labelFor(name,'review')+' · ');
    el(line,'span',record[name]);
   }
   if(!record.change&&!record.implication&&!record.decision)el(context,'p',record.label);
  }
  if(key==='scope'&&model.question)el(context,'p',model.question);
  if(record.kind==='claim')el(el(context,'p'),'span','A basis describes how you know this. Links stay in the source and are never fetched.');
  if(review){
   const last=model.reviews.at(-1);
   if(last)el(context,'p','Last review · '+[last.date,last.label,last.decision].filter(Boolean).join(' · '));
   el(el(context,'p'),'span','Add a dated entry. The original decision and earlier reviews stay in place.');
   update.textContent='Add review to draft';
  }
  for(const name of keys){
   const label=labelFor(name,review?'review':record.kind==='claim'?'claim':'option');
   const value=record[name==='review-by'?'reviewBy':name]??'';
   const short=['date','owner','review-by'].includes(name);
   const input=field(name,label,value,select[name]??(short?'input':'textarea'));
   if(!short&&!select[name])input.rows=2;
   if(!select[name]&&!(name==='headline'||name==='label'&&(review||record.kind==='claim')||
      name==='date'||name==='owner'))input.parentElement.className='wide';
  }
  return {dirty,revise:source=>changeBrief(source,key,values())};
 },
 summary:reviewBrief
});
