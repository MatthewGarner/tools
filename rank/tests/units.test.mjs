/* Rank in pounds and weeks: the readers, the plan rule, the simulation and the verdict. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readValue, readWeeks, readNeeds, dist, sample, normalCdf, choosePlan, planUnits, unitsVerdict, fmtMoney,
  N, N_TEXT, Z90, isSettledIn, isSettledOut, isContested, runsShare} from '../units.js';
import {verdictCopy} from '../engine.js';
import {UNITS_EXAMPLES} from '../units-examples.js';

const rows = list => list.map(([name, v, w, needs = '']) => ({name, v, w, needs}));
const plan = (list, cap) => planUnits({items: rows(list), cap});
const byName = (r, name) => r.items.find(x => x.name === name);

/* ---------- readers ---------- */
test('readValue: every accepted form', () => {
  const v = (s, lo, hi = lo, symbol = '') => assert.deepEqual(readValue(s), {lo, hi, symbol}, JSON.stringify(s));
  v('80000', 80000); v('80k', 80000); v('£80k', 80000, 80000, '£'); v('1.2m', 1.2e6); v('$1.2M', 1.2e6, 1.2e6, '$');
  v('£80k-£140k', 80000, 140000, '£'); v('80k–140k', 80000, 140000); v('80k - 140k', 80000, 140000); v('80k to 140k', 80000, 140000);
  v('80-140k', 80000, 140000); v('€80-140k', 80000, 140000, '€'); v('120,000', 120000); v('£1,200,000', 1.2e6, 1.2e6, '£');
  v('£80k/yr', 80000, 80000, '£'); v('£80k a year', 80000, 80000, '£'); v('80k pa', 80000); v('80k p.a.', 80000); v('£80k per year', 80000, 80000, '£');
  v('0', 0); v('£0', 0, 0, '£'); v('0-50k', 0, 50000); v('0.5m-1.5m', 5e5, 1.5e6);
  v('140k-80k', 80000, 140000);                       // low and high swapped
  v('  £950 ', 950, 950, '£'); v('1.5k', 1500);
});
test('readValue: rejects', () => {
  for(const bad of ['', '  ', 'abc', '-5', '-80k', '£-80k', '80k-', '-', '80k 140k', '1,5', '80k-140k-200k', '1.2.3k', 'k', '£', null, undefined])
    assert.equal(readValue(bad), null, JSON.stringify(bad));
});
test('readWeeks: every accepted form and its rejects', () => {
  const w = (s, lo, hi = lo) => assert.deepEqual(readWeeks(s), {lo, hi}, JSON.stringify(s));
  w('4', 4); w('4-6', 4, 6); w('4–6w', 4, 6); w('5 weeks', 5); w('2.5', 2.5); w('1 week', 1); w('3 wks', 3); w('4 to 6', 4, 6); w('6-4', 4, 6); w(' 7w ', 7);
  for(const bad of ['', '0', '0-3', '-2', 'abc', '4-', 'w', '4-6-8', '1,5', null]) assert.equal(readWeeks(bad), null, JSON.stringify(bad));
});
test('readNeeds: exact (any case), unique prefix, comma or semicolon, no self-need, ambiguity and unknowns reported', () => {
  const names = ['Sync engine rewrite', 'Offline reading', 'Offline maps', 'Resume position', ''];
  assert.deepEqual(readNeeds('sync engine rewrite', names), {idx: [0], unknown: [], ambiguous: []});
  assert.deepEqual(readNeeds('Sync; resume', names).idx, [0, 3]);
  assert.deepEqual(readNeeds('Sync, Resume position, sync', names).idx, [0, 3], 'repeats are one need');
  assert.deepEqual(readNeeds('offline reading', names).idx, [1], 'an exact name beats the prefix it shares with another');
  const amb = readNeeds('offline', names);
  assert.deepEqual(amb.idx, []); assert.deepEqual(amb.ambiguous, [{text: 'offline', matches: [1, 2]}]);
  const unk = readNeeds('payments, Sync', names);
  assert.deepEqual(unk.idx, [0]); assert.deepEqual(unk.unknown.map(u => u.text), ['payments']);
  const self = readNeeds('Resume position', names, 3);
  assert.deepEqual(self.idx, []); assert.equal(self.unknown[0].reason, 'an initiative cannot need itself');
  assert.deepEqual(readNeeds('', names), {idx: [], unknown: [], ambiguous: []});
  assert.deepEqual(readNeeds(' , ; ', names).idx, []);
});

