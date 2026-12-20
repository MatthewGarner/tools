import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {futures} from '../decisions/futures.js';
import {example} from '../volvelle/launch-model.js';
import {parse} from '../volvelle/diagrams/model.js';
import {markdownBlock} from '../assets/markdown-block.js';

const chance={id:'renewal',row:'Chance',expected:.6,low:.2,high:.8};
const setup={id:'setup',row:'Setup',low:36000,high:60000};
const launch={kind:'simulation',notes:{'':example},ranges:[chance,setup],draws:1000};
const metric=markdownBlock('volvelle-metrics','id: cost\nPrice = Left - Right\nLeft = 5 £\nRight = 5 £');
const bill=markdownBlock('volvelle-decision','title: Choose a contract\ncurrency: £\nWhich?\n  Variable: 0 live [[Private/Costs#cost]]\n  Fixed: 0');
const signed={kind:'simulation',note:'Plan',notes:{Plan:bill,'Private/Costs':metric},draws:1000,
 ranges:['Left','Right'].map(row=>({note:'Private/Costs',id:'cost',row,low:0,high:10,loading:1}))};

test('identical draws cancel exactly. Flipping one loading introduces real variation',()=>{
 const tied=futures(signed);
 assert.deepEqual(tied.interval,[0,0,0]);
 assert.match(tied.markdown,/volvelle-distribution/);
 assert.equal(tied.options[0].ties,1000);
 assert.equal(tied.options[0].wins,0);
 assert.equal(tied.options[1].meanRegret,0);
 assert.deepEqual(tied.leading,['Variable','Fixed']);
 const flip=futures({...signed,ranges:[signed.ranges[0],{...signed.ranges[1],loading:-1}]});
 assert.ok(flip.interval[0]<-7&&flip.interval[2]>7);
 assert.equal(flip.options[0].wins+flip.options[1].wins,1000);
 assert.ok(flip.options[0].meanRegret>2&&flip.options[0].meanRegret<3);
 assert.doesNotMatch(flip.markdown,/Private|Costs|\[\[/);
});

test('all options get one common vector and shared cost changes both branches once',()=>{
 const a=futures(launch);
 assert.deepEqual(a,futures(launch));
 assert.notDeepEqual(a.interval,futures({...launch,seed:12345}).interval);
 assert.equal(a.options[1].mean,0);
 assert.ok(Math.abs(a.mean-12000)<1200);
 assert.ok(a.standardError>0&&a.standardError<550);
 const b=futures({...launch,ranges:[{...chance,shape:'triangular'}]});
 assert.ok(Math.abs(b.mean-14400)<1400);
 const single=futures({...signed,ranges:[{...signed.ranges[0],shape:'integer',low:4,high:6}]});
 assert.ok(single.options[0].ties>275&&single.options[0].ties<395);
 assert.equal(single.options[0].worstRegret,1);
});

test('minimum level holds in every tested corner. Impossible means the best shortfall is reported',()=>{
 const test={...launch,kind:'target'};
 const out=futures(test);
 assert.equal(out.first.level,.5);
 assert.equal(out.total,42);
 assert.deepEqual(out.first.values,[.5,60000]);
 assert.equal(out.first.gap,0);
 assert.equal(out.first.rivals[0],'Wait');
 const impossible=futures({...test,lead:30000});
 assert.equal(impossible.passing,0);
 assert.equal(impossible.best.level,.8);
 assert.equal(impossible.shortfall,8400);
 assert.equal(futures({...test,lead:1}).first.level,.53);
});

test('never assume a monotone response or merge distinct passing regions',()=>{
 const square=markdownBlock('volvelle-metrics','id: cost\nPrice = Amount * One\nAmount = X * X\nX = 2\nOne = 1 £');
 const notes={...signed.notes,'Private/Costs':square};
 const result=futures({...signed,notes,kind:'target',lead:1,steps:4,ranges:[{...signed.ranges[0],row:'X',low:-2,high:2}]});
 assert.equal(result.segments,2);
 assert.equal(result.passing,4);
 assert.equal(result.first.level,-2);
 assert.equal(result.last.level,2);
});

test('invalid joint inputs stop the analysis even if every endpoint alone is valid',()=>{
 const fraction=markdownBlock('volvelle-metrics','id: p\nRate = Count / All\nCount = 2 days\nAll = 20 days');
 const note=markdownBlock('volvelle-decision','Weekend?\n  Hire\n    Demand\n      Busy (p=10% live [[#p]]): 40\n      Quiet (p=rest): -10\n  Rotate: 0');
 const request={notes:{'':fraction+'\n'+note},ranges:[{id:'p',row:'Count',low:1,high:12},{id:'p',row:'All',low:5,high:20}]};
 assert.throws(()=>futures({...request,kind:'simulation'}),/Sample .*probability.*No samples were discarded/);
 assert.throws(()=>futures({...request,kind:'target'}),/Invalid combination.*probability/);
});

test('bad ranges, stale inputs, impossible distributions and runaway requests fail closed',()=>{
 for(const patch of [{seed:1.2},{draws:0},{ranges:[{...chance,expected:.3}]},{ranges:[{...chance,loading:2}]},
  {ranges:[{...chance,shape:'triangular',high:.4}]},{ranges:[{...chance,shape:'integer'}]},
  {kind:'target',steps:0},{kind:'target',lever:4},{kind:'target',lead:-2},
  {kind:'target',steps:1000,ranges:[chance,setup,{id:'members',row:'Conversion',low:.04,high:.12},
   {id:'members',row:'Readers',low:8000,high:12000},{id:'strong',row:'Margin',low:100,high:150}]}])
   assert.throws(()=>futures({...launch,...patch}));
});

test('the offline command reproduces the calculation and the independently readable chart',()=>{
 const run=(input,...args)=>spawnSync(process.execPath,['dev/decision-study.mjs',...args],{input:JSON.stringify(input),encoding:'utf8'});
 const result=run(launch);
 assert.equal(result.status,0,result.stderr);
 const {markdown}=JSON.parse(result.stdout);
 const chart=run(launch,'--markdown');
 assert.equal(chart.stdout,markdown);
 const body=markdown.split('\n').slice(1,-1).join('\n');
 const histogram=parse('volvelle-histogram',body);
 assert.equal(histogram.total,launch.draws);
 assert.ok(histogram.rows.length>=5&&histogram.rows.length<=15);
 const bad=run({...launch,seed:NaN},'--markdown');
 assert.equal(bad.status,2);
 assert.equal(bad.stdout,'');
});

test('the study command can price one flat test on the same linked input',()=>{
 const input=JSON.stringify({kind:'experiments',notes:launch.notes,dayCost:10,
  tests:[{name:'Trial',accuracy:.8,secondAccuracy:.8,n:null,setup:2000,perUnit:0,days:1}]});
 const run=spawnSync(process.execPath,['dev/decision-study.mjs'],{input,encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);
 const report=JSON.parse(run.stdout);
 assert.equal(report.action,'act');
 assert.equal(Math.round(report.tests[0].net),-90);
});
