import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankStats, rankCamps, sessionStats, delphiStats, delphiVerdictOf, markdownSummary, verdictOf, RANK_ALIGNED_W} from '../engine.js';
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
  assert.equal(s.headline, 'The group agrees on A first. The order after that is not agreed.');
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
  assert.equal(one.headline, 'One response. The order is A, then B, then C, then D.');
  assert.equal(one.discuss, false);
  const same = rankStats([P1, P1], OPTS);
  assert.equal(same.kind, 'few');
  assert.equal(same.headline, 'Both responses give the same order: A, then B, then C, then D.');
  assert.equal(same.discuss, false);
  const diff = rankStats([P1, P3], OPTS);
  assert.equal(diff.headline, 'The two orders differ. Response 1: A, B, C, D. Response 2: B, A, C, D.');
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
  assert.equal(verdictOf(sessionStats(model, R)).line, 'Broad agreement on all 2 questions.');
  const S = [[1, 2, 3], [2, 3, 1], [3, 1, 2]].map(r => ({values: [r, 50]}));
  assert.equal(verdictOf(sessionStats(model, S)).line, 'Broad agreement on 1 of 2 questions. Discuss #1.');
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
  assert.match(d.headline, /^Round 2 narrowed the disagreement by 78%\. Agreement W 0\.00 to 0\.\d\d\. Pooled order A, B, C\.$/);
  assert.ok(d.convergencePct >= 25);
  assert.match(delphiVerdictOf([d]).line, /converged/);
});

/* ---- two camps ----
   Options in source order: S Sync engine rewrite, C Book clubs, O Offline reading,
   G Reading goals, P Publisher data export, H Home screen widget. Seven orders (best first):
     r1 S O P C G H   r2 S P O G C H   r3 S O C P H G   r4 O S P C G H
     r5 C G H O S P   r6 C H G O P S   r7 G C H S O P
   Places by option (S C O G P H):
     r1 1 4 2 5 3 6   r2 1 5 3 4 2 6   r3 1 3 2 6 4 5   r4 2 4 1 5 3 6
     r5 5 1 4 2 6 3   r6 6 1 4 3 5 2   r7 4 2 5 1 6 3
   Kendall tau distances (option pairs ordered differently): r2–r6 = 14 is the largest of the 21
   (next r2–r5 = 12, r4–r7 = 11), so the seeds are r2 and r6. r1, r3, r4 are nearer r2 (2, 4, 3
   against 12, 10, 11 from r6) and r5, r7 nearer r6 (2, 4 against 12, 10 from r2): camps {r1–r4}
   and {r5–r7}, and a recount of each camp's pooled order moves nobody.
   Camp of four, place totals S 5, C 16, O 8, G 20, P 12, H 23 (mean 14): S² = 81+4+36+36+4+81
   = 242, W = 12·242 / (4²·210) = 0.8643; pooled order S O P C G H.
   Camp of three, totals S 15, C 4, O 13, G 6, P 17, H 8 (mean 10.5): S² = 137.5,
   W = 12·137.5 / (3²·210) = 0.8730; pooled order C G H O S P.
   Whole room, totals S 20, C 20, O 21, G 26, P 29, H 31 (mean 24.5): S² = 117.5,
   W = 12·117.5 / (7²·210) = 0.1370. */
const SEVEN_OPTS = ['Sync engine rewrite', 'Book clubs', 'Offline reading', 'Reading goals', 'Publisher data export', 'Home screen widget'];
const SEVEN = [[1, 4, 2, 5, 3, 6], [1, 5, 3, 4, 2, 6], [1, 3, 2, 6, 4, 5], [2, 4, 1, 5, 3, 6],
  [5, 1, 4, 2, 6, 3], [6, 1, 4, 3, 5, 2], [4, 2, 5, 1, 6, 3]].map(r => a(r));

test('camps: seven orders split four to three, with hand-computed W and pooled orders', () => {
  const s = rankStats(SEVEN, SEVEN_OPTS);
  assert.ok(Math.abs(s.W - 1410 / 10290) < 1e-12);
  assert.equal(s.kind, 'camps');
  assert.equal(s.discuss, true);
  assert.equal(s.headline, 'The group splits 4 to 3. Four put Sync engine rewrite and Offline reading first. Three put Book clubs and Reading goals first.');
  assert.deepEqual(s.camps.map(c => c.members), [[0, 1, 2, 3], [4, 5, 6]]);
  assert.deepEqual(s.camps.map(c => c.size), [4, 3]);
  assert.deepEqual(s.camps[0].order, [0, 2, 4, 1, 3, 5]);
  assert.deepEqual(s.camps[1].order, [1, 3, 5, 2, 0, 4]);
  assert.ok(Math.abs(s.camps[0].w - 2904 / 3360) < 1e-12);
  assert.ok(Math.abs(s.camps[1].w - 1650 / 1890) < 1e-12);
  assert.deepEqual(s.brackets, []);   // no neighbour brackets when the room is two camps
});

