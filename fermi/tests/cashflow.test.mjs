import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulateCashflow, linkReading} from '../cashflow.js';
import {irrOf} from '../engine.js';

const R = (lo, hi) => ({lo, hi});
const fixed = v => ({lo: v, hi: v});

test('degenerate ranges reproduce closed-form NPV, IRR and payback', () => {
  const r = simulateCashflow({periods: [fixed(-100), fixed(121)], horizon: 1,
    grain: 'year', rate: fixed(10)}, {seed: 1, n: 500});
  assert.ok(Math.abs(r.npv.p50 - 10) < 1e-9, 'NPV ' + r.npv.p50);   // −100 + 121/1.1
  assert.equal(r.npv.pPos, 1);
  assert.ok(Math.abs(r.irr.p50 - 0.21) < 1e-6, 'IRR ' + r.irr.p50);
  assert.equal(r.irr.undefinedShare, 0);
  assert.equal(r.period.kind, 'payback');
  assert.equal(r.period.p50, 1);
  assert.equal(r.period.neverShare, 0);
  assert.equal(r.framing, 'invest');
});

test('IRR is honestly undefined when flows never change sign', () => {
  const r = simulateCashflow({periods: [fixed(50), fixed(50)], horizon: 1,
    grain: 'year', rate: fixed(10)}, {seed: 1, n: 200});
  assert.equal(r.irr.undefinedShare, 1);
});

test('payback never happens when the investment is never recovered', () => {
  const r = simulateCashflow({periods: [fixed(-100), fixed(10)], horizon: 1,
    grain: 'year', rate: fixed(0)}, {seed: 1, n: 200});
  assert.equal(r.period.neverShare, 1);
  assert.ok(r.npv.pPos === 0);
});

test('payback is when the money is back for good, not before it has gone out', () => {
  const run = (...flows) => simulateCashflow({periods: flows.map(fixed), horizon: flows.length - 1, grain: 'year', rate: fixed(0)}, {seed: 1, n: 50}).period;
  /* running totals by hand, in order */
  for(const [flows, year] of [
    [[-100, 60, 60], 2],                   // −100 −40 +20
    [[0, 0, -100, 60, 60, 60], 4],         // 0 0 −100 −40 +20 +80: the outlay is in year 2
    [[10, 5, -100, 60, 60], 4],            // +10 +15 −85 −25 +35
    [[-10, 20, -100, 60, 60], 4],          // −10 +10 −90 −30 +30: back in year 1, but out again in year 2
    [[-100, 100], 1],                      // exactly level counts as paid back
  ]){
    const p = run(...flows);
    assert.equal(p.kind, 'payback');
    assert.deepEqual([p.p10, p.p50, p.p90, p.neverShare], [year, year, year, 0], flows.join(' '));
  }
  assert.equal(run(-100, 150, 20, -90).neverShare, 1, 'a closing cost that leaves it short: −100 +50 +70 −20');
});

test('runway framing: positive start + negative tail → cash-out distribution', () => {
  const r = simulateCashflow({periods: [fixed(100), R(-12, -8)], horizon: 24,
    grain: 'month', rate: fixed(0)}, {seed: 7, n: 2000});
  assert.equal(r.framing, 'runway');
  assert.equal(r.period.kind, 'cashout');
  assert.ok(r.period.p50 >= 9 && r.period.p50 <= 14, 'p50 ' + r.period.p50);
  assert.ok(r.period.p10 <= r.period.p50 && r.period.p50 <= r.period.p90);
  assert.equal(r.period.neverShare, 0);
});

test('tail periods resample independently: the band widens with horizon', () => {
  const r = simulateCashflow({periods: [fixed(0), R(-10, 10)], horizon: 24,
    grain: 'year', rate: fixed(0)}, {seed: 3, n: 2000});
  const width = t => r.band[t].p90 - r.band[t].p10;
  assert.equal(r.band.length, 25);
  assert.ok(width(24) > width(12) * 1.2, width(12) + ' vs ' + width(24));
});

test('monthly grain converts the annual discount rate per period', () => {
  const periods = [fixed(-100), ...Array(12).fill(fixed(10))];
  const r = simulateCashflow({periods, horizon: 12, grain: 'month', rate: fixed(12)},
    {seed: 1, n: 200});
  const rm = Math.pow(1.12, 1 / 12) - 1;
  let closed = -100;
  for(let t = 1; t <= 12; t++) closed += 10 / Math.pow(1 + rm, t);
  assert.ok(Math.abs(r.npv.p50 - closed) < 1e-9, r.npv.p50 + ' vs ' + closed);
});

