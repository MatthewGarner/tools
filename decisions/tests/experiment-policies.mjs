import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blocks} from '../../assets/figure-fence.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculateNotes} from '../../dev/volvelle-package/calculate.js';
import {compareExperiments,testSettings} from '../experiment-model.js';
import {experimentBrief,experimentTree,assumptionMap} from '../experiment-handoff.js';
import {planFollowUp} from '../stopping-model.js';
import {stoppingBrief} from '../stopping-handoff.js';
import {festivalTests,festivalNote} from '../experiment-festival.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
const note=(chance,body)=>markdownBlock('volvelle-metrics','id: event\nChance = '+chance)+'\n'+markdownBlock('volvelle-decision',body);
const commute=note(.55,`min: minutes
Choose
  Bus: 5
    Clear (p=55% live [[#event]]): 10
    Traffic (p=rest): 40
  Cycle: 27`);
const launch=note(.35,`currency: £
Choose
  Full launch: -48000
    Renewal
      Strong (p=60% live [[#event]]): 96000
      Weak (p=rest): 24000
  Small launch: -10000
    Renewal
      Weak (p=rest): 6000
      Strong (p=60% live [[#event]]): 24000
  Wait: 0`);
const check={name:'Traffic check',n:null,accuracy:.8,secondAccuracy:.8,setup:1,perUnit:0,days:0};
const pilot={...check,name:'Pilot',setup:2000};
const evaluate=(text,...tests)=>compareExperiments({'':text},{dayCost:0,tests});
const fixed=copy=>calculateNotes({Copy:copy}).figures.find(f=>f.tool==='decision');
const confirmed={independentGivenOutcome:true};

test('minutes spent checking add to the trip once, at either stage and in the portable decision',()=>{
 const model=evaluate(commute,check),[t]=model.tests;
 // Among 100 trips, 44 clear and 9 slow journeys give a clear report.
 // Choose the bus then, cycle for the other 47 and always spend 1 minute checking.
 near(model.now.best,27);assert.equal(model.now.action,'Cycle');
 near(model.cutoff,.6);near(model.evpi,6.6);
 near(t.afterFee,(44*15+9*45+47*27+100)/100);
 near(t.net,2.66);near(t.evsi,3.66);near(t.breakEvenFee,3.66);
 assert.deepEqual(t.signals.map(s=>s.action),['Bus','Cycle']);
 near(t.signals[0].chance,.53);near(t.signals[0].posterior,44/53);
 assert.match(experimentBrief(model,t),/2.66 minutes/);
 assert.match(assumptionMap(model,t),/1 minutes?/);
 const copy=fixed(experimentTree(model));
 assert.equal(copy.goal,'min');assert.equal(copy.unit,'minutes');
 assert.equal(copy.current.choice,'Test · Traffic check');near(copy.current.value,24.34);
 const follow=evaluate(commute,check,{...check,name:'Camera',accuracy:1,secondAccuracy:1,setup:3});
 const plan=planFollowUp(follow,confirmed);
 near(plan.rows[0].afterFee,24.34-(9*18-53*3)/100);
 near(fixed(stoppingBrief(follow,plan)).current.value,27-plan.gain);
});

