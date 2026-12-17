import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeState, decodeState, fromSource} from '../state.js';
import {SCENES, DEFAULTS, sceneOf} from '../life.js';

test('a state round-trips, and a scene with nothing changed is a short link', () => {
  for(const s of SCENES){
    assert.deepEqual(encodeState({scene: s.key, p: s.p, year: 0}), {v: 2, s: s.key});
    const p = {...s.p, budget: 4000, fade: .006}, d = decodeState(JSON.parse(JSON.stringify(encodeState({scene: s.key, p, year: 6}))));
    assert.deepEqual(d, {scene: s.key, p, year: 6});
  }
});

test('a damaged or foreign link is unreadable rather than half-read', () => {
  for(const bad of [null, 7, [], {}, {v: 3}, {v: 2, s: 'nope'}, {v: 2, s: '__proto__'}, {v: 2, p: [1]}, {t: ''}, {t: 'hello'}, {t: 5}])
    assert.equal(decodeState(bad), null, JSON.stringify(bad));
  const d = decodeState({v: 2, s: 'typ', p: {budget: 1e9, rte: 'x', __proto__: {mwh: 1}}, y: 99});
  assert.equal(d.p.budget, 12000); assert.equal(d.p.rte, DEFAULTS.rte); assert.equal(d.p.mwh, DEFAULTS.mwh); assert.equal(d.year, 0);
});

test('the earlier tool\'s source opens at the middle of each range', () => {
  const src = 'title: Cycle budget\nbattery: 100MW / 200MWh\nspread: 35..85\ncharge: 15..45\nsecond: 35..60%\ndrift: -4..0 %/yr\nrte: 86..90%\nfade: 0.006..0.012 %/cycle\ncalendar: 1.0..1.8 %/yr\ncycles: 6000 over 15yr\naugment: 120..180 £/kWh\ndiscount: 7..10%';
  const d = decodeState({t: src, e: 0});
  assert.equal(d.upgraded, 'source'); assert.equal(d.clamped, false); assert.equal(d.year, 0);
  assert.deepEqual(d.p, {lo: 35, hi: 85, second: 50, charge: 30, drift: -2, rte: 88, mwh: 200, fade: .009, cal: 1.4, budget: 6000, years: 15, aug: 150, augAt: 0, disc: 8.5});
  /* its other forms: a datasheet fade, charge as a share of the spread, cycles a day; and a battery beyond the sliders */
  const o = fromSource('battery: 1GW / 4GWh\nspread: 40..90\ncharge: 45% of spread\nrte: 88%\nfade: 20% over 6000 cycles\ncalendar: 1%/yr\ncycles: 1.5/day over 20 years');
  assert.equal(o.p.mwh, 2000); assert.equal(o.clamped, true); assert.equal(o.p.budget, 10950); assert.equal(o.p.years, 20);
  assert.equal(o.p.second, 0); assert.equal(o.p.fade, .0035); assert.equal(o.p.charge, 25);
});

test('an unchanged year 1 is never written, and a later year is', () => {
  assert.equal(encodeState({scene: 'one', p: sceneOf('one').p, year: 0}).y, undefined);
  assert.equal(encodeState({scene: 'one', p: sceneOf('one').p, year: 40}).y, 14);
});
