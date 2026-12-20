import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessReports,compareExperiments} from '../experiment-model.js';
import {festivalNote,festivalTests} from '../experiment-festival.js';
import {sensitivityNotes} from '../../volvelle/decision-ranges.js';
import {experimentBrief,experimentTree,assumptionMap} from '../experiment-handoff.js';
import {blocks} from '../../assets/figure-fence.js';
import {outcome} from '../../volvelle/metric-decision.js';
import {parse} from '../../map/parse.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
const review=(tests=festivalTests,dayCost=10,note=festivalNote)=>compareExperiments({'':note},{tests,dayCost});
const [quick,survey]=festivalTests;

test('one linked cost affects three attendance outcomes, two tests issue different sets of reports',()=>{
 const {choice,now,tests:[a,b],action,leaders,evpi,cutoff}=review();
 assert.deepEqual(choice.outcomes.map(o=>o.payoff),[-1400,200,2600]);
 assert.equal(choice.alternative,'Small hall');
 assert.equal(cutoff,null);
 near(now.best,520);near(evpi,540);
 near(a.evsi,360);near(a.net,270);near(b.evsi,403.2);near(b.net,253.2);
 near(a.winningRates.from,4.4);near(a.winningRates.to,280);
 assert.equal(action,'test');assert.deepEqual(leaders,['Waitlist check']);
 assert.deepEqual(review(festivalTests,0).leaders,['Ticket survey']);
 assert.deepEqual(review(festivalTests,4.4).leaders,['Waitlist check','Ticket survey']);
 assert.equal(review(festivalTests,280).action,'tie');
 assert.equal(review(festivalTests,281).action,'act');
 const mixed=b.signals[1];
 assert.equal(mixed.report,'Mixed');near(mixed.chance,.4375);
 near(mixed.posterior[0],.0325/.4375);near(mixed.posterior[1],.36/.4375);near(mixed.posterior[2],.045/.4375);
 near(mixed.expected,328);near(mixed.best,400);assert.equal(mixed.action,'Small hall');assert.equal(mixed.switches,true);
 near(mixed.remaining,2200*.045/.4375);
 assert.equal(b.signals[2].switches,false);
 for(const test of [a,b]){
  near(test.signals.reduce((s,r)=>s+r.chance*r.remaining,0)+test.evsi,evpi);
  near(test.signals.reduce((s,r)=>s+r.chance*r.best,0)-test.total,test.afterFee);
  for(const [i,state] of choice.outcomes.entries())
   near(test.signals.reduce((s,r)=>s+r.chance*r.posterior[i],0),state.p);
 }
 const custom=festivalNote.replace('-1600 £','-1900 £');
 const changed=review([quick],10,custom);
 assert.equal(changed.now.action,'Small hall');near(changed.choice.outcomes[0].payoff,-1700);
 assert.equal(changed.tests[0].signals[0].switches,false);
 assert.equal(changed.tests[0].signals[1].switches,true);
 assert.ok(!sensitivityNotes({'':festivalNote}).test,'the lightweight reader keeps its binary scope');
});

test('reports with no information, perfect information, impossible states and a new prior',()=>{
 const design={...survey,conditionals:survey.conditionals.map((r,i)=>({...r,probabilities:[0,1,2].map(j=>+(i===j))}))};
 const {choice,evpi,tests:[test]}=review([design]);
 near(test.evsi,evpi);
 for(const signal of test.signals)assert.equal(signal.remaining,0);
 const blank={...survey,conditionals:survey.conditionals.map(r=>({...r,probabilities:[.3,0,.7]}))};
 const {signals,evsi}=assessReports(choice,blank);
 assert.equal(evsi,0);assert.equal(signals[1].chance,0);
 for(const field of ['action','posterior','switches','remaining','best'])assert.equal(signals[1][field],null);
 const first=assessReports(choice,quick);
 const conditional=assessReports(choice,design,first.signals[0].posterior);
 near(conditional.evsi,first.signals[0].remaining);
 near(conditional.now.expected,first.signals[0].expected);
 const known=assessReports(choice,design,[0,0,1]);
 assert.equal(known.evpi,0);assert.equal(known.evsi,0);
 const tie=assessReports(choice,quick,[0,11/12,1/12]);
 assert.equal(tie.now.action,null);assert.equal(tie.signals[0].switches,null);
 assert.throws(()=>assessReports(choice,survey,[.25,.1,.3]),/100%/);
});