/* ---------- distributions ---------- */
test('a range is a lognormal 90% interval; its median is sqrt(lo*hi)', () => {
  const d = dist(80000, 140000);
  assert.equal(d.kind, 'lognormal');
  assert.ok(Math.abs(d.median - Math.sqrt(80000 * 140000)) < 1e-9);
  assert.ok(Math.abs(sample(d, 0) - d.median) < 1e-6, 'z = 0 is the median');
  assert.ok(Math.abs(sample(d, -Z90) - 80000) < 1, 'z = -1.645 is the 5th percentile');
  assert.ok(Math.abs(sample(d, Z90) - 140000) < 1, 'z = 1.645 is the 95th percentile');
});
test('a single figure is fixed; a range from 0 is uniform on [0, hi] with median hi/2', () => {
  assert.deepEqual([dist(5, 5).kind, dist(5, 5).median, sample(dist(5, 5), 3)], ['fixed', 5, 5]);
  const u = dist(0, 100);
  assert.deepEqual([u.kind, u.median], ['uniform', 50]);
  assert.ok(Math.abs(sample(u, 0) - 50) < 1e-6);
  assert.ok(sample(u, -9) >= 0 && sample(u, 9) <= 100);
  assert.ok(Math.abs(normalCdf(1.6448536) - 0.95) < 1e-6 && Math.abs(normalCdf(-1) - 0.158655) < 1e-5);
  assert.equal(dist(0, 0).kind, 'fixed');
});
test('the simulated runs reproduce the typed interval: the plan\'s value percentiles bracket a lone item\'s range', () => {
  const r = plan([['A', '£80k-£140k', '4']], 10);
  assert.ok(Math.abs(r.plan.valueP5 - 80000) / 80000 < 0.03, String(r.plan.valueP5));
  assert.ok(Math.abs(r.plan.valueP95 - 140000) / 140000 < 0.03, String(r.plan.valueP95));
  assert.ok(Math.abs(r.plan.valueP50 - Math.sqrt(80000 * 140000)) / 105830 < 0.02);
  assert.equal(r.items[0].value, dist(80000, 140000).median);
});

/* ---------- the plan rule, worked by hand ---------- */
test('a prerequisite is pulled in by its dependent, ahead of it, and counts toward the bundle', () => {
  // A (0, 4w) <- B (100k, 4w): bundle £100k over 8w = 12.5k/w beats C at 10k/w. Capacity 8 is then spent.
  const r = plan([['A', '0', '4'], ['B', '100k', '4', 'A'], ['C', '10k', '1']], 8);
  assert.deepEqual(r.order, [0, 1, 2]);
  assert.deepEqual(r.items.map(x => [x.name, x.inPlan, x.pos, x.start, x.end]), [['A', true, 1, 0, 4], ['B', true, 2, 4, 8], ['C', false, 3, 8, 9]]);
  assert.deepEqual(r.items.map(x => x.pIn), [1, 1, 0]);
  assert.equal(r.plan.count, 2); assert.equal(r.plan.fitShare, 1); assert.equal(r.plan.unused, 0);
  assert.deepEqual(byName(r, 'B').needs, [0]); assert.deepEqual(byName(r, 'A').neededBy, [1]);
  assert.equal(byName(r, 'A').pulledIn, true); assert.equal(byName(r, 'B').pulledIn, false);
});
test('a zero-value enabler is never chosen on its own', () => {
  const r = plan([['A', '0', '1'], ['C', '10k', '5']], 6);
  assert.deepEqual(r.items.map(x => x.inPlan), [false, true]);
  const none = plan([['A', '0', '1'], ['C', '10k', '5']], 3);
  assert.equal(none.plan.count, 0); assert.equal(unitsVerdict(none).headline, 'Nothing fits in 3 weeks.');
});
test('a later, smaller item fills the capacity a bigger one could not use', () => {
  // A 20k/w takes 5 of 7; B (15k/w, 6w) no longer fits; C (12k/w, 1w) does.
  const r = plan([['A', '100k', '5'], ['B', '90k', '6'], ['C', '12k', '1']], 7);
  assert.deepEqual(r.items.map(x => x.inPlan), [true, false, true]);
  assert.deepEqual(r.order, [0, 2, 1]);
  assert.equal(r.plan.unused, 1);
});
test('ties go to the earlier row', () => {
  const r = plan([['First', '60k', '3'], ['Second', '60k', '3']], 3);
  assert.deepEqual(r.items.map(x => x.inPlan), [true, false]);
  const rev = plan([['Second', '60k', '3'], ['First', '60k', '3']], 3);
  assert.equal(rev.items[0].name, 'Second'); assert.equal(rev.items[0].inPlan, true);
});
test('choosePlan alone: the plan rule is one function over arrays', () => {
  assert.deepEqual(choosePlan([0, 100, 10], [4, 4, 1], [[], [0], []], 8), [0, 1]);
});
test('a cycle is ignored and warned: each item stands on its own', () => {
  const r = plan([['A', '50k', '2', 'B'], ['B', '50k', '2', 'A'], ['C', '10k', '2', 'A']], 10);
  assert.deepEqual(r.warnings.filter(w => w.kind === 'cycle').map(w => w.names), [['A', 'B']]);
  assert.deepEqual(r.items.map(x => x.inPlan), [true, true, true]);
  assert.deepEqual(byName(r, 'A').needs, []); assert.deepEqual(byName(r, 'B').needs, []);
  assert.deepEqual(byName(r, 'C').needs, [0], 'a need on a cycle member is kept: that member has no needs of its own');
  assert.deepEqual(r.items.map(x => x.pIn), [1, 1, 1]);
});
test('unknown, ambiguous and unreadable-row needs are warned and ignored; unreadable rows are left out', () => {
  const r = plan([['Alpha one', '50k', '2', 'nothing'], ['Alpha two', '50k', '2', 'alpha'], ['Broken', 'lots', '2'], ['D', '10k', '1', 'Broken'], ['', '', '']], 10);
  const kinds = r.warnings.map(w => w.kind).sort();
  assert.deepEqual(kinds, ['ambiguous-need', 'need-unreadable', 'unknown-need', 'unreadable']);
  assert.deepEqual(r.items.map(x => x.name), ['Alpha one', 'Alpha two', 'D']);
  assert.equal(r.readable, 3);
  assert.ok(!r.warnings.some(w => w.i === 4), 'a wholly blank row is silent');
});

