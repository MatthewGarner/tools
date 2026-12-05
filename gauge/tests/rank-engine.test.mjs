import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankStats, sessionStats, delphiStats, delphiVerdictOf, markdownSummary, verdictOf, RANK_ALIGNED_W} from '../engine.js';
import {parse} from '../parse.js';

const OPTS = ['A', 'B', 'C', 'D'];
const a = (ranks, name) => ({ranks, ...(name ? {name} : {})});
/* three people, four options. Orders given (most important first):
   p1 A B C D   p2 A C B D   p3 B A C D
   place totals A 4, B 6, C 8, D 12 → mean 7.5, S = 12.25+2.25+.25+20.25 = 35
   W = 12·35 / (3²·(4³−4)) = 420/540 = 0.7778 */
const P1 = a([1, 2, 3, 4]), P2 = a([1, 3, 2, 4]), P3 = a([2, 1, 3, 4]);

test('rank: hand-computed fixture — means, counts, pooled order, W', () => {
  const s = rankStats([P1, P2, P3], OPTS);
  assert.equal(s.kind, 'aligned');
  assert.deepEqual(s.perOption.map(o => +o.mean.toFixed(4)), [1.3333, 2, 2.6667, 4]);
  assert.deepEqual(s.perOption[0].counts, [2, 1, 0, 0]);
  assert.deepEqual(s.perOption.map(o => o.first), [2, 1, 0, 0]);
  assert.deepEqual(s.order, [0, 1, 2, 3]);
  assert.ok(Math.abs(s.W - 420 / 540) < 1e-12);
  assert.equal(s.firstShare, 2 / 3);
  assert.deepEqual(s.contested, []);          // every adjacent pair is agreed by exactly two thirds
  assert.equal(s.discuss, false);
  assert.equal(s.headline, 'Strong agreement on the order: A first, D last.');
});

test('rank: identical orders give W = 1; a perfectly balanced set gives W = 0', () => {
  assert.equal(rankStats([a([1, 2, 3]), a([1, 2, 3]), a([1, 2, 3])], ['A', 'B', 'C']).W, 1);
  // Latin square: each option holds each place exactly once
  const sq = rankStats([a([1, 2, 3]), a([2, 3, 1]), a([3, 1, 2])], ['A', 'B', 'C']);
  assert.equal(sq.W, 0);
});

test('rank: balanced room has no agreed order and does not crown a first by source order', () => {
  const s = rankStats([a([1, 2, 3]), a([2, 3, 1]), a([3, 1, 2])], ['A', 'B', 'C']);
  assert.equal(s.kind, 'open');
  assert.equal(s.discuss, true);
  assert.match(s.headline, /^No agreed order: A, B and C are level at the top\.$/);
});

test('rank: first place agreed, rest contested (W under the line, firstShare ≥ 2/3)', () => {
  // everyone puts A first; B/C/D shuffled
  const s = rankStats([a([1, 2, 3, 4]), a([1, 4, 2, 3]), a([1, 3, 4, 2])], OPTS);
  assert.ok(s.W < RANK_ALIGNED_W);
  assert.equal(s.kind, 'firstonly');
  assert.equal(s.headline, 'The room agrees on A first; the order after that is contested.');
  assert.equal(s.discuss, true);
});

test('rank: no agreed order names the leader and its first places', () => {
  const s = rankStats([a([1, 2, 3]), a([1, 3, 2]), a([2, 1, 3]), a([3, 1, 2]), a([2, 3, 1])], ['A', 'B', 'C']);
  assert.equal(s.kind, 'open');
  assert.match(s.headline, /^No agreed order: .+ leads with \d of 5 first places\.$/);
});

test('rank: ties on mean place are broken by head-to-head, then source order', () => {
  // A and B both total 5; B beats A head-to-head 2–1 → B above A despite source order
  const t = rankStats([a([2, 1, 3]), a([2, 1, 3]), a([1, 3, 2])], ['A', 'B', 'C']);
  assert.equal(t.perOption[0].mean, 5 / 3);
  assert.equal(t.perOption[1].mean, 5 / 3);
  assert.deepEqual(t.order.slice(0, 2), [1, 0]);                   // B (2 of 3 prefer it) over A
  const u = rankStats([a([1, 2]), a([2, 1])], ['A', 'B']);          // dead level → source order
  assert.deepEqual(u.order, [0, 1]);
});

