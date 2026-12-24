/* What an input is worth finding out, against answers worked another way: closed forms, hand totals and brute-force simulation. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '../parse.js';
import {rangeMean, probabilityMean} from '../engine.js';
import {worthFinding, slices} from '../worth.js';

const near = (a, b, share, label = '') => assert.ok(Math.abs(a - b) <= share * Math.abs(b), `${label} ${a} against ${b}`);
const of = (src, label, kind = 'value') => worthFinding(parse(src)).list.find(e => e.label === label && e.kind === kind);
const EXAMPLES = [...readFileSync(new URL('../app.js', import.meta.url), 'utf8').matchAll(/\{name: '([^']+)', src:\n`([\s\S]*?)`\}/g)].map(m => m[2]);
/* the tests' own random numbers and range law, written out again */
function draws(seed){
  let s = seed; const u = () => (s = s * 48271 % 2147483647) / 2147483647;
  const z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const amount = (lo, hi) => hi < 0 ? -amount(-hi, -lo) : lo > 0 ? Math.exp((Math.log(lo) + Math.log(hi)) / 2 + Math.log(hi / lo) / (2 * 1.6448536) * z()) : (lo + hi) / 2 + (hi - lo) / (2 * 1.6448536) * z();
  amount.chance = (lo, hi) => Math.min(1, Math.max(0, (lo + hi) / 2 + (hi - lo) / (2 * 1.6448536) * z()));
  return amount;
}
const N = 400000;

test('slices average what the range averages, and their weights sum to one', () => {
  for(const [lo, hi] of [[10, 1000], [900, 1100], [-50, 200], [0, 80], [-300, -100]]){
    const cut = slices({lo, hi}), total = cut.reduce((a, c) => a + c.weight, 0);
    assert.ok(Math.abs(total - 1) < 1e-6);
    near(cut.reduce((a, c) => a + c.weight * c.x, 0), rangeMean({lo, hi}), 1e-4, `${lo} to ${hi}`);
    cut.forEach((c, i) => assert.ok(!i || c.x >= cut[i - 1].x - 1e-9, 'in order'));
  }
  near(slices({lo: .2, hi: .6}, true).reduce((a, c) => a + c.weight * c.x, 0), probabilityMean({lo: .2, hi: .6}), 2e-3);
});

test('a normal payoff against a certain rival: the textbook closed form', () => {
  /* A is normal, mean 40 and standard deviation 60/1.6448536; B is 50. E[max(A - 50, 0)] = sd (density(d) - d (1 - cdf(d))), d = 10 / sd */
  const sd = 60 / 1.6448536, d = 10 / sd;
  let tail = 0; for(let z = d + .0005; z < 9; z += .001) tail += Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * .001;
  const wanted = sd * (Math.exp(-d * d / 2) / Math.sqrt(2 * Math.PI) - d * tail);
  const got = of('Pick\n  A: -20 to 100\n  B: 50', 'A');
  near(got.worth, wanted, .002);
  near(got.changes, tail, .05, 'chance of changing the choice');
});

test('a wide payoff behind an uncertain chance: brute-force simulation of each input alone', () => {
  const src = 'Launch?\n  Launch: -150\n    Demand\n      Strong (p=20%-60%): 10-1000\n      Weak (p=rest): 0\n  Do nothing: 0';
  const pay = draws(11), chance = draws(12), p0 = probabilityMean({lo: .2, hi: .6}), v0 = rangeMean({lo: 10, hi: 1000});
  let amount = 0, odds = 0;
  for(let i = 0; i < N; i++){ amount += Math.max(0, p0 * pay(10, 1000) - 150); odds += Math.max(0, chance.chance(.2, .6) * v0 - 150); }
  const settled = Math.max(0, p0 * v0 - 150);
  near(of(src, 'Strong').worth, amount / N - settled, .03, 'amount');
  near(of(src, 'Strong', 'prob').worth, odds / N - settled, .06, 'chance');
  assert.equal(worthFinding(parse(src)).list[0].kind, 'value', 'the most valuable comes first');
});

test('a later decision counts: knowing the input helps there even when the first choice stands', () => {
  const src = 'Start?\n  Build: -10\n    Then\n      Expand: 0 to 200\n      Stop: 90\n  Do nothing: 0';
  const draw = draws(21); let sum = 0, moved = 0;
  for(let i = 0; i < N; i++){ const x = draw(0, 200); sum += Math.max(x, 90); if(x < 90) moved++; }
  const got = of(src, 'Expand');
  near(got.worth, sum / N - 100, .02);
  near(got.changes, moved / N, .05);
});

test('with no remainder branch an input is worth its share of the total', () => {
  const src = 'Pick\n  A\n    Which\n      Up (p=0.2-0.9): 100\n      Down (p=0.3-0.4): 0\n  B: 55';
  const draw = draws(31), other = probabilityMean({lo: .3, hi: .4}); let informed = 0, kept = 0;
  for(let i = 0; i < N; i++){ const x = draw.chance(.2, .9), a = 100 * x / (x + other); informed += Math.max(a, 55); kept += a; }
  near(of(src, 'Up', 'prob').worth, informed / N - Math.max(kept / N, 55), .02);
});

