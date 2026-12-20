import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculationsIn,resolveCalculations} from './metric-decision.js';
import {recordDecision,records,reviewDecision,forecastGroups} from './decision-record.js';
import {parse} from './diagrams/model.js';

const note='\uFEFFProse\r\n\r\n'+[`
~~~volvelle-metrics
id: chance
Rate = Busy / Total
Busy = 6 days
Total = 10 days
~~~

~~~volvelle-decision
title: Delivery
plan: Book | Hire | Pay | Close
plan: Wait | Hold | Review | Decide
Go?
  Book: -500
    Demand
      Busy (p=30% live [[#chance]]): 2000
      Quiet (p=rest): 100
  Wait: 250
~~~`.trim()].join('').replaceAll('\n','\r\n');
const decide=s=>resolveCalculations(new Map([['Brief',calculationsIn(s)]])).at(-1);
const entry=decide(note);
const inputs={action:'Wait',reason:'Too [risky] <now> \n## Costs',criterion:'Two more orders',made:'2027-01-01',review:'2027-01-08',chance:'65',event:'At least 50 orders in the depot log'};
const review={when:'2027-01-09',judgement:'Unsure',evidence:'48 tickets',reflection:'Track stock next time',status:'no'};

test('the selected plan and frozen tree survive a changed recommendation, even with CRLF',()=>{
 const saved=recordDecision(note,entry,inputs);
 assert.ok(saved.startsWith(note));
 assert.match(saved,/60% \(live/);
 assert.match(saved,/£490/);
 assert.match(saved,/Work: Hold/);assert.doesNotMatch(saved,/Work: Hire|\n## Costs/);
 const updated=saved.replace('6 days','2 days'),next=decide(updated);
 const [record]=records(updated,next);
 assert.equal(next.now.choice,'Wait');
 assert.equal(record.before.choice,'Book');
 assert.equal(record.before.value,740);
 assert.equal(record.action.label,'Wait');
 assert.deepEqual(record.inputs.map(i=>[i.source,i.then,i.current]),[['#chance','60%','20%']]);
 const moved=decide(updated.replace('id: chance','id: other').replace('[[#chance]]','[[#other]]'));
 assert.equal(records(updated,moved)[0].inputs.length,0);
 assert.equal(record.reason,'Too [risky] <now> ## Costs');
 const revised=reviewDecision(updated,next,record,review);
 assert.match(revised,/Model then · Book\. Model now · Wait/);
 assert.match(revised,/squared error 0\.4225/);
 assert.doesNotMatch(revised.replaceAll('\r\n',''),/[\r\n]/);
 assert.equal(records(revised,next)[0].prediction.row.status,'no');
 assert.throws(()=>reviewDecision(updated+'\n~~~draft',next,record,review),/unfinished/);
 assert.throws(()=>reviewDecision(revised,next,record,review),/again/);
 assert.equal(calculationsIn(revised).length,2);
});

test('reject missing sources, invalid dates, early results and swallowed Markdown',()=>{
 assert.throws(()=>recordDecision(note,decide(note.replace('id: chance','id: other')),inputs),/live/);
 for(const change of [{made:'2026-02-29'},{action:'Other'},{reason:' '},{chance:'101'},{event:' '},{review:inputs.made}])
  assert.throws(()=>recordDecision(note,entry,{...inputs,...change}));
 assert.throws(()=>recordDecision(note+'\n~~~~text',entry,inputs),/Close/);
 const saved=recordDecision(note,entry,inputs),[record]=records(saved,entry);
 assert.throws(()=>reviewDecision(saved,entry,record,{...review,when:'2027-01-04'}),/after/);
 const without=recordDecision(note,entry,{...inputs,chance:'',event:''});
 assert.equal(records(without,entry)[0].prediction,undefined);
 assert.ok(reviewDecision(without,entry,records(without,entry)[0],{...review,status:''}).startsWith(without));
});

test('calibration groups require a common event, horizon and repeated probabilities, excluding duplicates',()=>{
 const rows=Array.from({length:20},(_,i)=>{
  const target='2027-02-'+String(i+1).padStart(2,'0');
  return ['~~~volvelle-forecast','as-of: 2027-03-01','yes: Signed depot tally over 50',
   'forecast '+target.replace('02-','01-')+' '+(i<10?'20':'80')+'% for '+target,
   'result '+target+' '+(i<12?'no':'yes')+' on 2027-03-01 | Checked','~~~'].join('\n');
 });
 const docs=new Map([['A',rows.slice(0,12).join('\n')],['B',rows.slice(12).join('\n')]]);
 const [group]=forecastGroups(docs);
 assert.equal(group.count,20);
 assert.ok(Math.abs(group.brier-.10)<1e-10);
 assert.equal(parse('volvelle-calibration',group.chart.split('\n').slice(1,-1).join('\n')).yes,8);
 docs.set('C',rows[0]+'\n'+rows[2].replace('depot','gate')+'\n'+rows[4].replace('01-05','01-04'));
 const [a,b,c]=forecastGroups(docs);
 assert.deepEqual([a.count,b.count,c.count],[19,1,1]);assert.equal(a.chart,'');
});
