import {decisionBoundary} from './decision-boundary.js';
import {parse as diagram} from './diagrams/model.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {example,launch,change,note,record,cohortSource,pilotCohort,readingClubSample} from './launch-model.js';
import {calculationsIn,resolveCalculations,repairReference,standaloneDecision} from './metric-decision.js';
import {standalonePlan} from './decision-options.js';
import {parse as roadmap} from '../roadmap/parse.js';
import {blocks} from '../assets/figure-fence.js';
import {calculateNotes} from '../dev/volvelle-package/calculate.js';

const current=launch(example);
const run=patch=>launch(change(current,patch));
const read=text=>resolveCalculations(new Map([['',calculationsIn(text)]])).at(-1);
const near=(n,expected)=>assert.ok(Math.abs(n-expected)<1e-7,n+' versus '+expected);
const date={date:'2027-01-15',review:'2027-07-15',action:'Launch',reason:'A small commitment.'};

test('one shared audience and one cost feed both outcomes in a note, in Tools and in an agent report',()=>{
 for(const readers of [0,1000,10000,12345])for(const conversion of [0,8,10.5,100])for(const chance of [0,20,60,100]){
  const m=run({readers,conversion,chance,setup:49500});
  const members=readers*conversion/100;
  const ev=members*(30+90*chance/100)-49500;
  near(m.test.now.expected,ev);
  near(m.decision.now.options[0].value,ev);
  const results=calculateNotes({Example:note(m.source)}).figures;
  const result=results.at(-1);
  assert.equal(result.verified,true);
  near(result.current.value,Math.max(0,ev));
  near(result.experiment.afterFee,m.test.afterFee);
  assert.deepEqual(result.plan,m.decision.plan);
  assert.deepEqual(results[0].usedBy.map(x=>x.id),['strong','weak']);
  assert.deepEqual(results[1].usedBy.map(x=>x.id),['strong','weak']);
 }
});

test('a noisy pilot is optional and can favour testing when the immediate choice is to wait',()=>{
 near(current.test.net,-80);
 const july=run({chance:20});
 assert.equal(july.decision.now.choice,'Wait');
 near(july.test.net,1840);
 assert.deepEqual(july.test.signals.map(s=>s.action),['Launch','Wait']);
 const asymmetric=run({accuracy:100,specificity:0,cost:130});
 assert.equal(asymmetric.test.net,-130);
 assert.equal(asymmetric.test.signals[1].posterior,null);
 const pinned=run({chance:20,pin:true});
 near(pinned.test.net,-80);
 assert.equal(pinned.decision.refs[0].latest,.2);
 assert.equal(pinned.decision.plan[0],'Open paid enrolment');
 const bare=read(example.replace(/^test:.*\n/gm,''));
 assert.equal(bare.experiment,undefined);
 assert.deepEqual(bare.plan,current.decision.plan);
});

