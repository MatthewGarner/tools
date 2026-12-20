import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,caption,render,markdown,readSource} from './index.js';
import {examples,prompts} from './examples.js';

const family=k=>'volvelle-'+k;
const example=k=>examples[family(k)];
const read=(key,source=example(key))=>parse(family(key),source);
function revised(key){
 const [,,,before,after]=prompts[key];
 return read(key,example(key).replace(before,after));
}

test('a cascade connects one aim to four choices with explicit alternatives',()=>{
 const {rows}=read('cascade');
 assert.deepEqual(rows.map(r=>r.kind),['aim','where','win','capability','system']);
 assert.match(caption(revised('cascade')),/What to build · Request fresh uploads\. Leave out Match existing records/);
 const source=example('cascade');
 for(const input of [
  source.replace('aim:','purpose:'),source.replace('phone','phone | laptop'),
  source.replace('where:','win:'),source.replace('capability:','system:'),
  source.replace(/system:.+/,''),
  source.replace('First-time applicants','returning residents'),
  source.replace(' | First-time applicants',''),source.replace('Count portal visits',''),
  source+'\nwhere: New | Returning'
 ])assert.throws(()=>read('cascade',input));
});

test('assessed shortfalls, met targets and unknown assessments stay distinct',()=>{
 const m=read('capability');
 assert.deepEqual([m.gaps,m.unknown],[4,1]);
 assert.deepEqual(m.rows[1].values[2],{current:null,required:2,gap:null});
 assert.deepEqual(m.rows[2].values[0],{current:0,required:3,gap:3});
 assert.match(caption(m),/East, current unknown, required 2, unassessed/);
 assert.match(caption(read('capability','columns: West\nRepair = ?/3')),/No assessments · 1 unknown/);
 const changed=revised('capability');
 assert.deepEqual([changed.gaps,changed.unknown],[5,0]);
 const sample=read('capability','columns: Spring | Summer | Autumn\nRepair = ?/0 | 0/0 | 3/1');
 assert.deepEqual(sample.rows[0].values.map(v=>v.gap),[null,0,0]);
 assert.deepEqual([sample.gaps,sample.unknown],[0,1]);
 for(const cells of ['0/4','?/??','3/?','3','/1','-1/2','3/3 | 2/2'])
  assert.throws(()=>read('capability','columns: North\nMaps = '+cells),/Line 2/);
 assert.throws(()=>read('capability','columns: North | north\nMaps = 1/2 | 0/2'),/distinct/);
});

test('resource limits apply independently, without rounding before comparison',()=>{
 const m=read('allocation');
 assert.deepEqual(m.resources.map(r=>[r.used,r.remaining]),[[18,0],[15,-3],[12,3]]);
 assert.match(caption(m),/Heath · 15 used of 12, 3 over.*Dunes · 12 used of 15, 3 spare/);
 assert.deepEqual(revised('allocation').resources.map(r=>r.remaining),[0,0,0]);
 const decimal=read('allocation','unit: hours\ncapacity: One = 0.3 | Two = 0 | Three = 999999999999999\nA = .2 | .000001 | 0\nB = .1 | 0 | 0');
 assert.deepEqual(decimal.resources.map(r=>r.remaining),[0,-.000001,999999999999999]);
 const empty=read('allocation','unit: hours\ncapacity: Offline = 0\nA = 0');
 assert.match(caption(empty),/No capacity/);
 assert.doesNotMatch(render(empty,260),/Infinity|undefined|NaN/);
 for(const input of ['capacity: A = 2\nB = 1','unit: h\ncapacity: A = 4\nB = -1',
  'unit: h\ncapacity: A = 1\nB = 4 | 5','unit: h\ncapacity: A = -1\nB = 0',
  'unit: h\ncapacity: A = 2\nB = .0000001','unit: h\ncapacity: A = 1\nB = 999999999999999\nC = 1',
  'unit: h\ncapacity: A = 2 | a = 0\nB = 4 | 4','unit: h\ncapacity: A = 2\nB = 1\nb = 2'
 ])assert.throws(()=>read('allocation',input));
});