test('a common live event prices every rollout together, including the middle option',()=>{
 const model=evaluate(launch,pilot),[t]=model.tests;
 assert.equal(model.now.action,'Small launch');near(model.now.best,2300);
 assert.deepEqual(t.signals.map(s=>s.action),['Full launch','Wait']);
 near(t.signals[0].chance,.41);near(t.signals[0].posterior,28/41);
 near(t.signals[0].best,(28*48000-13*24000)/41);
 near(t.evsi,8020);near(t.net,6020);near(t.afterFee,8320);
 near(t.evsi+t.signals.reduce((sum,s)=>sum+s.chance*s.remaining,0),model.evpi);
 const tree=experimentTree(model);
 assert.match(tree,/Strong → Full launch/);assert.match(tree,/Weak → Wait/);
 assert.doesNotMatch(tree,/event|\[\[/);
 const later=evaluate(launch.replace('0.35','0.60'),pilot);
 near(later.now.best,19200);near(later.tests[0].net,320);
 assert.equal(later.tests[0].signals[1].action,'Small launch');
});

test('only a shared live source with matching outcome names supports a shared report',()=>{
 const duplicate=markdownBlock('volvelle-metrics','id: twin\nOther = 0.35');
 for(const change of ['Strong (p=35%)','Strong (p=35% pinned [[#event]])','Strong (p=35% live [[#twin]])','Good (p=35% live [[#event]])'])
  assert.throws(()=>evaluate(duplicate+'\n'+launch.replace('Strong (p=60% live [[#event]])',change),pilot),/same live/);
 assert.throws(()=>evaluate(launch.replace('id: event','id: missing'),pilot),/Missing/);
 const linked=launch.replaceAll('#event','Inputs#event').split('```volvelle-decision');
 const model=compareExperiments({Inputs:linked[0],Plan:'```volvelle-decision'+linked[1]},{note:'Plan',dayCost:0,tests:[pilot]});
 near(model.tests[0].net,6020);
 assert.doesNotMatch(experimentBrief(model,model.tests[0]),/Inputs|#event/);
});

test('changing a response can make a good test worse than acting now, without relabelling its best action',()=>{
 const custom={...pilot,responses:[null,'Full launch']};
 const model=evaluate(launch,custom),[t]=model.tests;
 assert.equal(model.action,'act');near(t.afterFee,-800);near(t.net,-3100);
 assert.equal(t.signals[1].action,'Wait');
 assert.equal(t.signals[1].selected,'Full launch');
 near(t.signals[1].value,(7*48000-52*24000)/59);
 assert.equal(t.breakEvenFee,null);
 assert.match(experimentTree(model),/Weak → Full launch/);
 assert.match(experimentBrief(model,t),/Full launch/);
 const waiting=evaluate(launch,{...pilot,responses:['Wait',null]});
 assert.equal(waiting.tests[0].signals[0].value,0,'a chosen certain zero must stay exactly zero');
 assert.match(experimentBrief(waiting,waiting.tests[0]),/even if the test is free/);
 const settings=JSON.parse(JSON.stringify(testSettings(model)));
 near(compareExperiments({'':launch},settings).tests[0].net,-3100);
 assert.throws(()=>compareExperiments({'':launch.replaceAll('Strong','Renewed')},settings),/outcome/);
 const slow=evaluate(commute,{...check,responses:['Cycle',null]});
 near(slow.tests[0].afterFee,28);near(slow.tests[0].net,-1);
 assert.equal(fixed(experimentTree(slow)).current.choice,'Now · Cycle');
 assert.throws(()=>evaluate(launch,{...pilot,responses:[null,'Discontinued']}),/response/);
 assert.throws(()=>planFollowUp(evaluate(launch,custom,{...pilot,name:'Another'}),confirmed),/response/);
});

test('free and uninformative reports preserve ties and impossible responses stay empty',()=>{
 const coin={...check,accuracy:.5,secondAccuracy:.5,setup:0};
 const tie=evaluate(commute.replace('0.55','0.60'),coin);
 assert.equal(tie.action,'tie');assert.equal(tie.now.action,null);
 assert.deepEqual(tie.tests[0].signals.map(s=>s.action),[null,null]);
 assert.match(experimentBrief(tie,tie.tests[0]),/Bus or Cycle/);
 assert.equal(evaluate(commute.replace('0.55','0.600001'),coin).now.action,'Bus');
 const impossible=evaluate(commute,{...check,accuracy:1,secondAccuracy:0}).tests[0].signals[1];
 for(const k of ['action','best','posterior','remaining','switches'])assert.equal(impossible[k],null);
});

test('a remainder on the first row cannot turn a break-even decision into a recommendation',()=>{
 // Eight ready shifts (one hour) and two delayed (six hours) average two hours.
 // Computing the remainder as a double before pricing would give .19999999999999996.
 const text=markdownBlock('volvelle-decision','min: hours\nChoose\n  Stay\n    Delay (p=rest): 6\n    Ready (p=80%): 1\n  Leave: 2');
 assert.equal(calculateNotes({'':text}).figures[0].current.choice,'Tie · Stay / Leave');
 const model=evaluate(text,{...check,accuracy:.5,secondAccuracy:.5});
 assert.equal(model.now.action,null);
 assert.deepEqual(model.tests[0].signals.map(s=>s.winners),[['Stay','Leave'],['Stay','Leave']]);
 const third=text.replace('Delay (p=rest): 6','Delay (p=.33 live [[#d]]): 4').replace('Ready (p=80%)','Ready (p=rest)')+
  '\n'+markdownBlock('volvelle-metrics','id: d\nRatio = Late / Days\nLate = 1 days\nDays = 3 days');
 const ratio=evaluate(third,{...check,accuracy:.5,secondAccuracy:.5});
 assert.equal(ratio.now.action,null);
 assert.deepEqual(ratio.tests[0].signals.map(s=>s.action),[null,null]);
});

test('a multi-report table gives the same benefit when expressed as avoided costs',()=>{
 const negative=festivalNote.replace('Choose a venue','min: £\nChoose a venue')
  .replaceAll('-1600','1600').replace(/: (200|1800|4200|400)\n/g,': -$1\n');
 const positive=evaluate(festivalNote,...festivalTests),mirror=evaluate(negative,...festivalTests);
 assert.deepEqual(mirror.leaders,positive.leaders);
 for(const [i,row] of mirror.tests.entries()){
  const original=positive.tests[i];
  near(row.net,original.net);near(row.afterFee,-original.afterFee);
  assert.deepEqual(row.signals.map(s=>s.action),original.signals.map(s=>s.action));
 }
});