test('rank: contested adjacent pairs are those where under two thirds agree, with the split', () => {
  // pooled A,B,C. A over B: p1 yes p2 no p3 no p4 yes p5 yes → 3 of 5 (60%) < 2/3 → contested 3–2
  const s = rankStats([a([1, 2, 3]), a([2, 1, 3]), a([2, 1, 3]), a([1, 2, 3]), a([1, 2, 3])], ['A', 'B', 'C']);
  assert.deepEqual(s.order, [0, 1, 2]);
  assert.equal(s.contested.length, 1);
  assert.deepEqual(s.contested[0], {at: 0, a: 0, b: 1, agree: 3, against: 2});
});

test('rank: fewer than three people — no agreement claim, the orders are stated', () => {
  assert.equal(rankStats([], OPTS).kind, 'empty');
  const one = rankStats([P1], OPTS);
  assert.equal(one.kind, 'single');
  assert.equal(one.headline, 'One order given: A, then B, then C, then D.');
  assert.equal(one.discuss, false);
  const same = rankStats([P1, P1], OPTS);
  assert.equal(same.kind, 'few');
  assert.equal(same.headline, 'Both gave the same order: A, then B, then C, then D.');
  assert.equal(same.discuss, false);
  const diff = rankStats([P1, P3], OPTS);
  assert.equal(diff.headline, 'The two orders differ: A, B, C, D and B, A, C, D.');
  assert.equal(diff.discuss, true);
  assert.ok(!/agree/i.test(diff.headline));
});

test('rank: a top tie is said, not hidden', () => {
  // m=2 is "few"; use m=4 with A/B level and clean thereafter
  const s = rankStats([a([1, 2, 3, 4]), a([2, 1, 3, 4]), a([1, 2, 3, 4]), a([2, 1, 3, 4])], OPTS);
  assert.ok(s.W >= RANK_ALIGNED_W);
  assert.equal(s.headline, 'Strong agreement on the order: A and B (tied) first, D last.');
});

test('rank: sessionStats routes only valid permutations of the right length', () => {
  const model = parse('Pick :: rank A | B | C');
  const stats = sessionStats(model, [
    {values: [[1, 2, 3]]}, {values: [[3, 2, 1]]}, {values: [[1, 1, 2]]}, {values: [[60, 30, 10]]}, {values: [[1, 2]]}, {values: [null]}]);
  assert.equal(stats[0].n, 2);
  assert.equal(stats[0].question.type, 'rank');
});

test('rank: verdict counts a rank question like the others', () => {
  const model = parse('One :: rank A | B | C\nTwo :: prob');
  const R = [[1, 2, 3], [1, 2, 3], [1, 2, 3]].map(r => ({values: [r, 50]}));
  assert.equal(verdictOf(sessionStats(model, R)).line, 'Broad agreement across all 2 items.');
  const S = [[1, 2, 3], [2, 3, 1], [3, 1, 2]].map(r => ({values: [r, 50]}));
  assert.equal(verdictOf(sessionStats(model, S)).line, 'Broad agreement on 1 of 2 items; discuss #1.');
});

test('rank: markdown carries headline, W and a table', () => {
  const model = parse('Order :: rank A | B | C | D');
  const md = markdownSummary(model, sessionStats(model, [P1, P2, P3].map(p => ({values: [p.ranks]}))));
  assert.match(md, /Strong agreement on the order: A first, D last\./);
  assert.match(md, /agreement W 0\.78 \(0 = none, 1 = identical orders\)/);
  assert.match(md, /\| Option \| Mean place \| First places \| Places given \|/);
  assert.match(md, /\| A \| 1\.3 \| 2 of 3 \| 2, 1, 0, 0 \|/);
});

test('rank: Delphi reports the change in W between rounds', () => {
  const model = parse('Order :: rank A | B | C');
  const r1 = [[1, 2, 3], [2, 3, 1], [3, 1, 2]].map((r, i) => ({who: 'w' + i, values: [r]}));
  const r2 = [[1, 2, 3], [1, 2, 3], [1, 3, 2]].map((r, i) => ({who: 'w' + i, values: [r]}));
  const d = delphiStats(model, r1, r2)[0];
  assert.equal(d.excluded, undefined);
  assert.equal(d.W1, 0);
  assert.ok(d.W2 > 0.7);
  assert.match(d.headline, /^Second round narrowed the disagreement 78% — agreement W 0\.00 to 0\.\d\d; pooled order A, B, C\.$/);
  assert.ok(d.convergencePct >= 25);
  assert.match(delphiVerdictOf([d]).line, /converged/);
});
