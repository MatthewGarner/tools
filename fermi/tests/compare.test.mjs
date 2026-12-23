/* A/B compare: an input that is the same in both variants is one unknown, not two. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tokenize, parse, collectVars, compareEstimates} from '../engine.js';
import {comparePct, compareSentence} from '../words.js';
import {SEEDS, N} from '../seeds.js';

const model = (src, ranges, dists = {}) => { const ast = parse(tokenize(src)); return {ast, varNames: collectVars(ast, []), ranges, dists}; };
const cmp = (A, B) => compareEstimates(A, B, {seeds: SEEDS, n: N});
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, 'got ' + a + ', want ' + b);
const A = model('users*price', {users: [1000, 10000], price: [10, 20]});
const priced = k => model('users*price', {users: [1000, 10000], price: [10 * k, 20 * k]});

/* Worked by hand: users cancel, so ln(B ÷ A) is normal with mean ln k and spread √2 × ln 2 ÷ 3.2897 = 0.29798.
   Φ(ln 1.1 ÷ 0.29798) = Φ(0.3199) = 62.5%; Φ(ln 1.3 ÷ 0.29798) = Φ(0.8805) = 81.1%; Φ(ln 2 ÷ 0.29798) = Φ(2.3262) = 99.0%. */
test('only the changed input is drawn again', () => {
  near(cmp(A, priced(1.1)).above, 0.6255, 5e-4);
  near(cmp(A, priced(1.3)).above, 0.8107, 5e-4);
  near(cmp(A, priced(2)).above, 0.9900, 5e-4);
});

test('swapping A and B gives the complement', () => {
  for(const k of [1.1, 2]) near(cmp(A, priced(k)).above + cmp(priced(k), A).above, 1, 1e-12);
});

test('nothing shared: the two variants are separate', () => {
  const B = model('users*price', {users: [2000, 20000], price: [11, 22]});
  const v = 2 * ((Math.log(10) / 3.2897072) ** 2 + (Math.log(2) / 3.2897072) ** 2);
  assert.equal(cmp(A, B).exact, true);
  // Φ(ln 2.2 ÷ √v) with ln 2.2 = 0.78846, √v = 1.03372 → Φ(0.7627) = 0.7772
  near(Math.sqrt(v), 1.03372, 1e-4);
  near(cmp(A, B).above, 0.7771, 5e-4);
});

test('a sum has no closed form: counted runs share the unchanged input too', () => {
  // B adds 5 to 15 (normal, average 10) to the same sales, so B wins in nearly every run
  const a = model('sales+0', {sales: [100, 900]}), b = model('sales+extra', {sales: [100, 900], extra: [5, 15]});
  const r = cmp(a, b);
  assert.equal(r.exact, false);
  assert.ok(r.above > 0.99, String(r.above));
  // the counted answer agrees with the closed form where both exist: adding 0 only hides the product from the proof
  const counted = cmp(model('users*price+0', A.ranges), model('users*price+0', priced(1.3).ranges));
  assert.equal(counted.exact, false);
  near(counted.above, 0.8107, 0.012);
});

test('the same input needs the same name, range and shape', () => {
  const flat = {users: 'uni'}, uniform = model('users*price', A.ranges, flat);
  assert.equal(cmp(uniform, model('users*price', A.ranges, flat)).equal, 1, 'a copy');
  assert.equal(cmp(A, uniform).equal, 0, 'a different shape is a different input');
  assert.equal(cmp(A, model('people*price', {people: [1000, 10000], price: [10, 20]})).equal, 0, 'so is a different name');
  const same = model('price*users', {users: [10000, 1000], price: [11, 22]}, {users: 'logn'});
  near(cmp(A, same).above, 0.6255, 5e-4);   // order, a reversed range and "auto" spelled out change nothing
});

test('a certain answer and a copy are said in words, not as 50%', () => {
  const copy = cmp(A, priced(1));
  assert.deepEqual([copy.above, copy.equal], [0, 1]);
  assert.equal(comparePct(copy), null);
  assert.match(compareSentence(copy), /^A and B give the same answer\./);
  const always = cmp(model('users*10', {users: [1000, 10000]}), model('users*11', {users: [1000, 10000]}));
  assert.equal(always.above, 1);
  assert.equal(compareSentence(always), 'B exceeds A in every run.');
  const never = cmp(model('users*11', {users: [1000, 10000]}), model('users*10', {users: [1000, 10000]}));
  assert.equal(compareSentence(never), 'B never exceeds A.');
  assert.equal(compareSentence(cmp(A, priced(1.1))), 'B exceeds A in 63% of runs.');
});
