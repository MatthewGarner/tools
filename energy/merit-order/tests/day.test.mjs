import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runDay, SCENES, DEFAULTS, RANGES, normalise, firmOffers, stackWith, setter, yourBattery, settleFleet, FLEET_RTE, windAt, sunAt, DEMAND, SHORTAGE, label, exportsAt} from '../day.js';
import {dispatch} from '../engine.js';

test('the fast clearing agrees with the engine dispatch on every scene, hour and demand', () => {
  for(const s of SCENES){
    const p = s.p, firm = firmOffers(p);
    for(let h = 0; h < 24; h += 3){
      const st = stackWith(windAt(h, p), sunAt(h, p), p, firm);
      const gens = st.offers.map((o, i) => ({name: o.name + '#' + i, capacity: o.cap, cost: o.cost}));
      for(let d = 0.5; d < st.total - st.exports; d += 3.7){
        const r = dispatch(gens, d + st.exports), o = setter(st, d);
        assert.equal(o.cost, r.clearingPrice, `${s.key} h${h} ${d} GW`);
      }
      assert.equal(setter(st, st.total - st.exports + 1).name, 'Shortage');
    }
  }
});

test('each starting day tells its story', () => {
  const r = Object.fromEntries(SCENES.map(s => [s.key, runDay(s.p)]));
  assert.match(label(r.jan.set[18]), /^CCGT/, 'a still January evening is priced by gas');
  assert.ok(r.jan.you.earn > 0 && r.jan.you.sellAt > r.jan.you.buyAt);
  assert.ok(Math.min(...r.windy.prices) < 0, 'a windy night with subsidised wind goes negative');
  assert.ok(r.windy.you.buyAt < 0, 'and your battery is paid to charge');
  assert.ok(r.crisis.prices[18] > 250, 'the gas crisis evening is dear');
  assert.ok(r.crisis.you.earn > 3 * r.jan.you.earn, 'and a battery earns far more from the gap');
  assert.ok(r.may.prices[13] <= 10, 'a sunny Sunday afternoon is near free');
  assert.ok(r.may.raw.some((d, h) => sunAt(h, r.may.p) > 0 && h < 7), 'and in May the sun is up before 07:00');
  assert.ok(!r.jan.raw.some((d, h) => sunAt(h, r.jan.p) > 0 && (h < 8 || h > 15)), 'in January it is up 08:00 to 16:00 only');
  assert.ok(!/CCGT|OCGT/.test(label(r.ht.set[18])), 'in a net-zero 2035 gas does not set the evening price');
  assert.ok(r.fb.set.some(o => /CCGT|Gas with CCS/.test(o.name)), 'falling behind, gas still sets prices');
});

test('every challenge on the page can be met by moving the controls', () => {
  const jan = SCENES[0].p, spread = runDay(jan).spread;
  assert.ok(runDay({...jan, wind: 6}).prices[18] < 50, '18:00 under £50');
  assert.ok(runDay({...jan, wind: 0, sun: 0, gas: 20, ccLo: 60}).you.earn < 1, 'earns nothing: cheap gas at one efficiency sets a flat day');
  assert.ok(runDay({...jan, gas: 300}).spread >= 2 * spread, 'double the spread');
  assert.ok(runDay({...jan, wind: 7}).set.every(o => !/CGT|CCS|Shortage/.test(o.name)), 'gas never sets the price');
  assert.ok(runDay({...jan, wind: 3, windBid: -40}).prices.some(v => v < 0), 'a negative price');
  assert.ok(runDay({...jan, wind: 0, dem: 1.3, fleet: 0}).set.some(o => o.name === 'Shortage'), 'Britain runs short');
});

test('more grid batteries never widen the gap your battery earns from', () => {
  const jan = SCENES[0].p;
  let prev = Infinity;
  for(const fleet of [0, 2, 5, 10, 20]){ const e = runDay({...jan, fleet}).you.earn; assert.ok(e <= prev + 1e-6, `${fleet} GW`); prev = e; }
  assert.ok(runDay({...jan, fleet: 0}).you.earn > 1.5 * runDay(jan).you.earn, 'the default fleet already takes a real share');
});

test('the grid fleet keeps its power and energy limits and loses its round trip', () => {
  for(const s of SCENES){
    const r = runDay(s.p), {fleet, fleetH} = r.p;
    const ch = r.charge.reduce((a, b) => a + b, 0), dis = r.discharge.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(dis - ch * FLEET_RTE) < 1e-6, s.key);
    assert.ok(ch <= fleet * fleetH + 1e-6, s.key);
    r.charge.forEach((c, h) => { assert.ok(c <= fleet + 1e-9 && r.discharge[h] <= fleet + 1e-9); assert.ok(!(c > 0 && r.discharge[h] > 0)); });
    r.net.forEach((n, h) => assert.ok(Math.abs(n - (r.raw[h] + r.charge[h] - r.discharge[h])) < 1e-9));
  }
});

test('your battery finds the best single cycle a repeating day allows', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for(let trial = 0; trial < 200; trial++){
    const prices = Array.from({length: 24}, () => Math.round(rnd() * 300 - 40));
    const myH = 1 + Math.floor(rnd() * 3), myRTE = 60 + Math.floor(rnd() * 36);
    const got = yourBattery(prices, {myMW: 1, myH, myRTE}).perMW;
    /* exhaustive: every way to pick k buy hours and k other sell hours, k ≤ myH */
    const r = myRTE / 100, sorted = prices.slice().sort((a, b) => a - b);
    let best = 0;
    for(let k = 1; k <= myH; k++){ let v = 0; for(let i = 0; i < k; i++) v += r * sorted[23 - i] - sorted[i]; best = Math.max(best, v); }
    assert.ok(Math.abs(got - best) < 1e-9, `trial ${trial}`);
  }
});

