import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normCdf, jointAt, mergeBias, laneFits, fixedDeadline, passedDeadline, laneVsDeadline} from '../mergebias.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b} (eps ${e})`);
const Z90p = 1.2815515655;
const R = (lane, p50, p90, single = false, status = null) => ({lane, label: lane, p50, p90, single, status});
const fit = (p50, p90) => ({p50, p90, sigma: (p90 - p50) / Z90p});

test('normCdf hits known values', () => {
  near(normCdf(0), .5); near(normCdf(1.2815515655), .90);
  near(normCdf(1.6448536), .95); near(normCdf(-1), .1587);
});

test('jointAt: five identical 80%-by-D lanes ≈ 0.33, two ≈ 0.64', () => {
  const sigma = 10, D = 0.8416212 * sigma;               // Φ(0.8416)=0.80
  const ls = n => Array.from({length: n}, () => ({p50: 0, p90: 0, sigma}));
  near(jointAt(ls(2), D), 0.64, 0.01);
  near(jointAt(ls(5), D), 0.33, 0.01);
});

test('mergeBias: nominal lane at 0.5, pAll ≤ 0.5, d80 achieves ≥0.8 (whole day)', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160)]}, 0);
  assert.ok(mb && mb.rangedLanes === 2);
  assert.equal(mb.byDate, 120);
  assert.ok(mb.pAll <= 0.5 + 1e-9);
  assert.ok(mb.laneP.some(p => Math.abs(p - 0.5) < 1e-4), 'nominal lane pinned at 0.5 (to the conditional on "not done by today", 4e-6 here)');   // M3
  assert.ok(jointAt([fit(100, 130), fit(120, 160)], mb.d80) >= 0.80 - 1e-6);
  assert.ok(mb.d80 >= mb.byDate && mb.weeksLater >= 0);
  assert.equal(mb.d80, Math.ceil(mb.d80));
});

test('gates: 1 lane / single-date completion / X≤today / flat doc → null', () => {
  assert.equal(mergeBias({items: [R('A', 100, 130)]}, 0), null);
  assert.equal(mergeBias({items: [R('A', 100, 130), R('B', 120, 120, true)]}, 0), null);
  assert.equal(mergeBias({items: [R('A', 100, 130), R('B', 120, 160)]}, 200), null);        // X=120 ≤ today
  assert.equal(mergeBias({items: [R('', 100, 130), R('', 120, 160)]}, 0), null);            // flat → one lane ''
});

test('latest non-done completion picked per lane (tie: max p50 then max p90)', () => {
  const two = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), R('B', 110, 120, true)]}, 0);
  assert.ok(two && two.rangedLanes === 2 && two.byDate === 120);        // B completion = the 120..160 (latest p50)
  // tie on p50, higher p90 wins (M2)
  const tie = mergeBias({items: [R('A', 100, 130), R('B', 120, 150), R('B', 120, 180)]}, 0);
  assert.equal(tie.byDate, 120);
  assert.ok(jointAt([fit(100, 130), fit(120, 180)], tie.d80) >= 0.80 - 1e-6);   // used the 120..180 sigma
});

test('all-done lanes are dropped (landed, not "single-date") (M1)', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), R('C', 90, 110, true, 'done')]}, 0);
  assert.ok(mb && mb.rangedLanes === 2 && mb.excludedSingle === 0);     // done C not counted as excluded-single
});

test('stale lane: a fitted lane past its own P90 is flagged and KEPT (a)', () => {
  // A finishes 100..130; at today=140 it has blown its P90 and is still open, B (150..200) hasn't
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 150, 200)]}, 140);
  assert.ok(mb && mb.rangedLanes === 2, 'the stale lane stays in the joint — dropping it would only RAISE pAll');
  assert.equal(mb.stale, 1);
  // strict boundary: p90 === today is "due today", not past
  assert.equal(mergeBias({items: [R('A', 100, 130), R('B', 150, 200)]}, 130).stale, 0);
  // a DONE lane past its P90 never flags — it landed, and is dropped before the count
  const withDone = mergeBias({items: [R('A', 100, 130), R('B', 150, 200), R('C', 80, 110, false, 'done')]}, 140);
  assert.equal(withDone.stale, 1);
});

