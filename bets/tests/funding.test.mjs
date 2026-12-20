import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {LIMIT,candidates,chooseFunding,fundedModel,selectFunding} from '../funding.js';

const board=source=>candidates(parse('Bets\n'+source));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
const names=set=>set.selected.map(r=>r.label);
const projects=board(`  Licence: stake 3, odds 100%, payoff 0
  Translation: stake 4, odds 50%, payoff 40
  Audio: stake 4, odds 90%, payoff 20
  Marketing: stake 10, odds 100%, payoff 36`);
const needs=[[1,0],[2,0]];

test('a negative prerequisite unlocks two projects once, beating the higher standalone return',()=>{
  const saved=JSON.stringify(projects);
  const answer=chooseFunding(projects,{budget:11,needs});
  assert.deepEqual(names(answer.best),['Licence','Translation','Audio']);
  assert.equal(answer.best.net,27);
  assert.equal(answer.best.stake,11);
  assert.equal(answer.best.left,0);
  assert.equal(answer.count,6);
  assert.deepEqual(names(answer.next),['Marketing']);
  assert.equal(answer.gap,1);
  assert.equal(JSON.stringify(projects),saved);
});

test('hard choices include transitive prerequisites and preserve the option to leave funds unused',()=>{
  const chain=[[1,2],[2,0]];
  const result=chooseFunding(projects,{budget:15,policies:['open','must'],needs:chain});
  assert.equal(result.best.left,4);
  assert.deepEqual(names(result.best),['Licence','Translation','Audio']);
  assert.equal(result.next,null);
  const veto=chooseFunding(projects,{budget:15,policies:['out'],needs:chain});
  assert.deepEqual(names(veto.best),['Marketing']);
  assert.match(veto.rows[1].reason,/excluded Licence/);
  assert.throws(()=>chooseFunding(projects,{budget:10,policies:['open','must'],needs:chain}),/Raise the budget by 1/);
  assert.throws(()=>chooseFunding(projects,{budget:12,policies:['out','must'],needs:chain}),/requires “Licence”/);
  assert.throws(()=>chooseFunding(projects,{budget:12,needs:[...chain,[0,1]]}),/loop/);
  for(const link of [[1,1],[4,2],[0,-1],[1.5,0]])assert.throws(()=>chooseFunding(projects,{budget:12,needs:[link]}),/different bets/);
});

test('cash is an alternative, and equal net returns prefer lower stakes, fewer bets then source order',()=>{
  assert.equal(chooseFunding(projects,{budget:0}).best.size,0);
  const negative=chooseFunding(board('  A: stake 1, odds 40%, payoff 2'),{budget:1});
  assert.equal(negative.best.size,0);
  assert.equal(negative.next.size,1);
  const tie=board(`  A: stake 1, odds 50%, payoff 4
  B: stake 1, odds 50%, payoff 4
  C: stake 2, odds 50%, payoff 8
  D: stake 0, odds 50%, payoff 0
  E: stake 2, odds 100%, payoff 3`);
  const full=chooseFunding(tie,{budget:2});
  assert.deepEqual(names(full.best),['C']);
  assert.deepEqual(names(full.next),['A','B']);
  assert.equal(full.gap,0);
  const half=chooseFunding(tie,{budget:1});
  assert.deepEqual(names(half.best),['A']);
  assert.deepEqual(names(half.next),['B']);
  const only=chooseFunding(tie,{budget:2,policies:['open','out','out']});
  assert.deepEqual(names(only.best),['A']);
  const free=chooseFunding(board('  Reuse: stake 0, odds 100%, payoff 3'),{budget:0});
  assert.equal(free.best.net,3);
});

test('firm commitments respect exact decimal caps and reject unreliable inputs',()=>{
  const rows=board(`  A: stake 0.1, odds 50%, payoff 10
  B: stake 0.2, odds 50%, payoff 20`);
  assert.equal(chooseFunding(rows,{budget:'.30'}).best.stake,.3);
  assert.equal(chooseFunding(rows,{budget:'.299999'}).best.size,1);
  for(const budget of ['','abc','1.2.3','-1','1,2','0.0000009','9007199254740993'])
    assert.throws(()=>chooseFunding(rows,{budget}));
  const wide=board('  A: stake 1-2, odds 70%, payoff 10');
  assert.throws(()=>chooseFunding(wide,{budget:20}),/fixed/);
  const answer=chooseFunding(wide,{budget:1.5,firm:['1.37']});
  assert.equal(answer.best.stake,1.37);
  assert.equal(answer.best.left,.13);
  assert.deepEqual(fundedModel(answer.best).groups[0].bets[0].stake,[1.37,1.37]);
  assert.deepEqual(wide[0].bet.stake,[1,2]);
  assert.throws(()=>board(''),/one bet/);
  assert.throws(()=>board('  Missing: stake 50'),/warnings/);
  assert.throws(()=>board('  A: stake 1, odds 60%, payoff 0.001-100000'),/Narrow/);
});

