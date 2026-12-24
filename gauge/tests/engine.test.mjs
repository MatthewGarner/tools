import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rangeStats, probStats, chipsStats, delphiStats, delphiVerdictOf, RATIO_DIVERGENT, SPLIT_GAP, AGREE_SPREAD} from '../engine.js';

/* ---- range fixtures ---- */
const R_AGREE = [{low: 4, high: 8}, {low: 5, high: 9}, {low: 3, high: 7}];        // common zone 5–7
const R_OUTLIER = [{low: 4, high: 6}, {low: 5, high: 7}, {low: 30, high: 50}];    // no overlap, pooled >> widths
const R_EDGES = [{low: 4, high: 6}, {low: 6.5, high: 8}];                         // near miss, ratio < 3

test('range agreement: overlap zone found, kind agreement', () => {
  const s = rangeStats(R_AGREE);
  assert.equal(s.kind, 'agreement');
  assert.deepEqual(s.overlap, {lo: 5, hi: 7});
  assert.deepEqual(s.pooled, {lo: 3, hi: 9});
  assert.equal(s.discuss, false);
  assert.ok(s.headline.toLowerCase().includes('agrees'));
});

test('range rows sorted by midpoint', () => {
  const s = rangeStats(R_AGREE);
  assert.deepEqual(s.rows.map(r => r.mid), [5, 6, 7]);
});

test('range one-outlier: divergent, ratio over threshold', () => {
  const s = rangeStats(R_OUTLIER);
  assert.equal(s.kind, 'divergent');
  assert.equal(s.overlap, null);
  assert.ok(s.ratio >= RATIO_DIVERGENT);
  assert.equal(s.discuss, true);
  assert.ok(s.headline.includes('differ by more than'));
});

test('range near-miss: moderate, still discuss', () => {
  const s = rangeStats(R_EDGES);
  assert.equal(s.kind, 'moderate');
  assert.equal(s.overlap, null);
  assert.ok(s.ratio < RATIO_DIVERGENT);
  assert.equal(s.discuss, true);
});

test('range tiny-n', () => {
  assert.equal(rangeStats([]).kind, 'empty');
  const one = rangeStats([{low: 1, high: 2}]);
  assert.equal(one.kind, 'single');
  assert.equal(one.discuss, false);
  assert.equal(one.rows.length, 1);
});

test('range zero-width intervals do not divide by zero', () => {
  const s = rangeStats([{low: 5, high: 5}, {low: 9, high: 9}]);
  assert.equal(s.overlap, null);
  assert.equal(s.kind, 'divergent');   // ratio Infinity
});

/* ---- prob fixtures ---- */
const P_AGREE = [{value: 60}, {value: 65}, {value: 70}, {value: 62}];
const P_CAMPS = [{value: 25}, {value: 30}, {value: 80}, {value: 88}];
const P_SPREAD = [{value: 10}, {value: 40}, {value: 55}, {value: 75}, {value: 90}];

test('prob agreement inside AGREE_SPREAD', () => {
  const s = probStats(P_AGREE);
  assert.equal(s.kind, 'agreement');
  assert.ok(s.spread <= AGREE_SPREAD);
  assert.equal(s.discuss, false);
  assert.equal(s.median, 63.5);
});

test('prob two camps: gap over SPLIT_GAP and half the spread', () => {
  const s = probStats(P_CAMPS);
  assert.equal(s.kind, 'split');
  assert.ok(s.gap >= SPLIT_GAP);
  assert.equal(s.camps.lo.n, 2);
  assert.equal(s.camps.hi.n, 2);
  assert.equal(Math.round(s.camps.lo.center), 28);
  assert.equal(Math.round(s.camps.hi.center), 84);
  assert.match(s.headline, /^The group splits: half near 28%, half near 84%\.$/);
});

test('prob uneven camps word the shares', () => {
  const s = probStats([{value: 20}, {value: 25}, {value: 30}, {value: 85}]);
  assert.equal(s.kind, 'split');
  assert.match(s.headline, /most near 25%, a few near 85%/);
});

