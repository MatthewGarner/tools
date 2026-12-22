import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,metricsIn,standalone} from './metrics.js';
import {references,calculationsIn,resolveCalculations,standaloneDecision,repairReference} from './metric-decision.js';
import {blocks} from '../assets/figure-fence.js';
import {decision} from '../dev/volvelle-markdown/tree-model.js';

const [supply,plan,vote]=metricsIn("```volvelle-metrics\nid: staffing\ntitle: Can we cover Saturday?\nHours available = Volunteers * Shift\nVolunteers = 12 person\nShift = 4 hours/person\n```\n\n```volvelle-metrics\nid: cover\ntitle: The current plan\nHours spare = Capacity - Demand\nCapacity = 40 hours live [[#staffing]]\nDemand = 42 hours\n```\n\n```volvelle-metrics\nid: approved\ntitle: At the January review\nHours spare = Capacity - Demand\nCapacity = 40 hours pinned [[#staffing]]\nDemand = 42 hours\n```");
const current=(...sources)=>calculate(new Map([['Today',sources]]));
test('live hours follow staffing changes while the original authorisation stays pinned',()=>{
 for(const n of [0,12,18.25]){
  const [a,b,c]=current(supply.replace('12 person',n+' person'),plan,vote);
  assert.equal(a.result.value,n*4);
  assert.equal(a.result.unit,'hours');
  assert.deepEqual(a.usedBy.map(x=>x.mode),['live','pinned']);
  assert.equal(b.result.value,n*4-42);
  assert.equal(c.result.value,-2);
  assert.equal(c.model.rows.get('Capacity').latest,n*4);
  assert.ok(!standalone(b).includes('staffing'));
  assert.equal(current(...metricsIn(standalone(b)))[0].result.value,b.result.value);
 }
});
test('a missing or duplicate supply cannot silently rebind or enter a verified copy',()=>{
 for(const rest of [[],[supply,supply],[supply,supply+'\ninvalid'],[supply.replace('hours','days')],[supply+'\nUnused = 1']]){
  const [b,c]=current(plan,vote,...rest);
  assert.equal(b.result.value,-2);
  assert.ok(b.result.issue);
  assert.throws(()=>standalone(b),/unverified/);
  assert.equal(c.result.value,-2);
  assert.equal(c.model.rows.get('Capacity').unverified,true);
 }
});
test('links name an exact note and ID and recover without searching for a similar note',()=>{
 const external=plan.replace('#staffing','Team/Rota#staffing');
 for(const [path,n] of [['Team/Rota',6],['Rota',-2],['Team/Shift',-2],['Team/Rota',6]]){
  const [b]=calculate(new Map([['Plan',[external]],[path,[supply]]]));
  assert.equal(b.result.value,n);
  assert.equal(Boolean(b.result.issue),n===-2);
 }
 for(const note of ['../Secret','/tmp/file','https://example.org','.obsidian/setup']){
  assert.match(current(plan.replace('#staffing',note+'#staffing'))[0].error,/local note/);
 }
});
test('no recursive updates, dimensional shortcuts or invalid denominators',()=>{
 const [a,b]=current(plan,plan.replace('id: cover','id: staffing').replace('#staffing','#cover'));
 assert.ok([a,b].every(e=>/Circular/.test(e.result.issue)));
 for(const [s,m] of [['Fans = Fans + Pat\nPat = 1',/Circular/],['Speed = X / Y\nX = 1 km\nY = 0 hours',/zero/],['Total = Beds + Drivers\nBeds = 1 bed\nDrivers = 1 person',/units/],['Rate = Missing + Missing',/Missing/]]){
  assert.match(current(s)[0].error,m);
 }
});
test('skip nested examples, comments and front matter',()=>{
 const md='```volvelle-metrics\n'+supply+'\n```';
 assert.deepEqual(metricsIn(['---',md,'---','<!--',md,'-->','~~~~',md,'~~~~',md].join('\r\n')),[supply]);
});

test('an open session retains only the last verified value of a live input',()=>{
 const known=new Map();
 const read=(...sources)=>calculate(new Map([['Today',sources]]),known);
 read(plan,supply);
 const [missing]=read(plan);
 assert.equal(missing.result.value,6);
 assert.ok(missing.result.issue);
 assert.throws(()=>standalone(missing),/unverified/);
 assert.equal(read(plan,supply.replace('12 person','14 person'))[0].result.value,14);
 assert.equal(read(plan)[0].result.value,14);
 read(vote);
 assert.equal(known.size,0);
 assert.equal(read(plan)[0].result.value,-2);
});

const demand={tool:'metrics',source:'id: busy\nRate = Count / Saturdays\nCount = 6 day\nSaturdays = 10 day'};
const choice={tool:'decision',source:`// A trial
title: Saturday
Hire?
  Book cover: -500
    Demand
      Busy (p=30% live [[#busy]]): 2000
      Quiet (p=rest): 100
  Wait: 100
  Rotate: 250`};
