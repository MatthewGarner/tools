import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phi, probit, derived, fromClaim, population, classify, inN, verdicts, ratesLine, expected, markdown, LIMITS} from '../engine.js';
const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, a + ' !~ ' + b);

test('phi against known values', () => {
  close(phi(0), 0.5); close(phi(1.6448536), 0.95); close(phi(-1.6448536), 0.05, 1e-4);
});
test('probit inverts phi', () => {
  for(const p of [0.05, 0.3, 0.5, 0.9, 0.99]) close(phi(probit(p)), p, 1e-5);
});
test('derived metrics', () => {
  const d = derived({baseRate: 0.1, dprime: 2, t: 1});
  close(d.sensitivity, phi(1)); close(d.fpr, phi(-1)); close(d.auc, phi(Math.SQRT2));
});
test('claim inversion round-trips', () => {
  const {dprime, t} = fromClaim(0.95, 0.95);
  const d = derived({baseRate: 0.1, dprime, t});
  close(d.sensitivity, 0.95, 1e-3); close(d.specificity, 0.95, 1e-3);
});
test('population deterministic; classify counts sum to n', () => {
  const pop = population();
  assert.deepEqual(pop[0], population()[0]);
  const {counts} = classify(pop, {baseRate: 0.05, dprime: 2, t: 1.5});
  assert.equal(counts.tp + counts.fp + counts.tn + counts.fn, 1000);
});
test('threshold drag flips alarms monotonically without resampling class', () => {
  const pop = population();
  const lo = classify(pop, {baseRate: 0.1, dprime: 2, t: 0.5});
  const hi = classify(pop, {baseRate: 0.1, dprime: 2, t: 2.0});
  assert.equal(lo.counts.tp + lo.counts.fn, hi.counts.tp + hi.counts.fn);  // real count unchanged
  assert.ok(hi.counts.tp + hi.counts.fp < lo.counts.tp + lo.counts.fp);    // fewer alarms
});
test('inN: rates of different sizes never read the same, near none or near all', () => {
  for(const [frac, text] of [[1 / 300, '1 in 300'], [.01, '1 in 100'], [.02, '1 in 50'], [.021, '1 in 50'], [.04, '1 in 25'], [.001, '1 in 1,000'],
    [.975, '39 in 40'], [.98, '49 in 50'], [.995, '199 in 200'], [.999, '999 in 1,000']]) assert.equal(inN(frac).text, text, String(frac));
  /* every share the 1,000 cases can produce: what is said is within a tenth of the rate, and of what is left over */
  for(let n = 1; n <= 1000; n++) for(let k = 1; k < n; k += n > 60 ? 7 : 1){
    const frac = k / n, said = inN(frac), v = said.k / said.d;
    assert.ok(said.k > 0 && said.k < said.d, k + '/' + n);
    assert.ok(Math.abs(v - frac) <= .1 * Math.min(frac, 1 - frac) + 1e-12, k + '/' + n + ' said as ' + said.text);
  }
});
test('inN: honest small fractions', () => {
  assert.equal(inN(0.9).text, '9 in 10');
  assert.equal(inN(0.5).text, '1 in 2');
  assert.equal(inN(0.87).text, '7 in 8');
  assert.equal(inN(0).text, 'none');
  assert.equal(inN(1).text, 'every one');
});
test('the headline is the exact rate, not one sample: worked cases', () => {
  /* 1% real, 99% and 99%: .0099 true alarms against .0099 false ones, so exactly half are false */
  const claim = {baseRate: .01, ...fromClaim(.99, .99)}, v = verdicts(claim);
  assert.equal(v.alarm, '1 in 2 alarms at this threshold are false.');
  assert.equal(v.miss, '1 in 100 real issues are missed.');
  assert.deepEqual(expected(claim), {tp: 10, fp: 10, tn: 980, fn: 0});
  /* 10% real, 90% and 90%: 90 true alarms and 90 false ones in 1,000 */
  const tenth = {baseRate: .1, ...fromClaim(.9, .9)};
  assert.equal(verdicts(tenth).alarmFig, '1 in 2');
  assert.deepEqual(expected(tenth), {tp: 90, fp: 90, tn: 810, fn: 10});
  assert.equal(ratesLine(verdicts(tenth).rates), 'Precision 50%, sensitivity 90%, specificity 90%.');
});
test('the counts, the dots and the headline agree at every setting, and always hold 1,000 cases', () => {
  const pop = population();
  for(const baseRate of [.001, .008, .05, .3, .5]) for(const dprime of [0, 1, 2.5, 4]) for(const t of [-3, 0, 1.2, 3, 6]){
    const p = {baseRate, dprime, t}, at = JSON.stringify(p), {dots, counts} = classify(pop, p), d = derived(p);
    assert.equal(counts.tp + counts.fp + counts.tn + counts.fn, 1000, at);
    assert.ok(Object.values(counts).every(n => n >= 0), at);
    assert.equal(dots.filter(x => x.real && x.alarm).length, counts.tp, at);
    assert.equal(dots.filter(x => !x.real && x.alarm).length, counts.fp, at);
    assert.equal(dots.filter(x => x.real).length, counts.tp + counts.fn, at);
    assert.ok(Math.abs(counts.tp - 1000 * baseRate * d.sensitivity) <= .5 + 1e-9, at);
    assert.ok(Math.abs(counts.fp - 1000 * (1 - baseRate) * d.fpr) <= .5 + 1e-9, at);
  }
});
test('a slider only moves dots one way: none jumps back', () => {
  const pop = population();
  let before = null;
  for(let t = -3; t <= 6; t += .25){
    const now = classify(pop, {baseRate: .1, dprime: 2, t}).dots;
    if(before) now.forEach((d, i) => assert.ok(d.real === before[i].real && !(d.alarm && !before[i].alarm), 't ' + t + ' dot ' + i));
    before = now;
  }
  before = null;
  for(const baseRate of [.001, .01, .05, .2, .5]){
    const now = classify(pop, {baseRate, dprime: 2, t: 1}).dots;
    if(before) now.forEach((d, i) => assert.ok(d.real || !before[i].real, 'base rate ' + baseRate + ' dot ' + i));
    before = now;
  }
});
test('verdict copy at the ends: no false precision and no claim that something never happens', () => {
  const silent = verdicts({baseRate: .02, dprime: 1, t: 6});
  assert.equal(silent.alarm, 'Fewer than 1 in 1,000 cases set off the alarm at this threshold.');
  assert.equal(silent.miss, 'More than 999 in 1,000 real issues are missed.');
  assert.match(ratesLine(silent.rates), /sensitivity <1%, specificity >99%/);
  assert.equal(verdicts({baseRate: .5, dprime: 4, t: 3.5}).alarm, 'Fewer than 1 in 1,000 alarms at this threshold are false.');
  assert.equal(verdicts({baseRate: .3, dprime: 4, t: -3}).miss, 'Fewer than 1 in 1,000 real issues are missed.');
});
test('alarmFig names the one load-bearing run, verbatim inside the line', () => {
  for(const p of [{baseRate: .1, dprime: 2, t: 1}, {baseRate: .02, dprime: 1, t: 6}, {baseRate: .5, dprime: 4, t: 3.5}]){
    const v = verdicts(p);
    assert.ok(v.alarm.startsWith(v.alarmFig), v.alarm);
  }
});
test('sensitivity and specificity belong to the detector: the base rate moves only precision', () => {
  const [a, b] = [.001, .2].map(baseRate => verdicts({baseRate, dprime: 2, t: 1}).rates);
  assert.equal(a.sensitivity, b.sensitivity); assert.equal(a.specificity, b.specificity);
  assert.ok(a.precision < b.precision);
});
test('the Markdown keeps a base rate below 1%', () => {
  const p = {baseRate: .008, dprime: 2, t: 1};
  assert.match(markdown(p, expected(p), verdicts(p)), /base rate 0\.8%/);
});

