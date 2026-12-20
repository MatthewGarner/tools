import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compareExperiments} from '../experiment-model.js';
import {experimentTree,assumptionMap,experimentBrief} from '../experiment-handoff.js';
import {blocks} from '../../assets/figure-fence.js';
import {outcome} from '../../volvelle/metric-decision.js';
import {sensitivityNotes} from '../../volvelle/decision-ranges.js';
import {parse} from '../../map/parse.js';

const source=readFileSync(new URL('../linked/index.html',import.meta.url),'utf8')
 .match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
const quick={name:'Quick',n:10,accuracy:.8,secondAccuracy:.8,setup:10,perUnit:2,days:1};
const slow={name:'Longer',n:40,accuracy:.9,secondAccuracy:.9,setup:5,perUnit:3,days:4};
const review=(tests=[quick,slow],dayCost=10,text=source)=>compareExperiments({'':text},{tests,dayCost});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('a larger test is more informative but loses once the fee and waiting time are charged',()=>{
 const model=review(),[a,b]=model.tests;
 assert.equal(model.action,'test');
 assert.deepEqual(model.leaders,['Quick']);
 assert.equal(model.now.best,740);assert.equal(model.choice.alternative,'Rotate');
 near(model.cutoff,650/1900);near(model.evpi,260);
 near(a.evsi,58);near(a.total,40);near(a.net,18);near(a.afterFee,758);
 near(a.breakEvenFee,48);near(a.breakEvenDays,2.8);
 near(a.winningRates.from,2);near(a.winningRates.to,28);near(b.winningRates.from,0);near(b.winningRates.to,2);
 assert.deepEqual(review([quick,slow],2).leaders,['Quick','Longer']);
 near(b.evsi,159);near(b.cost,125);near(b.delay,40);near(b.net,-6);
 assert.deepEqual(review([slow]).leaders,[]);assert.equal(review([slow]).action,'act');
 // Before delay, the longer test adds £34 against £28. Delay reverses that ranking.
 assert.deepEqual(review([quick,slow],0).leaders,['Longer']);
 const [busy,quiet]=a.signals;
 near(busy.chance,.56);near(busy.posterior,6/7);near(busy.remaining,650/7);
 assert.equal(busy.switches,false);assert.equal(quiet.switches,true);
 near(quiet.chance,.44);near(quiet.posterior,3/11);near(quiet.remaining,1250*3/11);
 assert.equal(quiet.action,'Rotate');
});

test('each design matches the single-test engine exactly, without inventing a sample-size effect',()=>{
 const first={...quick,accuracy:.91,secondAccuracy:.73};
 const model=review([first,{...first,name:'Double',n:20}]),[a,b]=model.tests;
 const {experiment}=sensitivityNotes({'':source},{experiment:{accuracy:.91,secondAccuracy:.73,cost:30,delay:10}});
 assert.equal(a.evsi,experiment.evsi);assert.equal(a.net,experiment.net);
 near(a.signals[0].chance,.6*.91+.4*.27);
 near(a.signals[0].posterior,.6*.91/a.signals[0].chance);
 assert.equal(b.winningRates,null,'a higher fee buys no improvement');
 near(a.net-b.net,20);assert.equal(a.evsi,b.evsi);
 near(a.signals.reduce((s,r)=>s+r.chance*r.remaining,0)+a.evsi,model.evpi);
 assert.deepEqual(review([quick,{...quick,name:'Equivalent'}]).leaders,['Quick','Equivalent']);
});

test('break-even, useless, reversed and impossible reports stay explicit',()=>{
 const tie=review([{...quick,setup:28}]);
 assert.equal(tie.action,'tie');assert.equal(tie.tests[0].net,0);assert.equal(tie.tests[0].breakEvenDays,1);
 const fixed=review([{...quick,accuracy:1,secondAccuracy:0}]).tests[0];
 assert.equal(fixed.winningRates,null);
 assert.equal(fixed.evsi,0);assert.equal(fixed.signals[1].posterior,null);
 assert.equal(fixed.signals[1].remaining,null);assert.equal(fixed.signals[1].switches,null);
 assert.equal(fixed.breakEvenFee,null);
 const reversed=review([{...quick,accuracy:0,secondAccuracy:0}]).tests[0];
 assert.equal(reversed.signals[0].posterior,0);assert.equal(reversed.signals[1].posterior,1);
 assert.equal(reversed.signals[0].remaining,0);near(reversed.evsi,260);
 assert.equal(review([quick],0).tests[0].breakEvenDays,null);
 assert.equal(review([quick],0,source.replace('6 days','0 days')).evpi,0);
});

