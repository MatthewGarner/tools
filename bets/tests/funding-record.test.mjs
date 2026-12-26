import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFundingNote,editions,editionRules} from '../funding-inputs.js';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {candidates,chooseFunding,fundedModel} from '../funding.js';
import {explain,fundingRecord,riskReading} from '../funding-record.js';
import {blocks} from '../../volvelle/notation.js';
import bets from '../../volvelle/figures/bets.js';

const source=`title: Club editions
unit: £k
palette: sage
// Test internal assumptions first.
Publishing
  Licence: stake 2–4, odds 100%, payoff 0
  Translation: stake 4, odds 50%, payoff 40
    kill: Fewer than 100 orders by 2028-11-10
  Audio: stake 4, odds 90%, payoff 20
Growth
  Marketing: stake 10, odds 100%, payoff 36`;
const model=parse(source);
const solve=budget=>chooseFunding(candidates(model),{budget,firm:['3'],needs:[[1,0],[2,0]]});
const risk=result=>[result.best,result.next].filter(Boolean).map(set=>riskReading(simulate(fundedModel(set))));

test('the note preserves the original board and one independently editable Volvelle funded set',()=>{
  const result=solve(11);
  const readings=risk(result);
  assert.deepEqual(readings,[{independent:'5%',shared:'10%'},{independent:'0%',shared:'0%'}]);
  assert.equal(result.rows[0].reason,'Needed by 2 bets');
  const note=fundingRecord({source,model,result,risk:readings,reason:'Only after approval.'});
  assert.ok(note.includes(source));
  assert.ok(note.includes('| Translation | Optional | Licence | 4 | +16 |'));
  assert.match(note,/Only after approval/);
  assert.match(note,/Marketing.*\+£26k.*£1k less/);
  assert.match(note,/Independent bets 5% · Bets move together 10%/);
  assert.match(note,/40,000 runs/);
  const figures=blocks(note);
  assert.equal(figures.length,1);
  const f=figures[0];
  assert.equal(f.tool,'bets');
  const {m,p,warnings}=bets.inspect(f);
  assert.deepEqual(warnings,[]);
  assert.equal(m.unit,model.unit);
  assert.equal(m.palette,model.palette);
  assert.deepEqual(m.groups.map(g=>g.name),['Publishing']);
  assert.deepEqual(m.groups[0].bets.map(b=>b.name),['Licence','Translation','Audio']);
  assert.deepEqual(m.groups[0].bets[0].stake,[3,3]);
  assert.equal(m.groups[0].bets[1].kill.by,'2028-11-10');
  assert.equal(p.scoreableCount,3);
  assert.deepEqual(riskReading(p),readings[0]);
  assert.deepEqual(model,parse(source));
});

test('an empty decision keeps the candidates editable without implying that any were funded',()=>{
  const result=solve(0);
  const note=fundingRecord({source,model,result,risk:risk(result)});
  assert.doesNotMatch(note,/## Chosen set/);
  assert.match(note,/Keep the budget/);
  assert.match(note,/Independent bets 0% · Bets move together 0%/);
  assert.equal(blocks(note)[0].source,source);
  assert.match(explain(result,'£k').why,/No non-empty set/);
});

test('a selected heading with a colon keeps its context and a fence-like name cannot suppress the live figure',()=>{
  const raw='First\n  A: stake 3, odds 100%, payoff 1\nSecond: Region\n  ~~~: stake 4, odds 100%, payoff 100';
  const m=parse(raw);
  const result=chooseFunding(candidates(m));
  const note=fundingRecord({source:raw,model:m,result});
  const figures=blocks(note);
  assert.equal(figures.length,1);
  const {m:selected,warnings}=bets.inspect(figures[0]);
  assert.deepEqual(warnings,[]);
  assert.equal(selected.groups.find(g=>g.bets.length).name,'Second: Region');
  assert.deepEqual(selected.groups.flatMap(g=>g.bets.map(b=>b.name)),['~~~']);
});

test('same-named bets in different groups and fence-like text remain distinct and inert',()=>{
  const fence='\u0060'.repeat(4);
  const raw=`unit: days
First group
  Pilot | 1: stake 1, odds 100%, payoff 5
Second group
  Pilot | 1: stake 2, odds 100%, payoff 5
`+fence+'volvelle tree\n'+fence;
  const m=parse(raw);
  const result=chooseFunding(candidates(m),{budget:1,policies:['must','out']});
  const note=fundingRecord({source:raw,model:m,result,risk:null,reason:'Check\n'+fence+'volvelle tree'});
  assert.deepEqual(result.rows.map(r=>r.label),['First group / Pilot | 1','Second group / Pilot | 1']);
  assert.ok(note.includes('First group / Pilot \\| 1 | Required'));
  assert.ok(note.includes('Second group / Pilot \\| 1 | Excluded'));
  assert.equal(blocks(note).length,1);
  assert.equal(parse(blocks(note)[0].source).groups.length,1);
});

test('a funding note reproduces fixed choices and prerequisites without trusting the saved answer',()=>{
  for(const budget of [0,10,11,11.000001,17]){
    const result=solve(budget);
    const note=fundingRecord({source,model,result}).replace(/Expected net .+/, 'Expected net £90k.');
    const reopened=readFundingNote('Other prose\n'+note.replaceAll('\n','\r\n')+'\nMore comments');
    assert.equal(reopened.source,source);
    assert.deepEqual(chooseFunding(candidates(reopened.model),reopened.rules),result);
  }
  const original=chooseFunding(candidates(model),{budget:7,firm:[3],policies:['must','out','open','out']});
  const reopened=readFundingNote(fundingRecord({source,model,result:original}));
  assert.deepEqual(chooseFunding(candidates(reopened.model),reopened.rules),original);
});

test('a saved note restores a changed budget only from the explicit input blocks',()=>{
  const m=parse(editions);
  const result=chooseFunding(candidates(m),editionRules);
  assert.equal(result.best.net,27);
  const note=fundingRecord({source:editions,model:m,result});
  const {model:fresh,rules}=readFundingNote(note.replace('Budget = 11','Budget = 10').replace('stake 3,','stake 300,'));
  const revised=chooseFunding(candidates(fresh),rules);
  assert.equal(revised.best.net,26);
  assert.equal(revised.rows[0].stake,3);
  assert.equal(revised.best.selected[0].label,'Marketing');
  assert.throws(()=>readFundingNote(note+note),/Paste one/);
  assert.throws(()=>readFundingNote(note.replaceAll('Licence:','Rights:')),/order/);
  assert.throws(()=>readFundingNote(note.replaceAll('unit: £k','unit: days')),/unit/);
  assert.throws(()=>readFundingNote(note.replace('needs 1','needs 9')),/different/);
  assert.throws(()=>readFundingNote(note.replace('needs 1','needs 1,1')),/one copy/);
  assert.throws(()=>readFundingNote(note.replace('needs 1','needs 1,2')),/different/);
  assert.throws(()=>readFundingNote(note.replace('needs 1','may need 1')),/instruction/);
  assert.throws(()=>readFundingNote(note.replace('Budget = 11','Budget = NaN')),/budget/);
  assert.throws(()=>readFundingNote(note.replace('Budget = 11','Budget = 11\nExtra = 4')),/instruction/);
});
