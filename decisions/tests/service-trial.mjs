import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../../volvelle/buses-model.js';
import {calculateNotes} from '../../dev/volvelle-package/calculate.js';
import {advice,assess,serviceNote} from '../service/assessment.js';
import {changes,leading,nextTie,verdict,readWorkingParams,workingParams,readWorkingSettings,workingSettings,surveyDecision} from '../service/trial.js';
import {describeSurvey,priceSurvey} from '../service/survey.js';

const run=patch=>assess({...defaults,...patch});

test('rank wait-eligible splits before ride targets, keeping the selected timetable separate',()=>{
 const m=run({target:185});
 // 1 West serves 190 busy, 170 quiet. 2 West serves 200 busy, 140
 // quiet. Their difference is 30 − 40p, zero at p=3/4.
 assert.deepEqual(m.allowed.map(p=>p.mean),[183,179,165]);
 assert.equal(m.selected.mean,179);
 assert.equal(m.qualifying.length,0);
 assert.deepEqual(leading(m).map(p=>p.west),[1]);
 assert.match(verdict(m),/4 rides ahead/);
 assert.match(nextTie(m),/2 West.*75%/);
 const tie=run({chance:75});
 assert.deepEqual(leading(tie).map(p=>p.west),[1,2]);
 assert.match(verdict(tie),/tie at 185/);
 assert.match(advice(tie),/2 qualifying splits tie at 185/);
 assert.equal(nextTie(tie),'');
 assert.match(nextTie(run({chance:76})),/1 West.*75%/);
 assert.match(nextTie(run({chance:99})),/3 West.*100%/);
 assert.match(nextTie(run({busy:222,quiet:71,east:143})),/between 82% and 83%/);
 assert.deepEqual(leading(run({chance:100})).map(p=>p.west),[2,3]);
});

test('one, zero and several possible splits lead to different advice and survey availability',()=>{
 const only=run({wait:60}),none=run({wait:45});
 assert.match(verdict(only),/Only 2 West \/ 2 East/);
 assert.deepEqual(leading(only).map(p=>p.mean),[179]);
 assert.deepEqual(leading(none),[]);
 assert.match(verdict(none),/No split works.*3 departures per route/);
 for(const m of [only,none]){
  assert.equal(nextTie(m),'');
  assert.throws(()=>surveyDecision(m),/at least two/);
 }
 const open=run({total:1,west:1,coverage:0});
 assert.equal(open.allowed.length,2);
 assert.match(surveyDecision(open),/no wait limit/);
});

test('the full note and fragment keep both fleets, including pending infeasible settings and separate demand checks',()=>{
 const live=run({total:8,west:6,other:7,estimates:[{busy:130,quiet:55,east:240,chance:32}]});
 const model=run({wait:45,estimates:[{busy:150,quiet:60,east:180,chance:40}]});
 const {input}=model,base=live.input;
 const note=serviceNote(model,live);
 assert.match(note,/Trial only/);
 assert.match(note,/Trial · No eligible split/);
 assert.ok(changes(model,live).some(s=>s.includes('32% → 150, 60, 180, 40%')));
 const results=[
  readWorkingSettings(note.replaceAll('179 rides','111 rides')),
  readWorkingSettings(workingSettings(input,base).replaceAll('\n','\r\n')),
  readWorkingParams(new URLSearchParams(workingParams(input,base).toString()))
 ];
 for(const pair of results){
  assert.deepEqual(pair,{input,live:base});
  assert.equal(serviceNote(assess(pair.input),assess(pair.live)),note);
 }
 assert.deepEqual(readWorkingSettings(serviceNote(live)),{input:base});
 assert.deepEqual(readWorkingParams(workingParams(base)),{input:base});
 const duplicate=workingParams(input,base);
 duplicate.append('trial',duplicate.get('trial'));
 assert.throws(()=>readWorkingParams(duplicate),/one trial/);
 assert.throws(()=>readWorkingSettings(note.replace('Max average wait (min) = 45','Max average wait (min) = 9')),/from 10 to 120/);
 assert.throws(()=>readWorkingSettings(note.replace('Total departures = 8','Total departures = 1')),/West departures/);
});

test('one market drives every response in the survey, independent reader, and reopened decision',()=>{
 const m=run({});
 const quote=priceSurvey(m),[test]=quote.tests;
 // In 100 Saturdays, 52 busy + 7 quiet produce a Busy report. Choose
 // 2/2 then, 1/3 otherwise. The survey takes two rides every day.
 const after=(52*200+7*140+13*190+28*170)/100-2;
 assert.equal(quote.now.best,183);
 assert.equal(quote.currency,'rides');
 assert.deepEqual(test.signals.map(s=>s.chance),[.59,.41]);
 assert.deepEqual(test.signals.map(s=>s.action),['2 West / 2 East','1 West / 3 East']);
 assert.equal(test.afterFee,after);
 assert.equal(test.net,1.1);
 assert.match(describeSurvey(m)[0],/gains 1.1 rides/);
 const note=surveyDecision(m);
 const decision=calculateNotes({Survey:note}).figures[0];
 assert.equal(decision.verified,true);
 assert.deepEqual(decision.current.options.map(o=>o.value),[183,179,165]);
 assert.deepEqual(decision.inputs.map(i=>i.id),['market','market','market']);
 const adjusted=note.replace('Chance = 0.65','Chance = 0.75');
 assert.deepEqual(calculateNotes({Survey:adjusted}).figures[0].current.options.map(o=>o.best),[true,true,false]);
 const certain=run({chance:100});
 assert.equal(priceSurvey(certain).tests[0].net,-2);
 assert.match(describeSurvey(certain)[2],/Tie/);
});
