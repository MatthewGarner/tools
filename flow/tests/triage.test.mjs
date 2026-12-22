import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate, wipSweep, kneeWip, leverTriage, WEEK} from '../engine.js';

const healthy = {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};
const overloaded = {demandPerWeek: 6, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};

test('initialBacklog: 0 is byte-identical to the option being absent', () => {
  assert.deepEqual(simulate(healthy, {initialBacklog: 0}), simulate(healthy));
});

test('a healthy team drains an initial pile; drainDays reported', () => {
  const r = simulate(healthy, {initialBacklog: 20});
  assert.ok(r.drainDays !== null && r.drainDays > 0, 'drainDays ' + r.drainDays);
  assert.ok(r.drainDays < 2000);
});

test('an overloaded team never drains the pile', () => {
  const r = simulate(overloaded, {initialBacklog: 20});
  assert.equal(r.drainDays, null);
});

test('no initial pile → drainDays 0', () => {
  assert.equal(simulate(healthy).drainDays, 0);
});

test('a bigger pile takes longer to drain', () => {
  const small = simulate(healthy, {initialBacklog: 5});
  const big = simulate(healthy, {initialBacklog: 40});
  assert.ok(big.drainDays > small.drainDays, `${big.drainDays} vs ${small.drainDays}`);
});

test('leverTriage returns base + four levers with the recommended one first', () => {
  const t = leverTriage(healthy, {initialBacklog: 20});
  assert.equal(t.levers.length, 4);
  assert.ok(['person', 'demand', 'size', 'wip'].includes(t.recommended));
  assert.equal(t.levers[0].id, t.recommended);
  for(const l of t.levers) assert.ok(l.label && isFinite(l.leadP85));
});

test('adding a person never makes lead time materially worse', () => {
  const t = leverTriage(overloaded, {initialBacklog: 10});
  const person = t.levers.find(l => l.id === 'person');
  assert.ok(person.leadP85 <= t.base.leadP85 * 1.05);
});

test('the WIP lever lands on the knee', () => {
  const t = leverTriage(healthy, {initialBacklog: 0});
  const knee = kneeWip(wipSweep(healthy));
  const wip = t.levers.find(l => l.id === 'wip');
  assert.equal(wip.appliedWip, knee);
});

test('unstable base ranks by drain; stable base ranks by lead P85', () => {
  const drained = leverTriage(overloaded, {initialBacklog: 20});
  assert.equal(drained.mode, 'drain');
  const led = leverTriage(healthy, {initialBacklog: 0});
  assert.equal(led.mode, 'lead');
  const vals = led.levers.map(l => l.leadP85);
  assert.deepEqual(vals, [...vals].sort((a, b) => a - b));
});

test('triage is deterministic', () => {
  assert.deepEqual(leverTriage(healthy, {initialBacklog: 12}), leverTriage(healthy, {initialBacklog: 12}));
});

test('a precomputed knee is honoured and matches the self-computed result', () => {
  const knee = kneeWip(wipSweep(healthy));
  assert.deepEqual(leverTriage(healthy, {initialBacklog: 12, knee}), leverTriage(healthy, {initialBacklog: 12}));
});

/* the suggested WIP limit is advice, so it must not overload the queue or lengthen it */
const settings = [];
for(const team of [2, 4, 7]) for(const itemDays of [1, 3, 8]) for(const load of [.5, .75, .9]) for(const cov of ['low', 'high'])
  settings.push({demandPerWeek: Math.max(1, Math.round(load * team * WEEK / itemDays)), itemDays, team, wipLimit: team + 2, cov});

test('the suggested WIP limit never overloads a team that can keep up, and never makes P85 lead time more than 10% worse', () => {
  let checked = 0;
  for(const p of settings){
    const now = simulate(p);
    if(!now.stable) continue;
    const knee = kneeWip(wipSweep(p)), next = simulate({...p, wipLimit: knee});
    const at = JSON.stringify(p) + ' to WIP ' + knee;
    assert.ok(p.demandPerWeek * p.itemDays < Math.min(p.team, knee) * WEEK, at + ' puts capacity at or below demand');
    assert.ok(next.lead.p85 <= now.lead.p85 * 1.1, at + ' takes P85 from ' + now.lead.p85.toFixed(1) + ' to ' + next.lead.p85.toFixed(1));
    checked++;
  }
  assert.ok(checked > 40, checked + ' settings checked');
});

test('worked case: 5 a week of 3 days each needs 3 people busy, so a limit of 3 has no slack and is not suggested', () => {
  assert.equal(kneeWip(wipSweep({demandPerWeek: 5, itemDays: 3, team: 4, wipLimit: 6, cov: 'med'})), 4);
});

test('slicing keeps the work the same: more items, each smaller, so the load on the team does not change', () => {
  const p = {demandPerWeek: 4.5, itemDays: 4, team: 4, wipLimit: 4, cov: 'med'};
  const size = leverTriage(p).levers.find(l => l.id === 'size');
  const sameWork = simulate({...p, itemDays: 3, demandPerWeek: 6});       // 18 days of work a week, before and after
  assert.equal(size.leadP85, sameWork.lead.p85);
  /* demand above capacity stays above capacity: slicing alone cannot clear it */
  const over = leverTriage({...p, demandPerWeek: 6}, {initialBacklog: 20}).levers.find(l => l.id === 'size');
  assert.equal(over.drainDays, null);
  /* and the backlog already waiting is sliced too, not shrunk: 12 items of 4 days are 16 of 3 */
  const led = leverTriage({...p, demandPerWeek: 3}, {initialBacklog: 12}).levers.find(l => l.id === 'size');
  assert.equal(led.drainDays, simulate({...p, itemDays: 3, demandPerWeek: 4}, {initialBacklog: 16}).drainDays);
});