test('deterministic for a fixed seed; ranges actually vary the outcome', () => {
  const spec = {periods: [fixed(-100), R(20, 60)], horizon: 4, grain: 'year', rate: R(8, 12)};
  assert.deepEqual(simulateCashflow(spec, {seed: 5, n: 1000}), simulateCashflow(spec, {seed: 5, n: 1000}));
  const r = simulateCashflow(spec, {seed: 5, n: 1000});
  assert.ok(r.npv.p90 > r.npv.p10 + 1);
  assert.ok(r.npv.pPos > 0 && r.npv.pPos < 1);
});

test('band is the undiscounted cumulative path', () => {
  const r = simulateCashflow({periods: [fixed(-100), fixed(50)], horizon: 2,
    grain: 'year', rate: fixed(50)}, {seed: 1, n: 100});
  assert.equal(r.band[0].p50, -100);
  assert.equal(r.band[1].p50, -50);
  assert.equal(r.band[2].p50, 0);      // discount rate must not touch the path
});

/* ---------- debt sizing hook (Task 4) ---------- */

test('debt off ⇒ npv/irr/period/band byte-identical (RNG safety)', () => {
  const spec = {periods: [R(-7e6, -7e6), R(1e6, 1.4e6), R(1e6, 1.4e6)], horizon: 5, grain: 'year', rate: R(8, 12)};
  const a = simulateCashflow(spec);
  const b = simulateCashflow({...spec, debt: {dscr: 1.3, costOfDebt: 0.065, sizingCase: 'central'}});
  assert.deepEqual(a.npv, b.npv);
  assert.deepEqual(a.irr, b.irr);
  assert.deepEqual(a.period, b.period);
  assert.deepEqual(a.band, b.band);
});

test('debt attaches for invest (with spread), null for runway', () => {
  const inv = simulateCashflow({periods: [R(-7e6, -7e6), ...Array(6).fill(R(1.0e6, 1.4e6))], horizon: 6,
    grain: 'year', rate: R(8, 12), debt: {dscr: 1.3, costOfDebt: 0.065}});
  assert.equal(inv.debt.ok, true);
  assert.ok(inv.debt.D > 0);
  assert.ok(inv.debt.unlevIrr && inv.debt.levIrr);
  assert.ok(inv.debt.levIrr.p10 < inv.debt.levIrr.p90, 'levered IRR spread (no trial-collapse, C1)');
  assert.ok(inv.debt.eqNpv.p10 < inv.debt.eqNpv.p90, 'equity NPV spread');
  assert.deepEqual(inv.debt.unlevIrr, inv.irr, 'unlevIrr === the returned project irr');
  const run = simulateCashflow({periods: [R(400e3, 400e3), R(-45e3, -25e3)], horizon: 3, grain: 'year',
    rate: R(8, 12), debt: {dscr: 1.3, costOfDebt: 0.065}});
  assert.equal(run.debt, null);
});

test('known-value: deterministic ranges give hand-checkable D AND levered outputs (I5/C1)', () => {
  const H = 9, ds = 1.2e6 / 1.3, rd = 0.065;
  let D = 0; for(let k = 0; k < 9; k++) D += ds / Math.pow(1 + rd, k);
  const Ddrawn = D / (1 + rd);                          // one construction period ⇒ accr = (1+rd)^1
  const eqCF = [-7e6 + Ddrawn, ...Array(9).fill(1.2e6 - ds)];
  const s = simulateCashflow({periods: [fixed(-7e6), ...Array(9).fill(fixed(1.2e6))], horizon: H,
    grain: 'year', rate: fixed(10), debt: {dscr: 1.3, costOfDebt: 0.065, sizingCase: 'central'}});
  assert.ok(Math.abs(s.debt.D - D) < 5, 'D ' + s.debt.D + ' vs ' + D);
  assert.ok(Math.abs(s.debt.levIrr.p50 - irrOf(eqCF, H)) < 1e-3, 'levIrr flows through retained paths');
  let npv = 0; for(let t = 0; t <= H; t++) npv += eqCF[t] / Math.pow(1.10, t);
  assert.ok(Math.abs(s.debt.eqNpv.p50 - npv) < 5, 'eqNpv ' + s.debt.eqNpv.p50 + ' vs ' + npv);
  assert.equal(s.debt.tStar, 1);
  assert.equal(s.debt.levIrr.undefinedShare, 0);           // stale-copy-by-one would NaN trial 0 (Fable M3)
  assert.equal(s.debt.levIrr.p10, s.debt.levIrr.p90);      // identical trials ⇒ exact equality (no trial-shift)
});

