import test from 'node:test';
import assert from 'node:assert/strict';
import {markdownBlock} from '../assets/markdown-block.js';
import {calculationsIn} from './metric-decision.js';
import {prepareRanges,sensitivityNotes} from './decision-ranges.js';
import {example,launch,change} from './launch-model.js';
import {parse} from './diagrams/model.js';

const chance={id:'renewal',row:'Chance',expected:0.6,low:.2,high:.8};
const setup={id:'setup',row:'Setup',low:36000,high:60000};
const conversion={id:'members',row:'Conversion',low:.04,high:.12};
const notes=Object.freeze({'':example});

test('an input driving two branches changes both and the alternative can take the lead',()=>{
 const catalogue=sensitivityNotes(notes);
 assert.equal(catalogue.inputs.filter(v=>v.id==='setup').length,1);
 const report=sensitivityNotes(notes,{ranges:[chance,setup,conversion]});
 assert.equal(report.baseline.gap,19200);
 assert.deepEqual(report.rows.map(r=>[r.input.row,r.span,r.changes]),[
  ['Conversion',67200,true],['Chance',43200,true],['Setup',24000,false]]);
 const low=report.rows[1].cases[0];
 assert.equal(low.result.choice,'Wait');
 assert.equal(low.result.gap,-9600);
 assert.equal(Math.round(low.result.testGain),1840);
 assert.deepEqual(report.rows[2].cases.map(r=>r.result.gap),[31200,7200]);
 const chart=parse('volvelle-sensitivity',report.markdown.split('\n').slice(1,-1).join('\n'));
 assert.equal(chart.rows[2].cases[0].label,'£36,000');
 assert.equal(sensitivityNotes(notes,{ranges:[chance],option:'Wait'}).baseline.gap,-19200);
 assert.equal(sensitivityNotes(notes,{ranges:[chance]}).baseline.gap,19200);
});

test('the closest rival can change, a tie stays visible and a local source in another note remains private',()=>{
 const pricing=markdownBlock('volvelle-metrics','id: price\nPrice = 12 £');
 const bill=markdownBlock('volvelle-decision','title: Buy?\ncurrency: £\nWhich?\n  Fixed: 10\n  Linked: 12 live [[Private sources/Costs#price]]\n  Third: 8');
 const notes={'Private sources/Costs':pricing,Plan:bill};
 const range={id:'price',note:'Private sources/Costs',row:'Price',low:2,high:10};
 const out=sensitivityNotes(notes,{note:'Plan',ranges:[range]});
 assert.deepEqual(out.rows[0].cases.map(c=>c.result.rivals),[['Third'],['Linked']]);
 assert.deepEqual(out.rows[0].cases.map(c=>c.result.gap),[2,0]);
 assert.match(out.rows[0].cases[1].result.choice,/^Tie/);
 assert.doesNotMatch(out.markdown,/Private|Costs|price|\[\[/);
 assert.throws(()=>sensitivityNotes({Plan:bill},{note:'Plan'}),/Missing/);
});

test('pinned values, ambiguous inputs and impossible trials cannot enter a sensitivity chart',()=>{
 const pinned={'':change(launch(example),{pin:true})};
 assert.deepEqual(sensitivityNotes(pinned).pinned,['#renewal']);
 assert.throws(()=>sensitivityNotes(pinned,{ranges:[chance]}),/Pinned/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...chance,expected:.4}]}),/changed/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...chance,high:1.1}]}),/probability/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[chance,chance]}),/one range/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...conversion,low:.12}]}),/below/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[chance],option:'Try'}),/option/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:Array(9).fill(chance)}),/eight/);
 const double=example+'\n'+markdownBlock('volvelle-decision','Second?\n  Fixed: 0\n  Launch: 100 live [[#strong]]');
 assert.throws(()=>sensitivityNotes({'':double}),/title/);
 assert.equal(sensitivityNotes({'':double},{title:'Launch or wait?'}).title,'Launch or wait?');
});

