import {scanFences} from '../../assets/figure-fence.js';
import {parse as readTree} from '../../tree/parse.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {records,amount} from '../../volvelle/decision-record.js';
import {outcome} from '../../volvelle/metric-decision.js';
import {openReview,assess,signed} from '../../volvelle/funding-review.js';
import {snapshot,validDate,limit,openRegister} from './model.js';

const literal=s=>s.replace(/\\(.)/g,'$1');
const forecast='volvelle-forecast';
const tree=tool=>tool==='volvelle-decision'||tool==='volvelle tree'||tool==='volvelle-tree';
const expected=before=>before.options.map(o=>o.label+' '+amount(o.value,before.model.currency)).join(' · ');

// Only inspect review prose outside examples, YAML, comments and code.
function prose(lines,blocks){
 const rows=lines.map(l=>l.text);
 const marker=rows[0];
 if(marker==='---'||marker==='+++'){
  const end=rows.findIndex((r,i)=>i&&(r===marker||marker==='---'&&r==='...'));
  if(end>0)rows.fill('',0,end+1);
 }
 for(const b of blocks)rows.fill('',b.start,b.end+1);
 let comment=false;
 return rows.map(s=>{
  if(/^\s*<!--/.test(s))comment=true;
  if(!comment)return s;
  if(s.includes('-->'))comment=false;
  return '';
 });
}
function choice(block,lead,text,lines){
 const {source}=block.figure;
 const pinned=/^## (\d{4}-\d\d-\d\d) · (Launch|Wait|Run the pilot) · Pinned\n\n([^\n]+)\n\nReview on (\d{4}-\d\d-\d\d)\.\n\nWe assumed /.exec(lead);
 if(pinned){
  const before=outcome(source,false);
  if(before.model.title!=='Launch or wait?'||before.model.currency!=='£'||
     before.options.map(o=>o.label).join('|')!=='Launch|Wait')throw Error('The saved reading club tree does not match this record.');
  const [,made,action,reason,due]=pinned;
  return {kind:'launch',title:'Paid reading club',made,due,choice:action,reason:literal(reason),expected:expected(before)};
 }
 if(!lead.includes('**Decision** · '))return;
 // Isolate this saved tree. A broken live reference elsewhere cannot rewrite
 // or hide a past decision, and private input paths do not enter the register.
 const model=block.figure.tool==='volvelle-decision'?outcome(source,false).model:readTree(source);
 const title=model.title||model.root?.label;
 const snippet=text.slice(lines[Math.max(0,block.start-9)].index,block.after);
 const [record]=records(snippet,{title,currency:model.currency,min:model.min,refs:[]});
 if(!record)throw Error('Check the choice, reason, dates and reconsideration condition beside the saved tree.');
 return {kind:'linked',title,made:record.made,due:record.review,choice:record.action.label,
  reason:record.reason,condition:record.criterion,expected:expected(record.before)};
}

function addReviews(plain,found,skip){
 for(const [i,line] of plain.entries()){
  const heading=/^### Review · (\d{4}-\d\d-\d\d) · (.+)$/.exec(line);
  if(!heading)continue;
  const [,when,title]=heading;
  const key=literal(plain[i+2]||'');
  const matches=found.filter(({record:r,line})=>line<=i&&r.kind==='linked'&&
   r.title===literal(title)&&key.startsWith('Decision on '+r.made+' · '+r.choice+'. Model then · '));
  const answer=plain[i+10]?.match(/^Was the original call sound given what we knew\? (Yes|No|Unsure)\. (.+)$/)||
   plain[i+8]?.match(/^Was the original call sound given what we knew\? (Yes|No|Unsure)\. (.+)$/);
  const evidence=/^Evidence · (.+)$/.exec(plain[i+6]);
  if(matches.length!==1||!validDate(when)||when<matches[0].record.made||!answer||!evidence){
   skip(i+1,'Review could not be matched to one dated choice. The choice remains separate.');
   continue;
  }
  const item=matches[0];
  if(item.record.reviewed>=when){skip(i+1,'An earlier or repeated review does not replace the latest assessment.');continue}
  item.record=snapshot({...item.record,reviewed:when,answer:answer[1],evidence:literal(evidence[1]),reflection:literal(answer[2])});
 }
}