test('inputs must be complete and finite with one unambiguous verified decision',()=>{
 for(const bad of [{name:' '},{n:0},{n:1.5},{perUnit:-1},{days:-2},{setup:NaN},{accuracy:1.1},
  {secondAccuracy:undefined},{accuracy:'0.8'},{perUnit:Number.MAX_SAFE_INTEGER}]){
  assert.throws(()=>review([{...quick,...bad}]));
 }
 assert.throws(()=>review([quick,{...quick,name:' QUICK '}]),/different name/);
 assert.throws(()=>review([]),/Compare one/);
 assert.throws(()=>review([quick],-1),/cost per day/);
 assert.throws(()=>review([quick],1,source.replace('#busy','#unknown')),/Missing/);
 assert.throws(()=>review([quick],1,source+'\n'+source.replace('Weekend','Other')),/Choose one/);
 assert.throws(()=>review([quick],1,source.replace('  Rotate: 250','  Rotate\n    Cold (p=.5): 2\n    Warm (p=rest): 3')),/two-outcome/);
});

test('fixed, styled, portable exports carry conclusions without disclosing links or guessing map positions',()=>{
 const [metric,decision]=source.split('\n\n');
 const model=compareExperiments({'Archive/Demand':metric,Plan:decision.replace('#busy','Archive/Demand#busy')},
  {note:'Plan',dayCost:10,tests:[quick,slow]});
 const sample=model.tests[0],style='palette: sage\nTitle?';
 const map=assumptionMap(model,sample,style),tree=experimentTree(model,style),brief=experimentBrief(model,sample);
 for(const text of [map,tree,brief])assert.doesNotMatch(text,/Archive|#busy|\[\[|live/);
 const [figure]=blocks(map),placement=parse(figure.source);
 assert.equal(figure.tool,'map');assert.equal(placement.preset,'assumptions');
 assert.equal(placement.palette,'sage');assert.deepEqual(placement.warnings,[]);
 assert.ok(placement.items.length>=4&&placement.items.every(i=>i.x===null&&i.y===null));
 const [fixed]=blocks(tree);
 assert.equal(fixed.tool,'tree');
 const now=outcome(fixed.source,false);
 assert.equal(now.choice,'Test · Quick');near(now.value,758);
 assert.deepEqual(now.options.map(r=>Math.round(r.value)),[740,758,734]);
 assert.match(brief,/Quick adds £18/);assert.match(brief,/27.27%.*Rotate/);
 assert.match(brief,/2.8 days/);
 assert.match(tree,/\(p=0\.56\)/);
 const exactTie=review([{...quick,setup:28}]);
 assert.equal(outcome(blocks(experimentTree(exactTie))[0].source,false).winners.length,2);
 const hostile=review([{...quick,name:'[[Other]]'}]);
 assert.throws(()=>experimentTree(hostile),/fixed tree/);
 assert.throws(()=>assumptionMap(hostile,hostile.tests[0]),/Simplify/);
 assert.doesNotMatch(experimentBrief(hostile,hostile.tests[0]),/\[\[Other\]\]/);
});

test('winning intervals agree with direct pricing on either side of a crossing and with an instant test',()=>{
 const designs=[quick,slow,{...quick,name:'Instant',accuracy:.8,secondAccuracy:.64,days:0,perUnit:0,setup:0}];
 const base=review(designs);
 for(const dayCost of [0,.1,1.9,2,2.1,28,100]){
  const expected=base.tests.filter(({winningRates:r})=>r&&r.from<=dayCost+1e-9&&(r.to===null||r.to>=dayCost-1e-9));
  assert.deepEqual(review(designs,dayCost).leaders,expected.map(t=>t.name));
 }
});

test('a single fixed quote needs no invented sample size or unit price',()=>{
 const test={...quick,setup:30,perUnit:0,n:null};
 const model=review([test]),row=model.tests[0];
 near(row.net,18);
 assert.match(experimentBrief(model,row),/£30 fixed fee/);
 assert.doesNotMatch(experimentBrief(model,row)+assumptionMap(model,row),/null/);
 assert.throws(()=>review([{...test,perUnit:3}]),/sample size/);
});
