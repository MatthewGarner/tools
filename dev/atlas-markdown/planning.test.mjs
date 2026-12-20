import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeWork,reviewWork} from './roadmap-model.js';
import {changeMilestone,reviewDates} from './timeline-model.js';
import {draftSource} from './draft.js';

const work=`title: The next six weeks
style: grid
NOW
Product: Reading circles pilot [doing] [bet: circles]
Trust: Private invites [doing]
NEXT
Product: Expand circles [needs: Reading circles pilot] [if circles]
Trust: Review reports [needs: Reading circles pilot]
LATER
Product: Club discovery [if circles]`;
const dates=`title: Evidence for the February review
today: 2027-01-05
style: field
Research: Retention analysis 2027-02-05 .. 2027-02-09 [started: 2027-01-04]
Trust: Invitation audit [after: Retention analysis] [takes: 1w..2w]
Team: Review meeting 2027-02-19 [fixed] [lead: 3d]`;

test('renaming a bet rewrites only its references, preserving conditions and comments',()=>{
 const source=work.replace('[bet: circles]','[bet: circles] -- run it -> https://example.org').replace('needs: Reading circles pilot','needs: Reading');
 const {source:next}=changeWork(source,3,{title:'Weekend pilot'});
 assert.equal(next,source.replaceAll('Reading circles pilot','Weekend pilot').replace('needs: Reading','needs: Weekend pilot'));
 assert.match(reviewWork(source,next),/Expand circles, Review reports/);
 assert.throws(()=>changeWork(source,3,{title:'Weekend [done]'}));
 assert.throws(()=>changeWork(source,3,{title:'New\nline'}));
 assert.throws(()=>changeWork(source,3,{lane:'Now: Invalid'}));
});

test('moving work retains its lane, condition, dependency, status and bet',()=>{
 const {source,key}=changeWork(work,6,{horizon:'Later',status:'risk',lane:'Design',note:'Small groups'});
 assert.ok(key>7);
 assert.match(source.split('\n')[key],/^Design: Expand circles.*\[risk\].*-- Small groups/);
 assert.ok(source.includes('[needs: Reading circles pilot] [if circles]'));
});

test('a rename cannot silently resolve ambiguous or missing targets',()=>{
 const source='NOW\nA: Pilot A\nA: Pilot B\nNEXT\nB: Review [needs: Pilot]';
 assert.throws(()=>changeWork(source,1,{title:'New'}),/dependency/);
 assert.throws(()=>changeWork(source.replace('needs: Pilot','needs: New'),1,{title:'New'}),/dependency/);
});

test('a revised estimate changes a dependent duration forecast without fixing the dates',()=>{
 const changed=changeMilestone(dates,3,{p90:'2027-02-12',label:'Return rate'}).source;
 assert.equal(changed,dates.replaceAll('Retention analysis','Return rate').replace('02-09','02-12'));
 assert.match(reviewDates(dates,changed),/Invitation audit · revised estimate/);
 assert.equal(changeMilestone(changed,4,{takes:'1w..3w'}).source,changed.replace('2w','3w'));
 assert.throws(()=>changeMilestone(changed,4,{takes:'2d..1d'}));
 assert.throws(()=>changeMilestone(dates,3,{started:'2027-01-06'}),/actual start/);
 assert.throws(()=>changeMilestone(dates,3,{p90:'2027-02-29'}),/calendar/);
 assert.throws(()=>changeMilestone(dates,3,{p90:'2027-02-04'}),/later/);
});

test('months, completions, observations and decision leads stay separate',()=>{
 const source='today: 2027-01-05\nA: Start 2026-12 [done]\nB: Work 2027-02 .. 2027-03-03';
 assert.equal(changeMilestone(source,2,{p90:'2027-04'}).source,source.replace('2027-03-03','2027-04'));
 assert.throws(()=>changeMilestone(source,1,{p90:'2027-02'}),/one date/);
 assert.throws(()=>changeMilestone(dates,5,{started:'2027-01-05'}),/fixed/);
 const changed=changeMilestone(dates,5,{lead:'1w'}).source;
 assert.match(reviewDates(dates,changed),/decide by 2027-02-12/);
 assert.ok(!changeMilestone(changed,5,{lead:''}).source.includes('lead:'));
});

test('a deadline without a forward anchor gives a start window, never a finish forecast',()=>{
 const s='today: 2027-01-05\nA: Vote 2027-02-19 [fixed]\nB: Prepare [before: Vote] [takes: 1w..2w]';
 const next=changeMilestone(s,2,{takes:'1w..3w'}).source;
 assert.match(reviewDates(s,next),/start by 2027-01-29 – 2027-02-12/);
});

test('returning a forecast keeps the note header and rejects conflicting metadata',()=>{
 const f={tool:'timeline',view:'forecast',target:20868,level:90};
 const copy='```volvelle timeline view=forecast target=20868 level=90\n'+dates+'\n```';
 assert.equal(draftSource(copy,f),dates);
 for(const altered of [copy.replace('90','80'),copy.replace('20868','20869')])
  assert.throws(()=>draftSource(altered,f),/Forecast settings differ/);
});
