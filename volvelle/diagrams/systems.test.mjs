import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,caption,render} from './index.js';
import {examples,prompts} from './examples.js';

const read=(key,source=examples['volvelle-'+key])=>parse('volvelle-'+key,source);

test('a stock counts flows over one period, independently of their order',()=>{
 const {opening,inflow,outflow,net,closing}=read('stock');
 assert.deepEqual([opening,inflow,outflow,net,closing],[18,6,4,2,20]);
 const balance=s=>read('stock','unit: £\n'+s);
 assert.equal(balance('A = .1\n- charges = .3\n+ income = .2').closing,0);
 assert.equal(balance('A = -2\n- fees = .5').closing,-2.5);
 assert.equal(balance('A = 0\n+ fees = 0').closing,0);
 for(const s of ['A = 1\nfees = 2','A = 0\n- debt = -4','+ A = 0\n+ B = 2','A = 0\n+ B = 2\n- b = 1',
  'A = 999999999999999\n+ B = 1','A = -1\n+ B = 999999999999999\n+ C = 1'])assert.throws(()=>balance(s));
 assert.throws(()=>read('stock','A = 1\n+ B = 1'),/unit:/);
});
test('behaviour uses source order and a shared scale, including a constant series',()=>{
 const graph=read('behaviour');
 assert.deepEqual(graph.series,['West','East']);
 assert.deepEqual(graph.rows.map(r=>r.name),['March','April','May','June','July','August']);
 const series=s=>read('behaviour','unit: days\n'+s);
 assert.deepEqual(series('T = .1\nS = -.2').rows.map(r=>r.values),[[.1],[-.2]]);
 assert.doesNotMatch(render(series('T = 0\nS = 0'),260),/NaN|Infinity/);
 assert.match(caption(series('series: A | B | C\nT = 1 | 0 | -2\nS = 1 | 2 | 3')),/A 1, B 0, C −2/);
 for(const s of ['T = 1\nT = 2','A = 1\nB = 1 | 2','series: A | B\nT = 1 | 2','series: A | B\nT = 1\nS = 2',
  'series: a | A\nT = 1 | 2\nS = 1 | 2','series: x | y | z | q\nT = 1|2|3|4\nS = 4|3|2|1'])assert.throws(()=>series(s));
});
test('intervention separates a causal hypothesis from its checks and possible harms',()=>{
 const m=read('intervention','risk: <script>\nmechanism: A\naction: Try\nwatch: Results\nmechanism: B\noutcome: C');
 assert.deepEqual(m.rows.map(r=>r.name),['Try','A','B','C','<script>','Results']);
 assert.match(caption(m),/These links are hypotheses/);
 assert.doesNotMatch(render(m,260),/<script>/);
 const s='action: Try\nmechanism: A\noutcome: C';
 for(const bad of ['action: Try\noutcome: C',s+'\naction: Second',s+'\noutcome: Again',s+'\nrisk:',s+'\nwrong: No'])assert.throws(()=>read('intervention',bad));
});
test('a missing judgement and a neutral finding are different and do not score',()=>{
 const m=read('hypotheses','hypotheses: Rain | Strike\nWet day = + | 0\nService ran = ? | -');
 assert.deepEqual(m.columns,['Rain','Strike']);
 assert.deepEqual(m.rows.map(r=>r.values),[['+','0'],['?','-']]);
 assert.match(caption(m),/Neutral.*Unknown.*Challenges/);
 for(const s of ['H | B\nE = + | 0','hypotheses: H\nE = +','hypotheses: A | a\nE = + | 0',
  'hypotheses: A | B\nE = +','hypotheses: A | B\nE = + | no','hypotheses: A | B\nE = + | ?\nE = + | 0'])assert.throws(()=>read('hypotheses',s));
});
test('the last prerequisite controls the start, all terminals share the project finish',()=>{
 const {duration,rows}=read('critical');
 assert.equal(duration,8);
 assert.deepEqual(rows.map(r=>[r.name,r.start,r.finish,r.slack,r.critical]),[
  ['Approve route',0,3,0,true],['Book buses',0,2,1,false],['Train drivers',3,7,0,true],['Print maps',3,5,2,false],
  ['Brief the team',7,8,0,true],['Launch',8,8,0,true]
 ]);
 const plan=s=>read('critical','unit: days\n'+s);
 const ties=plan('Launch = 0 <- B, C\nB = .2 <- A\nC = .3\nA = .1\nUnrelated = .24');
 assert.equal(ties.duration,.3);
 assert.deepEqual(ties.rows.filter(r=>r.critical).map(r=>r.name),['C','A','B','Launch']);
 assert.equal(ties.rows.find(r=>!r.critical).slack,.06);
 assert.doesNotMatch(render(plan('A = 0\nB = 0 <- A'),260),/NaN|Infinity/);
 for(const bad of ['A = 2 <- B\nB = 1 <- A','A = 2\nB = 1 <- C','A = 2\nB = 1 <- A, A','A = 2\nB = 1 <-',
  'A = -2\nB = 1','A = 2\nA = 3','A = 999999999999999\nB = 1 <- A'])assert.throws(()=>plan(bad));
});
test('the frontier also compares the chance of loss with expected return',()=>{
 const [,,,from,to]=prompts.frontier;
 const model=read('frontier',examples['volvelle-frontier'].replace(from,to));
 assert.deepEqual(model.axes.map(a=>a.min),[true,false]);
 assert.deepEqual(model.rows.filter(r=>r.dominated).map(r=>r.name),['Shuttle']);
});
