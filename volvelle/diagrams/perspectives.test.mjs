import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse,caption,render,readSource,markdown} from './index.js';
import {examples} from './examples.js';
import {windowState} from './perspectives.js';

const model=(family,source)=>parse('volvelle-'+family,source);
test('a shared cause needs a route to the outcome that bypasses the exposure',()=>{
 const dag=arrows=>model('causal','exposure: A\noutcome: B\n'+arrows);
 const m=dag('X -> A\nA -> M\nM -> B\nX -> Z\nZ -> B\nB -> K\nA -> K\nW -> A');
 assert.equal(m.path,true);
 assert.deepEqual(Object.fromEntries(m.rows.map(r=>[r.name,r.role])),
  {A:'Exposure',B:'Outcome',X:'Shared cause',Z:'',M:'On the path',K:'',W:''});
 assert.equal(dag('B -> A').path,false);
 assert.match(caption(m),/“X” could affect both “A” and “B”/);
 assert.doesNotMatch(caption(dag('C -> A\nA -> B')),/could affect both/);
 assert.match(caption(dag('A -> B\nX -> A\nX -> B')),/Shared cause · X/);
 assert.throws(()=>dag('A -> B\nB -> A'),/circular/i);
 assert.throws(()=>dag('A -> B\nA -> B'),/once/);
 assert.throws(()=>dag('A -> B\nC -> D'),/one graph/);
 assert.throws(()=>dag('A -> A'),/both named/);
 assert.throws(()=>dag('A -> B -> C'),/one proposed/);
 assert.throws(()=>dag('A -> B\nA -> b'),/distinct/);
});

test('an exchange can return to its sender or repeat verbatim',()=>{
 const exchanges=s=>model('sequence','actors: A | B\n'+s);
 const m=exchanges('A -> B: test: hot\nB -> A: cold\nA -> B: test: hot');
 assert.deepEqual(m.rows.map(r=>[r.from,r.to,r.name]),[[0,1,'test: hot'],[1,0,'cold'],[0,1,'test: hot']]);
 assert.match(caption(m),/2. B to A · cold/);
 for(const input of ['A -> C: unknown','B -> B: self','B -> A:','A -> B -> A: bad'])
  assert.throws(()=>exchanges(input),/Line 2/);
 assert.throws(()=>model('sequence','actors: A | B | C\nA -> B: only'),/every actor/);
 assert.throws(()=>model('sequence','actors: A | a\nA -> a: issue'),/distinct/);
});

test('scenario coordinates keep each response with the right pair when lines move',()=>{
 const src=examples['volvelle-worlds'].split('\n');
 const m=model('worlds',[...src.slice(0,3),...src.slice(3).reverse()].join('\n'));
 assert.deepEqual(m.rows.map(r=>[r.key,r.x,r.y]),[['A1',0,0],['B1',1,0],['A2',0,1],['B2',1,1]]);
 assert.match(caption(m),/Demand · Heavy \/ Staffing · Short.*Call a partner/);
 for(const change of [['B2','A2'],['Heavy','Light'],['Staffing','Demand'],['Call a partner','']])
  assert.throws(()=>model('worlds',examples['volvelle-worlds'].replace(...change)));
});

test('the authored calendar date controls the window, inclusive of both ends across leap days',()=>{
 const options=asOf=>model('options','as-of: '+asOf+'\nCall = 2028-02-29 .. 2028-03-01 | £0 | needed');
 const state=d=>windowState(options(d).rows[0]);
 assert.equal(state('2028-02-28'),'Opens in 1 day');
 assert.equal(state('2028-02-29'),'Open · 1 day to deadline');
 assert.equal(state('2028-03-01'),'Last day');
 assert.equal(state('2028-03-02'),'Closed');
 assert.throws(()=>options('2027-02-29'),/real date/);
 assert.throws(()=>model('options','as-of: 2027-01-01\nA = 2027-04-01 .. 2027-01-01 | £0 | needed'),/opening date/);
 const same=model('options','as-of: 2027-01-01\nA = 2027-01-01 .. 2027-01-01 | £0 | needed');
 assert.equal(windowState(same.rows[0]),'Last day');
 assert.doesNotMatch(render(same,260),/NaN|Infinity/);
});

test('dense relationships and long handoffs keep their labels and accessible text in a narrow note',()=>{
 const edge='A -> B\n';
 const source={
  causal:'exposure: A\noutcome: B\n'+edge+Array.from({length:12},(_,i)=>'Variable '+i+' -> B').join('\n'),
  sequence:'actors: A | B | C | D | E | F\nA -> B: <script> & {test}\nB -> C: hello\nC -> D: ok\nD -> E: sent\nE -> F: '+('G'.repeat(224)),
  worlds:examples['volvelle-worlds'].replace('Quiet streets','<prompt>'),
  options:examples['volvelle-options'].replace('£90 deposit','£50 & approval')
 };
 for(const [k,s] of Object.entries(source)){
  const info='volvelle-'+k,body='// comment\n'+s;
  assert.equal(readSource(info,markdown(info,body)),body);
  const m=model(k,s);
  for(const width of [260,280,390,575,780,1200]){
   const svg=render(JSON.parse(JSON.stringify(m)),width,'dark');
   assert.doesNotMatch(svg,/undefined|NaN|Infinity|<script>|<prompt>/);
   assert.match(svg,/aria-label="/);
   if(k==='causal')for(let i=0;i<12;i++)assert.ok(svg.includes('Variable '+i));
  }
 }
});