/* ---------- the simulation ---------- */
test('same input, same output, run after run', () => {
  const list = UNITS_EXAMPLES[0].items;
  assert.deepEqual(plan(list, 28), plan(list, 28));
});
test('N is 8,000 and every surface can print it', () => { assert.equal(N, 8000); assert.equal(N_TEXT, '8,000'); assert.equal(plan([['A', '1k', '1']], 5).n, 8000); });
test('independent items with ample capacity stay at 100% whatever range another row is given', () => {
  for(const second of ['£10k', '£1k-£900k', '£0-£500k'])
    for(const wk of ['2', '1-30']){
      const r = plan([['A', '£80k-£140k', '4-6'], ['B', second, wk]], 1000);
      assert.deepEqual(r.items.map(x => x.pIn), [1, 1], second + ' / ' + wk);
    }
});
test('a row\'s draws do not move when a neighbour\'s range, or readability, changes', () => {
  const a = plan([['A', '£80k-£140k', '4-6'], ['B', '£10k', '2']], 1000);
  const b = plan([['A', '£80k-£140k', '4-6'], ['B', '£1k-£400k', '1-9']], 1000);
  const c = plan([['A', '£80k-£140k', '4-6'], ['B', 'oops', '']], 1000);
  assert.ok(a.plan.count === 2 && b.plan.count === 2);
  const alone = plan([['A', '£80k-£140k', '4-6']], 1000);
  assert.deepEqual([c.plan.valueP5, c.plan.weeksP95], [alone.plan.valueP5, alone.plan.weeksP95]);
});
test('fitShare: 1 with fixed weeks that fit, 0 when nothing fits, between when ranges straddle the capacity', () => {
  assert.equal(plan([['A', '10k', '4'], ['B', '10k', '5']], 9).plan.fitShare, 1);
  const none = plan([['A', '10k', '10']], 5);
  assert.deepEqual([none.plan.count, none.plan.fitShare], [0, 0]);
  const mid = plan([['A', '10k', '8-12']], 10).plan.fitShare;
  assert.ok(mid > 0.3 && mid < 0.7, String(mid));
});
test('the plan\'s totals come from the central plan\'s set: weeks p5 <= p50 <= p95 and value likewise', () => {
  const p = plan(UNITS_EXAMPLES[0].items, 28).plan;
  assert.ok(p.weeksP5 < p.weeksP50 && p.weeksP50 < p.weeksP95 && p.valueP5 < p.valueP50 && p.valueP50 < p.valueP95);
  assert.ok(Math.abs(p.unused - (28 - p.centralWeeks)) < 1e-9);
});

