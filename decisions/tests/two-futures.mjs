import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseFutures,futuresMarkdown} from '../two-futures.js';
import {scanFences} from '../../assets/figure-fence.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {valueOfInformation} from '../../tree/information.js';

// readSource intentionally rejects a whole note. Exercise the reader's
// fence scanner first, including the surrounding prose and test strategy.
function chartIn(note){
 const {blocks}=scanFences(note,head=>head==='volvelle-boundary'?{tool:head}:null);
 assert.equal(blocks.length,1);
 return parse(blocks[0].figure.tool,blocks[0].figure.source);
}
const option=(label,a,b=a)=>({label,a,b});
const cover=[option('Book',-400,1500),option('Rotate',250),option('Wait',100)];
const testPlan={sensitivity:.8,specificity:.8,fee:30,delay:10};
const solve=(options=cover,probability=.6,test=testPlan)=>analyseFutures({options,probability,test});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b);

test('the familiar staffing example agrees with the existing one-uncertain-option engine',()=>{
 const result=solve();
 assert.deepEqual(result.options.map(o=>o.expected),[740,250,100]);
 assert.deepEqual(result.winners,['Book']);
 assert.equal(result.best,740);
 assert.equal(result.switches[0].exact,'13/38');
 assert.equal(result.evpi,260);
 const {test:t}=result;
 assert.deepEqual([t.gross,t.net,t.afterFee,t.breakEvenFee],[58,18,758,48]);
 assert.deepEqual(t.signals.map(r=>[r.report,r.chance,r.winners]),[['A',.44,['Rotate']],['B',.56,['Book']]]);
 near(t.signals[0].posterior,3/11);
 near(t.signals[1].posterior,6/7);
 for(const accuracy of [0,.31,.5,.95,1])for(const secondAccuracy of [0,.25,.9,1]){
  const prior=valueOfInformation({option:'Book',alternative:'Rotate',p:.6,x:1500,y:-400,fallback:250},{accuracy,secondAccuracy,cost:40});
  const model=solve(cover,.6,{...testPlan,sensitivity:accuracy,specificity:secondAccuracy});
  near(model.evpi,prior.evpi);
  near(model.test.gross,prior.evsi);
  near(model.test.net,prior.net);
 }
});

test('a third option owns the middle and an irrelevant intersection never becomes a switch',()=>{
 const options=[option('West',100,0),option('East',0,100),option('Both',65),option('Low',1,6)];
 const result=solve(options,.5);
 assert.deepEqual(result.winners,['Both']);
 assert.deepEqual(result.switches.map(t=>[t.exact,t.winners]),[['35%',['West','Both']],['65%',['East','Both']]]);
 assert.deepEqual(result.intervals.map(i=>i.winners),[['West'],['Both'],['East']]);
 assert.equal(result.evpi,35);
 assert.equal(result.test.gross,15);
 assert.deepEqual(result.test.signals.map(r=>r.winners),[['West'],['East']]);
 assert.deepEqual(solve(options,.35).winners,['West','Both']);
 assert.equal(solve(options,.35,null).test,null);
});

test('endpoint ties, an isolated winner at a tie and identical lines remain distinct',()=>{
 const options=[option('A',1,0),option('Again',1,0),option('B',0,1),option('Middle',.5),option('Left',1,-2),option('Right',-9,1)];
 const result=solve(options,.5);
 assert.deepEqual(result.switches.map(s=>s.fraction),['0/1','1/2','1/1']);
 assert.deepEqual(result.winners,['A','Again','B','Middle']);
 assert.deepEqual(result.intervals.map(i=>[i.winners,i.includeFrom,i.includeTo]),[[['A','Again'],false,false],[['B'],false,false]]);
 assert.deepEqual(solve(options,0).winners,['A','Again','Left']);
 assert.deepEqual(solve(options,1).winners,['B','Right']);
 const same=solve(options.slice(0,2));
 assert.equal(same.switches.length,0);
 assert.deepEqual(same.intervals[0].winners,['A','Again']);
});

test('distinct rational cutoffs survive a common chart coordinate, even for sub-cent changes',()=>{
 const options=[option('A',200000000000000,0),option('B',100000000000000),option('C',-1e-9,200000000000000)];
 const result=solve(options,.5);
 assert.equal(result.switches[0].chance,result.switches[1].chance);
 assert.notEqual(result.switches[0].exact,result.switches[1].exact);
 assert.deepEqual(result.intervals.map(r=>r.winners),[['A'],['B'],['C']]);
 assert.deepEqual(result.winners,['A','B']);
 const large=solve([option('X',1000000000000.1,1000000000000.2),option('Y',1000000000000.15)],.5,{...testPlan,fee:.005,delay:.01});
 assert.deepEqual(large.winners,['X','Y']);
 assert.equal(large.evpi,.025);
 assert.equal(large.test.gross,.015);
 assert.equal(large.test.net,0);
 assert.equal(large.test.breakEvenFee,.005);
});

