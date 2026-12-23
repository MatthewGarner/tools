/* Rank in pounds and weeks: the readers, the plan rule, the simulation and the verdict. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readValue, readWeeks, readNeeds, dist, sample, normalCdf, choosePlan, bestPlan, SEARCH_NODE_CAP, planUnits, unitsVerdict, fmtMoney,
  N, N_TEXT, SEED, Z90, isSettledIn, isSettledOut, isContested, runsShare} from '../units.js';
import {verdictCopy} from '../engine.js';
import {mulberry32} from '../../assets/series.js';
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
  assert.ok(at('Settled in the plan:') < at('On best estimates') && at('On best estimates') < at('Plan value: ') && at('Plan value: ') < at('needs Sync engine rewrite.') && at('needs Sync engine rewrite.') < at('The next item, Home widget, needs 6 to 9 weeks.'));
  assert.match(b, /Plan value: £\d+k to £\d+k a year\. Plan effort: \d+ to \d+ weeks\. The plan fits in 28 weeks in \d+% of runs\./);
  assert.match(b, /Offline reading needs Sync engine rewrite\./);
  assert.match(b, /On best estimates Club challenges takes [\d.]+ of the remaining [\d.]+ weeks \(in \d+% of runs\)\./);
  assert.doesNotMatch(b, /Contested:/);
  assert.deepEqual(v.contested.map(x => x.name), ['Club challenges', 'Home widget']);
});
test('every percentage the body prints is the row\'s own rounded pIn, or a set share the plan reports', () => {
  const r = plan(UNITS_EXAMPLES[0].items, 28), b = unitsVerdict(r).body;
  assert.ok(b.includes('(in ' + Math.round(r.items.find(x => x.name === 'Club challenges').pIn * 100) + '% of runs)'));
  assert.ok(b.includes(' in ' + Math.round(r.plan.alt.share * 100) + '% of runs'));
  assert.ok(b.includes('in ' + runsShare(r.plan.fitShare) + ' of runs'));
  assert.equal(runsShare(0.999), 'over 99%'); assert.equal(runsShare(0.001), 'under 1%');
});
test('no leftover sentence under one week; capacity left is stated when there is some', () => {
  assert.doesNotMatch(unitsVerdict(plan([['A', '1k', '4.5']], 5)).body, /Spare capacity/);
  assert.match(unitsVerdict(plan([['A', '1k', '4']], 10)).body, /Spare capacity: 6 weeks\./);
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
test('paste: a row with a cell that cannot be read is kept as typed and flagged; only a row with no name is skipped; needs that match nothing are listed', () => {
  const r = parseUnitsPaste('Initiative, Value, Weeks, Needs\nA, 5k, 3, Zed\nB, lots, 2\nC, 4k\nD, 4k, 0\nE, , 3\nF, 1k, 2, a\n, 3k, 2');
  assert.deepEqual(r.items.map(i => [i.name, i.v, i.w]), [['A', '5k', '3'], ['B', 'lots', '2'], ['C', '4k', ''], ['D', '4k', '0'], ['E', '', '3'], ['F', '1k', '2']]);
  assert.deepEqual(r.bad.map(b => [b.line, b.reason]), [[8, 'has no name']]);
  assert.deepEqual(r.fix.map(f => [f.name, f.field]), [['B', 'value'], ['C', 'weeks'], ['D', 'weeks'], ['E', 'value']]);
  assert.deepEqual(r.unmatched.map(u => u.text), ['Zed']);
  assert.equal(r.items[5].needs, 'a', 'a unique prefix (a for A) is matched, not reported');
  const msg = unitsPasteMessage(r);
  assert.match(msg, /^6 imported, 4 need a value or weeks: B, C, D, E\. Skipped lines: line 8 “, 3k, 2” \(has no name\)\./);
  assert.match(msg, /Needs that match no initiative: “Zed” \(on A\)/);
  assert.equal(unitsPasteMessage(parseUnitsPaste('Item\tValue\tWeeks\nGift subscriptions\tTBC\t3\nA\t5k\t2')), '2 imported, 1 needs a value: Gift subscriptions.');
  assert.equal(unitsPasteMessage(parseUnitsPaste('Item\tValue\tWeeks\nGift\t4k\tsoon\nA\t5k\t2')), '2 imported, 1 needs weeks: Gift.');
});
test('K2: a kept row with a bad cell is listed under the table as typed and is left out of the plan until fixed', () => {
  const r = plan([['Gift subscriptions', 'TBC', '3'], ['Soon', '4k', 'soon'], ['Neither', '', 'x'], ['Good', '10k', '2']], 10);
  assert.deepEqual(r.warnings.filter(w => w.kind === 'unreadable').map(w => w.text), [
    'Gift subscriptions: cannot read the value (TBC).', 'Soon: cannot read the weeks (soon).', 'Neither: cannot read the value and weeks (x).']);
  assert.deepEqual(r.items.map(x => x.name), ['Good']);
});
test('paste: a header without a value or weeks column is an error that names it; nothing imported', () => {
  const r = parseUnitsPaste('Name, Value, Owner\nA, 5k, Ana');
  assert.deepEqual(r.items, []); assert.deepEqual(r.missing, ['weeks']);
  assert.match(unitsPasteMessage(r), /no weeks column/);
});
test('paste: four rows with a header, and an empty paste', () => {
  const r = parseUnitsPaste('Item, Value, Weeks\nA, 1k, 1\nB, 2k, 2\nC, 3k, 3\nD, 4k, 4');
  assert.equal(r.items.length, 4); assert.equal(unitsPasteMessage(r), '');
  assert.match(unitsPasteMessage(parseUnitsPaste('')), /^No rows found/);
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
  assert.match(lines[0], /^\*\*Prioritisation in pounds and weeks · capacity 6 weeks/);
  assert.ok(lines[2].startsWith('2 of 3 fit in 6 weeks.'));
  assert.ok(lines.includes('| Initiative | Value a year | Weeks | Needs | Value per week | In plan |'));
  const table = lines.filter(l => /^\| (A|Needs|Later)/.test(l));
  assert.deepEqual(table.map(l => l.split(' | ')[0]), ['| A\\|b', '| Needs \\*A\\*', '| Later']);
  assert.match(table[0], /£27k \| Yes \(in >99% of runs\) \|$/);
  assert.match(table[2], /No \(in <1% of runs\) \|$/);
  assert.match(md, /Ranges are 90% intervals · 8,000 runs · fixed seed · one pool of effort. It does not schedule people in parallel · \[live table\]\(https:\/\/x\.test\/rank\/#z:abc\)_$/);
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
  assert.match(unitsPasteMessage(parseUnitsPaste('Item | Value (£k) | Weeks\nA | 200 | 3')), /Values are in £k/);
});
test('R2: days convert at five a week and say so; months, sprints, points and hours import nothing', () => {
  const d = parseUnitsPaste('Item | Value | Effort (days)\nA | 10k | 10\nB | 5k | 5-10\nC | 1k | 3');
  assert.deepEqual(d.items.map(i => i.w), ['2', '1-2', '0.6']);
  assert.match(unitsPasteMessage(d), /Days are converted to weeks at 5 days a week\./);
  for(const unit of ['months', 'sprints', 'points', 'hours', 'month']){
    const r = parseUnitsPaste('Item | Value | Effort (' + unit + ')\nA | 10k | 2');
    assert.deepEqual(r.items, [], unit);
    assert.match(unitsPasteMessage(r), new RegExp('weeks column is in ' + unit.replace(/s$/, '') + 's?\\b.*convert it to weeks, then paste again', 'i'), unit);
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
  assert.match(unitsVerdict(adds).body, /The plan also includes B in \d+% of runs\./);
  const drops = plan([['A', '100k', '3'], ['B', '10k', '1-3']], 5);   // B is in at the median but not when it runs slow
  assert.equal(byName(drops, 'B').inPlan, true);
  assert.deepEqual([drops.plan.alt.in, drops.plan.alt.out], [[], ['B']]);
  assert.match(unitsVerdict(drops).body, /The plan drops B in \d+% of runs\./);
});
test('R3: the tracker table at 20 weeks is settled-first and the trade names the alternative', () => {
  const r = planUnits({items: TAB, cap: 20}), v = unitsVerdict(r);
  assert.equal(v.headline, '2 of 6 are settled for 20 weeks.'); assert.equal(v.fig, '2');
  assert.match(v.body, /^ Settled in the plan: Data pipeline hardening and Forecast retrain\. On best estimates Trader dashboard v2 takes [\d.]+ of the remaining [\d.]+ weeks \(in \d+% of runs\)\. Alerting rewrite and Mobile approvals replace it in \d+% of runs\./);
  assert.deepEqual(r.plan.alt.in, ['Alerting rewrite', 'Mobile approvals']); assert.deepEqual(r.plan.alt.out, ['Trader dashboard v2']);
  assert.ok(r.plan.planShare > 0 && r.plan.planShare < 1);
  if(r.plan.planShare >= r.plan.alt.share) assert.match(v.body, /This exact plan appears in \d+% of runs\./);
  assert.match(v.body, /Plan value:/);
});
test('R3: when nothing is contested the headline counts what fits', () => {
  const v = unitsVerdict(plan([['A', '100k', '3'], ['B', '10k', '2'], ['C', '5k', '9']], 6));
  assert.equal(v.headline, '2 of 3 fit in 6 weeks.'); assert.doesNotMatch(v.body, /On best estimates/);
});
test('R4: a zero-value prerequisite is an needed by what pulled it in, not a £0 a week verdict', () => {
  const r = planUnits({items: TAB, cap: 20});
  const pipe = byName(r, 'Data pipeline hardening');
  assert.deepEqual(pipe.dependents, [TAB.findIndex(x => x.name === 'Forecast retrain')]);
  assert.match(unitsResultRows(r), /needed by Forecast retrain · in (?:&gt;)?\d+%/);
  assert.doesNotMatch(unitsResultRows(r), /£0 a week/);
  const two = plan([['Base', '0', '2'], ['A', '50k', '2', 'Base'], ['B', '40k', '2', 'Base']], 10);
  assert.match(unitsResultRows(two), /needed by A and B · in/);
  const md = unitsMarkdown({result: two, verdict: unitsVerdict(two), items: rows([['Base', '0', '2'], ['A', '50k', '2', 'Base'], ['B', '40k', '2', 'Base']])});
  assert.match(md, /\| Base \| 0 \| 2 \| {2}\| needed by A and B \|/);
  const alone = plan([['Lonely', '0', '2'], ['A', '50k', '2']], 10);
  assert.match(unitsResultRows(alone), /£0 a week/);
});

/* ---------- K1: the plan is the set worth the most a year that fits, closed under needs ---------- */
const TRACKER26 = [
  ['Sync engine rewrite', '0', '8-12'],
  ['Offline reading', '120k-260k', '6-9', 'Sync engine rewrite'],
  ['Reading reminders', '60k-90k', '2-3'],
  ['Publisher data export', '80k-150k', '5-8', 'Sync engine rewrite'],
  ['Home screen widget', '20k-70k', '3-5'],
  ['Club challenges', '50k-200k', '7-10', 'Reading reminders'],
  ['Dark mode polish', '5k-10k', '1'],
];
test('K1 fixture: the tracker table at 26 weeks takes the set worth most, not the greedy order', () => {
  /* Medians (weeks, £k a year): Sync 9.80, 0 | Offline 7.35, 176.6 | Reminders 2.45, 73.5 | Export 6.32, 109.5 |
     Widget 3.87, 37.4 | Club 8.37, 100.0 | Dark mode 1.00, 7.1.
     Greedy by value per week: Reminders, Club, Widget, Dark mode = 15.7 wk, £218k, 10.3 weeks idle.
     A set worked by hand: Reminders + Sync + Offline + Widget + Dark mode = 24.5 wk, £295k.
     The best set (checked by brute force below): Reminders + Sync + Offline + Export = 25.9 wk, £359.6k. */
  const r = plan(TRACKER26, 26), inSet = new Set(r.items.filter(x => x.inPlan).map(x => x.name));
  assert.deepEqual([...inSet].sort(), ['Offline reading', 'Publisher data export', 'Reading reminders', 'Sync engine rewrite']);
  assert.ok(Math.abs(r.plan.centralWeeks - 25.9) < .05 && r.plan.unused < .2, 'weeks ' + r.plan.centralWeeks);
  assert.equal(r.plan.exact, true);
  assert.equal(r.plan.cutShort, 0);
  const med = TRACKER26.map(([, v, w]) => { const rv = readValue(v), rw = readWeeks(w); return [dist(rv.lo, rv.hi).median, dist(rw.lo, rw.hi).median]; });
  const needsOf = [[], [0], [], [0], [], [2], []], ref = brute(med.map(x => x[0]), med.map(x => x[1]), needsOf, 26);
  assert.equal(ref.mask, 1 | 2 | 4 | 8, 'brute force agrees on the set');
  const greedy = r.plan.greedy;
  assert.deepEqual(greedy.leaveOut, ['Offline reading', 'Publisher data export']);
  assert.ok(greedy.gain > 130e3 && greedy.unused > 10);
});