function funding(text,plain,blocks,skip){
 const review=openReview(text);
 if(!review.previous)throw Error('Funding proposal only. Confirm the funded set and record dated receipts in Funding review.');
 if(!review.verified&&!blocks.some(b=>b.figure.tool==='text'&&b.figure.source.startsWith('Funding decision')))
  throw Error('Restore the chosen set or the recorded funding terms before comparing receipts.');
 const {date,values}=review.previous;
 const histories=blocks.filter(b=>b.figure.tool==='text'&&b.figure.source.startsWith('Funding outcomes · '));
 const latest=histories.pop(),start=plain.lastIndexOf('## Funding review · '+date,latest.start);
 if(start<0)throw Error('Missing dated funding review.');
 const section=plain.slice(start,latest.start).join('\n');
 const answer=/^Given what we knew then, would we fund the same set\? \*\*(Yes|No|Still unsure)\*\*$/m.exec(section);
 const evidence=/^Evidence · (.+)$/m.exec(section),next=/^Next time · (.+)$/m.exec(section);
 if(!answer||!evidence||!next)throw Error('Check the funding judgement and its evidence.');
 for(const b of histories)skip(b.start+1,'Earlier cumulative receipts. The latest funding review already includes them.');
 const result=assess(review,values);
 return {line:start+1,record:snapshot({kind:'funding',title:review.title,made:date,
  choice:result.rows.map(r=>r.label).join(', '),answer:answer[1],evidence:literal(evidence[1]),next:literal(next[1]),
  pending:result.rows.filter(r=>!r.closed).map(r=>r.label).join(', '),closed:result.count,
  actual:signed(result.actual,review.unit),expected:signed(result.expected,review.unit)})};
}

export function inspect(input){
 const text=input.replace(/^\uFEFF/,'');
 if(text.trimStart().startsWith('{')){
  const saved=openRegister(text);
  return {found:saved.entries.map(record=>({record})),skipped:[],asOf:saved.asOf};
 }
 const {blocks,lines}=scanFences(text,info=>({tool:info.trim()}));
 const plain=prose(lines,blocks),found=[],skipped=[];
 const skip=(line,reason)=>skipped.push({line,reason});
 const trial=blocks.find(b=>b.figure.tool==='text'&&/^Funding (trial|decision|outcomes)/.test(b.figure.source));
 if(trial){
  try{found.push(funding(text,plain,blocks,skip))}catch(e){skip(trial.start+1,e.message)}
 }
 let previousEnd=0;
 for(const b of blocks){
  const leadStart=Math.max(previousEnd,b.start-14);
  previousEnd=b.end+1;
  if(found.length>limit)throw Error('Use fewer records in one file.');
  const {tool,source}=b.figure;
  try{
   if(tool===forecast){
    const model=parse(forecast,source);
    for(const row of model.rows){
     const result=row.recorded?{recorded:row.recorded,result:row.status,evidence:row.evidence}:{};
     found.push({line:b.start+1,record:snapshot({kind:'forecast',title:model.yes,made:row.made,
      due:row.target,chance:row.percent,...result})});
    }
   }else if(tree(tool)){
    const lead=plain.slice(leadStart,b.start).join('\n').trim();
    const record=choice(b,lead.slice(Math.max(0,lead.lastIndexOf('## '))),text,lines);
    if(record)found.push({line:b.start+1,record:snapshot(record)});
   }
  }catch(e){skip(b.start+1,e.message)}
 }
 addReviews(plain,found,skip);
 if(!found.length&&!skipped.length)skip(null,'No dated decision, confirmed funding review or forecast found.');
 return {found,skipped};
}
