// A worked example built entirely from portable blocks. Markdown is the
// editable model. Sliders replace just one literal in the same text.
import {markdownBlock} from '../assets/markdown-block.js';
import {calculationsIn,resolveCalculations,standaloneDecision} from './metric-decision.js';
import {decimal} from './metrics.js';
import {instructions,standalonePlan} from './decision-options.js';

const metric=text=>markdownBlock('volvelle-metrics',text);
const template=[
 metric(`id: members
title: Paid members
Members = Readers * Conversion
Readers = {readers} people
Conversion = {conversion}`),
 metric(`id: setup
title: Launch costs
Setup = {setup} £`),
 ...['strong','weak'].map((id,i)=>metric(`id: ${id}
title: ${i?'Weak':'Strong'} retention
Surplus = Contribution - Setup
Contribution = Members * Margin
Members = 800 people live [[#members]]
Margin = ${i?'{low}':'{high}'} £/people
Setup = 48000 £ live [[#setup]]`)),
 metric(`id: renewal
title: Chance of strong retention
Chance = {chance}`),
 markdownBlock('volvelle-decision',`title: Launch or wait?
currency: £
test: {accuracy}% | {specificity}% | {cost}
plan: Launch | Open paid enrolment | Run reading circles | Review renewals
plan: Wait | Keep the waiting list | Interview readers | Revisit the offer
Offer the club?
  Launch
    Retention
      Strong (p=60% {pin} [[#renewal]]): 48000 live [[#strong]]
      Weak (p=rest): -24000 live [[#weak]]
  Wait: 0`)
].join('\n\n');

// A payment is one original member's paid month. The mean number of
// payments is dimensionless. The linked output is therefore £/people,
// exactly the unit the strong case multiplies by its projected audience.
export const pilotCohort={start:'2026-02',monthly:15,counts:[100,75,60,50,43,36,32,29,26,21,16,12]};
const retention=metric([
 'id: cohort',
 'title: Reading club · {start} cohort',
 'Margin = Payments per joiner * Net per payment',
 'Payments per joiner = Payments / Month 1',
 'Net per payment = {monthly} £/people',
 'Payments = First half + Second half',
 'First half = Q1 + Q2',
 'Second half = Q3 + Q4',
 ...Array.from({length:4},(_,i)=>[
  'Q'+(i+1)+' = Month '+(i*3+1)+' + Months '+(i*3+2)+' and '+(i*3+3),
  'Months '+(i*3+2)+' and '+(i*3+3)+' = Month '+(i*3+2)+' + Month '+(i*3+3)
 ]).flat(),
 ...pilotCohort.counts.map((_,i)=>'Month '+(i+1)+' = {paid'+(i+1)+'} people')
].join('\n'));
const cohortLink=' live [[#cohort]]';
const direct='Margin = {high} £/people';
const linked=retention+'\n\n'+template.replace(direct,direct+cohortLink);

function validateCohort({start,monthly,counts}){
 if(!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(start)||start.startsWith('0000'))throw Error('Choose a valid starting month.');
 if(!Number.isFinite(monthly)||monthly<0)throw Error('Enter a non-negative monthly contribution.');
 if(!Array.isArray(counts)||counts.length!==12)throw Error('Enter all 12 monthly counts.');
 for(const [i,n] of counts.entries()){
  if(!Number.isSafeInteger(n)||n<0)throw Error('Use whole, non-negative counts for each month.');
  if(i===0&&!n)throw Error('The first month needs at least one paying member.');
  if(i&&n>counts[i-1])throw Error('Month '+(i+1)+' cannot increase. Count only original members who kept paying.');
 }
}

const initial={
 readers:10000,conversion:0.08,setup:48000,high:120,low:30,chance:0.6,
 accuracy:80,specificity:80,cost:2000,pin:'live'
};
const field=/\{(\w+)\}/g;
export const example=template.replace(field,(_,name)=>initial[name]);
// Captures point at exactly the editable literals, including repeated
// amounts and probabilities. A different equation must never be passed
// off under the worked example's captions.
const matchTemplate=text=>new RegExp('^'+text.split(field).map((part,i)=>i%2?
 '(?<'+part+'>'+(part==='pin'?'live|pinned':part==='start'?'\\d{4}-\\d{2}':'\\d+(?:\\.\\d+)?')+')':
 part.replace(/[.*+?^{}()|[\]\\$]/g,'\\$&').replaceAll('\n','\\r?\\n')
  .replace(/volvelle-(metrics|decision)\\r\?\\n/g,head=>head+
   '(?:(?:(?:ink|paper|accent|palette)|// volvelle\\.(?:body|display)-font): [^\\r\\n]+\\r?\\n)*')
).join('')+'\\s*$','d');
const pattern=matchTemplate(template),cohortPattern=matchTemplate(linked);
export const amount=n=>(n<=-.005?'−':'')+'£'+Math.abs(n).toLocaleString('en-GB',{maximumFractionDigits:2});
export const percent=n=>Number((n*100).toFixed(2))+'%';

