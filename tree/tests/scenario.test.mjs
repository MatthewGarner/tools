import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate} from '../engine.js';
import {assumptions, averages, trialTree, solve, summary} from '../scenario.js';

const staffing=`Hire?
  Book cover: -500
    Demand
      Busy (p=60%): 2000
      Quiet (p=rest): 100
  Wait: 100
  Rotate: 250`;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' ≠ '+b);
const named=(fields,name,prob=false)=>fields.find(f=>f.node.label===name && !!f.prob===prob);

test('solve the staffing break-even and a simultaneous odds and cost target, without modifying the tree',()=>{
  const model=parse(staffing), saved=JSON.stringify(model);
  const fields=assumptions(model),busy=named(fields,'Busy',true), cost=named(fields,'Book cover');
  const trial=new Map([[busy,.25],[cost,-100]]);
  assert.deepEqual(averages(model),[740,100,250]);
  near(solve(model,new Map(),busy,250).x,(250+500-100)/(2000-100));
  assert.deepEqual(averages(trialTree(model,trial)),[475,100,250]);
  near(solve(model,trial,cost,650).x,650-(.25*2000+.75*100));
  near(solve(model,trial,busy,650).x,650/1900);
  near(solve(model,trial,named(fields,'Busy'),650).x,(650+100-.75*100)/.25);
  assert.equal(trial.get(cost),-100);
  assert.equal(JSON.stringify(model),saved);
});

test('the target can depend on costs shared by all options or a falling payoff as the chance rises',()=>{
  const model=parse(`Share costs: -20
  Pilot: -100
    Delayed (p=20%): -500
    Ready (p=rest): 300
  Wait: 10`), odds=assumptions(model)[0];
  const found=solve(model,new Map(),odds,-60);
  near(found.x,.3);
  assert.deepEqual(solve(model,new Map(),odds,200),{unreachable:true,low:180,high:-620,span:1});
  const trial=trialTree(model,new Map([[odds,.3]]));
  assert.deepEqual(averages(trial),[-60,-10]);
  const projected=summary(trial,evaluate(trial));
  assert.deepEqual(projected.values,[-60,-10]);
  assert.deepEqual([projected.p10,projected.p90],[-10,-10]);
  assert.equal(projected.ranged,false);
});

test('one fixed split respects explicit siblings and the remainder',()=>{
  const source=`Choice
  Offer
    Full (p=0.1): 500
    Part (p=0.3): 200
    None (p=rest): 0
  Wait: 0`;
  const model=parse(source),[full,part]=assumptions(model);
  const found=solve(model,new Map(),full,310);
  near(found.x,.5); near(found.high,410);
  assert.throws(()=>trialTree(model,new Map([[full,.75]])),/70%/);
  assert.throws(()=>trialTree(model,new Map([[full,.2],[part,.4]])),/per split/);
  const exact=parse(source.replace('p=rest','p=0.6')), [pin]=assumptions(exact);
  const trial=trialTree(exact,new Map([[pin,.4]]));
  // Full receives .4 and the other two share .6 in their original 1:2 ratio.
  near(averages(trial)[0],.4*500+.2*200);
  near(solve(exact,new Map(),pin,240).x,.4);
});

test('ranged calculations keep unedited ranges and use the original seeded engine',()=>{
  const model=parse(staffing.replace('60%','40-80%').replace('2000','1000 to 4000'));
  const [odds]=assumptions(model);
  const trial=trialTree(model,new Map([[odds,.5]]));
  const original=summary(model,evaluate(model));
  const run=summary(trial,evaluate(trial));
  const logMean=Math.exp(Math.log(2000)+.5*(Math.log(2)/1.6448536)**2);
  near(run.values[0],.5*(logMean+100)-500);
  near(averages(trial)[0],.5*(logMean+100)-500);   // the instant view and the runs agree
  assert.equal(run.ranged,true);
  assert.ok(run.p90>run.p10);
  assert.ok(original.values[0]>run.values[0]);
  assert.deepEqual(run,summary(trial,evaluate(trial)));
});

test('a later choice, zero impact and incomplete trees cannot produce a spurious target',()=>{
  const model=parse(`Go?
  Explore
    Build: 100
    Buy: 40
  Wait: 50`);
  const build=assumptions(model)[0];
  assert.throws(()=>solve(model,new Map(),build,80),/later decision/);
  assert.deepEqual(averages(trialTree(model,new Map([[build,20]]))),[40,50]);
  const tied=parse(staffing.replace('2000','100'));
  assert.throws(()=>solve(tied,new Map(),assumptions(tied)[0],0),/no measurable effect/);
  assert.throws(()=>assumptions(parse('Go?')),/at least two/);
  assert.throws(()=>assumptions(parse('Go?\n  Trial\n  Wait: 0')),/warnings/);
  assert.throws(()=>trialTree(model,new Map([[build,Infinity]])),/smaller amounts/);
});