test('monthly grain: levered eqNpv/levIrr use per-month discounting + annualisation (Fable I2)', () => {
  const H = 12, V = 300e3, dscr = 1.3, cod = 0.065, rate = 12;
  const rdM = Math.pow(1 + cod, 1 / 12) - 1, reM = Math.pow(1 + rate / 100, 1 / 12) - 1;
  const ds = V / dscr;
  let D = 0; for(let k = 0; k < H; k++) D += ds / Math.pow(1 + rdM, k);   // tenor 12, k = t−1
  const Ddrawn = D / (1 + rdM);                                          // one construction month
  const eqCF = [-5e6 + Ddrawn, ...Array(H).fill(V - ds)];
  let npv = 0; for(let t = 0; t <= H; t++) npv += eqCF[t] / Math.pow(1 + reM, t);
  const levAnnual = Math.pow(1 + irrOf(eqCF, H), 12) - 1;
  const s = simulateCashflow({periods: [fixed(-5e6), ...Array(H).fill(fixed(V))], horizon: H,
    grain: 'month', rate: fixed(rate), debt: {dscr, costOfDebt: cod, sizingCase: 'central'}});
  assert.ok(Math.abs(s.debt.D - D) < 5, 'D ' + s.debt.D + ' vs ' + D);
  assert.ok(Math.abs(s.debt.eqNpv.p50 - npv) < 5, 'eqNpv monthly discounting');
  assert.ok(Math.abs(s.debt.levIrr.p50 - levAnnual) < 1e-3, 'levIrr monthly annualisation');
});

/* ---- linked periods ---- */
const TEN = {periods: [fixed(-100), R(10, 30)], horizon: 10, grain: 'year', rate: fixed(8)};
const phi = x => { let t = 0; for(let i = -80000; i < x * 1e4; i++) t += Math.exp(-(((i + .5) / 1e4) ** 2) / 2); return t / 1e4 / Math.sqrt(2 * Math.PI); };

test('fully linked: the chance of a positive NPV is the closed form', () => {
  /* one draw sets every year, so NPV > 0 when that year's cash is above 100 / annuity */
  const annuity = (1 - 1.08 ** -10) / .08, mu = Math.log(10 * 30) / 2, sg = Math.log(3) / (2 * 1.6448536);
  const want = phi((mu - Math.log(100 / annuity)) / sg);
  assert.ok(Math.abs(want - .674) < .001, String(want));
  const r = simulateCashflow({...TEN, link: 'full'}, {seed: 7, n: 40000});
  assert.ok(Math.abs(r.npv.pPos - want) < .01, `${r.npv.pPos} against ${want}`);
});

test('linking widens the total as the correlation says, and leaves each period alone', () => {
  /* normal ranges, no discounting: variance of the sum of k periods = k·s² + k(k − 1)·ρ·s² */
  const spec = {periods: [fixed(-10), R(-10, 30)], horizon: 9, grain: 'year', rate: fixed(0)}, s = 40 / (2 * 1.6448536), k = 9;
  for(const [link, rho] of [[undefined, 0], ['partly', .5], ['full', 1]]){
    const r = simulateCashflow({...spec, link}, {seed: 3, n: 40000}), m = r.npvSorted.reduce((a, b) => a + b, 0) / r.n;
    const sd = Math.sqrt(r.npvSorted.reduce((a, b) => a + (b - m) ** 2, 0) / r.n), want = s * Math.sqrt(k + k * (k - 1) * rho);
    assert.ok(Math.abs(sd / want - 1) < .02, `${link}: ${sd} against ${want}`);
    assert.ok(Math.abs(m - 80) < 1.5, `${link}: mean ${m}`);
    const first = r.band[1];
    assert.ok(Math.abs(first.p90 - first.p10 - 2 * 1.2815516 * s) < 1.2, `${link}: year 1 alone keeps its range`);
  }
});

