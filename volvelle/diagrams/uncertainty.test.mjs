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

test('waits on a shared edge belong to the next band and the last upper edge is retained',()=>{
 const m=read('histogram');
 assert.equal(m.total,120);
 assert.equal(m.rows.filter(r=>Number(r.low)>=20).reduce((sum,r)=>sum+r.count,0),23);
 assert.equal(read('histogram',examples['volvelle-histogram'].replace('27 | 13','39 | 1')).total,120);
 assert.match(caption(m),/120 observations.*From 20 inclusive to 25 exclusive, 13 observations.*From 35 inclusive to 40 inclusive, 0 observations/);
 assert.doesNotMatch(render(m),/median|mean|percentile|probability/i);
 assert.ok(!('median' in m)&&!('mean' in m));
});

test('histogram edges survive zero crossings and widths below a floating-point step',()=>{
 const m=read('histogram','unit: £\ncounts: 1 | 0 | 64 | 3\nwidth: .10\nstart: -.20');
 assert.deepEqual(m.rows.map(({low,high,includeHigh,count})=>[low,high,includeHigh,count]),[
  ['-0.2','-0.1',false,1],['-0.1','0',false,0],['0','0.1',false,64],['0.1','0.2',true,3]]);
 const tiny=read('histogram','unit: m\nstart: 999999999999999.999999998\nwidth: .000000001\ncounts: 1|1');
 assert.equal(tiny.rows[1].low,'999999999999999.999999999');
 assert.equal(tiny.rows[1].high,'1000000000000000');
 assert.deepEqual(JSON.parse(JSON.stringify(tiny)),tiny);
 const full=read('histogram','unit: ms\nstart: -1000000000000000\nwidth: 62500000000000\ncounts: '+Array(32).fill('31250000').join(' | '));
 assert.equal(full.rows.length,32);
 assert.equal(full.total,1e9);
 assert.equal(full.rows.at(-1).high,'1000000000000000');
 for(const model of [m,tiny,full])for(const width of [260,390,960]){
  const svg=render(model,width);
  assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
  assert.ok(svg.includes(caption(model)));
 }
 const single=read('histogram','unit: ms\nstart: -0\nwidth: 1\ncounts: 1');
 assert.match(caption(single),/1 observation\. From 0 inclusive to 1 inclusive, 1 observation$/);
});

test('histograms reject probabilities, missing edges, overflows and implicit empty bands',()=>{
 const source='unit: £\nstart: -500\nwidth: 100\ncounts: 1';
 const bad=(s,re)=>assert.throws(()=>read('histogram',s),re);
 for(const value of ['','2||3','2 |','1.5','20%','1e3','-1','2,000','1 2'])bad(source.slice(0,-1)+value,/Line 4 .*whole count/);
 for(const value of ['1e2','1.0000000001','0.','£2'])bad(source.replace(': 100',': '+value),/Line 3 .*decimal/);
 for(const key of ['unit','width','start','counts']){
  const fields=source.split('\n');
  const field=fields.find(line=>line.startsWith(key+':'));
  bad(source.replace(field,''),new RegExp(key));
  bad(source+'\n'+field,/Line 5 .*one/);
 }
 bad(source+' | '.repeat(32)+'1',/32 counts/);
 bad(source+' | 1000000000',/total/);
 bad(source.slice(0,-1)+'0',/at least one observation/);
 bad(source.replace('-500','-1000000000000001'),/Line 2 .*start/);
 bad(source.replace('-500','1000000000000000'),/Line 3 .*last band/);
 bad(source.replace(': 100',': 0'),/positive/);
 bad(source.replace(': 100',': -1'),/positive/);
 bad(source+'\nmean: 0',/Line 5/);
 bad(source+'0'.repeat(510),/Line 4 .*512/);
 bad(source+'\ntitle: '+'a'.repeat(240),/Line 5 .*240/);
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
