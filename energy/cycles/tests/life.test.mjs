import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCENES, DEFAULTS, RANGES, DAYS, normalise, chances, life, runLife, yearAt, TRIES, sceneOf} from '../life.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('every scene converges, and each year obeys its own rules', () => {
  for(const s of SCENES){
    const R = runLife(s.p);
    assert.equal(R.converged, true, s.key);
    let used = 0;
    for(const r of R.Y){
      near(r.tau, Math.max(r.tWear, r.tWarr), 1e-9, `${s.key} y${r.year} price is the higher limit`);
      assert.ok(r.c <= r.allow + 1e-9, `${s.key} y${r.year} stays inside the allowance`);
      assert.ok(r.days <= r.c + 1e-9 && r.days <= DAYS, `${s.key} y${r.year} days`);
      assert.ok(r.soh >= .1 - 1e-12 && r.soh <= 1, `${s.key} capacity`);
      used += r.c;
    }
    assert.ok(used <= s.p.budget + 1e-6, `${s.key} never cycles past the warranty`);
    near(R.unused, Math.max(0, s.p.budget - used), 1e-6, `${s.key} unused`);
  }
});

test('the scenes teach what their names say', () => {
  const R = k => runLife(sceneOf(k).p);
  assert.equal(R('typ').Y[0].warr, true, 'with a second cycle the warranty sets the price');
  assert.equal(R('one').Y[0].warr, false, 'with one cycle a day wear sets it');
  assert.ok(R('one').unused > 400, 'and warranty cycles go unused');
  assert.ok(R('tight').Y[0].tau > R('typ').Y[0].tau, 'a tighter warranty raises the price');
  assert.ok(R('wild').Y[0].days < R('typ').Y[0].days, 'wild spreads concentrate cycles on fewer days');
  assert.ok(R('fade').Y[9].tau < R('typ').Y[9].tau, 'shrinking spreads cheapen later cycles');
  assert.ok(R('cheap').gain > 0, 'the cheap top-up pays');
  assert.equal(R('typ').worthIt, false, 'at £150/kWh topping up does not pay');
});

test('wear: dearer capacity loss means a dearer cycle; a looser warranty never raises the price', () => {
  const one = sceneOf('one').p;
  let last = -1;
  for(const fade of [.002, .004, .008, .012]){ const t = runLife({...one, fade}).Y[0].tWear; assert.ok(t > last, `fade ${fade}`); last = t; }
  last = Infinity;
  for(const budget of [3000, 4500, 6000, 9000]){ const t = runLife({...DEFAULTS, budget}).Y[0].tau; assert.ok(t <= last + 1e-9, `budget ${budget}`); last = t; }
});

test('a planned top-up restores nameplate, is paid for, and prices earlier wear at its cost', () => {
  const p = normalise({...DEFAULTS, augAt: 8, aug: 60}), B = chances(p), R = life(p, B);
  const y = R.Y[7];
  assert.equal(y.soh, 1, 'capacity is back to nameplate in the top-up year');
  assert.ok(y.augCost > 0 && R.Y.every((r, i) => i === 7 || r.augCost === 0), 'paid once, in that year');
  near(y.augCost, 60 * 1000 * p.mwh * (1 - R.Y[6].soh + p.fade / 100 * R.Y[6].c + p.cal / 100), 1e-3, 'top-up cost');
  /* V in the year before the top-up: that year's earnings plus the top-up's cost per MWh, discounted */
  const d = p.disc / 100;
  near(R.V[6], (R.Y[6].perMwh + 60000 / (1 + d)) / (1 + d), 1e-3 * R.V[6], 'value of capacity before a top-up');
  const never = life(p, B, 0);
  assert.ok(Math.abs(never.V[6] - R.V[6]) > 1, 'the plan changes what wear costs');
});

test('the chances: first cycles are the days, seconds are a share of them', () => {
  const B = chances(DEFAULTS);
  assert.equal(B.n, 2 * DAYS); assert.equal(B.ones[B.n], DAYS);
  for(let i = 1; i < B.n; i++) assert.ok(B.v[i] <= B.v[i - 1]);
  const solo = chances({...DEFAULTS, second: 0});
  assert.equal(solo.n, DAYS);
  /* lo..hi is the 90% range of the days */
  const days = [...solo.v].sort((a, b) => a - b);
  near(days[Math.floor(.05 * DAYS)], DEFAULTS.lo, 1.5, 'P5'); near(days[Math.floor(.95 * DAYS)], DEFAULTS.hi, 3, 'P95');
});