/* a brute-force reference: every subset closed under needs; the most value, then fewest weeks, then the earlier source order */
function brute(val, wk, needsOf, cap){
  const m = val.length; let best = null;
  const close = mask => { for(let i = 0; i < m; i++) if(mask >> i & 1) for(const j of needsOf[i]) if(!(mask >> j & 1)) return false; return true; };
  for(let mask = 0; mask < (1 << m); mask++){
    if(!close(mask)) continue;
    let V = 0, W = 0; for(let i = 0; i < m; i++) if(mask >> i & 1){ V += val[i]; W += wk[i]; }
    if(W > cap + 1e-9) continue;
    const better = !best || V > best.V + 1e-9 || (Math.abs(V - best.V) <= 1e-9 && (W < best.W - 1e-9 || (Math.abs(W - best.W) <= 1e-9 && firstDiffIn(mask, best.mask))));
    if(better) best = {mask, V, W};
  }
  return best;
}
const firstDiffIn = (a, b) => { const d = a ^ b; if(!d) return false; const low = d & -d; return !!(a & low); };
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function instance(rand, ints){
  const m = 1 + Math.floor(rand() * 12), val = [], wk = [], direct = [];
  for(let i = 0; i < m; i++){
    const zero = rand() < .2;
    val.push(zero ? 0 : ints ? 1 + Math.floor(rand() * 9) : rand() * 100);
    wk.push(ints ? 1 + Math.floor(rand() * 6) : .2 + rand() * 9);
    const d = []; for(let j = 0; j < i; j++) if(rand() < (m > 4 ? .2 : .1)) d.push(j);   // only earlier items: no cycles
    direct.push(d);
  }
  const tc = direct.map(() => []), needsOf = direct.map(() => new Set());
  for(let i = 0; i < m; i++){ const seen = new Set(), st = [...direct[i]]; while(st.length){ const j = st.pop(); if(seen.has(j)) continue; seen.add(j); st.push(...direct[j]); } needsOf[i] = [...seen]; tc[i] = [...seen].sort((a, b) => a - b); }
  const cap = [0, 1e-6, rand() * 5, rand() * wk.reduce((a, b) => a + b, 0)][Math.floor(rand() * 4)];
  return {val, wk, tc, needsOf, cap};
}
test('K1 property: branch and bound equals brute force on seeded random instances (needs chains, zero-value enablers, tiny capacity)', () => {
  const rand = rng(20261206); let exactCount = 0;
  for(let n = 0; n < 1500; n++){
    const {val, wk, tc, needsOf, cap} = instance(rand, n % 2 === 0), info = {};
    const seq = bestPlan(Float64Array.from(val), Float64Array.from(wk), tc, cap, undefined, undefined, undefined, info);
    const ref = brute(val, wk, needsOf, cap);
    let mask = 0; for(const j of seq) mask |= 1 << j;
    assert.equal(new Set(seq).size, seq.length);
    if(info.exact){
      exactCount++;
      const V = seq.reduce((a, j) => a + val[j], 0), W = seq.reduce((a, j) => a + wk[j], 0);
      assert.ok(Math.abs(V - ref.V) <= 1e-9, 'value ' + V + ' vs ' + ref.V + ' #' + n);
      assert.ok(Math.abs(W - ref.W) <= 1e-9, 'weeks #' + n);
      if(n % 2 === 0) assert.equal(mask, ref.mask, 'set #' + n);
    }
  }
  assert.equal(exactCount, 1500, 'twelve items never reach the node cap');
});
test('K1: the answer is never worse than the greedy plan, and a capped search says so', () => {
  const rand = rng(7), m = 30, val = new Float64Array(m), wk = new Float64Array(m), tc = [];
  for(let i = 0; i < m; i++){ val[i] = 90 + rand() * 20; wk[i] = 9 + rand() * 2; tc.push(i > 0 && i % 5 === 0 ? [i - 1] : []); }
  const cap = wk.reduce((a, b) => a + b, 0) / 2, info = {};
  const seq = bestPlan(val, wk, tc, cap, undefined, undefined, undefined, info), gr = choosePlan(val, wk, tc, cap);
  const sum = s => s.reduce((a, j) => a + val[j], 0);
  assert.ok(sum(seq) >= sum(gr) - 1e-9);
  assert.equal(info.exact, false, 'a hard 30-item case is cut short at SEARCH_NODE_CAP (' + SEARCH_NODE_CAP + ')');
});