test('money in and money out are linked within themselves, not to each other', () => {
  /* one outlay and one income: nothing to link, so the spread stays that of two separate draws */
  const pair = {periods: [R(-40, -20 + 1e-9), R(20, 40)], horizon: 1, grain: 'year', rate: fixed(0)};
  const sd = r => { const m = r.npvSorted.reduce((a, b) => a + b, 0) / r.n; return Math.sqrt(r.npvSorted.reduce((a, b) => a + (b - m) ** 2, 0) / r.n); };
  const apart = sd(simulateCashflow(pair, {seed: 3, n: 40000})), linked = sd(simulateCashflow({...pair, link: 'full'}, {seed: 3, n: 40000}));
  assert.ok(Math.abs(linked / apart - 1) < .02, `${linked} against ${apart}`);
});

test('independent is the default, and no other value changes a saved figure', () => {
  const base = simulateCashflow(TEN), {link: a, ...rest} = base;
  for(const link of [undefined, 'none', 'junk', 'constructor']) assert.deepEqual(simulateCashflow({...TEN, link}), base);
  assert.equal(a, null);
});

test('the three-way reading gives the figure each choice would show', () => {
  const reading = linkReading(TEN, simulateCashflow(TEN));
  assert.deepEqual(reading.map(x => x.key), ['none', 'partly', 'full']);
  for(const x of reading) assert.equal(x.pPos, simulateCashflow({...TEN, link: x.key}).npv.pPos, x.key);
  const runway = {periods: [fixed(400e3), R(-45e3, -25e3)], horizon: 24, grain: 'month', rate: fixed(0)};
  for(const x of linkReading(runway, simulateCashflow({...runway, link: 'full'}))) assert.deepEqual(x.period, simulateCashflow({...runway, link: x.key}).period, x.key);
  assert.equal(linkReading({...TEN, periods: [R(-120, -80), R(10, 30)], horizon: 1}, base1()), null, 'one of each: nothing to link');
  assert.equal(linkReading({...TEN, periods: [fixed(-100), fixed(20)]}, base1()), null, 'no ranges');
});
function base1(){ return simulateCashflow({...TEN, horizon: 1}, {n: 100}); }

test('debt follows the linked runs: the same share of years under cover, a better worst year', () => {
  const geared = {periods: [R(-7.2e6, -6.8e6), R(880e3, 1.35e6)], horizon: 15, grain: 'year', rate: R(9, 11), debt: {dscr: 1.45, costOfDebt: .065, tenor: 9, sizingCase: 'central'}};
  const a = simulateCashflow(geared).debt, b = simulateCashflow({...geared, link: 'full'}).debt;
  assert.equal(a.D, b.D, 'the debt is sized before the runs');
  assert.ok(Math.abs(a.coverShortfall - b.coverShortfall) < .01);
  assert.ok(b.minDscr.p50 > a.minDscr.p50 + .1);
  assert.ok(b.levIrr.p90 - b.levIrr.p10 > 1.5 * (a.levIrr.p90 - a.levIrr.p10));
});

test('money out is the mirror of money in: a cost range is never income, and swapping every sign swaps the answer', () => {
  const rate = {lo: 0, hi: 0}, swap = periods => periods.map(({lo, hi}) => ({lo: -hi, hi: -lo}));
  const periods = [{lo: -1000, hi: -10}, {lo: 10, hi: 1000}], a = simulateCashflow({periods, horizon: 1, rate}, {n: 40000});
  const b = simulateCashflow({periods: swap(periods), horizon: 1, rate}, {n: 40000});
  assert.ok(Math.abs(a.npv.pPos - .5) < .01, 'one cost and one gain of the same range: ' + a.npv.pPos);
  assert.ok(Math.abs(a.npv.p50 + b.npv.p50) < 12, a.npv.p50 + ' and ' + b.npv.p50);
  const cost = simulateCashflow({periods: [{lo: -1000, hi: -10}, {lo: 0, hi: 0}], horizon: 1, rate}, {n: 40000});
  assert.equal(cost.npv.pPos, 0);
  assert.ok(Math.abs(cost.npv.p50 + 100) < 4, 'the middle of -1000 to -10 is -100: ' + cost.npv.p50);
});