test('earlier comparisons expire on a change to their model even when its result is unchanged',()=>{
 const docs=new Map([['',calculationsIn(example)]]);
 const study=prepareRanges(docs);
 const irrelevant=new Map(docs).set('Unrelated',[]);
 assert.equal(study.current(irrelevant),true);
 const same=change(launch(example),{readers:5000,conversion:16});
 assert.equal(launch(same).members,launch(example).members);
 assert.equal(study.current(new Map([['',calculationsIn(same)]])),false);
});

const experiment={accuracy:.8,secondAccuracy:.8,cost:1500,delay:100};
test('a switch is bracketed by actual trials, and regret is relative to the best action in each combination',()=>{
 const ranges=[conversion,setup,chance];
 const result=sensitivityNotes(notes,{ranges,explore:true});
 const {singles,joint,priority}=result.exploration;
 assert.deepEqual(priority,['Conversion']);
 assert.equal(singles[0].worst.regret,14400);
 assert.equal(singles[1].worst.regret,9600);
 assert.equal(singles[2].switches.length,0);
 for(const [index,threshold] of [48000/(10000*(.6*120+.4*30)),1/3].entries()){
  const [{lower,upper}]=singles[index].switches;
  assert.ok(lower.value<threshold&&threshold<upper.value);
  assert.ok(upper.value-lower.value<1e-5);
  assert.equal(lower.choice,'Wait');
  assert.equal(upper.choice,'Launch');
 }
 assert.equal(joint.total,8);
 assert.equal(joint.invalid,0);
 assert.deepEqual(joint.labels,['Conversion','Chance','Setup']);
 assert.deepEqual(joint.outcomes.map(r=>[r.option,r.worst.regret,r.worst.inputs]),[
  ['Launch',40800,[.04,.2,60000]],['Wait',86400,[.12,.8,36000]]]);
 assert.deepEqual(joint.robust,['Launch']);
 assert.equal(sensitivityNotes(notes,{ranges}).markdown,result.markdown);
 assert.equal(sensitivityNotes(notes,{ranges}).exploration,undefined);
 assert.throws(()=>sensitivityNotes(notes,{ranges,explore:'true'}),/true or false/);
 assert.throws(()=>sensitivityNotes(notes,{explore:true}),/Supply ranges/);
});

const inNote=(metric,tree)=>({'':markdownBlock('volvelle-metrics',metric)+'\n'+markdownBlock('volvelle-decision',tree)});
test('matching endpoints can conceal a middle winner when one input feeds several rows',()=>{
 const model=inNote('id: result\nResult = Gross * Rate\nGross = Price * Units\nRate = 1 £\nPrice = 1\nUnits = Cap - Price\nCap = 10','Choose?\n  Launch: 0 live [[#result]]\n  Wait: 18');
 const out=sensitivityNotes(model,{ranges:[{id:'result',row:'Price',low:0,high:10}],explore:true});
 assert.equal(out.rows[0].changes,false);
 assert.equal(out.rows[0].span,0);
 assert.deepEqual(out.exploration.singles[0].switches.map(s=>[s.lower.choice,s.upper.choice]),
  [['Wait','Launch'],['Launch','Wait']]);
 assert.equal(out.exploration.joint,undefined);
});

test('a third winner encountered while refining a switch survives on both sides',()=>{
 const metric=markdownBlock('volvelle-metrics','id: price\nPrice = 2 £');
 const complement=markdownBlock('volvelle-metrics','id: left\nRemaining = Budget - Price\nBudget = 10 £\nPrice = 2 £ live [[#price]]');
 const decision=markdownBlock('volvelle-decision','Offer?\n  Buy: 8 live [[#left]]\n  Hold: 5.05\n  Sell: 2 live [[#price]]');
 const ranges=[{id:'price',row:'Price',low:0,high:11}];
 const {exploration}=sensitivityNotes({'':[metric,complement,decision].join('\n')},{ranges,explore:true});
 const [{switches}]=exploration.singles;
 assert.deepEqual(switches.map(s=>[s.lower.choice,s.upper.choice]),[['Buy','Hold'],['Hold','Sell']]);
});