test('every claim the page accepts fits the sliders, so a pinned claim is the claim that is drawn', async () => {
  const html = (await import('node:fs')).readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const input = id => Object.fromEntries([...html.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'))[0].matchAll(/(min|max|step)="([^"]+)"/g)].map(m => [m[1], +m[2]]));
  const d = input('dprime'), t = input('threshold'), most = input('claimSens').max / 100;
  assert.equal(d.max, LIMITS.dprime); assert.equal(t.min, LIMITS.tMin); assert.equal(t.max, LIMITS.tMax);
  const onStep = (v, {min, step}) => min + Math.round((v - min) / step) * step;
  for(const sens of [.5, .9, .99, most]) for(const spec of [.5, .91, .99, most]){
    const c = fromClaim(sens, spec);
    assert.ok(c.dprime <= d.max && c.t >= t.min && c.t <= t.max, sens + '/' + spec);
    const got = derived({dprime: onStep(c.dprime, d), t: onStep(c.t, t)});     // what the sliders settle on
    assert.ok(Math.abs(got.sensitivity - sens) < .025 && Math.abs(got.specificity - spec) < .025, sens + '/' + spec);
    assert.ok(Math.abs(1 - got.sensitivity - (1 - sens)) <= .2 * (1 - sens) && Math.abs(1 - got.specificity - (1 - spec)) <= .2 * (1 - spec), sens + '/' + spec + ' misses by more than a fifth');
  }
});