test('normalise clamps, snaps, orders and rejects what a link should not carry', () => {
  assert.deepEqual(normalise(DEFAULTS), {...DEFAULTS});
  const n = normalise({lo: 120, hi: 40, rte: 200, fade: .00431, years: 10, augAt: 14, budget: 'x', __proto__: {mwh: 5}});
  assert.equal(n.lo, 40); assert.equal(n.hi, 120); assert.equal(n.rte, 95); assert.equal(n.fade, .0045);
  assert.equal(n.augAt, 0, 'a top-up after the last year is none'); assert.equal(n.budget, DEFAULTS.budget); assert.equal(n.mwh, DEFAULTS.mwh);
  for(const [k, [lo, hi, step]] of Object.entries(RANGES)){
    assert.ok(DEFAULTS[k] >= lo && DEFAULTS[k] <= hi, k);
    near(Math.round(DEFAULTS[k] / step) * step, DEFAULTS[k], 1e-9, `${k} sits on its step`);
  }
});

test('the year blends continuously between whole years', () => {
  const R = runLife(DEFAULTS);
  near(yearAt(R, 3).tau, R.Y[3].tau, 1e-9, 'whole year');
  near(yearAt(R, 3.5).tau, (R.Y[3].tau + R.Y[4].tau) / 2, 1e-9, 'half way');
  near(yearAt(R, 99).tau, R.Y.at(-1).tau, 1e-9, 'clamped');
});

test('every goal is reachable from the sliders, and the start leaves some to find', () => {
  const tries = [
    {second: 0}, {second: 0, fade: .001, lo: 60, hi: 120}, {second: 0, budget: 7000}, {budget: 2000},
    {aug: 40, augAt: 7}, {fade: .009},
  ];
  TRIES.forEach((t, i) => assert.equal(t.ok(runLife({...DEFAULTS, ...tries[i]})), true, t.n));
  const start = TRIES.filter(t => t.ok(runLife(DEFAULTS))).length;
  assert.ok(start < TRIES.length / 2, `${start} goals already met at the start`);
});

test('extreme slider corners stay finite and converge', () => {
  const corners = [
    {lo: 0, hi: 0}, {lo: 250, hi: 250, second: 80}, {rte: 70, charge: 150}, {fade: .015, cal: 4, years: 25},
    {fade: 0, cal: 0}, {budget: 12000, years: 8}, {drift: -10, years: 25}, {drift: 4, years: 25, budget: 1000}, {disc: 0}, {augAt: 1}, {augAt: 25, years: 25},
  ];
  for(const c of corners){
    const R = runLife({...DEFAULTS, ...c});
    assert.ok(Number.isFinite(R.npv) && R.Y.every(r => Number.isFinite(r.tau) && Number.isFinite(r.rev)), JSON.stringify(c));
    assert.equal(R.converged, true, JSON.stringify(c));
  }
});

/* An independent sum of the money, from the definitions: capacity lost in a year is missing from the next year on. */
function npvOf(p, B, cycles){
  const k = (100 / p.rte - 1) * p.charge, top = c => { let s = 0; for(let i = 0; i < Math.floor(c); i++) s += B.v[i]; return s + (B.v[Math.floor(c)] ?? 0) * (c % 1); };
  let soh = 1, total = 0;
  cycles.forEach((c, y) => {
    let earned = p.mwh * soh * (Math.pow(1 + p.drift / 100, y) * top(c) - k * c);
    if(p.augAt && y === p.augAt - 1){ earned = p.mwh * (Math.pow(1 + p.drift / 100, y) * top(c) - k * c) - p.aug * 1000 * p.mwh * (1 - soh); soh = 1; }
    total += earned / Math.pow(1 + p.disc / 100, y + 1);
    soh -= p.fade / 100 * c + p.cal / 100;
  });
  return total;
}
test('where wear sets the price, no year is better off with more cycles or fewer', () => {
  for(const over of [{budget: 12000, fade: .0075}, {budget: 12000, fade: .007, drift: 0}, {budget: 12000, fade: .01, augAt: 8, aug: 100}]){
    const p = normalise({...DEFAULTS, ...over}), B = chances(p), R = life(p, B), plan = R.Y.map(r => r.c);
    assert.ok(R.Y.every(r => !r.warr) && R.endSoh > .1, 'neither the warranty nor the capacity floor binds here');
    near(npvOf(p, B, plan), R.npv, 1, 'the money adds up');
    for(let y = 0; y < plan.length; y++) for(const step of [-12, 12]){
      const other = plan.map((c, i) => i === y ? Math.max(0, Math.min(B.n, c + step)) : c), better = npvOf(p, B, other) - R.npv;
      assert.ok(better <= 20, `${JSON.stringify(over)} year ${y + 1}, ${step} cycles: £${better.toFixed(0)} better`);
    }
  }
});
test('in the last year wear costs nothing, because no later year is left to lose', () => {
  const R = runLife({...DEFAULTS, budget: 12000, fade: .01});
  assert.equal(R.Y.at(-1).tWear, 0);
  assert.equal(R.Y.at(-1).tau, 0);
  /* and the year before it, one MWh lost is one more year's earnings, a year away: fade × earnings / (1 + rate) / capacity */
  const [b, z] = R.Y.slice(-2);
  near(b.tWear, .0001 * z.perMwh / 1.08 / b.soh, 1e-3, 'the year before last');
});
