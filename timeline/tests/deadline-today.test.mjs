/* A deadline's chance on open work is the Forecast's own question asked of that milestone: done by the
   day, given not done by today, through the same curve. The range as written is kept, labelled, wherever
   it reads differently. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecast,chance,parseDate} from '../forecast/forecast.js';
import {dueLines,deadlineSentence,chanceText,writtenText,deadlineStanding,worstDeadlineLine} from '../deadline.js';
import {inspectorHTML} from '../inspector.js';

const handover=`title: Handover
today: 2027-01-01
Sign-off 2027-01-02 .. 2027-01-10 [before: Handover]
Handover 2027-01-02 [fixed]`;
const iso=d=>new Date(d*864e5).toISOString().slice(0,10);

test('one task has one current chance for its deadline, and the original estimate is labelled',()=>{
  const f=forecast(handover),it=f.model.items[0],day=parseDate('2027-01-02');
  assert.equal(it.deadline.p,chance(f,day),'the deadline and the Forecast give the same figure');
  assert.equal(chanceText(it),'≈ 11%');
  assert.equal(writtenText(it),'As written ≈ 50%, including days already past');
  assert.deepEqual(dueLines(it,f.today),['≈ 11% to finish by 2 Jan 2027','As written ≈ 50%, including days already past','the day of Handover']);
  assert.match(deadlineSentence(it,f.today),/≈ 11% to finish by 2 Jan 2027 \(the day of Handover; as written ≈ 50%, including days already past\)/);
  assert.match(inspectorHTML(it,f.today,false),/As written/);
});
test('the deadline equals the Forecast for any one milestone, dated or linked, behind, around or ahead of today',()=>{
  let n=0;
  for(const p50 of [0,3,10,40])for(const width of [1,2,9,30])for(const today of [-60,-5,0,2,8,45,120])for(const due of [1,4,12,60]){
    const t=today+due,base=parseDate('2027-03-01');
    const dated=`today: ${iso(base+today)}\nA: Sign-off ${iso(base+p50)} .. ${iso(base+p50+width)} [before: Gate]\nGate ${iso(base+t)} [fixed]`;
    const linked=`today: ${iso(base+today)}\nA: Build [started: ${iso(base+p50-20)}] [takes: ${2+width%5}w..${4+width%5}w] [before: Gate]\nGate ${iso(base+t)} [fixed]`;
    for(const text of [dated,linked]){
      const f=forecast(text),it=f.model.items[0];
      if(!it.deadline||it.deadline.passed||it.deadline.dueToday||!f.valid)continue;
      assert.ok(Number.isFinite(it.deadline.p)&&it.deadline.p>=0&&it.deadline.p<=1);
      assert.ok(Math.abs(it.deadline.p-chance(f,it.deadline.day))<1e-12,text);
      assert.ok(it.deadline.p<=it.deadline.written+1e-12,'a condition never raises the chance');
      n++;
    }
  }
  assert.ok(n>500,'enough cases ran: '+n);
});
test('a range whose spread reaches back before today shows both figures; one well ahead shows one',()=>{
  const near=forecast('today: 2027-01-10\nSign-off 2027-01-15 .. 2027-03-01 [before: Gate]\nGate 2027-01-21 [fixed]').model.items[0];
  assert.ok(near.deadline.p<near.deadline.written-.05);assert.match(writtenText(near),/^As written/);
  const ahead=forecast(handover.replace('today: 2027-01-01','today: 2026-11-01')).model.items[0];
  assert.equal(writtenText(ahead),'');assert.equal(dueLines(ahead,parseDate('2026-11-01')).length,2);
});
test('a linked finish past its trimmed tail moves smoothly from one day to the next',()=>{
  const at=d=>forecast(`today: ${d}\nBuild [started: 2027-01-01] [takes: 1w..2w] [before: Gate]\nGate 2027-06-01 [fixed]`.replace('2027-06-01',iso(parseDate(d)+1))).model.items[0].deadline.p;
  const a=at('2027-04-01'),b=at('2027-04-02');
  assert.ok(Number.isFinite(a)&&Math.abs(a-b)<.02,a+' then '+b);
});
test('a deadline of today on open work reads as due today, on every surface',()=>{
  const f=forecast('today: 2027-01-02\nSign-off 2027-01-01 .. 2027-01-10 [before: Handover]\nHandover 2027-01-02 [fixed]'),it=f.model.items[0];
  assert.equal(it.deadline.dueToday,true);assert.equal(chanceText(it),'');assert.equal(writtenText(it),'');
  assert.deepEqual(dueLines(it,f.today),['Due today, 2 Jan 2027','the day of Handover']);
  assert.equal(deadlineSentence(it,f.today),'Sign-off: due today, 2 Jan 2027 (the day of Handover).');
  assert.match(inspectorHTML(it,f.today,false),/Due today and still open/);
  const st=deadlineStanding(f.model,f.today);
  assert.equal(st.tightest,'due today');assert.equal(worstDeadlineLine(st,f.today).fig,'Due today');
});
test('a stale estimate far behind today still gives a finite conditional chance',()=>{
  const it=forecast('today: 2027-06-01\nSign-off 2027-01-02 .. 2027-01-10 [before: Handover]\nHandover 2027-06-10 [fixed]').model.items[0];
  assert.ok(it.deadline.p>0&&it.deadline.p<1&&Number.isFinite(it.deadline.p));
});