test('independent snapshots reopen as real trees and roadmaps, including an explicit dissent',()=>{
 const dissent=record(current,{...date,action:'Wait',reason:'Evidence\n```volvelle-metrics\nid: readers\n```'});
 const review=note(run({chance:20}).source,[dissent]);
 assert.equal(calculationsIn(review).length,6);
 const [tree,plan]=blocks(review);
 assert.equal(tree.tool,'tree');
 assert.doesNotMatch(tree.source,/test:|plan:|\[\[/);
 assert.match(tree.source,/p=0.6\)/);
 assert.equal(plan.tool,'roadmap');
 const m=roadmap(plan.source);
 assert.deepEqual(m.warnings,[]);
 assert.deepEqual(m.items.map(i=>i.title),['Keep the waiting list','Interview readers','Revisit the offer']);
 assert.equal(standalonePlan(read(review)),standalonePlan(run({chance:20}).decision));
 const pilot=record(current,{...date,action:'Run the pilot'});
 assert.deepEqual(blocks(pilot).map(x=>x.tool),['tree']);
 assert.throws(()=>record(current,{...date,date:'2027-02-29'}),/valid/);
 assert.throws(()=>record(current,{...date,review:'2027-01-01'}),/later/);
});

test('no plan on a tie or a missing dependency, no test pricing from stale fallback data',()=>{
 for(const m of [run({chance:50,high:90,low:30}),run({chance:33.3333333333333})]){
  assert.equal(m.test.now.action,null);
  assert.equal(m.decision.now.winners.length,2);
  assert.equal(m.decision.plan,undefined);
  assert.throws(()=>standalonePlan(m.decision),/one leading/);
 }
 const missing=example.replace('id: members','id: moved');
 const wrong=read(missing);
 assert.ok(wrong.unverified);
 assert.equal(wrong.experiment,undefined);
 assert.equal(wrong.plan,undefined);
 assert.throws(()=>standaloneDecision(wrong),/unverified/);
 const report=calculateNotes({A:missing});
 assert.equal(report.verified,false);
 assert.equal(report.figures.at(-1).current,null);
 assert.equal(report.figures.at(-1).plan,undefined);
});

test('instructions survive a precise path repair and never change standalone tree syntax',()=>{
 const entry=read(example);
 const next=repairReference(entry,entry.refs[1],'Other#strong');
 assert.equal(next,entry.source.replace('[[#strong]]','[[Other#strong]]'));
 for(const text of ['80% | 80% | -1','92 | 80% | 10','100.5% | 80% | 20','1% | 2% | 2e3','1% | 2% | 3\ntest: 1% | 2% | 4']){
  assert.match(read(example.replace('80% | 80% | 2000',text)).error,/Line/);
 }
 for(const text of ['Go | a | b | c','Wait | a | b | c','Launch | a | b','Launch | a | [blocked] | c','Launch | A -- note | b | c']){
  assert.match(read(example.replace(/^plan: Launch .+$/m,'plan: '+text)).error,/plan|plain/);
 }
});

test('numeric edits preserve line endings, unrelated amounts, saved inputs and the narrow teaching contract',()=>{
 const text=example.replaceAll('\n','\r\n');
 const source=change(launch(text),{setup:46000,high:125.8,chance:20,pin:true});
 assert.equal(source,text.replace('Setup = 48000 £\r','Setup = 46000 £\r').replace('Margin = 120','Margin = 125.8').replace('Chance = 0.6','Chance = 0.2').replace('p=60% live','p=60% pinned'));
 assert.throws(()=>launch(example.replace(' - Setup',' + Setup')),/equations/);
 assert.throws(()=>run({chance:101}),/percentages/);
 assert.throws(()=>run({readers:8.5}),/whole/);
});

test('a standalone switch chart agrees with the immediate choice and carries no test cost or live links',()=>{
 for(const model of [current,run({chance:20}),run({chance:10,pin:true}),run({chance:0}),run({chance:100})]){
  const copy=decisionBoundary(model.decision);
  assert.doesNotMatch(copy,/\[\[|test:|plan:/);
  const parsed=diagram('volvelle-boundary',copy.split('\n').slice(1,-1).join('\n'));
  assert.deepEqual(parsed.winners,model.decision.now.winners);
  assert.equal(parsed.switches[0].fraction,'1/3');
  assert.equal(parsed.probability.chance,model.test.p);
 }
 assert.equal(decisionBoundary({...current.decision,unverified:true}),null);
 assert.equal(decisionBoundary({error:'unavailable'}),null);
 assert.equal(decisionBoundary(run({chance:33.33333333333333}).decision),null);
});

test('a single uncertain action can compete with multiple guaranteed payments',()=>{
 const entry=read(example.replace(/^plan:.*\n|^test:.*\n/gm,'').replace('  Wait: 0','  Wait: 0\n  Licence: 3000'));
 const copy=decisionBoundary(entry);
 assert.match(copy,/Licence = 3000/);
 assert.match(copy,/Wait = 0/);
 const chart=diagram('volvelle-boundary',copy.split('\n').slice(1,-1).join('\n'));
 assert.equal(chart.rows.length,3);
 assert.deepEqual(chart.winners,entry.now.winners);
 assert.equal(chart.switches[0].fraction,'3/8');
});


test('a complete cohort supplies a typed contribution and changes the decision and plan',()=>{
 const before=launch(change(current,{high:125.5}));
 const linked=launch(cohortSource(before,pilotCohort));
 assert.equal(linked.cohort.payments,500);
 assert.equal(linked.cohort.average,5);
 assert.equal(linked.values.high,75);
 assert.equal(linked.entries[0].result.unit,'£/people');
 assert.deepEqual(linked.entries[0].usedBy.map(e=>e.id),['strong']);
 assert.equal(linked.test.now.expected,-2400);
 assert.equal(linked.decision.now.choice,'Wait');
 assert.equal(linked.decision.plan[0],'Keep the waiting list');
 near(linked.test.net,1840);
 assert.equal(cohortSource(linked,null),before.source);
 const revised=launch(cohortSource(linked,{...pilotCohort,monthly:24}));
 assert.equal(revised.values.high,120);
 assert.equal(revised.decision.now.choice,'Launch');
 assert.equal(revised.decision.plan[0],'Open paid enrolment');
 const report=calculateNotes({Club:note(revised.source)});
 assert.equal(report.verified,true);
 assert.equal(report.figures.at(-1).current.value,19200);
 assert.equal(report.figures.at(-1).plan[0],'Open paid enrolment');
});

test('the original paid cohort and chosen plan stay fixed when the live cohort changes',()=>{
 const md=readingClubSample();
 const working=md.split('## Working model')[1];
 assert.match(md,/2027-01-15 · Launch · Pinned/);
 assert.match(md,/800 payments/);
 assert.match(md,/Open paid enrolment/);
 assert.equal(read(working).now.choice,'Wait');
 assert.equal(read(working).plan[0],'Keep the waiting list');
 assert.equal(calculateNotes({Review:md}).verified,true);
 const changed=md.replace('Month 12 = 12 people','Month 12 = 0 people');
 near(read(changed).experiment.now.expected,-3264);
 assert.equal(changed.split('## Working model')[0],md.split('## Working model')[0]);
});

test('a cohort uses all twelve observed months, with no additions or fractional people',()=>{
 const cohort=patch=>launch(cohortSource(current,{...pilotCohort,...patch}));
 const values=n=>Array(12).fill(n);
 assert.throws(()=>cohort({counts:values(0)}),/first month/);
 assert.throws(()=>cohort({counts:values(2).slice(1)}),/12/);
 assert.throws(()=>cohort({counts:values(2.2)}),/whole/);
 assert.throws(()=>cohort({counts:[10,...values(11).slice(1)]}),/increase/);
 assert.throws(()=>cohort({start:'2026-13'}),/month/);
 assert.throws(()=>cohort({monthly:-1}),/non-negative/);
 near(cohort({counts:values(1),monthly:2.35}).values.high,28.2);
 near(cohort({counts:[8,...values(0).slice(1)]}).values.high,15);
 const source=cohort({}).source.replaceAll('\n','\r\n');
 const revised=cohortSource(launch(source),{...pilotCohort,monthly:15.75});
 assert.equal(revised,source.replace('15 £/people','15.75 £/people'));
 assert.throws(()=>launch(source.replace('Month 2 = 75','Month 2 = 101')),/increase/);
 assert.throws(()=>launch(source.replace('Payments / Month 1','Payments * Month 1')),/equations/);
});