test('unhelpful, inverted, impossible and perfect reports have explicit policies and costs',()=>{
 const check=(sensitivity,specificity,delay=0)=>solve(cover,.6,{sensitivity,specificity,delay,fee:0}).test;
 assert.equal(check(.3,.7).gross,0);
 assert.equal(check(0,0).gross,260);
 assert.equal(check(1,1).gross,260);
 assert.equal(check(1,1,260).breakEvenFee,0);
 assert.equal(check(1,1,261).breakEvenFee,null);
 assert.deepEqual(check(0,1).signals[1],{report:'B',chance:0,posterior:null,winners:[],best:null});
 assert.deepEqual(check(1,0).signals[0],{report:'A',chance:0,posterior:null,winners:[],best:null});
 assert.equal(solve(cover,0).evpi,0);
 assert.equal(solve(cover,1).test.net,-40);
 const tied=solve([option('A',10,0),option('B',0,10)],.5,{...testPlan,sensitivity:.3,specificity:.7});
 assert.deepEqual(tied.test.signals.map(s=>s.winners),[['A','B'],['A','B']]);
});

// Enumerate every contingent policy independently on small integer payoffs.
test('best report-dependent strategy matches exhaustive action pairs and the Volvelle boundary',()=>{
 for(let k=1;k<=50;k++){
  const options=Array.from({length:2+k%5},(_,i)=>option('Option '+i,(k*7+i*3)%11-5,(i*k+7)%13-6));
  const p=(k%11)/10,s=(k%5)/4,t=(k%6)/5;
  const m=solve(options,p,{sensitivity:s,specificity:t,fee:.3,delay:.1});
  const values=options.flatMap(a=>options.map(b=>(1-p)*(a.a*t+b.a*(1-t))+p*(a.b*(1-s)+b.b*s)));
  near(m.test.afterFee,Math.max(...values)-.4);
  assert.ok(m.test.gross>=0&&m.test.gross<=m.evpi);
  const note=futuresMarkdown(m,'£');
  const chart=chartIn(note);
  assert.deepEqual(chart.winners,m.winners);
  assert.deepEqual(chart.switches.map(r=>r.fraction),m.switches.map(r=>r.fraction));
  assert.deepEqual(chart.intervals.map(r=>r.winners),m.intervals.map(r=>r.winners));
 }
});

test('a fixed export includes both settings, preserves the B orientation and omits unsafe or rounded diagrams',()=>{
 const note=futuresMarkdown(solve(),'£');
 assert.match(note,/chance: B 60% \| A\nBook = 1500 \| -400/);
 assert.match(note,/Report A.*Rotate.*\n.*Report B.*Book/);
 assert.match(note,/£58.*£30.*£10.*£18/);
 assert.match(note,/£48/);
 for(const label of ['// Hide','title: Other','[[Private]]','<script>','Line = 1','A | B']){
  const text=futuresMarkdown(solve([option(label,0,1),option('Other',1,0)],.5,null),'€');
  assert.doesNotMatch(text,/volvelle-boundary|\[\[Private\]\]|<script>|Test first/);
 }
 const many=Array.from({length:8},(_,i)=>option('Choice '+i,10-i,2*i));
 assert.doesNotMatch(futuresMarkdown(solve(many),'£'),/volvelle-boundary/);
 assert.doesNotMatch(futuresMarkdown(solve([option('Tiny',1e-10),option('None',0)]),'£'),/volvelle-boundary/);
 const precise=solve(cover,.1234567890123456);
 const doc=futuresMarkdown(precise,'£');
 const figure=chartIn(doc);
 near(figure.probability.chance,precise.probability);
});

test('no inferred probability, silent type coercion, partial test or stale input object',()=>{
 const valid={options:cover,probability:.6,test:testPlan};
 for(const changes of [{probability:undefined},{probability:'0.5'},{probability:1.01},{probability:-1},{probability:NaN},
  {options:[cover[0]]},{options:[...cover,option('Book',0)]},{options:[...cover,option('A\nB',0)]},
  {options:[...cover,option(' ',1)]},{options:[...cover,option('Other',Infinity)]},{options:[...cover,undefined]}])
  assert.throws(()=>analyseFutures({...valid,...changes}));
 for(const partial of [{sensitivity:undefined},{specificity:1.2},{fee:-1},{delay:'0'},{fee:NaN}])
  assert.throws(()=>solve(cover,.5,{...testPlan,...partial}));
 const input=structuredClone(valid);
 const result=analyseFutures(input);
 input.options[0].a=10000;input.test.fee=55;
 assert.equal(result.options[0].a,-400);
 assert.equal(result.test.fee,30);
 assert.doesNotThrow(()=>JSON.stringify(result));
});

test('a non-financial comparison uses one explicit unit for payoffs, the fee and the waiting cost',()=>{
 const result=solve();
 for(const unit of ['points','hours','people']){
  const note=futuresMarkdown(result,unit);
  assert.match(note,new RegExp('Book · A −400 '+unit+' · B 1500 '+unit));
  assert.ok(note.includes('waiting 10 '+unit));
  assert.equal(chartIn(note).unit,unit);
 }
 for(const bad of ['','days\nTitle:','[[weeks]]','100','*points*','£/day','x'.repeat(25),null])
  assert.throws(()=>futuresMarkdown(result,bad),/unit/);
 const dollars=futuresMarkdown(result,'$');
 assert.equal(chartIn(dollars).unit,'$');
 assert.ok(dollars.includes('\\$740'));
});