// Keep the worked example's named inputs and units consistent with its
// prose. Free-form models can use the general linked decision editor.
export function launch(source){
 const match=pattern.exec(source)||cohortPattern.exec(source);
 if(!match)throw Error('Change the input numbers or the live or pinned probability in this example. Use the linked decision editor to change the equations.');
 const values={},spans=[];
 for(const [name,text] of Object.entries(match.groups)){
  const [offset,end]=match.indices.groups[name];
  const scale=name==='chance'||name==='conversion'?100:1;
  spans.push({name,scale,offset,length:end-offset});
  if(name==='start'){values.start=text;continue}
  if(name==='pin'){values.pin=text==='pinned';continue}
  const n=Number(text)*scale;
  if(n>Number.MAX_SAFE_INTEGER||n<0||name==='readers'&&!Number.isInteger(n)||
    ['conversion','chance','accuracy','specificity'].includes(name)&&n>100)
   throw Error('Use whole readers and percentages up to 100%. Check the size of your numbers.');
  values[name]=Number(n.toPrecision(15));
 }
 const cohort=values.start?{
  start:values.start,monthly:values.monthly,direct:values.high,
  counts:pilotCohort.counts.map((_,i)=>values['paid'+(i+1)])
 }:null;
 if(cohort)validateCohort(cohort);
 const entries=resolveCalculations(new Map([['',calculationsIn(source)]]));
 const error=entries.find(e=>e.error)?.error;
 if(error)throw Error(error);
 const decision=entries.at(-1),test=decision.experiment;
 if(!test||decision.unverified)throw Error('Restore the linked inputs and the test.');
 if(cohort){
  const {result,model}=entries[0];
  cohort.payments=model.rows.get('Payments').result.value;
  cohort.average=model.rows.get('Payments per joiner').result.value;
  values.high=result.value;
 }
 const members=entries.find(e=>e.model?.id==='members').result.value;
 return {source,entries,decision,test,values,members,spans,cohort};
}

export function change(model,changes){
 let text=model.source;
 for(const span of model.spans.toSorted((a,b)=>b.offset-a.offset)){
  const {name,offset,length,scale}=span;
  if(!Object.hasOwn(changes,name))continue;
  const value=changes[name];
  const literal=name==='start'?value:name==='pin'?(value?'pinned':'live'):decimal(Number((value/scale).toPrecision(15)));
  text=text.slice(0,offset)+literal+text.slice(offset+length);
 }
 return text;
}

// The direct amount stays in the link as its fallback. Disconnecting
// restores that exact input, preserving styles, line endings and other edits.
export function cohortSource(model,cohort){
 const {source}=model;
 if(!cohort){
  if(!model.cohort)return source;
  return source.slice(source.indexOf('```volvelle-metrics',1)).replace(cohortLink,'');
 }
 validateCohort(cohort);
 const inputs={start:cohort.start,monthly:cohort.monthly};
 cohort.counts.forEach((n,i)=>inputs['paid'+(i+1)]=n);
 if(model.cohort)return change(model,inputs);
 const prefix=retention.replace(field,(_,name)=>name==='start'?inputs.start:decimal(inputs[name]));
 const eol=source.includes('\r\n')?'\r\n':'\n';
 return (prefix+'\n\n').replaceAll('\n',eol)+source.replace(/Margin = [\d.]+ £\/people/,row=>row+cohortLink);
}

export function readingClubSample(){
 const baseline=launch(example);
 const earlier=launch(cohortSource(baseline,{start:'2025-01',monthly:15,counts:[100,92,85,79,73,68,63,58,53,48,43,38]}));
 const judgement=record(earlier,{date:'2027-01-15',action:'Launch',review:'2027-07-15',
  reason:'Use the first full cohort while we wait for a second year of renewals.'});
 return note(cohortSource(baseline,pilotCohort),[judgement]);
}

// Records are deliberately plain, independent copies. No live references,
// note paths or generated IDs can rewrite what was recorded earlier.
export function record(model,{date,action,reason,review}){
 const valid=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!valid(date)||!valid(review)||review<=date)throw Error('Give a valid decision date and a later review date.');
 if(!['Launch','Wait','Run the pilot'].includes(action))throw Error('Choose what you would actually do.');
 if(!reason.trim())throw Error('Record why you chose this action.');
 const {test,values,decision}=model;
 const literal=reason.trim().replace(/\s+/g,' ').replace(/([\\`*_{}[\]()<>#+!|~$^&=-])/g,'\\$1');
 const plan=action==='Run the pilot'?'' : standalonePlan({
  now:{choice:action},source:decision.source,plan:instructions(decision.source).plans.get(action)
 });
 return [
  '## '+date+' · '+action+' · Pinned',
  literal,
  'Review on '+review+'.',
  'We assumed '+values.readers+' readers, '+values.conversion+'% conversion and '+percent(test.p)+' chance of strong retention. The '+(values.pin?'pinned':'live')+' probability was used. Our first-year contributions per member were '+amount(values.high)+' and '+amount(values.low)+' against '+amount(values.setup)+' to launch.',
  model.cohort&&'The '+model.cohort.start+' cohort made '+model.cohort.payments+' payments at '+amount(model.cohort.monthly)+' net each. Monthly counts were '+model.cohort.counts.join(', ')+'.',
  'Launch was worth '+amount(test.now.expected)+' in expectation. Waiting was worth £0. A pilot costing '+amount(test.cost)+' with accuracy of '+values.accuracy+'% for strong and '+values.specificity+'% for weak retention was worth '+amount(test.evsi)+' before cost. Testing first gave '+amount(test.afterFee)+' after cost.',
  standaloneDecision(decision),plan
 ].filter(Boolean).join('\n\n');
}

export function note(source,records=[]){
 return ['# Should we launch a paid reading club?',
  'A fictional first-year decision. Waiting earns £0. Each reader can join once. Contribution is net of running costs. The pilot only informs the choice. Its fee includes any cost of delay.',
  ...records,
  '## Working model',
  'Only the linked figures below follow saved changes. The plan assumes an immediate choice. The test is an alternative to deciding now.',
  ...(source.includes(cohortLink)?['For strong retention we use one complete year of payments from the original members. Each pays at most once per month. Nobody rejoins. Net contribution per payment is constant. This sample sets the margin only. The chance of strong retention and the weak margin are separate assumptions.']:[]),
  source].join('\n\n')+'\n';
}
