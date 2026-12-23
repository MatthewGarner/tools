import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate, wipSweep, kneeWip, WEEK} from '../engine.js';
import {quantile} from '../../assets/series.js';

const healthy = {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};
const overloaded = {demandPerWeek: 6, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};

test('deterministic for a fixed seed', () => {
  assert.deepEqual(simulate(healthy), simulate(healthy));
});

test("Little's Law holds on a stable system (L ≈ λW within 15%)", () => {
  const r = simulate(healthy);
  const lambdaPerDay = r.throughputPerWeek / WEEK;
  const L = lambdaPerDay * r.cycle.mean;            // avg items in progress implied
  assert.ok(L > 0 && Math.abs(L - r.impliedWip) / L < 0.15,
    `L=${L.toFixed(2)} impliedWip=${r.impliedWip.toFixed(2)}`);
});

test('overload: backlog grows, lead time >> cycle time', () => {
  const r = simulate(overloaded);
  assert.ok(r.backlogSlopePerWeek > 0.5, 'slope ' + r.backlogSlopePerWeek);
  assert.ok(r.lead.p50 > r.cycle.p50 * 1.5);
});

test('healthy system: backlog stable', () => {
  assert.ok(Math.abs(simulate(healthy).backlogSlopePerWeek) < 0.5);
});

test('capacity sharing: raising WIP does not raise throughput but raises cycle time', () => {
  const lo = simulate(healthy), hi = simulate({...healthy, wipLimit: 20});
  assert.ok(hi.throughputPerWeek < lo.throughputPerWeek * 1.1);
  assert.ok(hi.cycle.p50 >= lo.cycle.p50);
});

test('an item is never worked faster than one person-day per day', () => {
  const r = simulate({demandPerWeek: 0.5, itemDays: 5, team: 8, wipLimit: 8, cov: 0.25});
  assert.ok(r.cycle.p50 >= 4, 'p50 ' + r.cycle.p50);
});

test('waitShare + work/wait days decompose the lead mean', () => {
  const r = simulate(overloaded);
  assert.ok(Math.abs(r.workDays + r.waitDays - r.lead.mean) < 0.5);
  assert.ok(r.waitShare > 0 && r.waitShare < 1);
});

test('trace events are ordered and balanced', () => {
  const {events, completed} = simulate(healthy, {trace: true, runs: 1});   // the replay is one run
  assert.ok(events.length > 0);
  for(let i = 1; i < events.length; i++) assert.ok(events[i].t >= events[i - 1].t);
  assert.ok(events.filter(e => e.kind === 'done').length >= completed);
});

test('no trace key unless asked', () => {
  assert.ok(!('events' in simulate(healthy)));
});

test('sweep: 20 entries; knee ≤ team+1 on a healthy system', () => {
  const sweep = wipSweep(healthy);
  assert.equal(sweep.length, 20);
  const knee = kneeWip(sweep);
  assert.ok(knee >= 1 && knee <= healthy.team + 1, 'knee ' + knee);
});

test('cov accepts named levels', () => {
  const r = simulate({...healthy, cov: 'high'});
  assert.ok(r.cycle.p95 > r.cycle.p50);
});

test('leadSamples are the post-warm lead times the figures come from', () => {
  const r = simulate(healthy);
  assert.equal(r.leadSamples.length, r.completed);
  const sorted = [...r.leadSamples].sort((a, b) => a - b);
  assert.equal(quantile(sorted, .85), r.lead.p85);
  assert.equal(quantile(sorted, .5), r.lead.p50);
});

/* ---- against queueing theory: two settings of this model have an exact mean ---- */
test('one person, one item at a time: the mean lead time is the Pollaczek-Khinchine one', () => {
  for(const cov of [.25, .5, 1]) for(const load of [.4, .6]){
    const s = 4, perDay = load / s, exact = s + perDay * s * s * (1 + cov * cov) / (2 * (1 - load));
    const got = simulate({demandPerWeek: perDay * WEEK, itemDays: s, team: 1, wipLimit: 1, cov}).lead.mean;
    assert.ok(Math.abs(got / exact - 1) < .04, 'load ' + load + ' cov ' + cov + ': ' + got.toFixed(2) + ' against ' + exact.toFixed(2));
  }
});
test('one person sharing time across everything: the mean lead time is size / (1 - load), whatever the variability', () => {
  for(const cov of [.25, 1]){
    const got = simulate({demandPerWeek: .625, itemDays: 4, team: 1, wipLimit: 40, cov}).lead.mean;
    assert.ok(Math.abs(got / 8 - 1) < .04, 'cov ' + cov + ': ' + got.toFixed(2) + ' against 8');
  }
});

/* ---- one run is not an answer ---- */
test('another seed gives nearly the same P85 lead time and the same suggested limit', () => {
  const p = {demandPerWeek: 4.5, itemDays: 4, team: 4, wipLimit: 4, cov: 'high'};      // the page's opening settings
  const p85 = [], limits = [];
  for(const seed of [11, 222, 3333, 44444, 555555, 6666666]){
    p85.push(simulate(p, {seed}).lead.p85);
    limits.push(kneeWip(wipSweep(p, {seed})));
  }
  assert.ok(Math.max(...p85) / Math.min(...p85) < 1.25, p85.map(v => v.toFixed(1)).join(', '));
  assert.deepEqual([...new Set(limits)], [4]);
});
test('the sweep, the headline and the triage base agree at the same limit', () => {
  const at = wipSweep(healthy)[healthy.wipLimit - 1], r = simulate(healthy);
  assert.equal(at.leadP85, r.lead.p85);
  assert.equal(at.cycleP85, r.cycle.p85);
  assert.equal(at.throughputPerWeek, r.throughputPerWeek);
});
