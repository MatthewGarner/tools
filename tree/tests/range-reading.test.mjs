/* One belief, one answer: a chance written on either branch, and a cost written with either sign, must read the same.
   The expected averages are worked out here by numerical integration from the stated law, not from the engine. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate, evalDet, probabilityMean, rangeMean} from '../engine.js';
import {Z90} from '../../assets/series.js';
import {shiftRange} from '../format.js';
import {slices, worthFinding} from '../worth.js';
import {outcome} from '../../volvelle/metric-decision.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
const mean = (at, n = 40001) => { let sum = 0, weight = 0; for(let i = 0; i < n; i++){ const z = -9 + 18 * i / (n - 1), w = Math.exp(-z * z / 2); sum += w * at(z); weight += w; } return sum / weight; };
const chance = ({lo, hi}) => mean(z => Math.min(1, Math.max(0, (lo + hi) / 2 + z * (hi - lo) / (2 * Z90))));
const options = text => { const m = parse(text); assert.deepEqual(m.warnings, []); const e = evaluate(m); return {means: m.root.children.map(c => e.stats.get(c).mean), pick: e.policy.get(m.root).label, m, e}; };

test('a chance range is read evenly around its middle, limited to 0 to 100%', () => {
  for(const r of [{lo: .2, hi: .6}, {lo: .05, hi: .6}, {lo: .01, hi: .2}, {lo: .5, hi: .9}, {lo: 0, hi: .3}, {lo: .8, hi: 1}]){
    near(probabilityMean(r), chance(r), 1e-6, JSON.stringify(r));
    near(probabilityMean(r) + probabilityMean({lo: 1 - r.hi, hi: 1 - r.lo}), 1, 1e-6, 'and its mirror');
  }
});

test('20 to 60% strong and 40 to 80% weak are one belief: same averages, same recommendation, here and in Volvelle', () => {
  const tree = (strong, weak) => 'Launch?\n  Launch\n    strong (p=' + strong + '): 100\n    weak (p=' + weak + '): 0\n  Hold: 38';
  const a = options(tree('20-60%', 'rest')), b = options(tree('rest', '40-80%'));
  assert.equal(a.pick, 'Launch'); assert.equal(b.pick, a.pick);
  near(a.means[0], 40, .3); near(b.means[0], a.means[0], .3);
  near(evalDet(a.m).values[0], evalDet(b.m).values[0], 1e-5, 'the slider');
  assert.deepEqual(outcome(tree('20-60%', 'rest')).winners, outcome(tree('rest', '40-80%')).winners);
});

test('a cost range averages the same whether it is written as a cost or as a loss', () => {
  near(rangeMean({lo: -1000, hi: -10}), -rangeMean({lo: 10, hi: 1000}), 1e-9);
  const sigma = Math.log(100) / (2 * Z90);
  near(rangeMean({lo: -1000, hi: -10}), mean(z => -100 * Math.exp(-sigma * z)), 1e-3);
  const cost = options('min: £\nChoose\n  A: 10 to 1000\n  B: 350'), loss = options('max: £\nChoose\n  A: -1000 to -10\n  B: -350');
  assert.equal(cost.pick, 'A'); assert.equal(loss.pick, 'A');
  const c = cost.e.stats.get(cost.m.root.children[0]), l = loss.e.stats.get(loss.m.root.children[0]);
  near(l.p10, -c.p90, 1e-9); near(l.p50, -c.p50, 1e-9); near(l.p90, -c.p10, 1e-9);
});

test('a loss is never drawn as a gain, and its runs average what the recommendation uses', () => {
  const m = parse('Choose\n  A\n    x (p=50%): -1000 to -10\n    y (p=rest): -1000 to -10\n  B: -350'), e = evaluate(m), s = e.stats.get(m.root.children[0]);
  assert.ok(s.p90 < 0); near(s.mean, -rangeMean({lo: 10, hi: 1000}), 1e-6);
  const one = parse('Choose\n  A\n    x (p=30-70%): -200 to -50\n    y (p=rest): -200 to -50\n  B: -350');
  near(evaluate(one).stats.get(one.root.children[0]).mean, -rangeMean({lo: 50, hi: 200}), .2);
});

test('the slices behind Worth finding out average what the range does', () => {
  for(const [r, isProb] of [[{lo: -1000, hi: -10}, false], [{lo: 10, hi: 1000}, false], [{lo: -50, hi: 80}, false], [{lo: .2, hi: .6}, true]]){
    const cut = slices(r, isProb), total = cut.reduce((s, c) => s + c.weight, 0);
    near(cut.reduce((s, c) => s + c.weight * c.x, 0) / total, isProb ? probabilityMean(r) : rangeMean(r), 1e-3 * Math.max(1, Math.abs(r.lo)), JSON.stringify(r));
  }
  const cost = worthFinding(parse('min: £\nChoose\n  A: 10 to 1000\n  B: 350')), loss = worthFinding(parse('max: £\nChoose\n  A: -1000 to -10\n  B: -350'));
  assert.equal(cost.list.length, 1); near(cost.list[0].worth, loss.list[0].worth, 1e-6); near(cost.list[0].changes, loss.list[0].changes, 1e-9);
});

test('moving a range by its average lands exactly there on both sides of zero', () => {
  for(const r of [{lo: -1000, hi: -10}, {lo: 10, hi: 1000}, {lo: -50, hi: 80}, {lo: -100, hi: 0}])
    for(const to of [-900, -400, -30, 0, 30, 400, 900]) near(rangeMean(shiftRange(r, to)), to, 1e-6 * 1000, JSON.stringify(r) + ' to ' + to);
  assert.deepEqual(Object.values(shiftRange({lo: -200, hi: -100}, 2 * rangeMean({lo: -200, hi: -100}))).map(Math.round), [-400, -200]);
  for(const r of [{lo: .2, hi: .6}, {lo: .01, hi: .2}, {lo: 0, hi: .4}, {lo: .7, hi: 1}])
    for(const to of [.02, .1, .37, .5, .8, .97]){ const s = shiftRange(r, to, true); near(probabilityMean(s), to, 1e-6, JSON.stringify(r) + ' to ' + to); assert.ok(s.lo >= 0 && s.hi <= 1); }
});

test('a very wide loss gets the same warning as a very wide cost', () => {
  assert.match(parse('Choose\n  A: 1 to 5000\n  B: 3').warnings.map(w => w.msg || w).join(), /above the top/);
  assert.match(parse('Choose\n  A: -5000 to -1\n  B: -3').warnings.map(w => w.msg || w).join(), /below the bottom/);
});