test('σ=0 (same-day range) excluded + counted, even when it would set X (I2)', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), R('C', 140, 140)]}, 0);   // C !single but p90===p50
  assert.ok(mb && mb.rangedLanes === 2);
  assert.equal(mb.excludedSingle, 1);
  assert.equal(mb.byDate, 120);                                        // C did NOT set X (would NaN)
});

test('a [fixed] item is not a workstream: the lane keeps its real whisker', () => {
  // Build holds BOTH a ranged workstream and an external fixed event. Picking the
  // fixed one as the lane finish would drop the Build whisker out of the joint —
  // and because that leaves one fitted lane, mergeBias would go silent entirely.
  const items = [
    R('Grid', 100, 130),
    R('Build', 120, 160),
    {lane: 'Build', label: 'Ofgem decision', p50: 300, p90: 300, single: true, status: 'fixed'},
  ];
  const {lanes, excludedSingle} = laneFits({items}, 0);
  assert.deepEqual(lanes.map(l => l.name), ['Grid', 'Build'], 'both lanes fitted');
  assert.equal(lanes[1].p90, 160, 'Build fitted from its whisker, not the fixed gate');
  assert.equal(excludedSingle, 0, 'a fixed item is not an "uncounted single-date lane"');
  assert.equal(mergeBias({items}, 0).rangedLanes, 2);
});

test('a lane holding ONLY a fixed item vanishes rather than counting as excluded', () => {
  const mb = mergeBias({items: [
    R('A', 100, 130), R('B', 120, 160),
    {lane: 'Ext', label: 'Expiry', p50: 400, p90: 400, single: true, status: 'fixed'},
  ]}, 0);
  assert.equal(mb.rangedLanes, 2);
  assert.equal(mb.excludedSingle, 0);
});

test('d80 is a property of the PLAN: bracketed and tight regardless of byDate', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160)]}, 0);
  const ls = [fit(100, 130), fit(120, 160)];
  assert.ok(jointAt(ls, mb.d80) >= 0.80 - 1e-9, 'd80 achieves 80%');
  assert.ok(jointAt(ls, mb.d80 - 1) < 0.80, 'and is the FIRST whole day that does');
});

test('freshness guard: every lane median already past ⇒ null', () => {
  assert.equal(mergeBias({items: [R('A', 100, 130), R('B', 120, 160)]}, 200), null);
});

const FX = (label, p50) => ({lane: '', label, p50, p90: p50, single: true, status: 'fixed'});

test('fixedDeadline: latest FUTURE fixed date, with a count of the candidates', () => {
  const model = {items: [FX('Gate', 300), FX('Expiry', 500), FX('Past', 50)]};
  const d = fixedDeadline(model, 100);
  assert.equal(d.day, 500);
  assert.equal(d.label, 'Expiry');
  assert.equal(d.count, 2, 'only future ones count');
  assert.equal(fixedDeadline({items: [FX('Past', 50)]}, 100), null);
  assert.equal(fixedDeadline({items: []}, 100), null);
});

test('fixedDeadline: a tie resolves to document order (deterministic)', () => {
  const d = fixedDeadline({items: [FX('First', 300), FX('Second', 300)]}, 0);
  assert.equal(d.label, 'First');
});

test('passedDeadline: the latest fixed date already gone', () => {
  assert.equal(passedDeadline({items: [FX('Gate', 300)]}, 100), null);
  assert.equal(passedDeadline({items: [FX('A', 50), FX('B', 80)]}, 100).label, 'B');
});

test('with a deadline: byDate IS the deadline and pAll is measured there', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('Ofgem', 300)]}, 0);
  assert.equal(mb.byDate, 300);
  assert.equal(mb.deadline.label, 'Ofgem');
  near(mb.pAll, jointAt([fit(100, 130), fit(120, 160)], 300), 1e-12);
});

test('d80 stays bracketed with the deadline on EITHER side of the plan', () => {
  const ls = [fit(100, 130), fit(120, 160)];
  for(const dl of [140, 300, 5000]){                       // inside, past, far past
    const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('D', dl)]}, 0);
    assert.ok(jointAt(ls, mb.d80) >= 0.80 - 1e-9, `d80 achieves 80% (deadline ${dl})`);
    assert.ok(jointAt(ls, mb.d80 - 1) < 0.80, `d80 is the first such day (deadline ${dl})`);
  }
});

test('a comfortable deadline yields a NEGATIVE gap — the "inside it" case is reachable', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('D', 5000)]}, 0);
  assert.ok(mb.d80 < mb.byDate, 'd80 lands well inside a far-off deadline');
  assert.ok(mb.weeksLater < 0);
});

