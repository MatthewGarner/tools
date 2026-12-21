import {test} from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../decision-start.js';
import {weights,budgets,tables} from '../what-if.js';
import * as solver from '../units.js';

const offers=(i,w=1,k=1)=>({c:[['Variable',w],['Fixed',k]],i:i.map(row=>[...row,1])});
test('only crossings that change first place are shown, including the second switch',()=>{
  const s=start('offers'),study=weights(s,0);
  assert.deepEqual(study.cuts,[
    {at:'2',below:['Remote team'],tie:['Remote team','Local agency'],above:['Local agency']},
    {at:'4',below:['Local agency'],tie:['Design studio','Local agency'],above:['Design studio']}
  ]);
  // Remote and Studio cross at 10/3, while Local leads both.
  assert.equal(study.suggest,3);
  assert.equal(study.score(3).score,7.875);
  assert.deepEqual([0,2,3,4,5].map(x=>study.score(x).band),[0,1,2,3,4]);
  assert.deepEqual(weights(s,1).cuts.map(c=>c.at),['4','4.5']);
});
test('distinct rivals can reach a common tie without all leading either side',()=>{
  const {cuts,now}=weights(offers([['A',1,3],['B',2,2],['C',3,1],['D',1,3]],0.1,0.1),0);
  assert.deepEqual(cuts,[{at:'0.1',tie:['A','B','C','D'],below:['A','D'],above:['C']}]);
  assert.deepEqual(now.leaders,cuts[0].tie);
  assert.equal(now.score,2);
});
test('non-terminating crossings stay exact and a small positive weight is never silently rounded to a tie',()=>{
  const study=weights(offers([['A',1,2],['B',4,1]]),0);
  assert.match(study.cuts[0].at,/^1\/3 /);
  assert.deepEqual(study.score(0.333333333333).leaders,['A']);
  assert.deepEqual(study.score(0.333333333334).leaders,['B']);
  assert.throws(()=>study.score(1e-13),/decimal places/);
  const tiny=weights(offers([['A',1,2],['B',2,1]],1e-12,1e-12),0);
  assert.equal(tiny.cuts[0].at,'0.000000000001');
  const large=weights(offers([['A',1,2],['B',2,1]],12345678.9,12345678.9),0);
  assert.equal(large.cuts[0].at,'12345678.9');
});
test('a tie at zero has no left side, and zero total has no score',()=>{
  const rows=[['A',1,2],['B',2,2]];
  const s=weights(offers(rows,0),0);
  assert.deepEqual(s.cuts,[{at:'0',tie:['A','B'],below:[],above:['B']}]);
  assert.equal(s.now.band,0);
  assert.equal(s.score(1).band,1);
  const empty=weights(offers(rows,0,0),0);
  assert.deepEqual(empty.cuts,[]);
  assert.equal(empty.now.score,null);
  assert.deepEqual(empty.score(empty.suggest).leaders,['B']);
});
test('no switch for parallel ties or an all-round winner',()=>{
  for(const rows of [[['A',1,2],['B',1,2]],[['A',1,2],['B',3,3]]]){
    const s=weights(offers(rows),0);
    assert.deepEqual(s.cuts,[]);
    assert.deepEqual(s.score(0).leaders,s.score(1e12).leaders);
  }
});

const solve=s=>solver.planUnits(solver.readUnitsLink(s).units);
test('a smaller budget may replace work, and a larger one may add it without paying twice for a prerequisite',()=>{
  const s=start('capacity'),study=budgets(s,solve(s),solver);
  assert.equal(study.now.value,74000);
  const less=study.preview(10),more=study.preview(14);
  assert.deepEqual(less.added,[2]);
  assert.deepEqual(less.removed,[3]);
  assert.equal(less.value,63000);
  assert.deepEqual(more.indices,[0,1,2,3]);
  assert.equal(more.value,89000);
  assert.equal(more.weeks,14);
  assert.equal(more.exact,true);
  assert.deepEqual(study.preview(1).indices,[]);
  assert.throws(()=>study.preview(0),/zero weeks/);
});
test('medians, gaps in source rows and transitive dependencies match a full run',()=>{
  const s={u:{c:4,i:[['A','£10k','2',''],['','','',''],['B','£20k','1-4','A'],['C','£40k-£80k','1','B']]}};
  const study=budgets(s,solve(s),solver);
  assert.deepEqual(study.needs,[[],[0],[1]]);
  const p=study.preview(5);
  const full=solve({u:{...s.u,c:5}});
  assert.deepEqual(p.indices.map(i=>study.labels[i]),full.items.filter(r=>r.inPlan).map(r=>r.name));
  assert.equal(p.value,full.items.filter(r=>r.inPlan).reduce((t,r)=>t+r.value,0));
});
test('a search cap is surfaced, invalid prerequisites and mixed currencies block the comparison',()=>{
  const s=start('capacity'),r=solve(s);
  const capped={...solver,bestPlan(...args){const seq=solver.bestPlan(...args);args.at(-1).exact=false;return seq;}};
  assert.equal(budgets(s,r,capped).preview(12).exact,false);
  s.u.i[1][1]='$48k';
  assert.throws(()=>budgets(s,solve(s),solver),/one currency/);
  s.u.i[1][3]='Unknown';
  assert.throws(()=>budgets(s,solve(s),solver),/prerequisites/);
});
test('only the active table enters the links, and neither preview mutates the original',()=>{
  const s={...start('offers'),u:{i:[['Private capacity']]},o:['Private order']};
  const [a,b]=tables(s,1,4);
  assert.equal(a.c[1][1],3);
  assert.equal(b.c[1][1],4);
  assert.doesNotMatch(JSON.stringify([a,b]),/Private/);
  const u=start('capacity',{i:[['Private scores']],o:['Private order']});
  const [current,preview]=tables(u,0,10);
  assert.equal(current.u.c,12);
  assert.equal(preview.u.c,10);
  assert.doesNotMatch(JSON.stringify([current,preview]),/Private/);
  assert.equal(tables({...s,i:Array(101).fill(s.i[0])},0,3),null);
});
