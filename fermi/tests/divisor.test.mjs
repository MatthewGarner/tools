/* A divisor whose range crosses zero: the quotient has no limit there, so a confident "Probably around" is wrong.
   divisorCrossings is a separate seeded pass; it draws nothing from simulateModel's stream. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../engine.js';
import * as words from '../words.js';
import {tokenize, parse, simulateModel} from '../engine.js';
import {quantile} from '../../assets/series.js';

const mk = (src, ranges) => {
  const ast = parse(tokenize(src));
  const varNames = engine.collectVars(ast, []);
  return {ast, varNames, ranges, dists: Object.fromEntries(varNames.map(n => [n, 'auto']))};
};
const REPRO = () => mk('revenue / (price_a - price_b)', {revenue: [80e3, 120e3], price_a: [40, 60], price_b: [45, 65]});
const crossings = (m, o = {seed: 0x5EED}) => engine.divisorCrossings(m, o);

test('the repro: the divisor is named, both shares are large, and they sum to the runs that were not exactly zero', () => {
  const c = crossings(REPRO());
  assert.equal(c.length, 1);
  assert.equal(c[0].text, 'price_a − price_b');
  assert.ok(c[0].negative > 0.55 && c[0].negative < 0.85, String(c[0].negative));
  assert.ok(c[0].positive > 0.15 && c[0].positive < 0.45, String(c[0].positive));
  assert.ok(Math.abs(c[0].negative + c[0].positive - 1) < 1e-9);
});

test('deterministic for a seed, and it does not move simulateModel\'s numbers', () => {
  const m = REPRO();
  const before = simulateModel(m, {seed: 0x5EED, n: 4000});
  const a = crossings(m), b = crossings(m);
  assert.deepEqual(a, b);
  const after = simulateModel(m, {seed: 0x5EED, n: 4000});
  assert.equal(quantile(before.sorted, .5), quantile(after.sorted, .5));
});

test('a divisor that keeps one sign returns nothing', () => {
  assert.deepEqual(crossings(mk('a / b', {a: [1, 2], b: [3, 9]})), []);
  assert.deepEqual(crossings(mk('a / (b - c)', {a: [1, 2], b: [100, 120], c: [1, 5]})), []);
});

test('a constant divisor, or no division at all, returns nothing', () => {
  assert.deepEqual(crossings(mk('a / 4', {a: [1, 2]})), []);
  assert.deepEqual(crossings(mk('a / (3 - 5)', {a: [1, 2]})), []);
  assert.deepEqual(crossings(mk('a * b', {a: [1, 2], b: [-3, 4]})), []);
});

test('nested divisions are each reported', () => {
  const m = mk('a / (b - c) + d / (e - f)', {a: [1, 2], b: [5, 15], c: [8, 12], d: [1, 2], e: [4, 6], f: [5, 7]});
  const c = crossings(m);
  assert.deepEqual(c.map(x => x.text).sort(), ['b − c', 'e − f']);
  const inner = crossings(mk('a / (b / (c - d))', {a: [1, 2], b: [1, 2], c: [4, 6], d: [5, 7]}));
  assert.ok(inner.some(x => x.text === 'c − d'));
  assert.ok(inner.some(x => x.text === 'b ÷ (c − d)'));
});

test('a divisor that passes zero in a few runs reports a small share', () => {
  const c = crossings(mk('a / (b - c)', {a: [1, 2], b: [100, 130], c: [60, 120]}));
  assert.equal(c.length, 1);
  assert.ok(Math.min(c[0].negative, c[0].positive) < 0.1);
});

test('the divisor prints with its own grouping', () => {
  const c = crossings(mk('a / (-(b - c) * 2)', {a: [1, 2], b: [5, 15], c: [8, 12]}));
  assert.equal(c[0].text, '−(b − c) × 2');
});

const C = (neg, pos, text = 'price_a − price_b') => ({text, negative: neg, positive: pos});

test('wording: a crossing of 10% or more replaces the verdict with a caution that names the divisor and both shares', () => {
  const r = words.divisorCaution([C(0.62, 0.38)]);
  assert.equal(r.sentence, '“No single answer: price_a − price_b is below zero in 62% of runs and above it in 38%, so the result flips sign and has no limit where the divisor passes through zero.”');
  assert.deepEqual(r.notes, []);
});

test('wording: the smaller side decides, whichever way round the signs fall', () => {
  assert.match(words.divisorCaution([C(0.15, 0.85)]).sentence, /below zero in 15% of runs and above it in 85%/);
});

test('wording: between 0.5% and 10% the verdict stays and a note names the divisor and the share', () => {
  const r = words.divisorCaution([C(0.032, 0.968)]);
  assert.equal(r.sentence, null);
  assert.equal(r.notes.length, 1);
  assert.match(r.notes[0], /price_a − price_b/);
  assert.match(r.notes[0], /3\.2%/);
});

test('wording: under 0.5% says nothing; several crossings name the worst and note the rest', () => {
  assert.deepEqual(words.divisorCaution([C(0.003, 0.997)]), {sentence: null, notes: []});
  assert.deepEqual(words.divisorCaution([]), {sentence: null, notes: []});
  const r = words.divisorCaution([C(0.03, 0.97, 'x − y'), C(0.4, 0.6, 'b − c'), C(0.2, 0.8, 'e − f')]);
  assert.match(r.sentence, /b − c is below zero in 40%/);
  assert.equal(r.notes.length, 2);
});

/* Compare mode asks divisorCrossings about the second variant too. Its own seed, its own stream:
   every figure already shown stays what it was. The literals below were captured from the code
   before the second call existed. */
import {SEEDS, N} from '../seeds.js';
const VARIANT_A = () => mk('visits * rate / spend', {visits: [1000, 2000], rate: [0.02, 0.05], spend: [2, 5]});
const VARIANT_B = () => mk('visits * rate / gap', {visits: [1000, 2000], rate: [0.02, 0.05], gap: [-1, 3]});
const figures = m => { const s = engine.summariseEstimate(m, {seed: SEEDS[m === a ? 'A' : 'B'], n: N}); return [s.p10, s.p50, s.p90]; };
const a = VARIANT_A(), b = VARIANT_B();

test('calling divisorCrossings for the second variant leaves every existing figure identical', () => {
  const LITERAL_A = [7.977840984732958, 14.142135623730955, 25.069439260914862];
  const LITERAL_B = [-87.03457502258125, 27.0333139466508, 125.81236792345743];
  assert.deepEqual(figures(a), LITERAL_A);
  assert.deepEqual(figures(b), LITERAL_B);
  assert.deepEqual(engine.divisorCrossings(a, {seed: SEEDS.A}), []);
  const second = engine.divisorCrossings(b, {seed: SEEDS.B});
  assert.deepEqual(second, [{text: 'gap', negative: 0.2065, positive: 0.7935}]);
  assert.deepEqual(figures(a), LITERAL_A, 'A unchanged after the crossings pass');
  assert.deepEqual(figures(b), LITERAL_B, 'B unchanged after the crossings pass');
});

test('each variant\'s caution is named, A first; a clean variant adds nothing', () => {
  const cb = words.divisorCaution(engine.divisorCrossings(b, {seed: SEEDS.B}));
  const ca = words.divisorCaution(engine.divisorCrossings(a, {seed: SEEDS.A}));
  const lines = words.namedCautionLines('B', cb);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Variant B: No single answer: gap is below zero in 21% of runs and above it in 79%/);
  assert.ok(!/[“”]/.test(lines[0]));
  assert.deepEqual(words.namedCautionLines('A', ca), []);
  assert.deepEqual(words.namedCautionLines('A', null), []);
});
