// A register is a collection of independent observations. Reopening one
// must not need a vault, a source file name or a current linked calculation.
import {LIMIT as fundingLimit} from '../../bets/funding.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {forecastGroups} from '../../volvelle/decision-record.js';
import {markdownBlock} from '../../assets/markdown-block.js';

export const limit=250;
const format='tools-decision-register';
function require(ok,message='Check this register entry.'){
 if(!ok)throw Error(message);
}
export function validDate(value){
 return typeof value==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&
  new Date(value).toISOString().slice(0,10)===value;
}
function text(value){
 require(typeof value==='string'&&value.trim()&&!/[\r\n\0]/.test(value)&&value.length<=4096);
 return value;
}
function date(value){
 require(validDate(value),'Choose a real date.');
 return value;
}
export function forecastSource(r,asOf=r.recorded||r.made){
 const lines=['as-of: '+asOf,'yes: '+r.title,'forecast '+r.made+' '+r.chance+'% for '+r.due];
 if(r.recorded&&r.recorded<=asOf)lines.push('result '+r.due+' '+r.result+' on '+r.recorded+' | '+r.evidence);
 return lines.join('\n');
}

// An allowlist at both edges. Never serialise source locations, unresolved
// references, the note surrounding a record, or cached scores.
export function snapshot(r){
 const row={kind:r.kind,title:text(r.title),made:date(r.made)};
 if(r.kind==='funding'){
  require(Number.isInteger(r.closed)&&r.closed>=1&&r.closed<=fundingLimit);
  Object.assign(row,{choice:text(r.choice),closed:r.closed,expected:text(r.expected),actual:text(r.actual),
   pending:r.pending?text(r.pending):'',answer:text(r.answer),evidence:text(r.evidence),next:text(r.next)});
  require(['Yes','No','Still unsure'].includes(row.answer));
 }else{
  row.due=date(r.due);
  require(row.made<row.due,'The review or target date must follow the original date.');
  if(r.kind==='forecast'){
   require(typeof r.chance==='number'&&Number.isFinite(r.chance));
   row.chance=r.chance;
   if(r.recorded!=null){
    require(['yes','no','void'].includes(r.result));
    Object.assign(row,{recorded:date(r.recorded),result:r.result,evidence:text(r.evidence)});
   }else require(r.result==null&&r.evidence==null);
   parse('volvelle-forecast',forecastSource(row));
  }else{
   require(r.kind==='linked'||r.kind==='launch');
   Object.assign(row,{choice:text(r.choice),reason:text(r.reason),expected:text(r.expected)});
   if(r.kind==='linked')row.condition=text(r.condition);
   if(r.reviewed!=null){
    require(r.kind==='linked'&&date(r.reviewed)>=r.made&&['Yes','No','Unsure'].includes(r.answer));
    Object.assign(row,{reviewed:r.reviewed,answer:r.answer,evidence:text(r.evidence),reflection:text(r.reflection)});
   }
  }
 }
 return Object.freeze(row);
}
export function saveRegister(rows,asOf){
 require(rows.length&&rows.length<=limit);
 return JSON.stringify({format,version:1,asOf:date(asOf),entries:rows.map(snapshot)},null,2)+'\n';
}
export function openRegister(input){
 const data=JSON.parse(input);
 require(data?.format===format&&data.version===1&&Array.isArray(data.entries)&&data.entries.length>0&&
  data.entries.length<=limit,'Choose a saved Tools decision register.');
 return {asOf:date(data.asOf),entries:data.entries.map(snapshot)};
}

// A shared title and date never grant permission to replace a judgement.
// Repeated forecast targets stay visible so every one can be excluded.
export function additions(items,rows){
 const key=r=>JSON.stringify([r.kind,r.title,r.made,r.due]);
 const seen=new Set(items.map(i=>key(i.record)));
 const exact=new Set(items.map(i=>JSON.stringify(i.record)));
 const available=[],skipped=[];
 for(const item of rows){
  const r=item.record;
  if(r.kind!=='forecast'&&exact.has(JSON.stringify(r))){
   skipped.push(item.origin+' · Identical record already included.');continue;
  }
  const notice=!seen.has(key(r))?'':r.kind==='forecast'?
   'Repeated event and target. Both forecasts are excluded if added together.':
   'Same title and date as another entry. Adding keeps both copies.';
  available.push({...item,notice});
  seen.add(key(r));exact.add(JSON.stringify(r));
 }
 return {available,skipped};
}

export function stateOn(row,asOf){
 if(row.made>asOf)return 'future';
 if(row.kind==='funding')return row.pending?'pending':'reviewed';
 if(row.recorded<=asOf||row.reviewed<=asOf)return 'reviewed';
 return row.due<asOf?'overdue':row.due===asOf?'today':'upcoming';
}
export const inQueue=state=>['overdue','today','pending'].includes(state);

function groups(rows,asOf){
 return forecastGroups(new Map(rows.map(([key,r])=>
  [key,markdownBlock('volvelle-forecast',forecastSource(r,asOf))])));
}
// Grouping and duplicate detection precede manual selection. Deselecting
// one prediction must never make a repeated target eligible for scoring.
export function candidates(entries,asOf){
 const predictions=[...entries.entries()].filter(([,r])=>r.kind==='forecast'&&r.made<=asOf);
 return groups(predictions,asOf).map(group=>({
  event:group.event,days:group.days,
  rows:group.rows.map(row=>({...row,
    exclude:group.repeats.has(row.target)?'Repeated target date':row.status==='void'?'Void':
     row.loss==null?'No result by this date':''}))
 }));
}
export function compare(entries,asOf,group,selected){
 // Recheck the whole group first. A later import can introduce a
 // duplicate target even if the previously selected rows look unchanged.
 const active=candidates(entries,asOf).find(g=>g.event===group.event&&g.days===group.days);
 require(active,'The comparison changed. Review the group again.');
 const eligible=active.rows.filter(r=>!r.exclude&&selected.has(r.path));
 require(eligible.length>=2&&eligible.length===selected.size,'Select at least two distinct resolved forecasts from the same group.');
 const matches=groups(eligible.map(r=>[r.path,entries[r.path]]),asOf);
 const result=matches[0];
 require(matches.length===1&&result.event===group.event&&result.days===group.days&&result.count===eligible.length,
  'The comparison changed. Review the group again.');
 return result;
}