/* ---------- the default examples ---------- */
test('the default example tells its story: a zero-value prerequisite, settled in, contested, settled out, honestly at risk', () => {
  const ex = UNITS_EXAMPLES[0], r = plan(ex.items, ex.cap);
  assert.equal(ex.cap, 28);
  const sync = byName(r, 'Sync engine rewrite');
  assert.equal(sync.value, 0); assert.equal(sync.inPlan, true); assert.equal(sync.pulledIn, true, 'the plan pulls in a zero-value prerequisite');
  assert.ok(r.items.filter(x => isSettledIn(x.pIn)).length >= 2);
  assert.ok(r.items.filter(x => isContested(x.pIn)).length >= 2, 'a contested pair');
  assert.ok(r.items.some(x => isSettledOut(x.pIn)));
  assert.ok(r.plan.fitShare > 0.4 && r.plan.fitShare < 0.8, String(r.plan.fitShare));
  assert.deepEqual(r.warnings, []);
  const seq = r.items.filter(x => x.inPlan).sort((x, y) => x.pos - y.pos);
  seq.forEach((x, i) => assert.equal(x.start, i ? seq[i - 1].end : 0, 'each plan item starts where the last ended'));
});
test('the ops example has a two-step chain that comes in as a block', () => {
  const ex = UNITS_EXAMPLES[1], r = plan(ex.items, ex.cap);
  assert.deepEqual(byName(r, 'Autoscaling for peak days').needs, [1]);
  assert.deepEqual(byName(r, 'Containerise services').needs, [0]);
  assert.ok(['Standardise build images', 'Containerise services', 'Autoscaling for peak days'].every(n => byName(r, n).inPlan));
  assert.ok(r.order.indexOf(0) < r.order.indexOf(1) && r.order.indexOf(1) < r.order.indexOf(2));
});
test('left-out items are ordered by their own value per week; plan items by sequence; positions are 1..n', () => {
  const r = plan(UNITS_EXAMPLES[0].items, 28);
  assert.deepEqual(r.rows.map(x => x.pos), r.rows.map((_, i) => i + 1));
  const left = r.rows.filter(x => !x.inPlan).map(x => x.perWeek);
  assert.deepEqual(left, [...left].sort((a, b) => b - a));
  for(const x of r.rows.filter(x => !x.inPlan)) assert.equal(x.start, r.plan.centralWeeks);
});

/* ---------- the words ---------- */
test('thresholds are the ones verdictCopy uses, applied to percentages as printed', () => {
  assert.equal(isSettledIn(0.845), true); assert.equal(isSettledIn(0.844), false);
  assert.equal(isSettledOut(0.15), true); assert.equal(isSettledOut(0.155), false);
  const top = p => verdictCopy([{name: 'A', ptop: p}, {name: 'B', ptop: .05}], 1).headline;
  assert.match(top(0.845), /settled/); assert.doesNotMatch(top(0.845), /Nothing/);
  assert.match(top(0.844), /Nothing is settled/);
  const contested = p => verdictCopy([{name: 'A', ptop: p}, {name: 'B', ptop: .9}], 1).contested.length;
  assert.equal(contested(0.15), 0); assert.equal(contested(0.155), 1);
});
test('money prints compactly with the typed symbol', () => {
  assert.deepEqual([fmtMoney(80000), fmtMoney(1.2e6), fmtMoney(950), fmtMoney(33166), fmtMoney(2739), fmtMoney(1500, '$'), fmtMoney(0), fmtMoney(999600), fmtMoney(12.4e6, '€')],
    ['£80k', '£1.2m', '£950', '£33k', '£2.7k', '$1.5k', '£0', '£1m', '€12m']);
});
test('headlines: N of M, All N, Nothing, and the singular forms', () => {
  assert.equal(unitsVerdict(plan(UNITS_EXAMPLES[0].items, 28)).headline, '4 of 7 are settled for 28 weeks.', 'anything contested: the headline is about what is settled');
  assert.equal(unitsVerdict(plan(UNITS_EXAMPLES[0].items, 28)).fig, '4');
  assert.equal(unitsVerdict(plan([['A', '1k', '3'], ['B', '1k', '3'], ['C', '1k', '30']], 6)).headline, '2 of 3 fit in 6 weeks.', 'nothing contested: how many fit');
  const all = unitsVerdict(plan([['A', '1k', '10'], ['B', '1k', '10'], ['C', '1k', '10'], ['D', '1k', '10'], ['E', '1k', '10']], 60));
  assert.equal(all.headline, 'All 5 fit in 60 weeks.'); assert.equal(all.fig, '5');
  const none = unitsVerdict(plan([['Big job', '£50k', '9'], ['Small job', '£5k', '6', ''], ['Chain', '£1k', '2', 'Big job']], 4));
  assert.equal(none.headline, 'Nothing fits in 4 weeks.'); assert.equal(none.fig, '');
  assert.match(none.body, /Small job.* 6 weeks\./, 'names the smallest qualifying bundle and its weeks');
  assert.equal(unitsVerdict(plan([['A', '1k', '1'], ['B', '1k', '30']], 1)).headline, '1 of 2 fits in 1 week.');
  assert.equal(unitsVerdict(plan([], 5)).headline, 'Nothing to plan yet.');
});
test('the body keeps its order: settled in, the contest as a trade, the plan sentence, prerequisites, leftover weeks', () => {
  const v = unitsVerdict(plan(UNITS_EXAMPLES[0].items, 28)), b = v.body;
  const at = s => { const i = b.indexOf(s); assert.ok(i >= 0, s + ' in ' + b); return i; };
  assert.ok(at('are in on any reading of the ranges.') < at('On best estimates') && at('On best estimates') < at('The plan is worth ') && at('The plan is worth ') < at('is in because') && at('is in because') < at('left over.'));
  assert.match(b, /The plan is worth £\d+k to £\d+k a year and takes \d+ to \d+ weeks; it fits in 28 weeks in \d+% of runs\./);
  assert.match(b, /Sync engine rewrite is in because Offline reading needs it\./);
  assert.match(b, /On best estimates Club challenges takes [\d.]+ of the remaining [\d.]+ weeks \(in \d+% of runs\)\./);
  assert.doesNotMatch(b, /Contested:/);
  assert.deepEqual(v.contested.map(x => x.name), ['Club challenges', 'Home widget']);
});
test('every percentage the body prints is the row\'s own rounded pIn, or a set share the plan reports', () => {
  const r = plan(UNITS_EXAMPLES[0].items, 28), b = unitsVerdict(r).body;
  assert.ok(b.includes('(in ' + Math.round(r.items.find(x => x.name === 'Club challenges').pIn * 100) + '% of runs)'));
  assert.ok(b.includes('In ' + Math.round(r.plan.alt.share * 100) + '% of runs'));
  assert.ok(b.includes('in ' + runsShare(r.plan.fitShare) + ' of runs'));
  assert.equal(runsShare(0.999), 'over 99%'); assert.equal(runsShare(0.001), 'under 1%');
});
test('no leftover sentence under one week; capacity left is stated when there is some', () => {
  assert.doesNotMatch(unitsVerdict(plan([['A', '1k', '4.5']], 5)).body, /left over/);
  assert.match(unitsVerdict(plan([['A', '1k', '4']], 10)).body, /6 weeks are left over\./);
});

