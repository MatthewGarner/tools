import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,metricsIn,standalone} from './metrics.js';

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