const replace=(item,before,after)=>({...item,source:item.source.replace(before,after)});
const review=(...entries)=>resolveCalculations(new Map([['Review',entries]]));
test('linked chance follows a metric and agrees with a complete independent tree',()=>{
 for(const count of [0,3,4,6,10]){
  const [entry,out]=review(choice,replace(demand,'6 day',count+' day'));
  assert.equal(entry.before.choice,'Rotate');
  assert.equal(entry.before.value,250);
  assert.equal(entry.now.choice,count>=4?'Book cover':'Rotate');
  assert.ok(Math.abs(entry.thresholds[0]-650/1900)<1e-10);
  assert.equal(out.usedBy[0].name,'Book cover › Demand › Busy probability');
  const [tree]=blocks(standaloneDecision(entry));
  assert.equal(tree.tool,'tree');
  assert.ok(tree.source.startsWith('// A trial'));
  assert.ok(!tree.source.includes('[['));
  const result=decision(tree.source);
  assert.equal(result.choice,entry.now.choice);
  assert.equal(result.mean(result.m.root),entry.now.value);
 }
 const [record]=review(replace(choice,'live','pinned'),demand);
 assert.equal(record.now.choice,'Rotate');
 assert.equal(record.refs[0].latest,.6);
 assert.equal(record.refs[0].current,.3);
 assert.equal(review(choice,replace(demand,'6 day','6.4 day'))[0].now.value,816);
});
test('an input can use a different metric for the chance and the payoff',()=>{
 const extra=replace(choice,': 2000',': 2000 live [[#takings]]');
 const takings={tool:'metrics',source:'id: takings\nTakings = 800 £'};
 const [entry]=review(extra,demand,takings);
 assert.equal(entry.now.choice,'Rotate');
 assert.equal(entry.thresholds.length,0);
 assert.equal(entry.now.options[0].value,20);
 const [mismatch]=review(extra,demand,replace(takings,'£','$'));
 assert.equal(mismatch.unverified,true);
 assert.match(mismatch.refs[1].issue,/Expected £/);
 const [tie]=review(replace(choice,'Wait: 100','Wait: 740'),demand);
 assert.deepEqual(tie.now.winners,['Book cover','Wait']);
});
test('live decisions stop on missing, conflicting, stale and dimensionally wrong inputs',()=>{
 for(const inputs of [[],[demand,demand],[demand,replace(demand,'10 day','invalid')],[replace(demand,'6 day','60 day')],[replace(demand,'6 day','-1 day')],[replace(demand,'10 day','10')],[replace(demand,'6 day','0 day live [[#gone]]')]]){
  const [entry]=review(choice,...inputs);
  assert.ok(entry.unverified);
  assert.equal(entry.now.choice,'Rotate');
  assert.throws(()=>standaloneDecision(entry),/unverified/);
  const [pin]=review(replace(choice,'live','pinned'),...inputs);
  assert.ok(pin.refs[0].issue);
  assert.equal(pin.unverified,false);
  assert.ok(standaloneDecision(pin).includes('p=0.3)'));
 }
});
test('only a unique linked branch with a fixed chance and remainder is valid',()=>{
 for(const [before,after] of [['30%','p=30%'],['30%','30%) (p=30%'],['30%','25-35%'],['p=rest','p=70%'],[': 250',': 100-250'],['#busy','../secret#busy'],['#busy','https://site#busy'],['#busy','/root#busy']]){
  const item=replace(choice,before,after);
  assert.throws(()=>references(item),Error,after);
  assert.ok(review(item,demand)[0].error);
 }
});
test('a move leaves a visible last value until the exact reference is repaired',()=>{
 const linked=replace(choice,'#busy','Ops/History#busy');
 const known={};
 const read=(file,path)=>resolveCalculations(new Map([['Review',[file]],[path,[demand]]]),known)[0];
 const original=read(linked,'Ops/History');
 assert.equal(original.now.value,740);
 const moved=read(linked,'History');
 assert.ok(moved.refs[0].retained);
 assert.equal(moved.now.value,740);
 assert.throws(()=>standaloneDecision(moved));
 const replaceLink=k=>repairReference(moved,moved.refs[0],k);
 assert.throws(()=>replaceLink('../History#busy'));
 assert.throws(()=>replaceLink('History#busy\nother'));
 assert.throws(()=>replaceLink('Ops/History#busy'));
 const corrected=replaceLink('History#busy');
 assert.equal(corrected,linked.source.replace('Ops/History','History'));
 const verified=read({...linked,source:corrected},'History');
 assert.equal(verified.unverified,false);
 assert.ok(!standaloneDecision(verified).includes('History'));
 assert.equal(read(linked,'History').now.value,250);
 const [metric]=review({tool:'metrics',source:plan});
 assert.equal(repairReference(metric,metric.model.rows.get('Capacity'),'Team/Rota#staffing'),plan.replace('#staffing','Team/Rota#staffing'));
});
test('recognise only outer calculation fences',()=>{
 const md=[demand,choice].map(e=>'```volvelle'+(e.tool==='decision'?' tree':'-metrics')+'\n'+e.source+'\n```').join('\n');
 assert.deepEqual(calculationsIn('~~~~\n'+md+'\n~~~~\n'+md),[demand,choice]);
});
