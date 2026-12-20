import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,caption,render} from './index.js';
import {examples} from './examples.js';

const read=(name,source=examples['volvelle-'+name])=>parse('volvelle-'+name,source);
test('the discrete distribution has exact mass, an ordered cumulative series and a lower median',()=>{
 const m=read('distribution');
 assert.equal(m.mean,101);
 assert.equal(m.median,120);
 assert.deepEqual(m.rows.map(r=>r.cumulative),[10,25,65,90,100]);
 assert.match(render(m,390),/25% below zero/);
 const parse=s=>read('distribution','unit: Net (£)\n'+s);
 const opposite=parse('0.125 = 50%\n-0.125 = 50%');
 assert.equal(opposite.mean,0);
 assert.equal(opposite.median,-.125);
 assert.equal(parse('0 = 100%').median,0);
 assert.equal(parse('1 = 0.0001%\n0 = 99.9999%').mean,1e-6);
 assert.equal(parse('1 = 33.3333%\n2 = 33.3333%\n3 = 33.3334%').mean,2.000001);
 for(const s of ['1 = 99.9999%','1 = 50%\n2 = 50.01%','1 = 50%\n1.0 = 50%','1 = 100','1 = -100%','1 = 100.00001%','1e3 = 100%','1 = 10%\n2 = 80%'])assert.throws(()=>parse(s));
});

test('a fan uses published quantiles in source order and never infers a distribution',()=>{
 const readFan=s=>read('fan','unit: counts\n'+s);
 assert.deepEqual(read('fan').levels,[10,25,50,75,90]);
 const three=readFan('Dec = -3 | 0 | 2\nJan = 0 | 0 | 0');
 assert.deepEqual(three.levels,[10,50,90]);
 assert.deepEqual(three.rows.map(r=>r.name),['Dec','Jan']);
 assert.match(caption(three),/P10, P50, P90.*Dec.*Jan/);
 assert.doesNotMatch(render(readFan('A = 5 | 5 | 5\nB = 5 | 5 | 5'),260),/NaN|Infinity/);
 for(const invalid of ['B = -1 | -2 | 0','A = 1 | 2 | 3','B = 2 | 2 | 3 | 4 | 5','B = 2 |  | 4','B = 1 | 2','B = 2 | 3 | 3.1234567'])
  assert.throws(()=>readFan('A = 1 | 2 | 3\n'+invalid),/Line 3/);
});

test('regret is the loss versus the state optimum, including when a compromise wins no state',()=>{
 const m=read('regret');
 assert.deepEqual(m.best,[200,140,180]);
 assert.deepEqual(m.rows.map(r=>r.regrets),[[0,80,0],[60,0,70],[30,35,30]]);
 assert.deepEqual(m.winners,['Split']);
 assert.equal(m.minimax,35);
 assert.match(caption(m),/Busy gives 170, regret 30/);
 const min=read('regret','min: Cost\nstates: High | Low\nA = -0.3 | 0.2\nB = -0.2 | 0.1');
 assert.deepEqual(min.winners,['A','B']);
 assert.equal(min.minimax,.1);
 const flat=read('regret','max: Hours\nstates: X | Y\nA = 1 | 2\nB = 1 | 2');
 assert.equal(flat.minimax,0);
 assert.doesNotMatch(render(flat,960),/Infinity|NaN/);
 const sample=examples['volvelle-regret'];
 for(const [before,after] of [['max: rides',''],['Busy','Quiet'],['Busy | Quiet','Busy'],['West','east'],['East = 140 |','East = '],['max:','unit:'],['states:','']])
  assert.throws(()=>read('regret',sample.replace(before,after)));
});

test('the calibration plot preserves exact grouping and weights forecasts by resolved cases',()=>{
 const m=read('calibration','80% = 3 / 4\n10% = 0 / 1');
 assert.equal(m.total,5);
 assert.equal(m.expected,66);
 assert.equal(m.observed,60);
 assert.deepEqual(m.rows.map(r=>r.observed),[0,75]);
 assert.match(caption(m),/10% forecast.*80% forecast/);
 const extreme=read('calibration','0% = 1 / 1000000000\n100% = 999999999 / 1000000000');
 assert.match(caption(extreme),/<0.01%.*>99.99%/);
 for(const malformed of ['10% = 0 / 0','10% = 6 / 5','100.01% = 1 / 2','1% = 1 / 2\n1.0% = 1 / 2','1% = 2.3 / 5','5% = 0 / 1000000001','10% = 3'])assert.throws(()=>read('calibration',malformed));
});
