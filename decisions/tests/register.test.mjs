import test from 'node:test';
import assert from 'node:assert/strict';
import {scanFences} from '../../assets/figure-fence.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {inspect} from '../register/read.js';
import {additions,saveRegister,openRegister,stateOn,inQueue,candidates,compare,forecastSource,snapshot} from '../register/model.js';
import {samples} from '../register/sample.js';

const {notes,asOf}=samples();
const read=note=>inspect(note).found.map(f=>f.record);
const entries=notes.flatMap(([,text])=>read(text));
const forecasts=entries.filter(r=>r.kind==='forecast');
const [launch,delivery,busy,second,funding]=entries;
const select=(group,n=Infinity)=>new Set(group.rows.filter(r=>!r.exclude).slice(0,n).map(r=>r.path));

test('queue uses the chosen day and distinguishes an assessed choice from an event result',()=>{
 assert.equal(entries.length,10);
 assert.deepEqual(entries.filter(r=>inQueue(stateOn(r,asOf))).map(r=>r.kind),['launch','funding','forecast']);
 assert.equal(stateOn(launch,'2027-07-15'),'today');
 assert.equal(stateOn(launch,asOf),'overdue');
 assert.equal(launch.choice,'Launch');
 assert.match(launch.expected,/£19,200/);
 assert.equal(delivery.choice,'Wait');
 assert.equal(delivery.answer,'Yes');
 assert.equal(busy.result,'yes');
 assert.equal(stateOn(delivery,'2027-06-11'),'today');
 assert.equal(stateOn(delivery,'2027-06-12'),'reviewed');
 assert.equal(stateOn(second,'2027-06-30'),'future');
 assert.equal(stateOn(second,asOf),'upcoming');
 assert.ok(entries.every(r=>Object.isFrozen(r)));
});

