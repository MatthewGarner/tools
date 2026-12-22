import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {prepareRanges} from '../../volvelle/decision-ranges.js';
import {eveningNote} from '../switch-example.js';
import {switchPoints,outcomeLimits,meetsGoal} from '../outcome-limits.js';

function prepare(text,other=''){
 const docs=new Map([['Plan',calculationsIn(text)],['Demand',calculationsIn(other)]]);
 const entries=resolveCalculations(docs),entry=entries.find(e=>e.tool==='decision');
 const study=prepareRanges(docs,{note:entry.path});
 const input=id=>study.catalogue.inputs.find(i=>i.id===id);
 return {study,entry,input,points:(id,updates=[])=>switchPoints(study,entry,input(id),updates,entries),
  limits:(id,goal,updates=[])=>outcomeLimits(study,entry,input(id),goal,updates)};
}
const model=(tree,p=.55)=>`~~~volvelle-decision
${tree}
~~~
~~~volvelle-metrics
id: chance
Chance = ${p}
~~~`;

test('vary one live probability with all other trial changes held fixed',()=>{
 const {input,points,limits}=prepare(eveningNote);
 assert.deepEqual(points('friday-demand'),[{p:.625,winners:['Extend hours','Friday only']}]);
 const updates=[[input('friday-demand'),.375],[input('success'),.2]];
 // £800 × 37.5% = £300, tying both alternatives until every evening reaches 40%.
 assert.deepEqual(points('success',updates),[{p:.4,winners:['Extend hours','Keep hours','Friday only']}]);
 assert.deepEqual(limits('success',400,updates),{segments:[{from:.5,to:1}],nearest:.5});
 assert.deepEqual(limits('success',300,updates),{segments:[{from:0,to:1}],nearest:.2});
 assert.equal(input('friday-demand').value,.8);
});

test('a shared probability switches twice, omitting the losing full versus wait tie',()=>{
 const {points,limits,input}=prepare(model(`Choose
  Full
    Strong (p=60% live [[#chance]]): 48000 live [[Demand#earnings]]
    Weak (p=rest): -24000
  Small
    Strong (p=60% live [[#chance]]): 14000
    Weak (p=rest): -4000
  Wait: 0`,.6),`~~~volvelle-metrics
id: earnings
Return = Revenue - Cost
Revenue = 96000 £
Cost = 48000 £
~~~`);
 // Small earns 18,000p − 4,000 and Full earns 72,000p − 24,000.
 assert.deepEqual(points('chance'),[{p:2/9,winners:['Small','Wait']},{p:10/27,winners:['Full','Small']}]);
 assert.deepEqual(limits('chance',20000),{segments:[{from:.62,to:1}],nearest:.62});
 assert.equal(points('earnings'),null);
 assert.throws(()=>limits('earnings',10),/live probability/);
 assert.equal(input('chance').value,.6);
});

test('minimise minutes, including the wait and the cost common to both options',()=>{
 const {points,limits,input}=prepare(model(`min: minutes
Choose
  Bus: 5 live [[#wait]]
    Travel
      Clear (p=55% live [[#chance]]): 10
      Traffic (p=rest): 40
  Cycle: 27`)+`
~~~volvelle-metrics
id: wait
Time = 5 minutes
~~~`);
 assert.deepEqual(points('chance'),[{p:.6,winners:['Bus','Cycle']}]);
 assert.deepEqual(limits('chance',26),{segments:[{from:.64,to:1}],nearest:.64});
 const trial=[[input('wait'),2]];
 assert.deepEqual(points('chance',trial),[{p:.5,winners:['Bus','Cycle']}]);
 assert.deepEqual(limits('chance',26,trial),{segments:[{from:.54,to:1}],nearest:.55});
 assert.deepEqual(limits('chance',11,trial),{segments:[],nearest:null});
});

test('keep separate feasible bands, isolated endpoints and the nearest tested point',()=>{
 const {limits,input}=prepare(model(`Choose
  West
    Wet (p=50% live [[#chance]]): 10
    Dry (p=rest): 0
  East
    Wet (p=50% live [[#chance]]): 0
    Dry (p=rest): 10`,.5));
 const segments=[{from:0,to:.1},{from:.9,to:1}];
 assert.deepEqual(limits('chance',9),{segments,nearest:.1});
 assert.deepEqual(limits('chance',9,[[input('chance'),.51]]),{segments,nearest:.9});
 assert.deepEqual(limits('chance',10),{segments:[{from:0,to:0},{from:1,to:1}],nearest:0});
});

test('a second route into an outcome prevents interpolation and a failed case prevents advice',()=>{
 const text=model(`Choose
  Start
    Good (p=55% live [[#chance]]): 55 live [[#paid]]
    Bad (p=rest): 0
  Wait: 0`)+`
~~~volvelle-metrics
id: paid
Payout = Rate * Fee
Rate = 0.5 live [[#chance]]
Fee = 100 £
~~~`;
 const {points,limits}=prepare(text);
 assert.equal(points('chance'),null);
 // One option now pays 100p², so £64 needs 80%, not 64%.
 assert.deepEqual(limits('chance',64),{segments:[{from:.8,to:1}],nearest:.8});
 const invalid=prepare(text.replace('Rate * Fee','Fee / Rate'));
 assert.throws(()=>invalid.limits('chance',0),/0%.*divide by zero/);
});

test('a common setup cannot move the switch, and break-even distinguishes authored amounts',()=>{
 const {points,study,entry,input,limits}=prepare(model(`Choose: 10000000000000
  Try
    Clear (p=55% live [[#chance]]): 1
    Late (p=rest): 0
  Skip: 0.365`));
 assert.deepEqual(points('chance'),[{p:.365,winners:['Try','Skip']}]);
 const p=input('chance');
 assert.equal(switchPoints(study,entry,{...p,value:.9}),null);
 assert.throws(()=>limits('chance',Infinity),/finite target/);
 assert.throws(()=>limits('chance',0,[[p,.2],[p,.3]]),/one finite/);
 assert.throws(()=>limits('chance',0,[[p,1.01]]),/probability/);
 const {entry:fixed}=prepare(model(`Choose
  A
    Yes (p=55% live [[#chance]]): 1
    No (p=rest): 0
  B: 2`));
 assert.equal(meetsGoal(fixed.now,2.0000000000000004),false);
 const {entry:computed}=prepare(model(`Choose
  A
    Yes (p=80% live [[#chance]]): 1
    No (p=rest): 6
  B: 0`,.8));
 assert.equal(meetsGoal(computed.now,2),true);
 assert.equal(meetsGoal(computed.now,2.000001),false);
});
