import test from 'node:test';
import assert from 'node:assert/strict';
import {startDecision} from '../starter.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';

const inputs={question:'Stay open later?',option:'Extend hours',alternative:'Keep hours',currency:'£',win:'900',loss:'-100',fixed:'300',chance:'60'};
const read=text=>resolveCalculations(new Map([['A new name',calculationsIn(text)]]));

test('a new decision is portable Markdown with a live estimate and a saved comparison',()=>{
 const text=startDecision(inputs);
 const [choice,estimate]=read(text);
 assert.equal(choice.title,inputs.question);
 assert.equal(choice.now.choice,inputs.option);
 assert.equal(estimate.result.value,.6);
 assert.deepEqual(choice.now.options.map(o=>o.value),[500,300]);
 const [changed]=read(text.replace('Chance = 0.6','Chance = 0.3'));
 assert.equal(changed.now.choice,inputs.alternative);
 assert.equal(changed.before.choice,inputs.option);
 assert.equal(changed.now.options[0].value,200);
 for(const chance of ['0','0.01','45.12','100']){
  const [e]=read(startDecision({...inputs,chance,currency:'€'}));
  assert.equal(e.now.model.currency,'€');
  assert.equal(e.before.choice,e.now.choice);
  assert.ok(Math.abs(e.now.options[0].value-(+chance*10-100))<1e-9);
 }
});

test('reject ambiguous choices and values instead of changing the decision',()=>{
 for(const change of [{alternative:inputs.option},{option:'Extend hours: 40'},{question:'Plan\n  Extra: 100'},{option:'Option (p=10%)'},{option:'  '},{win:'Infinity'},{loss:''},{chance:'0.001'},{chance:'101'},{chance:'-1'},{currency:'abc'}])
  assert.throws(()=>startDecision({...inputs,...change}),JSON.stringify(change));
});