test('the joint scan updates two inputs in one metric and respects pins across notes',()=>{
 const metric=markdownBlock('volvelle-metrics','id: costs\nCost = X + Y\nX = 3 £\nY = 5 £');
 const decision=markdownBlock('volvelle-decision','Cost?\n  Current: 8 live [[Costs#costs]]\n  Pinned: 11 pinned [[Costs#costs]]');
 const ranges=['X','Y'].map(row=>({note:'Costs',row,id:'costs',low:0,high:6}));
 const out=sensitivityNotes({Costs:metric,Decision:decision},{ranges,note:'Decision',option:'Pinned',explore:true});
 assert.ok(out.rows.every(row=>row.cases.every(c=>c.result.gap>=0)));
 const {outcomes,robust}=out.exploration.joint;
 assert.deepEqual(outcomes.map(o=>o.worst.regret),[11,1]);
 assert.deepEqual(robust,['Pinned']);
 assert.deepEqual(out.pinned,['Costs #costs']);
});

test('a bad intermediate setting or joint probability cannot be scored as if valid',()=>{
 const model=inNote('id: ratio\nRate = Orders / Total\nOrders = 3\nTotal = 10',
  'Offer?\n  Buy\n    Win (p=30% live [[#ratio]]): 200\n    Loss (p=rest): 0\n  Pass: 90');
 const ranges=[{id:'ratio',row:'Orders',low:2,high:8},{id:'ratio',row:'Total',low:4,high:16}];
 const {joint}=sensitivityNotes(model,{ranges,explore:true}).exploration;
 assert.equal(joint.invalid,1);assert.equal(joint.total,4);
 assert.match(joint.firstIssue.error,/probability/);
 assert.equal(joint.robust,undefined);assert.equal(joint.outcomes,undefined);
 const undefinedRate=inNote('id: cost\nPrice = Spend / Divisor\nSpend = 10 £\nDivisor = 2','Choice?\n  Option: 5 live [[#cost]]\n  Other: 1');
 const {singles,priority}=sensitivityNotes(undefinedRate,{ranges:[{id:'cost',row:'Divisor',low:-1,high:1}],explore:true}).exploration;
 assert.match(singles[0].issue,/divide by zero/);assert.equal(priority,undefined);
});

test('test pricing separates the delay cost, break-even fee and a better certain fallback',()=>{
 const {experiment:x}=sensitivityNotes(notes,{experiment});
 assert.equal(x.action,'test');
 assert.equal(Math.round(x.breakEvenFee),1820);
 assert.equal(Math.round(x.net),320);
 assert.deepEqual(x.signals.map(s=>s.action),['Launch','Wait']);
 assert.equal(sensitivityNotes(notes,{experiment:{...experiment,cost:1820}}).experiment.action,'tie');
 assert.equal(sensitivityNotes(notes,{experiment:{...experiment,delay:1920}}).experiment.breakEvenFee,0);
 const model=inNote('id: p\nProbability = 0.25','Run?\n  Risky\n    Yes (p=25% live [[#p]]): 160\n    No (p=rest): 0\n  Skip: 0\n  Reserve: 60');
 const perfect={accuracy:1,secondAccuracy:1,cost:0,delay:26};
 const {experiment:result}=sensitivityNotes(model,{experiment:perfect});
 assert.equal(result.now.action,'Reserve');
 assert.deepEqual(result.signals.map(s=>s.action),['Risky','Reserve']);
 assert.equal(result.evpi,25);assert.equal(result.net,-1);assert.equal(result.breakEvenFee,null);
 const random=sensitivityNotes(model,{experiment:{accuracy:.5,secondAccuracy:.5,cost:0}}).experiment;
 assert.equal(random.evsi,0);assert.equal(random.action,'tie');
 for(const bad of [{cost:-1},{delay:-1},{secondAccuracy:2},{accuracy:'0.8'}])
  assert.throws(()=>sensitivityNotes(model,{experiment:{...perfect,...bad}}),/accuracy|non-negative/);
});
