/* Engine audit 2026-11-12 fixes (Merit Order): F-MO-1..9. Each test names its finding. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildStack, applyAdv} from '../stack.js';
import * as ST from '../stack.js';
import {dispatch} from '../engine.js';
import * as SC from '../scenarios.js';
import {WORLDS, DEFAULT_PARAMS, CONDITIONS, paramsFor} from '../scenarios.js';
import {encodeStateV2, decodeStateV2} from '../state.js';

const G = (name, capacity, cost, extra = {}) => ({name, capacity, cost, carbon: 0, mustRun: false, ...extra});

test('F-MO-2: an edit pins only what was edited', () => {
  const W = WORLDS.gbToday, p = {...W.params};
  const name = 'CCGT 60%';
  let adv = ST.editAdv({}, name, 'capacity', 12);
  const hot = {...p, gas: 250};
  const fresh = buildStack(hot, W.catalogue).find(g => g.name === name);
  const live = applyAdv(buildStack(hot, W.catalogue), adv).find(g => g.name === name);
  assert.equal(live.capacity, 12, 'the pinned capacity stays as typed');
  assert.equal(live.cost, fresh.cost, 'the bid still follows the gas slider');
  adv = ST.editAdv({}, 'Wind', 'cost', 15);
  const w = applyAdv(buildStack({...p, wind: 0.8}, W.catalogue), adv).find(g => g.name === 'Wind');
  assert.equal(w.cost, 15, 'the pinned bid stays');
  assert.ok(Math.abs(w.capacity - 32 * 0.8) < 1e-9, 'the capacity still follows the wind slider');
  assert.deepEqual(ST.editAdv(ST.editAdv({}, name, 'capacity', 12), name, 'cost', 90)[name], [12, 90]);
  assert.deepEqual(applyAdv([G('X', 5, 7)], {X: [3, 9]})[0], G('X', 3, 9), 'a legacy [cap, cost] pair still pins both');
});

test('F-MO-6: a condition that leaves the price unchanged says why', () => {
  const n = SC.conditionNote('ht', 'gasSpike');
  assert.equal(n, 'Gas spike changes nothing in this world. Gas does not set the price: Nuclear does (£5/MWh).');
  assert.equal(SC.conditionNote('gbToday', 'gasSpike'), '', 'gas sets the price in GB today, so it moves');
  assert.equal(SC.conditionNote('gbToday', 'coldPeak'), '');
  assert.equal(SC.conditionNote('ht', null), '');
});

test('F-MO-7: hash params — bad values take the default, numbers clamp to the control', () => {
  const d = decodeStateV2({v: 2, params: {demand: 'abc', wind: -5, gas: 1e9, carbon: null, solar: '', mustRunOn: 'yes', imports: [1], storageAvail: 7, bogus: 1, demandMax: 5, mustRunDepth: '30'}, adv: {CCGT: [null, 'x'], Wind: [999, -999], junk: 5}});
  assert.equal('demand' in d.params, false, 'non-numeric demand is dropped, so the world default applies');
  assert.equal(d.params.wind, 0);
  assert.equal(d.params.gas, 300);
  assert.equal('carbon' in d.params, false);
  assert.equal('solar' in d.params, false);
  assert.equal('mustRunOn' in d.params, false);
  assert.equal('imports' in d.params, false);
  assert.equal(d.params.storageAvail, 1);
  assert.equal(d.params.mustRunDepth, 30);
  assert.equal('bogus' in d.params, false);
  assert.equal('demandMax' in d.params, false, 'world constants cannot be set from a link');
  assert.deepEqual(d.adv, {Wind: [90, -200]});
  assert.equal(decodeStateV2({v: 2, w: 'fb', params: {demand: 1e6}}).params.demand, WORLDS.fb.params.demandMax, 'demand clamps to the world ceiling');
});

test('F-MO-9: the cold-peak imports value is documented for what it is', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../scenarios.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /pins imports\s+LOW/);
  assert.equal(CONDITIONS.coldPeak.mutate.imports, 5, 'ruling: keep 5 GW');
  assert.ok(CONDITIONS.coldPeak.mutate.imports > DEFAULT_PARAMS.imports);
});

/* Second ruling: when demand is unmet no price clears, so there is no rent either. */
test('boundary: demand 4e-15 either side of a step dispatches exactly as the step does', () => {
  const gens = [G('A', 10, 10), G('B', 10, 30), G('C', 10, 80)];
  const on = dispatch(gens, 20);
  assert.equal(on.marginalName, 'B');
  for(const d of [20 + 4e-15, 20 - 4e-15, 20 + 9e-10, 20 - 9e-10]){
    const r = dispatch(gens, d);
    assert.equal(r.marginalName, 'B', `demand ${d}`);
    assert.equal(r.clearingPrice, 30, `demand ${d}`);
    assert.deepEqual(Object.fromEntries(Object.entries(r.perPlant).map(([k, v]) => [k, v.dispatchedMW])), {A: 10, B: 10, C: 0}, `demand ${d}`);
    assert.equal(r.unmet, 0);
  }
  const top = dispatch(gens, 30 + 4e-15);
  assert.equal(top.unmet, 0, 'on the last step: nothing unmet'); assert.equal(top.marginalName, 'C');
  assert.equal(dispatch(gens, 4e-15).marginalName, null, 'on the zero step: no demand');
});

test('boundary: away from every step (more than 1e-9 GW) nothing changes', () => {
  const gens = [G('A', 10, 10), G('B', 10, 30)];
  assert.equal(dispatch(gens, 10 + 1e-6).marginalName, 'B');
  assert.equal(dispatch(gens, 10 - 1e-6).marginalName, 'A');
  assert.ok(Math.abs(dispatch(gens, 20 + 1e-6).unmet - 1e-6) < 1e-12);
});