test('K1: the sub-verdict says why not the obvious order, with the real names and figures, and only when the plans differ', () => {
  const r = plan(TRACKER26, 26), b = unitsVerdict(r).body, g = r.plan.greedy;
  assert.match(b, /Choosing items by value per week alone leaves out Offline reading and Publisher data export and leaves 10\.\d weeks unused\. This plan is worth about £\d+k a year more\./);
  assert.ok(b.indexOf('Choosing items by value') > b.indexOf('Plan value: ') && b.indexOf('Choosing items by value') < b.indexOf('need Sync engine rewrite.'));
  assert.equal(`£${Math.round(g.gain / 1e3)}k`, b.match(/about (£\d+k) a year more/)[1]);
  const same = unitsVerdict(plan(UNITS_EXAMPLES[0].items, 28)).body;
  assert.doesNotMatch(same, /Choosing items by value per week/);
  assert.equal(plan(UNITS_EXAMPLES[0].items, 28).plan.greedy, null);
});
test('K1: leftover weeks name the next item and what it needs; a bundle says so; nothing left out says nothing more', () => {
  assert.match(unitsVerdict(plan(UNITS_EXAMPLES[0].items, 28)).body, /Spare capacity: 1\.1 weeks\. The next item, Home widget, needs 6 to 9 weeks\./);
  const bundle = unitsVerdict(plan([['Base', '0', '2'], ['A', '50k', '5', 'Base'], ['B', '40k', '1']], 4)).body;
  assert.match(bundle, /The next item, A, and its needs take about 7 weeks\./);
  const all = unitsVerdict(plan([['A', '50k', '2'], ['B', '40k', '1']], 10)).body;
  assert.match(all, /Spare capacity: 7 weeks\.$/);
});
test('K1: a run that hits the search cap is counted and the plan says so', () => {
  const hard = Array.from({length: 30}, (_, i) => ['Item ' + (i + 1), '90k-110k', '9-11', i % 5 === 4 ? 'Item ' + i : '']);
  const r = plan(hard, 150);
  assert.ok(r.plan.cutShort > 0 && r.plan.cutShort <= 8000, 'cut short ' + r.plan.cutShort);
  assert.equal(r.plan.exact, false);
  assert.equal(plan(TRACKER26, 26).plan.cutShort, 0);
});
test('K4: the Markdown title is about this mode and carries no rank-stability parenthesis', () => {
  const r = plan(UNITS_EXAMPLES[0].items, 26), md = unitsMarkdown({result: r, verdict: unitsVerdict(r), items: rows(UNITS_EXAMPLES[0].items)});
  assert.equal(md.split('\n')[0], '**Prioritisation in pounds and weeks · capacity 26 weeks**');
  assert.doesNotMatch(md, /rank stability/);
});
test('K1: the footnote and the rule say what the plan is; a cut-short search is named in plain words; the embed and Markdown print the same sentences', async () => {
  const {unitsFootnote, UNITS_RULE, unitsResultRows: rowsHtml} = await import('../units-render.js');
  assert.equal(UNITS_RULE, 'The plan is the set of items with the highest value a year that fits in the capacity, with the needs of each item. Rows are in order of value a year per week of effort.');
  const r = plan(TRACKER26, 26);
  assert.doesNotMatch(unitsFootnote(r), /cut short/);
  const hard = plan(Array.from({length: 30}, (_, i) => ['Item ' + (i + 1), '90k-110k', '9-11', i % 5 === 4 ? 'Item ' + i : '']), 150);
  assert.match(unitsFootnote(hard), new RegExp('The plan search stopped early in [\\d,]+ of 8,000 runs\\. Those runs use the best plan found\\.$'));
  const verdict = unitsVerdict(r), md = unitsMarkdown({result: r, verdict, items: rows(TRACKER26)});
  const why = verdict.body.match(/Choosing items by value per week alone.*? This plan is worth about £\d+k a year more\./)[0];
  assert.ok(md.includes(why), 'Markdown carries the why-not-greedy sentence: ' + why);
  assert.ok(md.includes(UNITS_RULE));
  const {definition} = await import('../../embed/definitions/rank.js');
  const s = structuredClone(definition.initialState); s.u = {i: TRACKER26.map(([a, b, c, d = '']) => [a, b, c, d]), c: 26};
  const out = definition.views.plan.render(s, {});
  assert.ok(out.summary.includes(verdict.body.trim()) && out.summary.startsWith(verdict.headline), 'the embed summary is the page verdict');
  assert.ok(out.html.includes(rowsHtml(r)) && out.html.includes(unitsFootnote(r).replace(/&/g, '&amp;')), 'the embed draws the page rows and footnote');
  assert.ok(out.html.includes(verdict.body.trim().replace(/&/g, '&amp;')));
});

