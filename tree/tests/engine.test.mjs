import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate, evalDet, HEAD_TO_HEAD_ALL} from '../engine.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a + ' want ~' + b);

test('analytic point-value tree: exact EVs and policy', () => {
  // Bid: -150k + [0.6 × 2M + 0.4 × 0] = 1.05M   vs   No bid: 0
  const m = parse('Root\n  Bid: -150k\n    Outcome\n      Win (p=0.6): 2M\n      Lose (p=rest): 0\n  No bid: 0');
  const r = evaluate(m, {sims: 4000});
  const bid = m.root.children[0];
  near(r.stats.get(bid).mean, 1050000, 1, 'bid EV');
  near(r.stats.get(m.root).mean, 1050000, 1, 'root follows policy');
  assert.equal(r.policy.get(m.root), bid);
});

test('fixed trees preserve ties, exact rollback, odds, and missing-outcome counts at any population', () => {
  const m = parse('Staffing\n  Cover: -500\n    Busy (p=60%): 2000\n    Quiet (p=rest): 100\n  Rotate: 740\n  Other\n    Closed (p=0): 400');
  const [cover, , other] = m.root.children;
  for(const sims of [1, 37, 60000]){
    const r = evaluate(m, {sims});
    assert.equal(r.worlds, sims);
    assert.equal(r.noOutcome.get(other), sims);
    assert.ok(r.warnings.some(s => s.includes(sims + ' of ' + sims + ' runs (100%)')));
    assert.equal(r.policy.get(m.root), cover);
    assert.deepEqual(r.stats.get(cover), {mean:740, p10:740, p50:740, p90:740});
    assert.equal(r.effectiveProbability.get(cover.children[1]), 0.4);
    assert.deepEqual(r.headToHead.map(h => h.aShare), [0.5, 1, 1]);
  }
});

test('a single nested probability interval still carries uncertainty through the whole tree', () => {
  const m = parse('Staffing\n  Cover: -500\n    Busy (p=0.4-0.6): 2000\n    Quiet (p=rest): 100\n  Wait: 0');
  const r = evaluate(m);
  const {p10, mean, p90} = r.stats.get(m.root);
  assert.ok(p10 < mean && mean < p90);
});

test('deterministic: same doc same numbers', () => {
  const m = parse('Root\n  A: 1M to 3M\n  B: 0.5M to 4M');
  const r1 = evaluate(m), r2 = evaluate(m);
  assert.equal(r1.stats.get(m.root.children[0]).mean, r2.stats.get(m.root.children[0]).mean);
  assert.equal(r1.stats.get(m.root.children[1]).p90, r2.stats.get(m.root.children[1]).p90);
});

test('policy, not hindsight: root mean matches the chosen branch, not per-sim max', () => {
  // Two symmetric risky options. Per-sim max(A,B) would inflate the root mean well
  // above either option's own mean; a fixed policy must equal the chosen option's mean.
  const m = parse('Root\n  A: 0 to 10M\n  B: 0 to 10M');
  const r = evaluate(m);
  const chosen = r.policy.get(m.root);
  assert.equal(r.stats.get(m.root).mean, r.stats.get(chosen).mean);
  // sanity: hindsight would exceed the single-option mean by a wide margin
  near(r.stats.get(m.root).mean, r.stats.get(m.root.children[0]).mean,
    Math.abs(r.stats.get(m.root.children[0]).mean) * 0.02, 'no hindsight inflation');
});

test('p=rest arithmetic and per-sim normalisation of over-summing siblings', () => {
  const m1 = parse('Root\n  C\n    X (p=0.25): 100\n    Y (p=rest): 0\n  D: 20');
  const c1 = m1.root.children[0];
  const r1 = evaluate(m1, {sims: 4000});
  near(r1.stats.get(c1).mean, 25, 0.5, 'rest = 0.75');

  const m2 = parse('Root\n  C\n    X (p=0.6): 100\n    Y (p=0.6): 0\n  D: 200');
  const r2 = evaluate(m2, {sims: 4000});
  near(r2.stats.get(m2.root.children[0]).mean, 50, 1, 'normalised 0.6/1.2');
  assert.ok(r2.warnings.some(w => w.includes('sum')), 'over-sum warned');
});