test('chances that can pass 100% with a remainder branch are scaled, as the tree scales them', () => {
  const src = 'Pick\n  A\n    Which\n      Up (p=0.3-0.95): 100\n      Sideways (p=0.4): 20\n      Down (p=rest): 0\n  B: 58';
  const draw = draws(41); let informed = 0, kept = 0;
  for(let i = 0; i < N; i++){ const x = draw.chance(.3, .95), a = (100 * x + 8) / Math.max(1, x + .4); informed += Math.max(a, 58); kept += a; }
  near(of(src, 'Up', 'prob').worth, informed / N - Math.max(kept / N, 58), .02);
});

test('a change of choice is counted from the option recommended over the whole range, not the one ahead at averages', () => {
  const src = 'R\n  Bold\n    Hit (p=0.05-0.9): 1000\n    Miss (p=0.5): 0\n  Safe: 470';
  const draw = draws(61); let informed = 0, kept = 0, bold = 0;
  for(let i = 0; i < N; i++){ const x = draw.chance(.05, .9), a = 1000 * x / (x + .5); informed += Math.max(a, 470); kept += a; if(a > 470) bold++; }
  assert.ok(kept / N < 470, 'Safe is ahead across the range');
  const got = of(src, 'Hit', 'prob');
  near(got.worth, informed / N - 470, .02);
  near(got.changes, bold / N, .05);
});

test('min: a saving is worth the same as the mirrored gain', () => {
  const gain = of('Pick\n  A: -100 to 20\n  B: -50', 'A'), saving = of('min: hours\nPick\n  A: -20 to 100\n  B: 50', 'A');
  near(saving.worth, gain.worth, 1e-6);
  near(saving.changes, gain.changes, 1e-6);
});

test('nothing is listed when no answer would change a choice, or when there is nothing to find out', () => {
  assert.deepEqual(worthFinding(parse('Pick\n  A: 900-1100\n  B: 10-20')), {ranged: 2, list: []}, 'a runaway winner');
  assert.deepEqual(worthFinding(parse('Pick\n  A: 90\n  B: 10')), {ranged: 0, list: []}, 'fixed figures');
  assert.deepEqual(worthFinding(parse('Pick\n  A: 10-90')), {ranged: 0, list: []}, 'one option');
  assert.deepEqual(worthFinding(parse('')), {ranged: 0, list: []}, 'an empty page');
});

test('a cost shared by every option, the units and the order of the options change nothing but scale', () => {
  const plain = of('Pick\n  A: -20 to 100\n  B: 50', 'A').worth;
  near(of('Pick: -5000\n  A: -20 to 100\n  B: 50', 'A').worth, plain, 1e-6);
  near(of('Pick\n  B: 50\n  A: -20 to 100', 'A').worth, plain, 1e-9);
  near(of('Pick\n  A: -20k to 100k\n  B: 50k', 'A').worth, plain * 1000, 1e-9);
});

test('no single input is worth more than knowing every input', () => {
  const [bid, build] = EXAMPLES.map(src => worthFinding(parse(src)));
  assert.deepEqual(bid.list, [], 'Bid or no bid: nothing would change the choice');
  assert.deepEqual(build.list.map(e => [e.option, e.label, e.kind]), [['Build in-house', 'On time', 'value'], ['Buy vendor product', 'Good fit', 'value']]);
  const d = draws(51); let informed = 0, a = 0, b = 0;
  for(let i = 0; i < N; i++){
    const p = d.chance(.5, .7), q = d.chance(.6, .8);
    const x = d(-7e5, -4e5) + p * d(1.5e6, 2.5e6) + (1 - p) * d(8e5, 1.2e6), y = -2.5e5 + q * d(1e6, 1.6e6) + (1 - q) * d(2e5, 6e5);
    informed += Math.max(x, y, 0); a += x; b += y;
  }
  const all = (informed - Math.max(a, b, 0)) / N;
  assert.ok(build.list.every(e => e.worth > 0 && e.worth < all), `${build.list.map(e => Math.round(e.worth))} against ${Math.round(all)}`);
});

test('the list says what the figures say, escapes labels and opens a slider only where there is one', async () => {
  const {worthMarkup, SHOWN} = await import('../worth-view.js');
  const words = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const row = (label, worth, more = {}) => ({kind: 'value', line: 3, label, option: 'Build', worth, changes: .064, ...more});
  assert.equal(worthMarkup({ranged: 0, list: []}, {}), '');
  assert.match(words(worthMarkup({ranged: 1, list: []}, {})), /the one range here would almost never change the choice/);
  assert.match(words(worthMarkup({ranged: 3, list: []}, {})), /No single range here is worth finding out first/);
  const html = worthMarkup({ranged: 3, list: [row('<On & time>', 3092), row('Build', 12, {kind: 'prob'})]}, {currency: '£', canExplore: e => e.kind === 'value'});
  assert.match(html, /&lt;On &amp; time&gt; · Build/);
  assert.match(words(html), /payoff £3\.09k 6% chance it changes the choice/);
  assert.equal(html.match(/<button/g).length, 1);
  assert.match(worthMarkup({ranged: 1, list: [row('A', 12)]}, {currency: 'hours'}), /12 hours/);
  assert.match(words(worthMarkup({ranged: 7, list: Array.from({length: SHOWN + 2}, (_, i) => row('A' + i, 90 - i))}, {})), /2 more are worth less/);
});
