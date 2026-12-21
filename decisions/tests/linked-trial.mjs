import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examples} from '../linked/examples.js';
import {originalStudy,pinStudy,appendPin,readPins,replayPin,applyTrial} from '../linked/study.js';
import {calculationsIn,resolveCalculations,standaloneDecision} from '../../volvelle/metric-decision.js';
import {prepareRanges} from '../../volvelle/decision-ranges.js';
import {priceDesigns,testSettings} from '../experiment-model.js';
import {outcomeLimits,switchPoints} from '../outcome-limits.js';
import {shift} from './fixtures/shift.mjs';

function read(text,other={},note='Trial'){
 const notes=new Map([[note,text],...Object.entries(other)]);
 const documents=new Map([...notes].map(([path,text])=>[path,calculationsIn(text)]));
 const entries=resolveCalculations(documents),entry=entries.find(e=>e.tool==='decision');
 const study=prepareRanges(documents,{note,source:entry.source});
 return {entry,entries,documents,notes,study};
}
function testOf(example){
 return {dayCost:0,tests:[{name:example.test,n:null,accuracy:.8,secondAccuracy:.8,setup:example.price,days:0,perUnit:0}]};
}

test('rollout trial, price, threshold and portable comparison all follow one shared event',()=>{
 const example=examples['#rollout'];
 const text='Private prose\r\n\r\n'+example.note.replaceAll('\n','\r\n');
 const context=read(text);
 const {entry,study,entries}=context;
 const axis=study.catalogue.inputs[0];
 assert.equal(entry.now.value,19200);
 assert.deepEqual(switchPoints(study,entry,axis,[],entries).map(p=>Math.round(p.p*10000)),[2222,3704]);
 const changes=new Map([[axis,.35]]);
 const result=applyTrial(context,changes);
 assert.equal(result.copies.get('Trial'),text.replace('Chance = 0.6','Chance = 0.35'));
 assert.equal(context.notes.get('Trial'),text);
 assert.deepEqual(result.entry.now.options.map(o=>o.value),[1200,2300,0]);
 assert.doesNotMatch(standaloneDecision(result.entry),/\[\[/);
 const tested=read(result.copies.get('Trial'));
 const model=priceDesigns(tested.study,testOf(example));
 assert.equal(model.tests[0].net,6020);
 assert.deepEqual(model.tests[0].signals.map(s=>s.action),['Full launch','Wait']);
 const pin=pinStudy(context,changes,{goal:20000,axis,design:testSettings(model)});
 assert.doesNotMatch(JSON.stringify(pin),/Private prose/);
 const next=appendPin(text,pin,'Fixed result');
 assert.equal(calculationsIn(next).length,calculationsIn(text).length);
 assert.equal(next.includes('\n')&&!next.replaceAll('\r\n','').includes('\n'),true);
 const [frozen]=readPins(next);
 const reopened=read(next,{},'Renamed');
 const replay=replayPin(reopened,frozen);
 assert.equal(replay.stale,false);
 assert.equal(replay.result.value,2300);
 assert.equal(priceDesigns(prepareRanges(applyTrial(reopened,replay.changes).documents,{note:'Renamed'}),replay.design).tests[0].net,6020);
 assert.equal(replay.goal,20000);
 assert.deepEqual(outcomeLimits(reopened.study,reopened.entry,replay.axis,replay.goal,[...replay.changes]).segments,[{from:.62,to:1}]);
 const changed=read(next.replace('Readers = 10000','Readers = 5000'));
 assert.equal(replayPin(changed,frozen).stale,true);
 assert.equal(replayPin(changed,frozen).result.choice,'Wait');
 assert.equal(originalStudy(frozen).result.choice,'Small launch');
 assert.equal(originalStudy(frozen).result.value,2300);
});

test('commute trial edits multiple live sources together, independent of number of users',()=>{
 const {note}=examples['#commute'];
 const c=read(note);
 const inputs=c.study.catalogue.inputs;
 const wait=inputs.find(i=>i.id==='wait'),cycle=inputs.find(i=>i.id==='cycle');
 const result=applyTrial(c,new Map([[wait,2],[cycle,26]]));
 assert.equal(result.entry.now.choice,'Bus');
 assert.ok(Math.abs(result.entry.now.value-25.5)<1e-10);
 assert.equal(result.effects.filter(e=>e.tool==='decision').length,1);
 assert.equal(result.copies.get('Trial'),note.replace('Wait = 5 minutes\n','Wait = 2 minutes\n').replace('Cycle = 27 minutes','Cycle = 26 minutes'));
 assert.equal(outcomeLimits(c.study,c.entry,inputs[0],26).nearest,.64);
 assert.throws(()=>applyTrial(c,new Map([[inputs[0],2]])),/0 to 1/);
 assert.equal(c.notes.get('Trial'),note);
});

test('pins store only the live graph and preserve a tie even when two source edits cancel',()=>{
 const move=shift.indexOf('```volvelle-metrics');
 const text=shift.slice(0,move).replace('[[#ready]]','[[Demand#ready]]')+shift.slice(shift.lastIndexOf('```volvelle-metrics'));
 const demand='Unrelated prose\n\n'+shift.slice(move,shift.lastIndexOf('```volvelle-metrics'));
 const c=read(text,{Demand:demand});
 const count=c.study.catalogue.inputs.find(i=>i.row==='Count');
 const trial=new Map([[count,8]]);
 const next=applyTrial(c,trial);
 assert.deepEqual(next.entry.now.winners,['Local','Agency']);
 assert.equal(next.copies.get('Trial'),text);
 assert.equal(next.copies.get('Demand'),demand.replace('9 days','8 days'));
 const pin=pinStudy(c,trial);
 assert.doesNotMatch(JSON.stringify(pin),/Unrelated prose|Cover = 10/);
 assert.equal(originalStudy(pin).result.winners.length,2);
 assert.equal(replayPin(read(text,{Demand:demand+'comment'}),pin).stale,false);
 const doubled=read(text,{Demand:demand.replace('9 days','18 days').replace('10 days','20 days')});
 assert.equal(doubled.entry.now.value,c.entry.now.value);
 assert.equal(replayPin(doubled,pin).stale,true);
 assert.equal(replayPin(doubled,pin).result.choice,'Agency');
 assert.throws(()=>read(text),/Demand|input|found|missing/i);
});

test('malformed or incompatible studies cannot silently replace a current choice',()=>{
 const text=examples['#commute'].note;
 const c=read(text);
 const pin=pinStudy(c,new Map());
 const damaged=structuredClone(pin);damaged.result[0].value=-9;
 assert.throws(()=>originalStudy(damaged),/reproduce/);
 assert.throws(()=>replayPin(read(text.replace('min:','max:')),pin),/objective/);
 assert.throws(()=>replayPin(c,{...pin,changes:[[[null,'wait','Wait','hours'],3]]}),/unit/);
 assert.match(readPins('```tools-study\n{}\n```')[0].issue,/Unreadable/);
 assert.equal(readPins('~~~~\n```tools-study\n{}\n```\n~~~~').length,0);
});

test('vary an observed numerator in its own units, refusing a sweep with impossible rates',()=>{
 const c=read(shift);
 const count=c.study.catalogue.inputs.find(i=>i.row==='Count');
 const sweep=high=>outcomeLimits(c.study,c.entry,count,1.5,[],{low:0,high,steps:high});
 assert.deepEqual(sweep(10),{segments:[{from:9,to:10}],nearest:9});
 assert.throws(()=>sweep(11),/Cannot check 11/);
 assert.throws(()=>sweep(101),/steps/);
});