test('a zero-total chance is an explicit no-outcome state, never described as normalised', () => {
  const m = parse('Root\n  Risk\n    A (p=0): 100\n    B (p=0): 200\n  Safe: 10');
  const chance = m.root.children[0];
  const r = evaluate(m, {sims: 250});
  assert.equal(r.stats.get(chance).mean, 0, 'no authored outcome contributes');
  assert.equal(r.noOutcome.get(chance), 250, 'every zero-total draw is recorded');
  assert.ok(r.warnings.some(w => w.includes('250 of 250') && w.includes('100%') && w.includes('no outcome contributed')));
  assert.ok(!r.warnings.some(w => w.includes('zero') && w.includes('normalises')));
  assert.equal(r.effectiveProbability.get(chance.children[0]), 0);
  assert.equal(r.effectiveProbability.get(chance.children[1]), 0);
});

test('ranged probabilities surface sampled no-outcome count and rate', () => {
  const m = parse('Root\n  Risk\n    Sometimes (p=0 to 0.2): 100\n  Safe: 10');
  const chance = m.root.children[0];
  const r = evaluate(m, {sims: 5000, seed: 99});
  const count = r.noOutcome.get(chance);
  assert.ok(count > 0 && count < 5000, 'range produces some, not all, zero-total draws: ' + count);
  const warning = r.warnings.find(w => w.includes('no outcome contributed'));
  assert.ok(warning && warning.includes(count + ' of 5000') && /\(\d+(?:\.\d)?%\)/.test(warning), warning);
});

test('nested decision inside chance: deepest decision resolved first', () => {
  // Chance leads to a sub-decision; the sub-decision must pick 300 (not 100),
  // making the chance branch worth 0.5×300 = 150 > the safe 120.
  const m = parse('Root\n  Risky\n    Luck\n      Good (p=0.5)\n        Sub\n          Cheap: 100\n          Rich: 300\n      Bad (p=rest): 0\n  Safe: 120');
  const r = evaluate(m, {sims: 4000});
  near(r.stats.get(m.root).mean, 150, 1);
  assert.equal(r.policy.get(m.root), m.root.children[0]);
});

test('head-to-head on an asymmetric root', () => {
  // A ~ always 10; B uniform-ish 0..30 via range: B beats A whenever draw > 10.
  const m = parse('Root\n  A: 10\n  B: 0 to 30');
  const r = evaluate(m);
  const h = r.headToHead.find(x => x.a === 'B' || x.b === 'B');
  assert.ok(h, 'head-to-head present');
  const bShare = h.a === 'B' ? h.aShare : 1 - h.aShare;
  assert.ok(bShare > 0.5 && bShare < 0.9, 'B usually but not always wins, got ' + bShare);
});

test('flip analysis: threshold matches hand calculation', () => {
  // Bid = -150k + p×2M ; No bid = 0 → flips at p = 0.075
  const m = parse('Root\n  Bid: -150k\n    Outcome\n      Win (p=0.6): 2M\n      Lose (p=rest): 0\n  No bid: 0');
  const r = evaluate(m);
  const flip = r.flips.find(f => f.label.includes('Win'));
  assert.ok(flip, 'flip found');
  near(flip.threshold, 0.075, 0.005, 'flip threshold');
  assert.equal(flip.direction, '<');
});

test('no flip reported when none exists in range', () => {
  // Option A dominates for every p in [0,1]: A = p×100 + (1-p)×50 ≥ 50 > 10.
  const m = parse('Root\n  A\n    C\n      Hi (p=0.5): 100\n      Lo (p=rest): 50\n  B: 10');
  const r = evaluate(m);
  assert.equal(r.flips.length, 0);
});

