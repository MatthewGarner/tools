import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeStateV2, decodeStateV2} from '../state.js';
import {DEFAULT_PARAMS} from '../scenarios.js';

test('v2 round-trips condition + params + adv', () => {
  const s = {condition: 'gasSpike', params: {...DEFAULT_PARAMS, gas: 250}, adv: {'BESS': [10, 20]}};
  const back = decodeStateV2(encodeStateV2(s));
  assert.equal(back.condition, 'gasSpike');
  assert.equal(back.params.gas, 250);
  assert.deepEqual(back.adv['BESS'], [10, 20]);
});

test('v2 with no hand-edits omits adv and decodes to empty', () => {
  const enc = encodeStateV2({condition: null, params: DEFAULT_PARAMS, adv: {}});
  assert.equal(enc.adv, undefined);
  const back = decodeStateV2(enc);
  assert.deepEqual(back.adv, {});
});

test('a v1 hash decodes to null (caller falls back to the v2 default) — no crash', () => {
  const v1 = {v: 1, p: {Renewables: [15, 0, 0], CCGT: [25, 60, 0]}, d: 40};
  assert.equal(decodeStateV2(v1), null);
});

test('malformed / wrong version → null', () => {
  assert.equal(decodeStateV2(null), null);
  assert.equal(decodeStateV2({v: 99}), null);
  assert.equal(decodeStateV2({v: 2}), null);   // missing params
});

test('v2 codec carries the world key; a Phase-1 hash (no w) → gbToday', () => {
  const enc = encodeStateV2({world:'he', condition:'coldPeak', params:{...DEFAULT_PARAMS, demand:63}, adv:{}});
  assert.equal(enc.w, 'he');
  assert.equal(decodeStateV2(enc).world, 'he');
  // gbToday world omits w (short URL); a Phase-1 v2 hash (no w) decodes to gbToday
  assert.equal(encodeStateV2({world:'gbToday', condition:null, params:DEFAULT_PARAMS, adv:{}}).w, undefined);
  assert.equal(decodeStateV2({v:2, c:null, params:DEFAULT_PARAMS}).world, 'gbToday');
});

import {encodeStateV3, decodeState} from '../state.js';
import {SCENES, DEFAULTS} from '../day.js';
import {WORLDS} from '../scenarios.js';

test('v3 round-trips a scene, its edits and the hour, and writes only what changed', () => {
  const p = {...SCENES[1].p, gas: 180, fleet: 12.5};
  const enc = encodeStateV3({scene: 'windy', p, hour: 7});
  assert.deepEqual(enc, {v: 3, s: 'windy', p: {gas: 180, fleet: 12.5}, h: 7});
  assert.deepEqual(decodeState(enc), {scene: 'windy', p, hour: 7});
  assert.deepEqual(encodeStateV3({scene: 'jan', p: SCENES[0].p, hour: 18}), {v: 3, s: 'jan'});
});

test('a hostile v3 link is unreadable or clamped, never trusted', () => {
  assert.equal(decodeState({v: 3, s: '__proto__'}), null);
  assert.equal(decodeState({v: 3, s: 'jan', p: [1, 2]}), null);
  const r = decodeState({v: 3, s: 'jan', p: {wind: 1e9, gas: 'x', constructor: 3}, h: 99});
  assert.equal(r.p.wind, 7); assert.equal(r.p.gas, DEFAULTS.gas); assert.equal(r.hour, 18);
});

test('every earlier Merit order link opens the nearest day', () => {
  for(const w of Object.keys(WORLDS)){
    const r = decodeState({v: 2, w, c: null, params: {...WORLDS[w].params, gas: 150}});
    assert.ok(r && r.upgraded, w);
    assert.equal(r.p.gas, 150, w);
    assert.equal(r.scene, w === 'gbToday' ? 'jan' : w === 'fb' ? 'fb' : 'ht', w);
  }
  const plain = decodeState({v: 2, c: null, params: {demand: 40, gas: 100, carbon: 50, wind: .28, solar: .2}});
  assert.deepEqual({...plain.p}, {...SCENES[0].p}, 'the old default opens as the default day');
  assert.equal(decodeState({v: 2, c: null, params: {mustRunOn: true, mustRunDepth: 30}}).p.windBid, -30);
  assert.equal(decodeState({v: 1, p: {}, d: 40}), null);
});