test('reject incomplete, unlabelled or ambiguous conditionals before pricing',()=>{
 const bad=probabilities=>[{...quick.conditionals[0],probabilities},...quick.conditionals.slice(1)];
 for(const patch of [{accuracy:1},{conditionals:[]},{reports:[]},{reports:['a','A']},{reports:['','Missing']},
  {reports:['one','two','three']},{conditionals:quick.conditionals.toReversed()},
  ...[[.1,.8],[.3,.8],[null,1],['1',0],[1.1,-.1],[NaN,.7],[undefined,.2],[1]].map(p=>({conditionals:bad(p)}))])
  assert.throws(()=>review([{...quick,...patch}]),/Test 1/);
 assert.throws(()=>review([quick],0,festivalNote.replace('Quiet (','Full (')),/uncertain outcomes/);
 assert.throws(()=>review([quick],0,festivalNote.replace('Small hall: 400','Small hall\n    Weather\n      Sun (p=.5): 300\n      Rain (p=rest): 0')),/uncertain outcomes/);
 assert.throws(()=>review([quick],0,festivalNote.replace('#hire','#missing')),/Missing/);
});

test('a venue brief, unplaced map and fixed response tree travel without private links',()=>{
 const [metric,decision]=festivalNote.split('\n\n\x60\x60\x60volvelle-decision');
 const model=compareExperiments({'Private/Cost':metric,Plan:'\x60\x60\x60volvelle-decision'+decision.replace('#hire','Private/Cost#hire')},
  {note:'Plan',dayCost:10,tests:festivalTests});
 const test=model.tests[1],brief=experimentBrief(model,test),map=assumptionMap(model,test,''),tree=experimentTree(model,'');
 for(const text of [brief,map,tree])assert.doesNotMatch(text,/Private|#hire|\[\[|undefined|NaN/);
 assert.match(brief,/Quiet.*Weak 85%.*Mixed 13%.*Strong 2%/);
 assert.match(brief,/Mixed.*43.75%.*Steady 82.29%.*Switch to Small hall/);
 const placement=parse(blocks(map)[0].source);
 assert.deepEqual(placement.warnings,[]);
 assert.ok(placement.items.length===7&&placement.items.every(i=>i.x===null&&i.y===null));
 const result=outcome(blocks(tree)[0].source,false);
 assert.equal(result.choice,'Test · Waitlist check');
 near(result.value,790);near(result.options[2].value,773.2);
 assert.match(tree,/Report · Mixed → Small hall/);
 const risk=review([{...quick,reports:['[[Private]]','Yes']}]);
 assert.throws(()=>experimentTree(risk),/fixed tree/);
 assert.throws(()=>assumptionMap(risk,risk.tests[0]),/Simplify/);
 assert.doesNotMatch(experimentBrief(risk,risk.tests[0]),/\[\[Private\]\]/);
});

test('portable results retain report data independently and discard unrelated metadata',()=>{
 const design=structuredClone(quick);
 design.conditionals[0].origin='Private note';
 const model=review([design]);
 design.reports[0]='Changed';
 design.conditionals[0].probabilities[0]=0;
 assert.deepEqual(model.tests[0].conditionals,quick.conditionals);
 assert.deepEqual(model.tests[0].reports,quick.reports);
 assert.doesNotMatch(JSON.stringify(model),/Private note|Changed/);
});

test('a fourth outcome and a shared cost preserve terminal payoffs and tied alternatives',()=>{
 const custom=festivalNote.replace('Choose a venue','Choose a venue: -100')
  .replace('      Full (p=rest): 4200','      Full (p=30%): 4200\n      Overflow (p=rest): 6200')
  .replace('Cancel: 0','Cancel: 400');
 const design={...quick,conditionals:[...quick.conditionals,{outcome:'Overflow',probabilities:[0,1]}]};
 const model=review([design],10,custom);
 near(model.now.best,420);near(model.tests[0].net,270);near(model.choice.fallback,300);
 assert.equal(model.choice.alternative,'Small hall / Cancel');
 near(model.choice.outcomes[3].p,0);near(model.choice.outcomes[3].payoff,4500);
 assert.equal(model.tests[0].signals[0].action,'Small hall / Cancel');
 near(model.tests[0].signals[0].posterior[3],0);
});