test('HONESTY: an all-stale plan is not resurrected by a future fixed date', () => {
  // both lanes blew their P90 long ago and are still open; jointAt(deadline) ≈ 1
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('Statutory', 400)]}, 300);
  assert.equal(mb, null, 'no rosy headline on a plan that is entirely overdue');
});

test('mergeBias reports a passed deadline only when no future one exists', () => {
  const gone = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('Ofgem', 20)]}, 60);
  assert.equal(gone.deadline, null);
  assert.equal(gone.passed.label, 'Ofgem');
  assert.equal(gone.passed.agoDays, 40);
  const live = mergeBias({items: [R('A', 100, 130), R('B', 120, 160), FX('Ofgem', 20), FX('Next', 400)]}, 60);
  assert.equal(live.passed, null, 'a live deadline supersedes the dead one');
});

test('laneVsDeadline: exactly one ranged lane plus a deadline', () => {
  const one = laneVsDeadline({items: [R('Grid', 100, 130), FX('Ofgem', 200)]}, 0);
  assert.equal(one.name, 'Grid');
  assert.equal(one.deadline.day, 200);
  near(one.p, normCdf((200 - 100) / ((130 - 100) / Z90p)), 1e-4);   // conditional on "not done by day 0": 1e-5 here
  assert.equal(laneVsDeadline({items: [R('Grid', 100, 130)]}, 0), null, 'no deadline');
  assert.equal(laneVsDeadline({items: [R('A', 100, 130), R('B', 120, 160), FX('D', 300)]}, 0), null, 'two lanes');
  assert.equal(laneVsDeadline({items: [R('Grid', 100, 130), FX('D', 300)]}, 200), null, 'stale lane');
});

test('no fixed date ⇒ deadline/passed are null and everything else is unchanged', () => {
  const mb = mergeBias({items: [R('A', 100, 130), R('B', 120, 160)]}, 0);
  assert.equal(mb.deadline, null);
  assert.equal(mb.passed, null);
  assert.equal(mb.byDate, 120);
  assert.ok(mb.weeksLater >= 0);
});

/* ---- dependencies: what the lanes calculation may and may not assume ---- */
import {parse as parseTl} from '../parse.js';
import {timelineReadout} from '../render.js';
import {laneFits as fitsOf, mergeBias as mbOf} from '../mergebias.js';
const TODAY = Date.UTC(2027, 0, 1) / 86400000;

test('an open milestone another open one comes after is left out of the lanes calculation', () => {
  const m = parseTl('today: 2027-01-01\nPlat: Core 2027-04-01 .. 2027-05-01\nApp: Shell 2027-03-01 .. 2027-04-01\nApp: Ship [after: Core] [takes: 2w..4w]');
  const f = fitsOf(m, TODAY);
  // Core is implied by Ship, so the Plat lane has nothing left to count
  assert.deepEqual(f.lanes.map(l => l.name), ['App']);
  assert.deepEqual(f.covered, [{name: 'Plat', through: ['App']}]);
});

test('the readout names a lane left out because its work is counted through another', () => {
  const m = parseTl('today: 2027-01-01\nPlat: Core 2027-04-01 .. 2027-05-01\nApp: Shell 2027-03-01 .. 2027-04-01\nApp: Ship [after: Core] [takes: 2w..4w]\nStore: Review 2027-04-01 .. 2027-06-01');
  const text = timelineReadout(m, TODAY);
  assert.match(text, /Plat counted through App/);
});

test('a done predecessor does not cover anything; only open work is left out', () => {
  const m = parseTl('today: 2027-01-01\nPlat: Core 2027-01-10 [done]\nApp: Ship [after: Core] [takes: 2w..4w]\nStore: Review 2027-04-01 .. 2027-06-01');
  const f = fitsOf(m, TODAY);
  assert.equal(f.lanes.length, 2);
  assert.deepEqual(f.covered, []);
});

