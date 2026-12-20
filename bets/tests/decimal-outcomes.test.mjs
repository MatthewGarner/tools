import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';

function result(payoff,odds=100){
  const model=parse('Group\n  One: stake 0.1, odds 0%, payoff 0\n  Two: stake 0.2, odds 0%, payoff 0\n  Three: stake 0, odds '+odds+'%, payoff '+payoff);
  assert.deepEqual(model.warnings,[]);
  return simulate(model,{nsim:1024,keepRuns:true});
}

test('a fixed fractional break-even is not a loss, even on a mixed win/loss path',()=>{
  const even=result('0.3'), uncertain=result('0.3',50);
  for(const s of ['independent','shared']){
    assert.equal(even.scenarios[s].pLoss,0);
    assert.equal(even.scenarios[s].p50,0);
    const outcomes=new Set(uncertain.runs[s]);
    assert.deepEqual(outcomes,new Set([-.3,0]));
    assert.ok(uncertain.scenarios[s].pLoss>.4&&uncertain.scenarios[s].pLoss<.6);
  }
});

test('a genuine loss survives both the integer grid and a wide decimal scale',()=>{
  for(const [payoff,expected] of [['0.299999',-.000001],['0.29999999999999993',-7e-17]]){
    const r=result(payoff);
    for(const s of ['independent','shared']){
      assert.equal(r.scenarios[s].pLoss,1);
      assert.equal(r.scenarios[s].p50,expected);
    }
  }
  const tiny=simulate(parse('Group\n  Main: stake 10000, odds 100%, payoff 10000\n  Extra: stake 0.00000000000000001, odds 100%, payoff 0'),{nsim:32});
  assert.equal(tiny.portfolio.p50,-1e-17);
});