test('mean return follows the engine’s clipped normals and positive lognormal, independently of the low-input stress',()=>{
  const rows=board(`  Normal: stake 1, odds 0-60%, payoff 0-120
  Log: stake 10, odds 40-60%, payoff 10-100
  Certain: stake 10, odds 100%, payoff 14`);
  // Independent integral using erfc and the standard normal density at the bounds.
  near(rows[0].gross,.30380796511438873*60.76212109243174);
  near(rows[1].gross,.5*Math.sqrt(1000)*Math.exp(.5*(Math.log(10)/(2*1.6448536))**2));
  const r=chooseFunding(rows,{budget:10});
  assert.deepEqual(names(r.best),['Normal']);
  assert.deepEqual(names(r.low),['Certain']);
  near(r.best.low,-1);
  const sim=simulate(fundedModel(r.best));
  assert.equal(sim.scoreableCount,1);
  assert.equal(sim.scenarios.independent.pLoss,sim.scenarios.shared.pLoss);
});

test('independent combinations oracle verifies all winners and runners up on varied dependency graphs',()=>{
  let state=4321;
  function pick(n){state=(state*16807)%2147483647;return state%n}
  for(let k=0;k<120;k++){
    const input=Array.from({length:7},(_,i)=>({i,stake:pick(10)+1,odds:pick(11)*10,payoff:pick(50)}));
    const rows=board(input.map(b=>'  Item '+b.i+': stake '+b.stake+', odds '+b.odds+'%, payoff '+b.payoff).join('\n'));
    const budget=pick(30),policies=rows.map(()=>['open','open','must','out'][pick(4)]);
    // Random topological order puts prerequisites before or after their users.
    const order=[];for(const {i} of rows)order.splice(pick(order.length+1),0,i);
    const needs=order.flatMap((i,j)=>order.slice(j+1).filter(()=>pick(5)===0).map(a=>[i,a]));
    let sets=[[]];
    for(const b of input)sets=[...sets,...sets.map(s=>[...s,b.i])];
    const valid=sets.map(set=>({set,
      spent:set.reduce((s,i)=>s+input[i].stake,0),
      score:set.reduce((s,i)=>s+input[i].payoff*input[i].odds-100*input[i].stake,0)
    })).filter(({set,spent})=>spent<=budget&&policies.every((p,i)=>p==='open'||(set.includes(i)===(p==='must')))&&
      needs.every(([i,j])=>!set.includes(i)||set.includes(j)));
    valid.sort((a,b)=>b.score-a.score||a.spent-b.spent||a.set.length-b.set.length||a.set.join('').localeCompare(b.set.join('')));
    const solve=()=>chooseFunding(rows,{budget,needs,policies});
    if(!valid.length){assert.throws(solve,/budget|excluded/);continue;}
    const result=solve();
    assert.equal(result.count,valid.length);
    assert.deepEqual(result.best.selected.map(r=>r.i),valid[0].set);
    assert.deepEqual(result.next?.selected.map(r=>r.i),valid[1]?.set);
  }
});

test('all subsets at the limit are counted, and larger boards are refused in full',()=>{
  const many=n=>board(Array.from({length:n},(_,i)=>'  Item '+i+': stake 1, odds 50%, payoff 4').join('\n'));
  assert.equal(chooseFunding(many(LIMIT),{budget:LIMIT}).count,2**LIMIT);
  assert.throws(()=>many(LIMIT+1),/No bets were dropped/);
});

test('a deliberate choice preserves the original alternatives and honours all constraints',()=>{
  const result=chooseFunding(projects,{budget:11,needs,shortlist:true});
  assert.deepEqual(result.list.map(p=>p.mask),[7,8,3,5,0,1]);
  for(const plan of result.list){
    const picked=selectFunding(result,plan.mask);
    assert.equal(picked.choice.net,plan.net);
    assert.equal(picked.best.net,27);
    assert.equal(picked.alternative.mask,plan.mask===7?8:7);
    assert.equal(picked.choice.left,11-plan.stake);
  }
  assert.throws(()=>selectFunding(result,9),/Over budget/);
  assert.throws(()=>selectFunding(result,2),/needs/);
  for(const mask of [1.5,-1,16,NaN,Infinity])assert.throws(()=>selectFunding(result,mask),/selected/);
  const firm=chooseFunding(projects,{policies:['must','out']});
  assert.throws(()=>selectFunding(firm,0),/required/);
  assert.throws(()=>selectFunding(firm,3),/excluded/);
  const same=chooseFunding(board('  X: stake 0.1, odds 100%, payoff 0.2\n  Y: stake 0.2, odds 100%, payoff 0.3'),{budget:0.2});
  assert.equal(selectFunding(same,2).gap,0);
  const many=board(Array.from({length:16},(_,i)=>'  Item '+i+': stake 1, odds 50%, payoff 4').join('\n'));
  const big=chooseFunding(many,{budget:16,shortlist:true});
  assert.equal(big.list,null);
  assert.equal(selectFunding(big,32768).choice.net,1);
});
