import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan,ripple} from '../../volvelle/ripple.js';
import {draftSource} from './draft.js';
import {editQuestion,validatePlan,reviewPlan} from './plan-model.js';

const source=`title: Service hours
today: 2027-01-11
decision demand:
  question: Is there demand?
  owner: Support
  signal: Customers per hour
  enough: At least 12 // minimum
  answer-by: 2027-01-20
  assume: no 2027-01-22

decision COVER:
  when: demand
  question: Can we staff it?
  owner: Operations
  signal: Staff available
  enough: Two people  // rota

NOW
  Service: Check demand [done]
NEXT
  Service: Open [if demand and cover]
  Service: Close [unless demand]`;
const load=s=>plan(s,'2027-01-11');
const model=load(source);

test('edit a conditional question during a rehearsal, retaining the assumption, gate, comments and history',()=>{
 const rehearsal=ripple(model,new Map([['demand','yes'],['cover','yes']]),'cover');
 assert.equal(rehearsal.active.size,2);
 const next=editQuestion(source,model,rehearsal.d.key,{enough:'Three people'});
 validatePlan(load(next),model);
 assert.equal(next,source.replace('Two people','Three people'));
 assert.doesNotMatch(next,/answer:/);
 assert.equal(ripple(load(next)).active.size,0);
 assert.match(reviewPlan(model,load(next)),/unchanged/);
});

test('changing the question fields is atomic and a draft cannot introduce a broken dependency',()=>{
 assert.throws(()=>editQuestion(source,model,'cover',{enough:'Three',owner:'A // B'}),/owner/);
 assert.throws(()=>editQuestion(source,model,'demand',{'answer-by':'2027-02-31'}),/answer-by/);
 assert.throws(()=>validatePlan(load(source.replace('when: demand','when: missing')),model),/missing/);
 assert.throws(()=>validatePlan(load(''),model),/question/);
 const more=editQuestion(source,model,'cover',{reading:'One person',owner:'Scheduling'});
 assert.match(more,/reading: One person/);
 assert.match(more,/owner: Scheduling/);
 assert.match(more,/when: demand/);
});

test('distinguish explicit answer changes from editing the evidence around an existing receipt',()=>{
 const text=source.replace('  assume: no 2027-01-22','  answer: yes 2027-01-18 -- 15 customers');
 const before=load(text);
 assert.match(reviewPlan(model,before),/changes recorded answers/);
 const next=editQuestion(text,before,'demand',{learn:'Count customers'});
 assert.match(next,/answer: yes 2027-01-18 -- 15 customers/);
 assert.match(reviewPlan(before,load(next)),/unchanged/);
});

test('a plan returned from elsewhere keeps its ID and view in the note',()=>{
 const figure={tool:'paths',id:'review',view:'ripple'};
 const copy='```volvelle paths view=ripple\n'+source+'\n```';
 assert.equal(draftSource(copy,figure),source);
 assert.throws(()=>draftSource(copy.replace('ripple','plans'),figure),/view differs/);
 assert.throws(()=>draftSource(copy.replace('paths','paths id=other'),figure),/ID/);
});