test('two counted lanes waiting on the same open work are read together, or are a floor where one has written dates', () => {
  const doc = 'today: 2027-01-01\nPlat: Core 2027-03-01 .. 2027-04-01\nApp: Ship [after: Core] [takes: 2w..4w]\nStore: Review [after: Core] [takes: 3w..5w]';
  const m = parseTl(doc);
  assert.equal(mbOf(m, TODAY).sharedWork, false);
  assert.ok(mbOf(m, TODAY).pAll > mbOf(m, TODAY).laneP.reduce((a, b) => a * b), 'above the product of the lanes');
  assert.doesNotMatch(timelineReadout(m, TODAY), /lower bound/);
  const written = parseTl(doc.replace('Review [after: Core] [takes: 3w..5w]', 'Review 2027-03-20 .. 2027-05-01 [after: Core]'));
  assert.equal(mbOf(written, TODAY).sharedWork, true);
  assert.match(timelineReadout(written, TODAY), /wait on the same open work.*lower bound/);
  const alone = parseTl('today: 2027-01-01\nPlat: Core 2027-03-01 .. 2027-04-01\nApp: Ship [after: Core] [takes: 2w..4w]\nStore: Review 2027-04-01 .. 2027-06-01');
  assert.equal(mbOf(alone, TODAY).sharedWork, false);
  assert.doesNotMatch(timelineReadout(alone, TODAY), /floor/);
});

test('a document with no links gets exactly the readout it always did', () => {
  const m = parseTl('today: 2027-01-01\nA: X 2027-03-01 .. 2027-04-01\nB: Y 2027-03-15 .. 2027-05-01');
  const mb = mbOf(m, TODAY);
  assert.deepEqual(mb.covered, []);
  assert.equal(mb.sharedWork, false);
  assert.doesNotMatch(timelineReadout(m, TODAY), /counted through|floor/);
});

/* ---- only a DERIVED milestone covers what it comes after ---- */
const MESSY = `today: 2027-02-01
Platform: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Design: Reader redesign 2027-04-01 .. 2027-05-15
Apps: Offline reading [after: Sync engine] [after: Reader redesign] [takes: 6w..8w]
Apps: QA [after: Offline reading] [takes: 3w]
Growth: Launch email 2027-06-01 .. 2027-06-10 [after: QA]
Launch: Conference 2027-07-10 [fixed] [lead: 2w]`;

test('a dated milestone with [after:] covers nothing: QA stays in the product', () => {
  const m = parseTl(MESSY);
  const f = fitsOf(m, TODAY);
  assert.deepEqual(f.lanes.map(l => l.name).sort(), ['Apps', 'Growth']);
  assert.equal(f.lanes.find(l => l.name === 'Apps').p50, m.items.find(i => i.label === 'QA').p50);
  assert.deepEqual(f.covered.map(c => c.name).sort(), ['Design', 'Platform']);
  assert.deepEqual(f.covered.find(c => c.name === 'Platform').through, ['Apps']);
  const mb = mbOf(m, TODAY);
  assert.ok(mb.pAll < 0.95, 'figure is ' + mb.pAll);          // it was ">99%" when Launch email stood in for QA
  assert.match(timelineReadout(m, TODAY), /Apps/);
  assert.doesNotMatch(timelineReadout(m, TODAY), /Apps counted through/);
});

test('a derived milestone with an actual start is not built on its predecessors, so it covers none', () => {
  const m = parseTl('today: 2027-02-01\nA: Base 2027-04-01 .. 2027-05-01\nB: Work [after: Base] [started: 2027-02-10] [takes: 4w..8w]\nC: Other 2027-04-01 .. 2027-06-01');
  assert.deepEqual(fitsOf(m, TODAY).covered, []);
  assert.equal(fitsOf(m, TODAY).lanes.length, 3);
});

test('coverage follows a chain of derived milestones but stops at a dated one', () => {
  const chain = parseTl('today: 2027-02-01\nA: Base 2027-04-01 .. 2027-05-01\nB: Mid [after: Base] [takes: 2w..4w]\nC: Top [after: Mid] [takes: 2w..4w]\nD: Other 2027-04-01 .. 2027-06-01');
  assert.deepEqual(fitsOf(chain, TODAY).covered.map(c => c.name).sort(), ['A', 'B']);
  const broken = parseTl('today: 2027-02-01\nA: Base 2027-04-01 .. 2027-05-01\nB: Mid 2027-05-10 .. 2027-06-10 [after: Base]\nC: Top [after: Mid] [takes: 2w..4w]\nD: Other 2027-04-01 .. 2027-06-01');
  assert.deepEqual(fitsOf(broken, TODAY).covered.map(c => c.name), ['B']);   // Base is not part of Top's arithmetic
});