test('equal allocations share an axis unless a small resource needs a labelled local scale',()=>{
 const labels=read('allocation','unit: days\ncapacity: A = 9 | B = 14\nCover = 9 | 9');
 for(const width of [260,720]){
  const svg=render(labels,width);
  const bars=[...svg.matchAll(/<rect [^>]*?width="([^"]+)"[^>]*?opacity="0.64"/g)];
  assert.equal(bars.length,2);
  assert.equal(bars[0][1],bars[1][1]);
  assert.doesNotMatch(svg,/own scale/);
 }
 const extremes=read('allocation','unit: days\ncapacity: A = 1 | B = 10000\nCover = 1 | 1');
 assert.match(render(extremes,260),/own scale/);
});

test('a veto removes eligibility but never rewrites the score or breaks a tie',()=>{
 const m=read('matrix');
 assert.deepEqual(m.rows.map(r=>r.score),[3.9,3.8,4.7]);
 assert.deepEqual(m.leaders,['Town hall']);
 const changed=revised('matrix');
 assert.deepEqual(changed.leaders,['Arts centre']);
 assert.deepEqual(changed.rows.map(r=>r.score),[3.7,4.2,4.5]);
 const ties='scale: 0 .. 5\nweights: A = 33.33% | B = 33.33% | C = 33.34%\nX = 2 | 4 | 3\nY = 4 | 2 | 3';
 const both=read('matrix',ties);
 assert.deepEqual(both.leaders,['X','Y']);
 assert.match(caption(both),/Tied for highest eligible score · X, Y/);
 const one=read('matrix',ties+'\nveto: X | Site closed');
 assert.deepEqual(one.leaders,['Y']);
 assert.match(caption(one),/Only eligible option · Y/);
 const none=read('matrix',ties+'\nveto: X | Site closed\nveto: Y | No power');
 assert.deepEqual(none.leaders,[]);
 assert.deepEqual(none.rows.map(r=>r.score),[3,3]);
 assert.match(caption(none),/No eligible options.*vetoed because Site closed.*vetoed because No power/);
 assert.doesNotMatch(render(none,260),/Infinity|undefined|NaN|Highest eligible score/);
});

test('weights, scale, ratings and veto references cannot be inferred or silently repaired',()=>{
 const s=example('matrix');
 for(const bad of ['49.99%','50.01%','50.000%','-50%','0%','0.5'])assert.throws(()=>read('matrix',s.replace('50%',bad)),/Line 3/);
 for(const bad of ['5 .. 1','1 ... 5','1 .. 101','0 .. 0','1.0 .. 5'])assert.throws(()=>read('matrix',s.replace('1 .. 5',bad)),/Line 2/);
 for(const input of [
  s.replace('50%','50% | sound = 1%'),s.replace('4 | 3','0 | 3'),s.replace('4 | 3','6 | 3'),
  s.replace('4 | 3','4.5 | 3'),s.replace('4 | 3','3'),s.replace('4 | 3','4 | '),
  s.replace('Arts centre','town hall'),s.replace('veto: Old mill','veto: old mill'),
  s.replace('No step-free entrance',''),s+'\nveto: Old mill | Cost',s+'\nFourth = 4 | 3 | 2',
  'scale: 0 .. 5\nweights: Quality = 100%\nA = 4\nB = 3',
  'scale: 0 .. 5\nweights: Quality = 50% | Price = 50%\nA = 4 | 3'
 ])assert.throws(()=>read('matrix',input));
});

test('standalone decisions keep the source, local brand and safe captions at phone width',()=>{
 for(const key of ['cascade','capability','allocation','matrix']){
  const source='// local\n// volvelle.body-font: Georgia\npalette: ocean\n'+example(key).replace(/title:.+/,'title: <script> & "');
  const m=read(key,source);
  assert.deepEqual(JSON.parse(JSON.stringify(m)),m);
  const info=family(key);
  assert.equal(readSource(info,markdown(info,source)),source);
  const svg=render(m,260,'dark');
  assert.doesNotMatch(svg,/<script>|undefined|NaN/);
  assert.match(svg,/&lt;script&gt;/);
  assert.match(svg,/Georgia/);
 }
});
