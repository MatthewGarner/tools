/* A deadline's chance on open work is conditional on it still being open today, as the Forecast is;
   the range as written is kept, labelled, wherever it reads differently. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,chance,parseDate} from '../forecast/forecast.js';
import {dueLines,deadlineSentence,chanceText,writtenText} from '../deadline.js';
import {inspectorHTML} from '../inspector.js';

const handover=`title: Handover
today: 2027-01-01
Sign-off 2027-01-02 .. 2027-01-10 [before: Handover]
Handover 2027-01-02 [fixed]`;

test('one task has one current chance for its deadline, and the original estimate is labelled',()=>{
  const f=forecast(handover),it=f.model.items[0],day=parseDate('2027-01-02');
  assert.ok(Math.abs(it.deadline.p-chance(f,day))<.02,'the deadline and the forecast answer the same question');
  assert.equal(chanceText(it),'≈ 12%');
  assert.equal(writtenText(it),'Original estimate ≈ 53%, counting days before today');
  assert.deepEqual(dueLines(it,f.today),['≈ 12% to finish by 2 Jan 2027','the day of Handover','Original estimate ≈ 53%, counting days before today']);
  assert.match(deadlineSentence(it,f.today),/≈ 12% to finish by 2 Jan 2027 \(the day of Handover; original estimate ≈ 53%, counting days before today\)/);
  assert.match(inspectorHTML(it,f.today,false),/Original deadline estimate/);
});
test('a range well ahead of today reads exactly as before, with no second figure',()=>{
  const f=forecast(handover.replace('today: 2027-01-01','today: 2026-11-01')),it=f.model.items[0];
  assert.equal(it.deadline.p,it.deadline.written);
  assert.equal(writtenText(it),'');assert.equal(dueLines(it,f.today).length,2);
});
test('a buffer, a decision lead and linked work keep their own arithmetic',()=>{
  const buffered=forecast(handover.replace('[before: Handover]','[before: Handover by 2d]').replace('Handover 2027-01-02 [fixed]','Handover 2027-01-06 [fixed] [lead: 1w]'));
  const b=buffered.model.items[0];
  assert.equal(b.deadline.day,parseDate('2027-01-04'));assert.equal(b.deadline.gapDays,2);
  assert.ok(b.deadline.p<b.deadline.written);
  const linked=forecast(`today: 2027-01-01
Design 2027-01-02 .. 2027-01-08
Build [after: Design] [takes: 1w..2w] [before: Launch]
Launch 2027-02-01 [fixed]`);
  const build=linked.model.items[1];
  assert.equal(build.derived,true);
  assert.ok(Math.abs(build.deadline.p-build.deadline.written)<1e-6,'a derived finish already starts no earlier than today');
});
test('open work cannot finish by a deadline of today, as the Forecast says',()=>{
  const due=forecast('today: 2027-01-02\nSign-off 2027-01-01 .. 2027-01-10 [before: Handover]\nHandover 2027-01-02 [fixed]').model.items[0];
  assert.equal(due.deadline.p,0);
});
test('a stale estimate far behind today still gives a finite conditional chance',()=>{
  const it=forecast('today: 2027-06-01\nSign-off 2027-01-02 .. 2027-01-10 [before: Handover]\nHandover 2027-06-10 [fixed]').model.items[0];
  assert.ok(it.deadline.p>0&&it.deadline.p<1&&Number.isFinite(it.deadline.p));
});