test('prob wide spread without a clean gap', () => {
  const s = probStats(P_SPREAD);
  assert.equal(s.kind, 'spread');
  assert.equal(s.discuss, true);
  assert.match(s.headline, /10%.*90%.*55%/);
});

test('prob split needs n >= 4', () => {
  assert.notEqual(probStats([{value: 10}, {value: 90}]).kind, 'split');
});

test('prob tiny-n', () => {
  assert.equal(probStats([]).kind, 'empty');
  assert.equal(probStats([{value: 50}]).kind, 'single');
});

/* ---- session-level ---- */
import {sessionStats, verdict, verdictOf, markdownSummary} from '../engine.js';
import {parse} from '../parse.js';

const MODEL = parse('title: T\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
const RESP = [
  {values: [80, [4, 8]], name: 'Ana'},
  {values: [70, [5, 9]], name: 'Ben'},
  {values: [65, [3, 7]], name: 'Cy'},
  {values: [null, [5, 8]], name: 'Di'},
];

test('sessionStats aligns answers to questions and skips nulls', () => {
  const st = sessionStats(MODEL, RESP);
  assert.equal(st.length, 2);
  assert.equal(st[0].question.type, 'prob');
  assert.equal(st[0].n, 3);           // Di skipped the prob
  assert.equal(st[1].n, 4);
  assert.equal(st[1].rows[0].name, 'Cy');   // names carried into rows
});

test('sessionStats ignores mis-shaped entries rather than throwing', () => {
  const st = sessionStats(MODEL, [{values: [[1, 2], 50]}]);   // swapped shapes
  assert.equal(st[0].n, 0);
  assert.equal(st[1].n, 0);
});

test('verdict counts and names the discuss items', () => {
  const model = parse('A :: prob\nB :: prob\nC :: prob');
  const agree = [{value: 50}, {value: 55}, {value: 52}, {value: 58}];
  const split = [{value: 10}, {value: 15}, {value: 85}, {value: 90}];
  const st = sessionStats(model, [0, 1, 2, 3].map(i =>
    ({values: [agree[i].value, split[i].value, agree[i].value]})));
  assert.equal(verdict(st), 'Broad agreement on 2 of 3 questions. Discuss #2.');
});

test('verdict edge wordings', () => {
  const model = parse('A :: prob\nB :: prob');
  const agree = i => [50, 52, 55, 51][i];
  const stAll = sessionStats(model, [0, 1, 2, 3].map(i => ({values: [agree(i), agree(i)]})));
  assert.equal(verdict(stAll), 'Broad agreement on all 2 questions.');
  const split = i => [10, 12, 88, 90][i];
  const stNone = sessionStats(model, [0, 1, 2, 3].map(i => ({values: [split(i), split(i)]})));
  assert.equal(verdict(stNone), 'No consensus on any question. Discuss every question.');
  assert.equal(verdict(sessionStats(parse('A :: prob'), [{values: [50]}])), '');
});

test('verdictOf names one figure, verbatim in the line, on every branch', () => {
  const model = parse('A :: prob\nB :: prob\nC :: prob');
  const agree = i => [50, 55, 52, 58][i], split = i => [10, 15, 85, 90][i];
  const mixed = sessionStats(model, [0, 1, 2, 3].map(i => ({values: [agree(i), split(i), agree(i)]})));
  const two = parse('A :: prob\nB :: prob');
  const all = sessionStats(two, [0, 1, 2, 3].map(i => ({values: [agree(i), agree(i)]})));
  const none = sessionStats(two, [0, 1, 2, 3].map(i => ({values: [split(i), split(i)]})));
  assert.deepEqual(verdictOf(mixed), {line: verdict(mixed), fig: '2 of 3'});
  assert.deepEqual(verdictOf(all), {line: verdict(all), fig: 'all 2 questions'});
  assert.deepEqual(verdictOf(none), {line: verdict(none), fig: 'No consensus'});
  assert.deepEqual(verdictOf(sessionStats(parse('A :: prob'), [{values: [50]}])), {line: '', fig: ''});
  for(const st of [mixed, all, none])
    assert.ok(verdictOf(st).line.includes(verdictOf(st).fig), 'figure verbatim in the line');
});

test('markdownSummary carries title, verdict, headlines, numbers', () => {
  const st = sessionStats(MODEL, RESP);
  const md = markdownSummary(MODEL, st);
  assert.ok(md.startsWith('# T'));
  assert.ok(md.includes('## 1. Ship by Q3'));
  assert.ok(md.includes(st[0].headline));
  assert.ok(md.includes('median'));
  assert.ok(md.includes('weeks'));
});

test('markdownSummary: the Delphi round obeys verdict: too (off silences, authored is not doubled)', () => {
  const mkDelphi = m => delphiStats(m,
    [{who: 'x', values: [80, [4, 8]]}, {who: 'y', values: [20, [5, 9]]}],
    [{who: 'x', values: [55, [5, 8]]}, {who: 'y', values: [50, [5, 8]]}]);
  const base = 'Ship by Q3 :: prob\nWeeks to migrate :: range weeks';
  const off = parse('verdict: off\n' + base);
  const mdOff = markdownSummary(off, sessionStats(off, RESP), mkDelphi(off));
  assert.ok(mdOff.includes('## Round 2 (Delphi)'), 'the round itself still exports');
  assert.ok(!/\n\*\*[^*]+\*\*\n/.test(mdOff), 'off means no bolded verdict line anywhere');
  const auth = parse('verdict: The room already decided\n' + base);
  const mdAuth = markdownSummary(auth, sessionStats(auth, RESP), mkDelphi(auth));
  assert.equal(mdAuth.split('The room already decided').length - 1, 1, 'authored line appears once');
  assert.equal((mdAuth.match(/\n\*\*[^*\n]+\*\*\n/g) || []).length, 1, 'exactly one bolded verdict in the doc');
});

/* ---- chips (confidence auction) ---- */
const {equal: ceq, ok: cok} = assert;
const OPTS = ['A', 'B', 'C'];
const a = alloc => ({alloc});

test('chips: winners differ → A has most first choices, B has most chips', () => {
  const s = chipsStats([a([40, 30, 30]), a([40, 35, 25]), a([40, 30, 30]), a([0, 100, 0])], OPTS);
  ceq(s.stated, 0);                        // A: 3 first-choice votes
  ceq(s.conviction, 1);                    // B: 195 chips vs A 120
  cok(s.discuss);
  cok(s.headline.includes('A has most first choices') && s.headline.includes('B has most chips'));
});

test('chips: same winner, weak share → the share is low', () => {
  const s = chipsStats([a([40, 30, 30]), a([35, 35, 30]), a([38, 32, 30])], OPTS);
  ceq(s.stated, 0); ceq(s.conviction, 0);
  cok(s.perOption[0].share < 40 && s.discuss);
  cok(s.headline.includes('leads on first choices and on chips, but has only'));
});

test('chips: same winner, strong share → leads on both, no discuss', () => {
  const s = chipsStats([a([70, 20, 10]), a([60, 20, 20]), a([80, 10, 10])], OPTS);
  cok(!s.discuss);
  cok(s.headline.includes('leads on both'));
});

test('chips: exact top-pile tie is an abstention, reported', () => {
  const s = chipsStats([a([50, 50, 0]), a([60, 20, 20])], OPTS);
  ceq(s.abstentions, 1);
  ceq(s.perOption[0].votes + s.perOption[1].votes + s.perOption[2].votes, 1);
});

test('chips: a tie has no leader, whichever option is listed first', () => {
  const say = (rows, options = OPTS) => { const s = chipsStats(rows.map(a), options); return [s.stated, s.conviction, s.kind, s.discuss, s.headline]; };
  assert.deepEqual(say([[0, 50, 50], [0, 60, 40], [0, 50, 50], [0, 40, 60]]),
    [-1, -1, 'tied', true, 'B and C tie on first choices and on chips.']);
  assert.deepEqual(say([[0, 50, 50], [0, 50, 50]]), [-1, -1, 'tied', true, 'Nobody has a single first choice. B and C tie on chips.']);
  assert.deepEqual(say([[51, 49, 0], [0, 100, 0]]), [-1, 1, 'tied', true, 'A and B tie on first choices. B has most chips.']);
  assert.deepEqual(say([[60, 40, 0], [50, 50, 0], [40, 40, 20], [30, 50, 20], [55, 45, 0]]),
    [0, 0, 'settled', false, 'A leads on both: 2 of 5 first choices and 47% of the chips.']);
  assert.match(say([[40, 20, 20, 20], [20, 40, 20, 20], [20, 20, 40, 20], [20, 20, 20, 40]], ['A', 'B', 'C', 'D'])[4], /^4 options tie on first choices and on chips\./);
});

test('Delphi: a question that agreed exactly in round 1 and then parted is in the overall line', () => {
  const model = parse('Ship by Q3 :: prob\nLaunch by May :: prob');
  const round = rows => rows.map((values, i) => ({who: 'p' + i, values}));
  const line = (one, two) => delphiVerdictOf(delphiStats(model, round(one), round(two))).line;
  const before = [[20, 50], [60, 50]];
  assert.equal(line(before, [[35, 30], [45, 80]]), 'Where round 1 disagreed, the spreads narrowed by 75% on average. One question that agreed in round 1 no longer does.');
  assert.equal(line(before, [[35, 50], [45, 50]]), 'Round 2 converged. The spreads narrowed by 75% on average.');
  assert.equal(line(before, [[21, 30], [60, 80]]), 'Round 2 changed little. The disagreement remains. One question that agreed in round 1 no longer does.');
  assert.equal(line([[50, 50], [50, 50]], [[30, 50], [70, 50]]), 'Round 2 widened the spreads.');
});

test('chips: hedging note when median top pile < 50', () => {
  const s = chipsStats([a([40, 30, 30]), a([35, 35, 30]), a([40, 40, 20])], OPTS);
  cok(s.hedging && s.headline.includes('fewer than 50 chips'));
});

test('chips: bad sums normalised defensively', () => {
  const s = chipsStats([a([30, 20, 0])], OPTS);        // sums 50 (relay should prevent; engine survives)
  ceq(Math.round(s.perOption[0].share + s.perOption[1].share + s.perOption[2].share), 100);
});

test('chips: empty and single reuse existing kinds', () => {
  ceq(chipsStats([], OPTS).kind, 'empty');
  ceq(chipsStats([a([50, 30, 20])], OPTS).kind, 'single');
});

test('sessionStats routes chips values', () => {
  const model = parse('Pick :: chips A | B | C');
  const stats = sessionStats(model, [{values: [[60, 25, 15]]}, {values: [[10, 80, 10]]}]);
  ceq(stats[0].perOption.length, 3);
});

test('delphiStats excludes chips from convergence', () => {
  const model = parse('Pick :: chips A | B');
  const d = delphiStats(model, [{who: 'x', values: [[60, 40]]}], [{who: 'x', values: [[40, 60]]}]);
  cok(d[0].excluded);
  cok(d[0].headline.includes('cannot be pooled'));
});

/* ---- overlap is not agreement when one range is far wider ---- */
test('a very wide range overlapping a narrow one is not agreement', () => {
  const s = rangeStats([{low: 0, high: 1000}, {low: 10, high: 11}]);
  assert.deepEqual(s.overlap, {lo: 10, hi: 11});
  assert.equal(s.kind, 'moderate');
  assert.equal(s.discuss, true);
  assert.equal(s.headline, 'All ranges overlap, but some are much wider than others.');
  assert.equal(rangeStats([{low: 4, high: 8}, {low: 5, high: 10}]).kind, 'agreement', 'widths 4 and 5');
  assert.equal(rangeStats([{low: 7, high: 7}, {low: 7, high: 7}]).kind, 'agreement', 'the same single value');
  assert.equal(rangeStats([{low: 7, high: 7}, {low: 6, high: 8}]).kind, 'moderate', 'one is certain, one is not');
});