/* ---------- L1: what makes a tight plan safe ---------- */
/* A direct computation from the same draws, written afresh: per-row streams, Box-Muller pairs, the central plan's set, each candidate's closure. */
function safest(list, cap){
  const r = plan(list, cap), m = list.length, byIdx = r.items.slice().sort((a, b) => a.i - b.i);
  const dV = list.map(([, v]) => { const x = readValue(v); return dist(x.lo, x.hi); }), dW = list.map(([, , w]) => { const x = readWeeks(w); return dist(x.lo, x.hi); });
  const zV = [], zW = [];
  for(let j = 0; j < m; j++){ const rand = mulberry32(Math.imul(SEED ^ (j + 1), 0x9E3779B1) ^ 0x85EBCA6B); zV.push([]); zW.push([]);
    for(let s = 0; s < N; s++){ const u1 = rand(), u2 = rand(), R = Math.sqrt(-2 * Math.log(1 - u1)), a = 2 * Math.PI * u2; zV[j].push(R * Math.cos(a)); zW[j].push(R * Math.sin(a)); } }
  const inPlan = byIdx.filter(x => x.inPlan).map(x => x.i), need = new Map(byIdx.map(x => [x.i, new Set(closure(byIdx, x.i))]));
  const needed = i => inPlan.some(k => k !== i && need.get(k).has(i));
  const fit = r.plan.fitShare;
  const cands = inPlan.filter(i => byIdx[i].value > 0 && !needed(i));
  const out = cands.map(c => {
    const drop = new Set([c]); let grew = true;
    while(grew){ grew = false; for(const e of inPlan) if(!drop.has(e) && byIdx[e].value <= 0 && inPlan.some(k => need.get(k).has(e)) && inPlan.filter(k => need.get(k).has(e)).every(k => drop.has(k))){ drop.add(e); grew = true; } }
    let ok = 0; const lost = [];
    for(let s = 0; s < N; s++){
      let w = 0, l = 0;
      for(const i of inPlan){ const wi = sample(dW[i], zW[i][s]); if(drop.has(i)) l += sample(dV[i], zV[i][s]); else w += wi; }
      if(w <= cap + 1e-9) ok++; lost.push(l);
    }
    lost.sort((a, b) => a - b);
    return {name: byIdx[c].name, also: [...drop].filter(x => x !== c).map(x => byIdx[x].name), fit: ok / N, lost: (lost[N / 2 - 1] + lost[N / 2]) / 2};
  });
  const good = out.filter(x => x.fit >= .8).sort((a, b) => a.lost - b.lost), pick = good[0] || out.slice().sort((a, b) => b.fit - a.fit || a.lost - b.lost)[0];
  return {r, fit, pick, out};
}
const closure = (items, i) => { const seen = new Set(), st = [...items[i].needs]; while(st.length){ const k = st.pop(); if(seen.has(k)) continue; seen.add(k); st.push(...items[k].needs); } return seen; };
const saferText = p => p && ('If you leave out ' + [p.name, ...p.also].join(' and ') + ', the plan fits in ' + runsShare(p.fit) + ' of runs. This costs about ' + fmtMoney(p.lost) + ' a year.');
test('L1: the tracker table at 26 weeks says what to drop to be safe, and the numbers are the draws\' own', () => {
  const {r, fit, pick} = safest(TRACKER26, 26), body = unitsVerdict(r).body;
  assert.ok(fit < .67);
  assert.ok(body.includes('plan fits in 26 weeks in ' + runsShare(fit) + ' of runs. ' + saferText(pick)), body);
  assert.ok(pick.fit >= .8, 'a reduced plan that reaches 80% exists here');
  assert.equal(Math.round(r.plan.safer.fit * 100), Math.round(pick.fit * 100));
  assert.ok(Math.abs(r.plan.safer.lost - pick.lost) < 1e-6 * pick.lost);
});
test('L1: a plan that fits in 67% or more says nothing of the kind', () => {
  const r = plan(UNITS_EXAMPLES[0].items, 28);
  assert.ok(r.plan.fitShare >= .67);
  assert.doesNotMatch(unitsVerdict(r).body, /If you leave out/);
});
test('L1: dropping an item also drops the enabler nothing else needs, and says so', () => {
  const list = [['Base', '0', '4'], ['A', '100k', '4-12', 'Base'], ['B', '2k', '1']], {r, fit, pick} = safest(list, 12);
  assert.ok(fit < .67 && pick.name === 'A' && pick.also.join() === 'Base', JSON.stringify(pick));
  assert.ok(unitsVerdict(r).body.includes('fits in 12 weeks in ' + runsShare(fit) + ' of runs. ' + saferText(pick)));
  assert.match(unitsVerdict(r).body, /If you leave out A and Base, the plan fits in/);
});
test('L1: an enabler another kept item needs stays, so only the item goes', () => {
  const list = [['Base', '0', '20-40'], ['A', '50k', '2-4', 'Base'], ['B', '40k', '2-4', 'Base']], {r, fit, pick, out} = safest(list, 34.5);
  assert.ok(fit < .67 && out.every(x => x.also.length === 0), JSON.stringify(out));
  assert.ok(unitsVerdict(r).body.includes(saferText(pick)));
});
test('L1: when no single drop reaches 80%, the one with the highest fit is named', () => {
  const list = [['Base', '0', '20-40'], ['A', '50k', '2-4', 'Base'], ['B', '40k', '2-4', 'Base']], {r, pick, out} = safest(list, 34.5);
  assert.ok(out.every(x => x.fit < .8), JSON.stringify(out));
  assert.equal(pick.fit, Math.max(...out.map(x => x.fit)));
  assert.ok(unitsVerdict(r).body.includes(saferText(pick)));
});
test('L1: a single-item plan has no candidate and says nothing', () => {
  const r = plan([['A', '10k', '4-12']], 7);
  assert.ok(r.plan.fitShare < .67 && r.plan.safer === null);
  assert.doesNotMatch(unitsVerdict(r).body, /If you leave out/);
});
test('L1: the Markdown and the embed carry the same sentence', async () => {
  const r = plan(TRACKER26, 26), sentence = unitsVerdict(r).body.match(/If you leave out [^.]*\.[^.]*\./)[0];
  assert.ok(unitsMarkdown({result: r, verdict: unitsVerdict(r), items: rows(TRACKER26)}).includes(sentence));
  const {definition} = await import('../../embed/definitions/rank.js'), s = structuredClone(definition.initialState); s.u = {i: TRACKER26.map(([a, b, c, d = '']) => [a, b, c, d]), c: 26};
  assert.ok(definition.views.plan.render(s, {}).summary.includes(sentence));
});

