/* A range below zero is the mirror image of the same range above it, in the estimate, the solver and the debt case. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tokenize, parse, collectVars, summariseEstimate, simulateModel, distQuantile, distMedian, effDist, exactLogNormal} from '../engine.js';
import {solveStretch} from '../solve.js';
import {estimateMethod, distOverrideNotes} from '../words.js';

const model = (f, ranges, dists = {}) => { const ast = parse(tokenize(f)); return {ast, varNames: collectVars(ast, []), ranges, dists}; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);

test('income plus a negative cost gives the answer that income minus the cost gives', () => {
  const plus = summariseEstimate(model('income + cost', {income: [900, 1100], cost: [-1000, -10]}), {seed: 5, n: 40000});
  const minus = summariseEstimate(model('income - cost', {income: [900, 1100], cost: [10, 1000]}), {seed: 5, n: 40000});
  for(const k of ['p10', 'p50', 'p90']) assert.ok(Math.abs(plus[k] - minus[k]) < 25, `${k}: ${plus[k]} against ${minus[k]}`);
});
test('a cost range below zero never comes out above zero, and centres on its geometric middle', () => {
  const {sorted} = simulateModel(model('cost + 0', {cost: [-1000, -10]}), {seed: 5, n: 40000});
  assert.ok(sorted.at(-1) < 0);
  near(sorted[20000], -100, .05, 'median');
  near(sorted.filter(v => v < -1000).length / 40000, .05, .1, 'share below the low end');
  near(sorted.filter(v => v > -10).length / 40000, .05, .1, 'share above the high end');
});
test('quantiles and medians are mirrored too', () => {
  for(const q of [.05, .1, .5, .9]) near(distQuantile(-1000, -10, 'auto', q), -distQuantile(10, 1000, 'auto', 1 - q), 1e-9, 'q ' + q);
  near(distMedian(-1000, -10, 'auto'), -100, 1e-12, 'median');
});
test('a range that reaches zero, or one set to normal, is still normal', () => {
  assert.equal(effDist('auto', -10, 0), 'norm'); assert.equal(effDist('logn', -10, 5), 'norm');
  assert.equal(effDist('norm', -10, -5), 'norm'); assert.equal(effDist('auto', -10, -5), 'logn');
  assert.equal(distMedian(-10, 4, 'auto'), -3);
});
test('a mirrored input is sampled, never given the closed form', () => {
  assert.equal(exactLogNormal(model('a * b', {a: [1, 10], b: [-10, -1]})), null);
});
test('the solver moves a cost below zero by a factor, and its range stays below zero', () => {
  const r = solveStretch(model('income + cost', {income: [900, 1100], cost: [-400, -100]}), {seed: 5, np: 4000, target: 700, varName: 'cost'});
  assert.equal(r.feasible, true); assert.equal(r.kind, 'mult');
  assert.ok(r.range[0] < r.range[1] && r.range[1] < 0);
  assert.ok(r.factor > 1.3 && r.factor < 1.7, 'about 1.5 times the cost: ' + r.factor);
});
test('the method line names the shape used', () => {
  assert.match(estimateMethod(['a', 'b'], {a: [1, 2], b: [-20, -10]}, {}, 20000), /^Log-normal fit/);
  assert.deepEqual(distOverrideNotes(['b'], {b: [-20, -10]}, {b: 'logn'}), []);
});