test('a record survives changed live links without including the surrounding prose or source paths',()=>{
 const source=notes[1][1].replaceAll('#demand','Private folder/Local#demand').replace('Chance = 0.6','Chance = 0.03');
 const own='Secret context\n'+source.replaceAll('\n','\r\n');
 const rows=read(own);
 assert.deepEqual(rows,[delivery,busy,second]);
 const json=saveRegister(rows.map(r=>({...r,path:'/Users/private/Club.md',notes:'never copy',score:0})),asOf);
 assert.doesNotMatch(json,/Private folder|Users|Club\.md|Secret context|never copy|score|#demand/);
 assert.deepEqual(openRegister(json),{asOf,entries:rows});
 assert.deepEqual(read(json),rows);
 const bad=JSON.parse(json);
 bad.entries[1].chance=102;
 assert.throws(()=>openRegister(JSON.stringify(bad)),/100/);
 assert.throws(()=>openRegister(json.replace('"version": 1','"version": 9')),/register/);
 assert.throws(()=>snapshot({...rows[0],made:'2027-02-29'}),/date/);
});

test('the scanner respects hidden Markdown and does not attach a review to an ambiguous choice',()=>{
 const note=notes[1][1];
 assert.equal(read(markdownBlock('md',note)).length,0);
 assert.equal(read('<!--\n'+note+'\n-->').length,0);
 const earlier=note.slice(0,note.indexOf('### Review'));
 const {found,skipped}=inspect(earlier+'\n\n'+note);
 assert.ok(found.every(f=>!f.record.reviewed));
 assert.match(skipped[0].reason,/matched/);
 const broken=inspect(note+'\n\n'+markdownBlock('volvelle-forecast','as-of: impossible'));
 assert.equal(broken.found.length,3);
 assert.equal(broken.skipped.length,1);
});

test('pending receipts, actual zero and an unconfirmed funding trial are different',()=>{
 assert.equal(funding.closed,2);
 assert.match(funding.pending,/Translation/);
 assert.equal(funding.answer,'Still unsure');
 assert.equal(stateOn(funding,asOf),'pending');
 const text=notes[2][1];
 const proposed=inspect(text.split('## Funding review')[0]);
 assert.equal(proposed.found.length,0);
 assert.match(proposed.skipped[0].reason,/proposal/);
 const tampered=inspect(text.replace('Funding outcomes · 2027-07-14','Funding outcomes · 2027-07-99'));
 assert.equal(tampered.found.length,0);
 assert.match(tampered.skipped[0].reason,/date/);
 const [figure]=scanFences(text).blocks;
 const withoutFigure=text.slice(0,figure.index)+text.slice(figure.after);
 assert.equal(read(withoutFigure).length,1); // the recorded terms still verify the choice
 const lost=withoutFigure.replace(/## Recorded choice[\s\S]*?## Original inputs/,'## Original inputs');
 assert.equal(read(lost).length,0);
});

test('only an explicitly selected comparable subset can be scored',()=>{
 const [weekly,fortnight]=candidates(forecasts,asOf);
 assert.equal(weekly.days,7);
 assert.equal(fortnight.days,14);
 assert.equal(weekly.rows.length,5);
 assert.equal(weekly.rows.filter(r=>r.exclude).length,2);
 assert.ok(!Object.hasOwn(weekly,'brier'));
 assert.throws(()=>compare(forecasts,asOf,weekly,select(weekly,1)),/at least two/);
 assert.throws(()=>compare(forecasts,asOf,weekly,new Set([...select(weekly),...select(fortnight)])),/at least two/);
 const two=compare(forecasts,asOf,weekly,select(weekly,2));
 assert.equal(two.count,2);
 assert.equal(two.brier,.365);
 const all=compare(forecasts,asOf,weekly,select(weekly));
 assert.ok(Math.abs(all.brier-(.09+.64+.16)/3)<1e-12);
 assert.equal(all.chart,'');
});

test('duplicate targets invalidate every repeated forecast before selection, even across notes',()=>{
 const rows=[...forecasts,snapshot({...busy,chance:20})];
 const [weekly]=candidates(rows,asOf);
 assert.equal(weekly.rows.filter(r=>r.exclude==='Repeated target date').length,2);
 assert.equal(select(weekly).size,2);
 assert.throws(()=>compare(rows,asOf,weekly,new Set([0,1])),/at least two/);
 // A stale selection made before another copy arrived is unsafe too.
 const [old]=candidates(forecasts,asOf);
 assert.throws(()=>compare(rows,asOf,old,select(old)),/at least two|changed/);
 const distinct=snapshot({...busy,title:'At least 51 orders'});
 assert.equal(candidates([...forecasts,distinct],asOf).length,3);
});

test('a later result cannot leak into an earlier comparison or copied forecast',()=>{
 const [weekly]=candidates(forecasts,'2027-06-18');
 const later=weekly.rows.find(r=>r.target==='2027-06-18');
 assert.equal(later.loss,undefined);
 assert.equal(later.evidence,undefined);
 assert.equal(select(weekly).size,1);
 assert.doesNotMatch(forecastSource(forecasts[1],'2027-06-18'),/result |42 orders/);
 const copied=markdownBlock('volvelle-forecast',forecastSource(busy));
 assert.deepEqual(read(copied),[busy]);
});

test('newer snapshots never replace old records and duplicates cannot silently skew the comparison',()=>{
 const input=(record,origin='Local note')=>({record,origin});
 const changed=snapshot({...delivery,answer:'Unsure'});
 const {available,skipped}=additions([input(delivery),input(busy)],[
  input(delivery),input(changed),input(busy)
 ]);
 assert.equal(skipped.length,1);
 assert.equal(available.length,2);
 assert.match(available[0].notice,/both copies/);
 assert.match(available[1].notice,/excluded/);
 assert.equal(delivery.answer,'Yes');
 assert.equal(available[0].record.answer,'Unsure');
});

test('a qualifying group can produce the same portable calibration plot as Linked decisions',()=>{
 const date=n=>new Date(Date.UTC(2027,4,n)).toISOString().slice(0,10);
 const rows=Array.from({length:20},(_,i)=>snapshot({...busy,made:date(i+1),due:date(i+8),
  recorded:date(i+9),chance:i%2?60:80,result:i%3?'yes':'no'}));
 const [group]=candidates(rows,asOf);
 assert.match(compare(rows,asOf,group,select(group)).chart,/volvelle-calibration/);
 assert.equal(compare(rows,asOf,group,select(group,19)).chart,'');
});
