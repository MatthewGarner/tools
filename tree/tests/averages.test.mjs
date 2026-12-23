/* The flip points, the slider and the scenario targets stand on the same average as the recommendation. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate, evalDet, refAverage, sliderExtent, findByLine} from '../engine.js';
import {applyExplore, exploreProbOps} from '../edit-targets.js';
import {assumptions, averages, trialTree, solve} from '../scenario.js';

const near = (a, b, tol, note = '') => assert.ok(Math.abs(a - b) <= tol, note + ' got ' + a + ', want ' + b);
const LAUNCH = p => 'Pick\n  Launch\n    Works (p=' + p + '): 10 to 1000\n    Fails (p=rest): 0\n  Licence: 200';

/* Worked by hand. 10 to 1000 is log-normal: median √(10 × 1000) = 100, σ = ln(100) ÷ (2 × 1.6448536) = 1.39986,
   mean = 100 × exp(σ² ÷ 2) = 266.40. Launch beats 200 when p × 266.40 > 200, so p > 0.7508. */
test('a probability flip uses the average of a skewed payoff, not the middle of its range', () => {
  const m = parse(LAUNCH(0.8)), r = evaluate(m), f = r.flips.find(x => x.kind === 'prob');
  near(f.threshold, 0.7508, 1e-4);
  near(evalDet(m).values[0], 0.8 * 266.40, 0.01);
});

test('the recommendation really changes at the printed flip point', () => {
  for(const src of [LAUNCH, p => 'Pick\n  Go: -20\n    Outcome\n      Win (p=' + p + '): 40 to 600\n      Lose (p=rest): -30 to 10\n  Hold: 45',
    p => 'min: £\nPick\n  Repair\n    Fails again (p=' + p + '): 20 to 400\n    Holds (p=rest): 10\n  Replace: 70']){
    const t = evaluate(parse(src(0.5))).flips.find(x => x.kind === 'prob').threshold;
    const pick = p => { const m = parse(src(p.toFixed(6))); return evaluate(m).policy.get(m.root).label; };
    assert.notEqual(pick(t - 0.002), pick(t + 0.002), src(0.5));
  }
});

/* E[min(1, max(0, X))] by adding up 400,000 equal slices of the distribution, written apart from the engine. */
test('a ranged probability uses the average the runs use: skewed, then limited to 0–100%', () => {
  for(const [lo, hi] of [[0.2, 0.8], [0.05, 0.9], [0, 0.2], [0, 1], [0.7, 1]]){
    const z = 1.6448536, n = 400000, logn = lo > 0;
    const mu = logn ? (Math.log(lo) + Math.log(hi)) / 2 : (lo + hi) / 2, s = logn ? Math.log(hi / lo) / (2 * z) : (hi - lo) / (2 * z);
    let sum = 0, weight = 0;
    for(let i = 0; i < n; i++){
      const u = -9 + 18 * (i + 0.5) / n, w = Math.exp(-u * u / 2), x = logn ? Math.exp(mu + s * u) : mu + s * u;
      sum += w * Math.min(1, Math.max(0, x)); weight += w;
    }
    const m = parse('Pick\n  A\n    X (p=' + lo + '-' + hi + '): 100\n    Y (p=rest): 0\n  B: 1');
    near(refAverage(m, {kind: 'prob', line: 2}), sum / weight, 2e-6, lo + '-' + hi);
    near(evalDet(m).values[0], 100 * sum / weight, 2e-4);
    const x = m.root.children[0].children[0];
    near(evaluate(m).effectiveProbability.get(x), sum / weight, 0.004, 'the runs, ' + lo + '-' + hi);
  }
});

test('letting go of the slider writes a range whose average is the number shown', () => {
  for(const range of ['10 to 1000', '2M to 5M', '-10 to 30', '0 to 300', '-500 to -100', '40']){
    const line = '  A: ' + range, m = parse('Pick\n' + line + '\n  B: 50'), node = m.root.children[0];
    const big = Math.max(Math.abs(node.value.lo), Math.abs(node.value.hi));
    for(const k of [-1.5, -0.2, 0, 0.01, 0.2, 0.49, 0.51, 0.8, 1, 3]){
      const x = k * big, again = parse('Pick\n' + applyExplore(line, node, x, false) + '\n  B: 50');
      near(refAverage(again, {kind: 'value', line: 1}), x, 2e-5 * big, range + ' to ' + x);
      const v = again.root.children[0].value;
      assert.ok(v.lo <= v.hi && (node.value.lo === node.value.hi) === (v.lo === v.hi) , range + ' to ' + x + ': ' + JSON.stringify(v));
      if(node.value.lo > 0 && x > 0) assert.ok(v.lo > 0, 'a payoff that could not go below zero still cannot');
    }
  }
  for(const p of ['0.3-0.45', '0.05-0.9', '0-0.2', '0.5-1', '0-1', '0.4']){
    const src = 'Pick\n  A\n    X (p=' + p + '): 100\n    Y (p=rest): 0\n  B: 1';
    for(const x of [0, 0.01, 0.1, 0.5, 0.62, 0.95, 1]){
      const m = parse(src), lines = src.split('\n');
      for(const op of exploreProbOps(m, findByLine(m, 2), x, i => lines[i])) lines[op.line] = op.text;
      const again = parse(lines.join('\n')), q = again.root.children[0].children[0].p;
      near(refAverage(again, {kind: 'prob', line: 2}), x, 1e-5, p + ' to ' + x);
      assert.ok(q.lo >= 0 && q.lo <= q.hi && q.hi <= 1, JSON.stringify(q));
    }
  }
});

test('letting go where the slider started leaves the range as it was', () => {
  for(const range of ['10 to 1000', '-10 to 30', '0 to 300']){
    const line = '  A: ' + range, m = parse('Pick\n' + line + '\n  B: 50'), node = m.root.children[0];
    const again = parse('Pick\n' + applyExplore(line, node, refAverage(m, {kind: 'value', line: 1}), false) + '\n  B: 50').root.children[0].value;
    near(again.lo, node.value.lo, 1e-3); near(again.hi, node.value.hi, 1e-3);
  }
});

test('scenario targets reach their goal in the full calculation', () => {
  const m = parse(LAUNCH(0.8)), field = assumptions(m).find(f => f.prob);
  near(averages(m)[0], 0.8 * 266.40, 0.01);
  const {x} = solve(m, new Map(), field, 200), trial = trialTree(m, new Map([[field, x]]));
  near(x, 0.7508, 1e-4);
  near(evaluate(trial).stats.get(trial.root.children[0]).mean, 200, 1e-6);
});

test('the slider starts at the average and marks the same flip as the list', () => {
  const m = parse(LAUNCH(0.8)), ext = sliderExtent({kind: 'prob', line: 2}, m);
  near(ext.flips.below, evaluate(m).flips.find(f => f.kind === 'prob').threshold, 1e-9);
  near(refAverage(m, {kind: 'value', line: 2}), 266.40, 0.01);
});