test('a hostile or partial parameter set is made whole and in range', () => {
  const p = normalise({wind: 99, gas: 'lots', impLo: 140, impHi: 20, __proto__: {x: 1}, extra: 5});
  assert.equal(p.wind, RANGES.wind[1]); assert.equal(p.gas, DEFAULTS.gas);
  assert.ok(p.impLo <= p.impHi); assert.ok(!('extra' in p));
  assert.deepEqual(Object.keys(p).sort(), Object.keys(DEFAULTS).sort());
  for(const k of Object.keys(DEFAULTS)){ const [lo, hi] = RANGES[k]; assert.ok(DEFAULTS[k] >= lo && DEFAULTS[k] <= hi, k); }
});

test('a day runs fast enough to recompute on every slider tick', () => {
  const t0 = performance.now(); for(const s of SCENES) for(let i = 0; i < 4; i++) runDay({...s.p, fleet: 60, fleetH: 8});
  assert.ok((performance.now() - t0) / 24 < 8, 'under 8 ms a day at the largest fleet');
});

/* How much of each family runs in an hour: the stack filled from the front up to demand. */
const running = (r, h, name) => { let left = r.net[h], on = 0; for(const o of r.stacks[h].offers){ const use = Math.min(o.cap, Math.max(0, left)); if(o.name === name) on += use; left -= use; } return on; };
test('nuclear runs flat all day, and surplus wind is what switches off', () => {
  let surplus = 0;
  for(const s of SCENES){
    const r = runDay(s.p);
    for(let h = 0; h < 24; h++){
      assert.ok(Math.abs(running(r, h, 'Nuclear') - Math.min(r.p.nuclear, r.net[h])) < 1e-6, `${s.key} ${h}:00`);
      const wind = windAt(h, r.p), spare = wind + r.p.nuclear - r.net[h];
      if(spare > 1e-6 && sunAt(h, r.p) < 1e-9){
        surplus++;
        assert.ok(Math.abs(running(r, h, 'Wind') - (wind - spare)) < 1e-6, `${s.key} ${h}:00 wind gives way`);
        assert.equal(r.prices[h], r.p.windBid, `${s.key} ${h}:00 the wind sets the price`);
      }
    }
  }
  assert.ok(surplus > 5, `${surplus} hours of surplus`);
});
test('no offer is dearer than the one after it', () => {
  for(const s of SCENES) for(const st of runDay(s.p).stacks) for(let i = 1; i < st.offers.length; i++) assert.ok(st.offers[i].cost >= st.offers[i - 1].cost, s.key);
});

/* ---- interconnectors run both ways ---- */
/* The price at which what is offered here meets what Britain and its neighbours want, found by trying every price. */
function clearByHand(p, h, demand){
  const w = windAt(h, p), s = sunAt(h, p), firm = firmOffers(p);
  const here = [...firm.filter(o => !o.exported), {cap: w, cost: p.windBid}, {cap: s, cost: 0}], abroad = firm.filter(o => o.exported);
  for(const price of [...new Set([...here, ...abroad].map(o => o.cost))].sort((a, b) => a - b)){
    const offered = here.filter(o => o.cost <= price).reduce((a, o) => a + o.cap, 0);
    const wanted = demand + abroad.filter(o => o.cost > price).reduce((a, o) => a + o.cap, 0);
    if(offered >= wanted - 1e-9) return price;
  }
  return SHORTAGE;
}
test('with exports, each hour clears where offers meet home demand and the neighbours still willing to buy', () => {
  for(const s of SCENES) for(const exp of [0, 3, 9]) for(const [impLo, impHi] of [[40, 90], [150, 350]]){
    const r = runDay({...s.p, exp, impLo, impHi});
    for(let h = 0; h < 24; h++) assert.equal(r.prices[h], clearByHand(r.p, h, r.net[h]), `${s.key} ${exp} GW at £${impLo}-${impHi}, ${h}:00`);
  }
});
test('a neighbour buys only below its own price, and nothing is exported in a shortage', () => {
  for(const exp of [2, 8]) for(const s of SCENES){
    const r = runDay({...s.p, exp}), {impLo, impHi} = r.p;
    r.exported.forEach((g, h) => {
      assert.ok(g >= -1e-9 && g <= exp + 1e-9);
      if(r.prices[h] < impLo) assert.ok(Math.abs(g - exp) < 1e-6, `${s.key} ${h}:00 sells all it can at £${r.prices[h]}`);
      if(r.prices[h] > impHi) assert.ok(g < 1e-6, `${s.key} ${h}:00 sells nothing at £${r.prices[h]}`);
    });
  }
  const short = runDay({...SCENES[0].p, wind: 0, dem: 1.3, fleet: 0, exp: 10});
  assert.ok(short.set.some((o, h) => o.name === 'Shortage' && short.exported[h] < 1e-9));
});
test('exports lift the cheap hours, so they never lower a price and they take some of your gap in the 2022 day', () => {
  const crisis = SCENES.find(s => s.key === 'crisis').p, without = runDay({...crisis, exp: 0, fleet: 0}), withThem = runDay({...crisis, fleet: 0});
  withThem.prices.forEach((v, h) => assert.ok(v >= without.prices[h] - 1e-9, h + ':00'));
  assert.ok(withThem.you.earn < without.you.earn);
  assert.ok(withThem.exported.reduce((a, b) => a + b) > 0);
});
test('no other starting day exports, so each reads as it did', () => {
  assert.deepEqual(SCENES.filter(s => s.p.exp > 0).map(s => s.key), ['crisis']);
  assert.equal(Math.round(runDay(SCENES[0].p).you.earn), 3405);
});