/* ---------- paste ---------- */
import {parseUnitsPaste, unitsPasteMessage, readUnitsLink, unitsToLink, DEFAULT_CAP} from '../units.js';
test('paste: a header maps by name in any order, extra columns are ignored and named', () => {
  const r = parseUnitsPaste('Initiative\tWeeks\tOwner\tBenefit\tDepends on\nOffline reading\t5-8\tAna\t£150k-£320k\tSync\nSync\t6\tBo\t£0\t');
  assert.deepEqual(r.items, [{name: 'Offline reading', v: '£150k-£320k', w: '5-8', needs: 'Sync'}, {name: 'Sync', v: '£0', w: '6', needs: ''}]);
  assert.deepEqual(r.ignored, ['Owner']);
  assert.match(unitsPasteMessage(r), /Ignored columns: Owner\./);
});
test('paste: the header aliases the brief names', () => {
  for(const [v, w, n] of [['value', 'weeks', 'needs'], ['Revenue', 'Effort', 'Blocked by'], ['saving', 'estimate', 'dependency'], ['£', 'size', 'after'], ['worth', 'weeks', 'depends on']]){
    const r = parseUnitsPaste(`Title | ${v} | ${w} | ${n}\n| A | 5k | 3 | B |\n| B | 1k | 2 | |`);
    assert.deepEqual(r.items.map(i => [i.name, i.v, i.w, i.needs]), [['A', '5k', '3', 'B'], ['B', '1k', '2', '']], v);
  }
});
test('paste: without a header it is positional, in comma, tab or pipe form, and markdown separators are not rows', () => {
  const a = parseUnitsPaste('A, £80k-£140k, 4-6, B\nB, 50k, 3'), b = parseUnitsPaste('A\t£80k-£140k\t4-6\tB\nB\t50k\t3'), c = parseUnitsPaste('| A | £80k-£140k | 4-6 | B |\n|---|---|---|---|\n| B | 50k | 3 | |');
  assert.deepEqual(a.items, b.items); assert.deepEqual(a.items.map(i => i.name), ['A', 'B']); assert.deepEqual(c.items.map(i => i.v), ['£80k-£140k', '50k']);
  assert.deepEqual(a.bad, []); assert.equal(a.header, null);
});
test('paste: a thousands comma in a comma row is one number only when the row would otherwise have too many cells', () => {
  assert.deepEqual(parseUnitsPaste('Offline, £120,000, 5-8, Sync, Resume').items, [{name: 'Offline', v: '£120,000', w: '5-8', needs: 'Sync, Resume'}]);
  assert.deepEqual(parseUnitsPaste('Offline, £120,000-£260,000, 5-8').items[0].v, '£120,000-£260,000');
  assert.deepEqual(parseUnitsPaste('Offline\t£120,000\t5-8').items[0].v, '£120,000', 'tab rows are never split on commas');
  assert.deepEqual(parseUnitsPaste('Offline, 120,000, 5-8, Sync').items[0], {name: 'Offline', v: '120,000', w: '5-8', needs: 'Sync'}, 'an unreadable plain reading falls back to the joined number');
});
test('paste: skipped rows say why; needs that match nothing are listed', () => {
  const r = parseUnitsPaste('Initiative, Value, Weeks, Needs\nA, 5k, 3, Zed\nB, lots, 2\nC, 4k\nD, 4k, 0\nE, , 3\nF, 1k, 2, a');
  assert.deepEqual(r.items.map(i => i.name), ['A', 'F']);
  assert.deepEqual(r.bad.map(b => [b.line, b.reason]), [[3, 'the value “lots” cannot be read'], [4, 'the weeks are empty'], [5, 'the weeks “0” cannot be read'], [6, 'the value is empty']]);
  assert.deepEqual(r.unmatched.map(u => u.text), ['Zed']);
  assert.equal(r.items[1].needs, 'a', 'a unique prefix (a for A) is matched, not reported');
  const msg = unitsPasteMessage(r);
  assert.match(msg, /^2 imported\. Skipped: line 3 “B, lots, 2” \(the value “lots” cannot be read\); line 4/);
  assert.match(msg, /Needs that match no initiative: “Zed” \(on A\)/);
});
test('paste: a header without a value or weeks column is an error that names it; nothing imported', () => {
  const r = parseUnitsPaste('Name, Value, Owner\nA, 5k, Ana');
  assert.deepEqual(r.items, []); assert.deepEqual(r.missing, ['weeks']);
  assert.match(unitsPasteMessage(r), /no weeks column/);
});
test('paste: four rows with a header, and an empty paste', () => {
  const r = parseUnitsPaste('Item, Value, Weeks\nA, 1k, 1\nB, 2k, 2\nC, 3k, 3\nD, 4k, 4');
  assert.equal(r.items.length, 4); assert.equal(unitsPasteMessage(r), '');
  assert.match(unitsPasteMessage(parseUnitsPaste('')), /^No rows parsed/);
});

