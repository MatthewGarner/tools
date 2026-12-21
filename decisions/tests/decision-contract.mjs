import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculateNotes,sensitivityNotes} from '../../dev/volvelle-package/calculate.js';
import {calculationsIn,resolveCalculations,standaloneDecision,followUpChoices} from '../../volvelle/metric-decision.js';
import {structureModel} from '../structure-model.js';
import {shift} from './fixtures/shift.mjs';

const report=markdown=>calculateNotes({Shift:markdown}).figures[0];
const observed=n=>shift.replace('Count = 9','Count = '+n);
function edit(markdown){
 const notes=new Map([['Shift',markdown]]);
 const entries=resolveCalculations(new Map([['Shift',calculationsIn(markdown)]]));
 return {entry:entries[0],entries,notes,path:'Shift'};
}

test('a visual change, handwritten Markdown, agent report and detached copy all agree',()=>{
 const original=edit(shift.replace(']]): 1',']]): 2'));
 assert.equal(original.entry.now.choice,'Agency');
 const preview=structureModel(original).preview({action:'edit',index:0,option:'Local',win:'1'});
 assert.equal(preview.markdown,shift);
 // Nine ready days at one hour, one short day at six. Outsourcing averages
 // (1 + 3 + 6 + 6) / 4. The pin holds despite a new ten-hour quote.
 const expected=[
  {label:'Local',value:1.5,best:true},
  {label:'Agency',value:2,best:false},
  {label:'Outsource',value:4,best:false}
 ];
 assert.deepEqual(preview.now.options,expected);
 const agent=report(shift);
 assert.equal(agent.verified,true);
 assert.equal(agent.unit,'hours');
 assert.equal(agent.goal,'min');
 assert.equal(agent.baseline.choice,'Agency');
 assert.deepEqual(agent.current,{choice:'Local',value:1.5,options:expected});
 assert.deepEqual(agent.inputs.map(r=>[r.mode,r.id,r.saved,r.current,r.latest]),[
  ['live','ready',.25,.9,.9],['pinned','agency',2,2,10]
 ]);
 const copy=report(standaloneDecision(edit(shift).entry));
 assert.deepEqual(copy.inputs,[]);
 assert.equal(copy.unit,'hours');
 assert.equal(copy.goal,'min');
 assert.deepEqual(copy.current,agent.current);
});

test('the same objective governs the initial choice and the choice after a shortage',()=>{
 // Enumerate ten equally likely days, without the solver's probability arithmetic.
 // Minimising uses Reserve (6), maximising uses Overtime (8).
 for(let n=0;n<=10;n++){
  for(const [goal,fallback] of [['min',6],['max',8]]){
   const current=report(observed(n).replace('min:',goal+':')).current;
   const totals=[n+(10-n)*fallback,20,40];
   const best=goal==='min'?Math.min(...totals):Math.max(...totals);
   assert.ok(Math.abs(current.value-best/10)<1e-12,goal+' at '+n);
   for(const [i,option] of current.options.entries()){
    assert.ok(Math.abs(option.value-totals[i]/10)<1e-12,option.label);
    assert.equal(option.best,totals[i]===best,goal+' at '+n+' for '+option.label);
   }
  }
 }
});

test('a break-even chance withholds both plans without erasing genuine differences below display precision',()=>{
 // 0.8 × 1 + (1 − 0.8) × 6 is exactly two hours. A binary rounding
 // residue used to recommend Local and activate its plan.
 const tied=observed(8).replace('Choose',`plan: Local | Book | Check | Review
plan: Agency | Call | Pay | Review
plan: Outsource | Write | Wait | Review
Choose`);
 const answer=report(tied);
 assert.equal(answer.current.choice,'Tie · Local / Agency');
 assert.equal(answer.plan,undefined);
 const range=sensitivityNotes({Shift:tied},{note:'Shift',ranges:[{id:'ready',row:'Count',low:7,high:9}]});
 assert.equal(range.baseline.gap,0);
 assert.deepEqual(range.rows[0].cases.map(c=>c.result.choice),['Agency','Local']);
 assert.ok(range.markdown,range.chartIssue);
 for(const [quote,choice,step] of [['1.999999','Agency','Call'],['2.000001','Local','Book']]){
  const near=report(tied.replace('2 pinned',quote+' pinned'));
  assert.equal(near.current.choice,choice);
  assert.equal(near.plan[0],step);
 }
});

test('equivalent follow-up choices stay tied inside a winning option',()=>{
 const nested=shift.replace('Reserve: 6\n      Overtime: 8',`Reserve
        Quick (p=80%): 1
        Delayed (p=rest): 6
      Overtime: 2`);
 const {model,result}=edit(nested).entry.now;
 const short=model.root.children[0].children[1];
 assert.deepEqual(followUpChoices(short,result).map(c=>c.label),['Reserve','Overtime']);
});

test('a shared setup cannot hide the difference between two distinct fixed quotes',()=>{
 // The quoted values are adjacent doubles, but both totals round to 12.
 for(const [goal,choice] of [['min','One'],['max','Two']])for(const setup of ['',': 10']){
  const terms=goal+': hours\nChoose'+setup+'\n  One: 2\n  Two: 2.0000000000000004';
  assert.equal(report(markdownBlock('volvelle-decision',terms)).current.choice,choice);
 }
});

test('an invalid live observation cannot be exported or presented as verified',()=>{
 for(const bad of [observed(11),observed(-1),shift.replace('10 days','0 days'),shift.replace('9 days','9 hours')]){
  const decision=report(bad);
  assert.equal(decision.verified,false);
  assert.ok(decision.inputs[0].issue);
  assert.equal(decision.current,null);
  assert.throws(()=>standaloneDecision(edit(bad).entry),/unverified/);
 }
});
