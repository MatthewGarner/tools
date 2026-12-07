import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeFreqState} from '../state.js';

const ok = {i: 100, tr: 1, dr: 0.5, dm: 0, dc: 1.5, g: 10};
test('frequency decode: a good link reads, older links without dr/dm default to 0', () => {
  assert.deepEqual(decodeFreqState(ok), ok);
  const {dr, dm, ...old} = ok;
  assert.deepEqual(decodeFreqState(old), {...old, dr: 0, dm: 0});
});
test('frequency decode: values clamp to the slider range', () => {
  assert.equal(decodeFreqState({...ok, i: 99999}).i, 300);
  assert.equal(decodeFreqState({...ok, g: -5}).g, 0);
});
const bad = {
  'null': null, 'string': 'z:abc', 'array': [], 'truncated': {i: 100},
  'string value': {...ok, i: 'abc'}, 'object value': {...ok, tr: {}}, 'null value': {...ok, dc: null},
  'infinite': {...ok, i: 1e999}, '__proto__': JSON.parse('{"__proto__":{"i":100}}'),
};
for(const [name, obj] of Object.entries(bad)){
  test(`frequency decode: ${name} is unreadable`, () => { assert.equal(decodeFreqState(obj), null); });
}