test('camps: the same room in any order of arrival gives the same two camps', () => {
  const rev = rankStats([...SEVEN].reverse(), SEVEN_OPTS);
  assert.equal(rev.kind, 'camps');
  assert.deepEqual(rev.camps.map(c => c.size), [4, 3]);
  assert.deepEqual(rev.camps.map(c => c.order), [[0, 2, 4, 1, 3, 5], [1, 3, 5, 2, 0, 4]]);
});

test('camps: four people never report camps; one outlier is not a camp; an agreeing room has none; identical orders have none', () => {
  const four = rankStats([a([1, 2, 3, 4]), a([1, 2, 3, 4]), a([4, 3, 2, 1]), a([4, 3, 2, 1])], OPTS);
  assert.deepEqual(four.camps, []);
  assert.notEqual(four.kind, 'camps');
  const fwd = [1, 2, 3, 4], back = [4, 3, 2, 1];
  const outlier = [fwd, fwd, fwd, fwd, fwd, back];
  assert.equal(rankCamps(outlier, 4), null);            // the split is 5 and 1: a camp of one
  assert.deepEqual(rankStats(outlier.map(r => a(r)), OPTS).camps, []);
  assert.deepEqual(rankStats(SEVEN.slice(0, 4).concat(SEVEN.slice(0, 3)), SEVEN_OPTS).camps, []);   // W ≥ 0.5: the room already agrees
  assert.deepEqual(rankStats([a(fwd), a(fwd), a(fwd), a(fwd), a(fwd)], OPTS).camps, []);
});

test('camps: a camp that does not agree with itself is not reported', () => {
  // two clean camps plus noise inside one of them
  const noisy = [[1, 2, 3, 4], [4, 3, 2, 1], [2, 4, 1, 3], [3, 1, 4, 2], [1, 4, 2, 3]];
  assert.deepEqual(rankStats(noisy.map(r => a(r)), OPTS).camps, []);
});

test('camps: only two or fewer contested neighbours are bracketed', () => {
  // five adjacent pairs contested (the seven-orders room without camps would show five brackets)
  const s = rankStats(SEVEN, SEVEN_OPTS);
  assert.equal(s.contested.length, 5);
  const one = rankStats([a([1, 2, 3]), a([2, 1, 3]), a([2, 1, 3]), a([1, 2, 3]), a([1, 2, 3])], ['A', 'B', 'C']);
  assert.equal(one.brackets.length, 1);
});

test('camps: Markdown names both camps as bullet lines and carries no neighbour splits', () => {
  const m = parse('Order :: rank ' + SEVEN_OPTS.join(' | '));
  const md = markdownSummary(m, sessionStats(m, SEVEN.map(p => ({values: [p.ranks]}))));
  assert.match(md, /^- 4 people: Sync engine rewrite, Offline reading, Publisher data export, Book clubs, Reading goals, Home screen widget$/m);
  assert.match(md, /^- 3 people: Book clubs, Reading goals, Home screen widget, Offline reading, Sync engine rewrite, Publisher data export$/m);
  assert.doesNotMatch(md, /split between/);
});

test('camps: a Delphi round 2 that closes the split reads as a narrowing, not as camps', () => {
  const m = parse('Order :: rank ' + SEVEN_OPTS.join(' | '));
  const r1 = SEVEN.map((p, i) => ({who: 'w' + i, values: [p.ranks]}));
  const r2 = SEVEN.map((p, i) => ({who: 'w' + i, values: [i < 4 ? p.ranks : [1, 4, 2, 5, 3, 6]]}));
  const d = delphiStats(m, r1, r2)[0];
  assert.equal(d.headline, 'Round 2 narrowed the disagreement by 91%. Agreement W 0.14 to 0.92. Pooled order Sync engine rewrite, Offline reading, Publisher data export, Book clubs, Reading goals, Home screen widget.');
});