/* An assistant's whole reply pasted into the box: a fenced table, then notes. Found by pasting a real reply. */
const REPLY = ['Here is the table:', '', '```', '| Initiative | Value | Weeks | Needs |', '| --- | --- | --- | --- |',
  '| Offline reading | £180k-£260k | 8-10 | Sync engine rewrite |', '| Sync engine rewrite | 0 | 6-9 | |', '```', '',
  'Left out or not expressible in the table:', '', '- **Owner** column (Sam, Priya, Jo, Ana): Rank has no owner field.',
  '- **Capacity**: set on the page, roughly 26 weeks.'].join('\n');
test('a whole assistant reply imports the table rows only, and says how many other lines it left out', () => {
  const r = parseUnitsPaste(REPLY);
  assert.deepEqual(r.items.map(i => i.name), ['Offline reading', 'Sync engine rewrite']);
  assert.deepEqual([r.bad, r.fix, r.unmatched], [[], [], []]);
  assert.equal(r.notRows, 4);
  assert.equal(unitsPasteMessage(r), '2 imported. 4 other lines are not table rows. The calculation ignores them.');
});
test('the same table with no fence: lines without the header row\'s separator are not rows', () => {
  const r = parseUnitsPaste(REPLY.split('\n').filter(l => !l.startsWith('```')).join('\n'));
  assert.deepEqual(r.items.map(i => i.name), ['Offline reading', 'Sync engine rewrite']);
  assert.deepEqual([r.bad, r.fix, r.unmatched], [[], [], []]);
  assert.equal(r.notRows, 4);
  const tabs = parseUnitsPaste('From the planning sheet:\nInitiative\tAnnual benefit\tWeeks\nOffline reading\t£180k\t8\nWe have one quarter, two engineers.');
  assert.deepEqual(tabs.items.map(i => i.name), ['Offline reading']);
  assert.deepEqual([tabs.bad, tabs.fix], [[], []]);
  assert.equal(unitsPasteMessage(tabs), '1 imported. 2 other lines are not table rows. The calculation ignores them.');
});
test('a fenced comma table keeps the notes outside the fence out, and a plain paste is read as before', () => {
  const r = parseUnitsPaste('```csv\nInitiative,Value,Weeks\nOffline reading,£180k,8\n```\nNote: value is a guess, weeks from Sam, check both.');
  assert.deepEqual(r.items.map(i => i.name), ['Offline reading']);
  assert.equal(r.notRows, 1);
  const plain = parseUnitsPaste('Offline reading, £180k, 8\nBad line\nHome widget, £30k, 3');
  assert.deepEqual(plain.items.map(i => i.name), ['Offline reading', 'Home widget']);
  assert.equal(plain.bad.length, 1, 'with no header and no fence a short line is still reported as skipped');
  assert.equal(plain.notRows, 0);
  const one = parseUnitsPaste('| Initiative | Value | Weeks |\n| A | £1k | 1 |\nnote');
  assert.equal(unitsPasteMessage(one), '1 imported. 1 other line is not a table row. The calculation ignores it.');
});

test('the medians the method text quotes are the ones the plan uses', async () => {
  const {readFileSync} = await import('node:fs'), {dist, sample} = await import('../units.js');
  const text = readFileSync(new URL('../units-app.js', import.meta.url), 'utf8'), d = dist(10, 100);
  const quoted = /For £10k to £100k the median is about £(\d+)k, while the average is about £(\d+)k/.exec(text);
  assert.equal(Math.round(d.median), +quoted[1]);
  let sum = 0, weight = 0;                              // the average, by adding up the bell curve in small steps
  for(let z = -8; z <= 8; z += .001){ const w = Math.exp(-z * z / 2); sum += w * sample(d, z); weight += w; }
  assert.equal(Math.round(sum / weight), +quoted[2]);
});
