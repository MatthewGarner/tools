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

const initial={
 readers:10000,conversion:0.08,setup:48000,high:120,low:30,chance:0.6,
 accuracy:80,specificity:80,cost:2000,pin:'live'
};
const field=/\{(\w+)\}/g;
export const example=template.replace(field,(_,name)=>initial[name]);
// Captures point at exactly the editable literals, including repeated
// amounts and probabilities. A different equation must never be passed
// off under the worked example's captions.
const pattern=new RegExp('^'+template.split(field).map((part,i)=>i%2?
 '(?<'+part+'>'+(part==='pin'?'live|pinned':'\\d+(?:\\.\\d+)?')+')':
 part.replace(/[.*+?^{}()|[\]\\$]/g,'\\$&').replaceAll('\n','\\r?\\n')
  .replace(/volvelle-(metrics|decision)\\r\?\\n/g,head=>head+
   '(?:(?:(?:ink|paper|accent|palette)|// volvelle\\.(?:body|display)-font): [^\\r\\n]+\\r?\\n)*')
).join('')+'\\s*$','d');
export const amount=n=>(n<=-.005?'−':'')+'£'+Math.abs(n).toLocaleString('en-GB',{maximumFractionDigits:2});
export const percent=n=>Number((n*100).toFixed(2))+'%';

// Keep the worked example's named inputs and units consistent with its
// prose. Free-form models can use the general linked decision editor.
export function launch(source){
 const match=pattern.exec(source);
 if(!match)throw Error('Change the input numbers or the live or pinned probability in this example. Use the linked decision editor to change the equations.');
 const values={},spans=[];
 for(const [name,text] of Object.entries(match.groups)){
  const [offset,end]=match.indices.groups[name];
  const scale=name==='chance'||name==='conversion'?100:1;
  spans.push({name,scale,offset,length:end-offset});
  if(name==='pin'){values.pin=text==='pinned';continue}
  const n=Number(text)*scale;
  if(n>Number.MAX_SAFE_INTEGER||n<0||name==='readers'&&!Number.isInteger(n)||
    ['conversion','chance','accuracy','specificity'].includes(name)&&n>100)
   throw Error('Use whole readers and percentages up to 100%. Check the size of your numbers.');
  values[name]=Number(n.toPrecision(15));
 }
 const entries=resolveCalculations(new Map([['',calculationsIn(source)]]));
 const error=entries.find(e=>e.error)?.error;
 if(error)throw Error(error);
 const decision=entries.at(-1),test=decision.experiment;
 if(!test||decision.unverified)throw Error('Restore the linked inputs and the test.');
 const members=entries[0].result.value;
 return {source,entries,decision,test,values,members,spans};
}

export function change(model,changes){
 let text=model.source;
 for(const span of model.spans.toSorted((a,b)=>b.offset-a.offset)){
  const {name,offset,length,scale}=span;
  if(!Object.hasOwn(changes,name))continue;
  const value=changes[name];
  const literal=name==='pin'?(value?'pinned':'live'):decimal(Number((value/scale).toPrecision(15)));
  text=text.slice(0,offset)+literal+text.slice(offset+length);
 }
 return text;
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
  source].join('\n\n')+'\n';
}