test('value per week is the rate the rule used: a bundle head counts its unfinished needs, a pulled-in prerequisite shows its own', () => {
  const r = plan([['A', '0', '4'], ['B', '100k', '4', 'A'], ['C', '10k', '1']], 8);
  assert.equal(byName(r, 'B').perWeek, 12500); assert.equal(byName(r, 'B').withNeeds, true); assert.equal(byName(r, 'B').ownPerWeek, 25000);
  assert.equal(byName(r, 'A').perWeek, 0); assert.equal(byName(r, 'A').withNeeds, false);
  assert.equal(byName(r, 'C').perWeek, 10000); assert.equal(byName(r, 'C').withNeeds, false);
  // a left-out item with an unfinished need is judged with it: 50k over 2+8 weeks, not 50k over 2
  const left = plan([['Big enabler', '0', '8'], ['Quick win', '50k', '2', 'Big enabler'], ['Plain', '3k', '1']], 2);
  assert.equal(byName(left, 'Plain').inPlan, true);
  assert.equal(byName(left, 'Quick win').perWeek, 5000); assert.equal(byName(left, 'Quick win').withNeeds, true);
});
test('a link: pre-change links are scores links; the mode and rows travel in m and u', () => {
  assert.deepEqual(readUnitsLink({c: [['Value', 3]], e: ['Effort', 1], i: [['A', 5, 5, 5, 5]], k: 1, w: 50, s: 1}), {mode: 'scores', units: null});
  assert.deepEqual(readUnitsLink(null), {mode: 'scores', units: null});
  const link = {m: 'u', u: unitsToLink({items: [{name: 'A', v: '£80k-£140k', w: '4-6', needs: 'B'}], cap: 20})};
  assert.deepEqual(readUnitsLink(link), {mode: 'units', units: {items: [{name: 'A', v: '£80k-£140k', w: '4-6', needs: 'B'}], cap: 20}});
  assert.equal(readUnitsLink({u: link.u}).mode, 'scores', 'rows without m keep the scores mode: both modes keep their rows');
  assert.equal(readUnitsLink({m: 'u', u: {i: [['A']], c: -3}}).units.cap, DEFAULT_CAP);
});