test('payoff range flip: pinning an end changes the recommendation', () => {
  // A: 0 to 300 (midpoint ~123 lognormal? use "0 to 300" → normal, mid 150) vs B: 120.
  // Pin A low → 0 < 120 flips to B; pin high → stays A.
  const m = parse('Root\n  A: 0 to 300\n  B: 120');
  const r = evaluate(m);
  assert.ok(r.flips.some(f => f.kind === 'payoff' && f.label.includes('A')));
});

test('degenerate: single leaf root', () => {
  const m = parse('Just this: 42');
  const r = evaluate(m);
  near(r.stats.get(m.root).mean, 42, 0.001);
  assert.equal(r.headToHead.length, 0);
  assert.equal(r.flips.length, 0);
});

test('evalDet (extracted pure export): max-midpoint root option + per-option values + override flips it', () => {
  const m = parse('Root\n  Bid: -150k\n    Outcome\n      Win (p=0.6): 2M\n      Lose (p=rest): 0\n  No bid: 0');
  const r = evalDet(m);
  assert.equal(r.rec, m.root.children[0]);            // Bid (EV 1.05M) > No bid (0)
  assert.equal(r.values.length, 2);
  near(r.values[0], 1050000, 1, 'bid det value');
  near(r.values[1], 0, 1, 'no-bid det value');
  const win = m.root.children[0].children[0].children[0];   // Root>Bid>Outcome>Win
  assert.equal(evalDet(m, new Map([[win, 0]])).rec, m.root.children[1], 'Win p→0 makes Bid EV −150k → No bid wins');
});

/* a tree with a great many options: head-to-head is every pair for a handful, and only the recommended option's pairs past
   HEAD_TO_HEAD_ALL, the only pairs any surface reads (a 3,000-line document made 55,000 pairs and blocked the page for seconds) */
test('head-to-head: every pair for a few options, only the recommended option\'s pairs past HEAD_TO_HEAD_ALL', () => {
  const few = parse(['Root', ...Array.from({length: 5}, (_, i) => '  O' + i + ': ' + i * 10)].join('\n'));
  assert.equal(evaluate(few, {sims: 200}).headToHead.length, 10);
  const many = parse(['Root', ...Array.from({length: HEAD_TO_HEAD_ALL + 10}, (_, i) => '  O' + i + ': ' + i * 10)].join('\n'));
  const r = evaluate(many, {sims: 200}), rec = r.policy.get(many.root);
  assert.equal(rec.label, 'O' + (HEAD_TO_HEAD_ALL + 9));
  assert.equal(r.headToHead.length, HEAD_TO_HEAD_ALL + 9);
  for(const h of r.headToHead) assert.ok(h.aNode === rec || h.bNode === rec);
  for(const h of r.headToHead) assert.equal(h.aNode === rec ? h.aShare : 1 - h.aShare, 1);
});

/* the flip search re-walks only the root options that hold an overridden node; the numbers must not change */
test('evalDet with known base values returns exactly what a full walk returns', () => {
  const m = parse(['Root',
    '  A: -100', '    Outcome', '      Win (p=0.4-0.6): 400', '      Lose (p=rest): 0',
    '  B: -50', '    Outcome', '      Win (p=0.3-0.5): 200 to 300', '      Lose (p=rest): -10',
    '  C: 20'].join('\n'));
  const baseRun = evalDet(m), owner = new Map();
  m.root.children.forEach((option, i) => (function mark(node){ owner.set(node, i); node.children.forEach(mark); })(option));
  const known = {values: baseRun.values, owner};
  const nodes = [];
  (function all(n){ nodes.push(n); n.children.forEach(all); })(m.root);
  for(const n of nodes) for(const v of [0, 0.25, 0.5, 0.9, 1, 150, 600]){
    const probe = n.p && n.p !== 'rest' ? [new Map([[n, Math.min(1, v)]]), new Map()] : [new Map(), new Map([[n, v]])];
    assert.deepEqual(evalDet(m, ...probe, known), evalDet(m, ...probe), n.label + ' at ' + v);
  }
});
