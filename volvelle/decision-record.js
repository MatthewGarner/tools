// Records are ordinary Markdown followed by the independent tree it describes.
// A historical amount always comes from that tree, never today's links.
import {workshopSubject} from '../assets/workshop-brief.js';
import {scanFences} from '../assets/figure-fence.js';
import {standaloneDecision,outcome} from './metric-decision.js';
import {instructions,standalonePlan} from './decision-options.js';
import {parse,markdown,appendResult} from './diagrams/model.js';

const ensure=(ok,message)=>{if(!ok)throw Error(message)};
const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
const literal=s=>clean(s).replace(/([\\`*_{}[\]()<>#+!|~$^&=-])/g,'\\$1');
const read=s=>s.replace(/\\(.)/g,'$1');
const date=d=>/^[1-9]\d{3}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const forecast='volvelle-forecast';
const eol=text=>text.match(/\r\n?|\n/)?.[0]||'\n';
const join=(before,paragraphs)=>before+('\n\n'+paragraphs.filter(Boolean).join('\n\n')+'\n').replaceAll('\n',eol(before));
const scan=text=>scanFences(text,info=>{
 const lang=info.trim();
 if(lang===forecast||lang==='volvelle tree'||lang==='volvelle-tree')return {tool:lang};
});
const number=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:12});
export const amount=(n,unit)=>unit==='1'?number.format(n*100)+'%':
 /^[£$€¥]$/.test(unit)?(n<0?'−':'')+unit+number.format(Math.abs(n)):number.format(n)+' '+unit;


// A reviewed workshop finding stays beside the dated choice. Only these
// plain fields travel. No source block, file name, participants or links.
function workshopFields(method){
 const subject=workshopSubject(method);
 return {subject,finding:'Finding',qualification:'Limits',concern:'Concern',response:'Response',
  ...(subject==='Question'&&{stress:'What if'})};
}
function workshopLines(workshop,made){
 if(!workshop)return '';
 const {method,prepared}=workshop;
 const fields=workshopFields(method);
 ensure(fields.subject,'Choose a group estimate, a premortem risk or a pairwise ranking.');
 ensure(!workshop.stress||fields.stress,'Only group estimates can include your scenarios.');
 ensure(date(prepared)&&prepared<=made,
  'Choose a decision date on or after the finding was prepared.');
 const lines=['**Workshop judgement** · '+method+' · '+prepared];
 for(const [key,label] of Object.entries(fields)){
  const value=clean(workshop[key]);
  if(!value&&key==='stress')continue;
  ensure(value,'Complete the workshop finding, concern and response.');
  ensure(!/https?:|www\.|\/(?:gauge|premortem|duel|rank)\/?(?:\?\S*)?#|\[\[|\]\]|@|[\p{Cf}\p{Cc}]/iu.test(value),
   'Remove links, contact details and control characters from the workshop summary.');
  lines.push('- '+label+' · '+literal(value));
 }
 return lines.join('\n');
}

function pastWorkshop(lines,i){
 // Start immediately above this record's Inputs used. A neighbouring
 // claim or another decision with the same title cannot supply its detail.
 while(i>0&&!lines[i-1].text.trim())i--;
 const end=i;
 while(i>0&&lines[i-1].text.startsWith('- '))i--;
 const match=/^\*\*Workshop judgement\*\* · ([^·]+) · (\d{4}-\d\d-\d\d)$/.exec(lines[i-1]?.text);
 if(!match||!date(match[2])||!workshopSubject(match[1]))return;
 const workshop={method:match[1],prepared:match[2]};
 const fields=workshopFields(workshop.method);
 for(const [key,label] of Object.entries(fields)){
  if(i===end&&key==='stress')break;
  // Records made before December 2026 call a ranked option a contender.
  const names=label==='Option'?[label,'Contender']:[label];
  const prefix=names.map(name=>'- '+name+' · ').find(p=>i<end&&lines[i].text.startsWith(p));
  if(!prefix)return;
  workshop[key]=read(lines[i++].text.slice(prefix.length));
 }
 if(i===end)return {workshop};
}

// Compare the exact input address and branch. A similar label in another
// note, a moved branch or an ambiguous duplicate is never an automatic match.
const refName=r=>literal(r.name)+' · ';
const refSource=r=>literal(r.note+'#'+r.id);
const inputLine=r=>'- '+refName(r)+literal(amount(r.current,r.unit))+' ('+r.mode+', '+refSource(r)+')';
function pastInputs(lines,end,entry){
 const rows=[];
 let n=end-8;
 while(n>0&&!lines[n].text.trim())n--;
 while(n>=0&&lines[n].text.startsWith('- '))rows.push(lines[n--].text);
 if(lines[n]?.text!=='Inputs used')return {inputs:[]};
 const inputs=entry.refs.flatMap(r=>{
  const prefix='- '+refName(r),suffix=', '+refSource(r)+')';
  const found=rows.filter(line=>line.startsWith(prefix)&&line.endsWith(suffix));
  if(found.length!==1)return [];
  const value=found[0].slice(prefix.length,-suffix.length).match(/^(.+) \((live|pinned)$/);
  if(!value)return [];
  return [{name:r.name,source:read(refSource(r)),then:read(value[1]),mode:value[2],current:amount(r.current,r.unit),nowMode:r.mode}];
 });
 return {inputs,...pastWorkshop(lines,n)};
}

export function recordDecision(text,entry,{made,review,action,reason,criterion,chance,event,workshop}){
 ensure(entry.now&&!entry.unverified,'Resolve the live inputs first.');
 ensure(date(made)&&date(review)&&made<review,'Choose a decision date and a later review date.');
 const {now,source,currency}=entry,chosen=now.options.find(o=>o.label===action);
 ensure(chosen,'Choose an action.');
 ensure(clean(reason)&&clean(criterion),'Describe your reasoning and what would change your mind.');
 const plan=instructions(source).plans.get(action);
 const inputs=entry.refs.map(inputLine);
 const forecastBlock=clean(chance)||clean(event);
 if(forecastBlock)ensure(clean(event)&&/^\d{1,3}(?:\.\d{1,2})?$/.test(clean(chance)),'Give a chance from 0 to 100 and a verifiable event.');
 const money=n=>literal(amount(n,currency));
 const draft=join(text,[
  '## '+literal(entry.title)+' · '+made,
  'Expected values at the time · '+now.options.map(o=>literal(o.label)+' '+money(o.value)).join(' · ')+'.',
  'Model · '+literal(now.choice)+'. '+(chosen.best?'Selected one of the leading options.':'The choice gives up '+money(Math.abs(now.value-chosen.value))+' in expected value.'),
  workshopLines(workshop,made),
  inputs.length&&'Inputs used\n'+inputs.join('\n'),
  '**Choice** · '+literal(action)+'\n\n**Reason** · '+literal(reason)+'\n\n**Reconsider if** · '+literal(criterion)+'\n\n**Decision** · '+made+' · Review on '+review,
  standaloneDecision(entry),
  forecastBlock&&markdown(forecast,'as-of: '+made+'\nyes: '+clean(event)+'\nforecast '+made+' '+clean(chance)+'% for '+review),
  plan&&standalonePlan({now:{choice:action},plan,source})
 ]);
 // An open fence or HTML comment at the end of the original note can
 // swallow the new tree. Refuse to create an invisible record.
 ensure(records(draft,entry).some(r=>r.block.index>=text.length),'Close any unfinished Markdown blocks and check the saved choice.');
 return draft;
}

export function records(text,entry){
 const {blocks,lines}=scan(text),result=[];
 for(const [i,block] of blocks.entries()){
  if(block.figure.tool===forecast)continue;
  let end=block.start;
  while(end&&!lines[end-1].text.trim())end--;
  const lead=lines.slice(Math.max(0,end-7),end).map(l=>l.text).join('\n');
  const match=/^\*\*Choice\*\* · (.+)\n\n\*\*Reason\*\* · (.+)\n\n\*\*Reconsider if\*\* · (.+)\n\n\*\*Decision\*\* · (\d{4}-\d\d-\d\d) · Review on (\d{4}-\d\d-\d\d)$/.exec(lead);
  if(!match)continue;
  const [,choice,reason,criterion,made,review]=match;
  ensure(!block.figure.source.includes('[['),'A decision record cannot include live or pinned links.');
  const before=outcome(block.figure.source,false);
  if((before.model.title||before.model.root.label)!==entry.title||before.model.currency!==entry.currency||!!before.model.min!==!!entry.min)continue;
  const matching=before.options.filter(o=>literal(o.label)===choice);
  const action=matching.length===1&&matching[0];
  ensure(action&&date(made)&&date(review)&&made<review,'Check the recorded dates and choice at line '+(block.start+1)+'.');
  const next=blocks[i+1];
  let prediction;
  if(next?.figure.tool===forecast&&!text.slice(block.after,next.index).trim()){
   const model=parse(forecast,next.figure.source);
   const row=model.rows.find(r=>r.made===made&&r.target===review);
   if(row)prediction={block:next,row,event:model.yes};
  }
  result.push({block,before,action,...pastInputs(lines,end,entry),reason:read(reason),criterion:read(criterion),made,review,prediction});
 }
 return result;
}

export function reviewDecision(text,entry,record,{when,evidence,reflection,judgement,status}){
 ensure(entry.now&&!entry.unverified,'Resolve the live inputs first.');
 const saved=records(text,entry).find(r=>r.block.index===record.block.index);
 ensure(saved&&saved.block.figure.source===record.block.figure.source&&saved.action.label===record.action.label,'Reopen the latest record.');
 const {made,before,action,prediction}=saved;
 ensure(date(when)&&when>=(prediction?.row.recorded||made),'Choose a real review date on or after the decision and any recorded outcome.');
 ensure(clean(evidence)&&clean(reflection),'Record the evidence and your reasoning.');
 ensure(['Yes','No','Unsure'].includes(judgement),'Assess the original choice on the evidence available then.');
 let scored='';
 if(status){
  ensure(prediction&&!prediction.row.recorded,'This forecast cannot be scored again.');
  const {block,row}=prediction;
  ensure(clean(evidence).length<=190,'Use up to 190 characters of evidence to fit the forecast. Put more detail in your assessment.');
  const updated=appendResult(block.figure.source,{target:row.target,status,recorded:when,evidence:clean(evidence)});
  const score=parse(forecast,updated).rows.find(r=>r.target===row.target);
  scored=score.loss==null?'Forecast void.':'Forecast · '+row.percent+'% · '+status+' · squared error '+score.loss+'.';
  // Keep the author's exact fence and existing line endings.
  const original=text.slice(block.index,block.after),lines=original.split(/(\r\n?|\n)/);
  const revised=updated.split('\n');
  for(let j=0;j<block.body.length;j++)if(block.body[j].code!==revised[j])lines[2*j+2]=block.body[j].prefix+revised[j];
  lines.splice(-1,0,block.indent+revised.at(-1),eol(original));
  text=text.slice(0,block.index)+lines.join('')+text.slice(block.after);
 }
 const now=entry.now.options.find(o=>o.label===action.label),money=n=>literal(amount(n,entry.currency));
 const check=now?'Selected option · '+money(action.value)+' then · '+money(now.value)+' now.':'The original option is absent from today’s model.';
 const draft=join(text,[
  '### Review · '+when+' · '+literal(entry.title),
  'Decision on '+made+' · '+literal(action.label)+'. Model then · '+literal(before.choice)+'. Model now · '+literal(entry.now.choice)+'.',
  check+(now?' These are model estimates.':''),
  'Evidence · '+literal(evidence),scored,
  'Was the original call sound given what we knew? '+judgement+'. '+literal(reflection)
 ]);
 // An unfinished fence after the original record can hide the review.
 const sentinel='~~~check-review\n~~~';
 ensure(scanFences(draft+'\n'+sentinel,i=>i==='check-review'?{}:null).blocks.at(-1)?.index===draft.length+1,'Close unfinished Markdown blocks before adding the review.');
 return draft;
}

// Matching definitions alone do not guarantee comparable events. Keep lead
// times separate and require the author to inspect the group before use.
export function forecastGroups(notes){
 const groups=new Map();
 for(const [path,text] of notes){
  for(const {figure} of scan(text).blocks){
   if(figure.tool!==forecast)continue;
   const model=parse(forecast,figure.source);
   for(const row of model.rows){
    const days=(Date.parse(row.target)-Date.parse(row.made))/86400000;
    const key=JSON.stringify([model.yes,days]);
    if(!groups.has(key))groups.set(key,{event:model.yes,days,rows:[],targets:new Set(),repeats:new Set()});
    const g=groups.get(key);
    if(g.targets.has(row.target))g.repeats.add(row.target);
    g.targets.add(row.target);g.rows.push({...row,path});
   }
  }
 }
 return [...groups.values()].map(g=>{
  const valid=g.rows.filter(r=>r.loss!=null&&!g.repeats.has(r.target));
  const bins=new Map();
  for(const row of valid){
   const bin=bins.get(row.percent)||{yes:0,n:0};
   bin.n++;if(row.status==='yes')bin.yes++;
   bins.set(row.percent,bin);
  }
  // An editorial minimum for displaying counts, never a significance test.
  const ready=valid.length>=20&&bins.size>=2&&bins.size<=32&&[...bins.values()].every(b=>b.n>=5);
  const chart=ready?markdown('volvelle-calibration',[
   'title: '+g.event,...[...bins].map(([p,b])=>p+'% = '+b.yes+' / '+b.n)
  ].join('\n')):'';
  return {...g,count:valid.length,brier:valid.length?valid.reduce((s,r)=>s+r.loss,0)/valid.length:null,chart};
 });
}