import {decodeHash} from '../../assets/series.js';
import {unitsMarkdown, unitsResultRows} from '../units-render.js';
test('a literal link made before the mode existed decodes to a scores link', async () => {
  const LEGACY = 'eyJjIjpbWyJWYWx1ZSIsM10sWyJUaW1lIGNyaXRpY2FsaXR5IiwyXSxbIlJpc2sgcmVkdWN0aW9uIiwxXV0sImUiOlsiRWZmb3J0IiwxXSwiaSI6W1siQWxwaGEiLDgsNSwzLDRdLFsiQmV0YSIsNSw3LDQsM10sWyJHYW1tYSIsNiw2LDYsNV1dLCJrIjoyLCJ3Ijo1MCwicyI6MX0=';
  const s = await decodeHash(LEGACY);
  assert.deepEqual(s.i[0], ['Alpha', 8, 5, 3, 4]);
  assert.deepEqual(readUnitsLink(s), {mode: 'scores', units: null});
});
test('markdown: title, verdict, the six-column table in order, then the rule and footnote; names are escaped', () => {
  const items = rows([['A|b', '£80k', '3', ''], ['Needs *A*', '£10k', '2', 'A|b'], ['Later', '£1k', '30', '']]);
  const r = planUnits({items, cap: 6}), md = unitsMarkdown({result: r, verdict: unitsVerdict(r), items, link: 'https://x.test/rank/#z:abc'});
  const lines = md.split('\n');
  assert.match(lines[0], /^\*\*Prioritisation in pounds and weeks: 6 weeks of capacity/);
  assert.ok(lines[2].startsWith('2 of 3 fit in 6 weeks.'));
  assert.ok(lines.includes('| Initiative | Value a year | Weeks | Needs | Value per week | In plan |'));
  const table = lines.filter(l => /^\| (A|Needs|Later)/.test(l));
  assert.deepEqual(table.map(l => l.split(' | ')[0]), ['| A\\|b', '| Needs \\*A\\*', '| Later']);
  assert.match(table[0], /£27k \| Yes \(in >99% of runs\) \|$/);
  assert.match(table[2], /No \(in <1% of runs\) \|$/);
  assert.match(md, /Ranges are 90% intervals · 8,000 simulations · deterministic · one pool of effort; it does not schedule people in parallel · \[live table\]\(https:\/\/x\.test\/rank\/#z:abc\)_$/);
});

/* ---------- round 2: R1 headers by word, R2 units in a header ---------- */
const TRACKER = `| Initiative | Annual value | Effort (weeks) | Depends on |
|---|---|---|---|
| Forecast retrain | £200k-£450k | 6-10 | Data pipeline hardening |
| Data pipeline hardening | 0 | 4-6 | |
| Trader dashboard v2 | £80k-£150k | 5-8 | |
| Alerting rewrite | 40k-90k | 3-5 | |
| Settlement reconciliation | £120,000-£260,000 | 8-12 | Data pipeline hardening |
| Mobile approvals | 30k | 2 | |`;
test('R1: a header is matched by the words in each cell (the tracker table imports whole)', () => {
  const r = parseUnitsPaste(TRACKER);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.items.map(i => [i.name, i.v, i.w, i.needs]), [
    ['Forecast retrain', '£200k-£450k', '6-10', 'Data pipeline hardening'], ['Data pipeline hardening', '0', '4-6', ''],
    ['Trader dashboard v2', '£80k-£150k', '5-8', ''], ['Alerting rewrite', '40k-90k', '3-5', ''],
    ['Settlement reconciliation', '£120,000-£260,000', '8-12', 'Data pipeline hardening'], ['Mobile approvals', '30k', '2', '']]);
  assert.equal(unitsPasteMessage(r), '');
});
test('R1: a cell with two roles goes to the first role not taken; derived columns lose to a plainer match', () => {
  const r = parseUnitsPaste('Epic | Value per week | Benefit | Size | Blocked by | Owner\nA | 9k | £50k | 3 | | Ana');
  assert.deepEqual(r.items, [{name: 'A', v: '£50k', w: '3', needs: ''}]);
  assert.deepEqual(r.ignored, ['Value per week', 'Owner']);
  const two = parseUnitsPaste('Item value | Weeks\nA | 3');
  assert.deepEqual(two.missing, ['value'], 'Item value is the name column (first role), so no value column is left');
  assert.deepEqual(parseUnitsPaste('Feature, Worth, Estimate, After\nA, 1k, 2, B\nB, 1k, 1').items.map(i => i.needs), ['B', '']);
  assert.deepEqual(parseUnitsPaste('Saving £, Weeks, Thing\n1k, 2, A').items, [{name: 'A', v: '1k', w: '2', needs: ''}]);   // the unmatched column is the name
});
test('R2: (£k), £k/yr, (k), (£m), (m) scale a column\'s bare numbers and the stored text reads back true', () => {
  const t = (head, cell) => parseUnitsPaste('Item | ' + head + ' | Weeks\nA | ' + cell + ' | 3').items[0].v;
  assert.equal(t('Value (£k)', '200'), '£200k');
  assert.equal(t('Value (£k)', '80-140'), '£80k-£140k');
  assert.equal(t('Value £k/yr', '200'), '£200k');
  assert.equal(t('Value (k)', '200'), '200k');
  assert.equal(t('Value (£m)', '1.2'), '£1.2m');
  assert.equal(t('Value (m)', '1.2'), '1.2m');
  assert.equal(t('Value (£k)', '£50k'), '£50k', 'a cell with its own suffix keeps it');
  assert.equal(t('Value (£k)', '2m'), '2m');
  assert.equal(t('Value (£k)', '0'), '£0');
  assert.deepEqual(readValue(t('Value (£k)', '200')), {lo: 200000, hi: 200000, symbol: '£'});
  assert.equal(t('Value', '200'), '200', 'no unit in the header, no scaling');
  assert.match(unitsPasteMessage(parseUnitsPaste('Item | Value (£k) | Weeks\nA | 200 | 3')), /Value read in £k/);
});
test('R2: days convert at five a week and say so; months, sprints, points and hours import nothing', () => {
  const d = parseUnitsPaste('Item | Value | Effort (days)\nA | 10k | 10\nB | 5k | 5-10\nC | 1k | 3');
  assert.deepEqual(d.items.map(i => i.w), ['2', '1-2', '0.6']);
  assert.match(unitsPasteMessage(d), /Effort converted from days at 5 days a week\./);
  for(const unit of ['months', 'sprints', 'points', 'hours', 'month']){
    const r = parseUnitsPaste('Item | Value | Effort (' + unit + ')\nA | 10k | 2');
    assert.deepEqual(r.items, [], unit);
    assert.match(unitsPasteMessage(r), new RegExp('weeks column is in ' + unit.replace(/s$/, '') + 's?\\b.*convert it to weeks first', 'i'), unit);
  }
  assert.equal(parseUnitsPaste('Item | Value | Effort (weeks)\nA | 10k | 2').items.length, 1);
});

/* ---------- round 2: R3 plan sets, R4 enablers ---------- */
const TAB = parseUnitsPaste(TRACKER).items;
test('R3: fixed figures give one plan set: planShare 1 and no alternative', () => {
  const r = plan([['A', '100k', '3'], ['B', '10k', '2'], ['C', '5k', '9']], 6);
  assert.equal(r.plan.planShare, 1); assert.equal(r.plan.alt, null);
});
test('R3: the alternative set is the most common other set, with what goes in and out', () => {
  const adds = plan([['A', '100k', '3'], ['B', '10k', '1.2-6']], 5);   // B is out at the median (3 + 2.7 > 5) but fits in a quarter of runs, when it is quick
  assert.equal(byName(adds, 'B').inPlan, false);
  assert.deepEqual([adds.plan.alt.in, adds.plan.alt.out], [['B'], []]);
  assert.ok(Math.abs(adds.plan.planShare + adds.plan.alt.share - 1) < 1e-9, 'two sets between them cover every run');
  assert.match(unitsVerdict(adds).body, /In \d+% of runs the plan also includes B\./);
  const drops = plan([['A', '100k', '3'], ['B', '10k', '1-3']], 5);   // B is in at the median but not when it runs slow
  assert.equal(byName(drops, 'B').inPlan, true);
  assert.deepEqual([drops.plan.alt.in, drops.plan.alt.out], [[], ['B']]);
  assert.match(unitsVerdict(drops).body, /In \d+% of runs the plan drops B\./);
});
test('R3: the tracker table at 20 weeks is settled-first and the trade names the alternative', () => {
  const r = planUnits({items: TAB, cap: 20}), v = unitsVerdict(r);
  assert.equal(v.headline, '2 of 6 are settled for 20 weeks.'); assert.equal(v.fig, '2');
  assert.match(v.body, /^ Data pipeline hardening and Forecast retrain are in on any reading of the ranges\. On best estimates Trader dashboard v2 takes [\d.]+ of the remaining [\d.]+ weeks \(in 49% of runs\)\. In \d+% of runs Alerting rewrite and Mobile approvals go in instead\./);
  assert.deepEqual(r.plan.alt.in, ['Alerting rewrite', 'Mobile approvals']); assert.deepEqual(r.plan.alt.out, ['Trader dashboard v2']);
  assert.ok(r.plan.planShare > 0 && r.plan.planShare < 1);
  if(r.plan.planShare >= r.plan.alt.share) assert.match(v.body, /This exact plan comes up in \d+% of runs\./);
  assert.match(v.body, /The plan is worth/);
});
test('R3: when nothing is contested the headline counts what fits', () => {
  const v = unitsVerdict(plan([['A', '100k', '3'], ['B', '10k', '2'], ['C', '5k', '9']], 6));
  assert.equal(v.headline, '2 of 3 fit in 6 weeks.'); assert.doesNotMatch(v.body, /On best estimates/);
});
test('R4: a zero-value prerequisite is an enabler for what pulled it in, not a £0 a week verdict', () => {
  const r = planUnits({items: TAB, cap: 20});
  const pipe = byName(r, 'Data pipeline hardening');
  assert.deepEqual(pipe.dependents, [TAB.findIndex(x => x.name === 'Forecast retrain')]);
  assert.match(unitsResultRows(r), /enabler for Forecast retrain · in 90%/);
  assert.doesNotMatch(unitsResultRows(r), /£0 a week/);
  const two = plan([['Base', '0', '2'], ['A', '50k', '2', 'Base'], ['B', '40k', '2', 'Base']], 10);
  assert.match(unitsResultRows(two), /enabler for A and B · in/);
  const md = unitsMarkdown({result: two, verdict: unitsVerdict(two), items: rows([['Base', '0', '2'], ['A', '50k', '2', 'Base'], ['B', '40k', '2', 'Base']])});
  assert.match(md, /\| Base \| 0 \| 2 \| {2}\| enabler for A and B \|/);
  const alone = plan([['Lonely', '0', '2'], ['A', '50k', '2']], 10);
  assert.match(unitsResultRows(alone), /£0 a week/);
});
