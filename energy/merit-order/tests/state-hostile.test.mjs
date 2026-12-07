// A crafted or damaged link must decode to null (the default state), never throw and never
// read an inherited key.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeStateV2} from '../state.js';

const bad = {
  '__proto__ world': {v: 2, params: {}, w: '__proto__'},
  'constructor world': {v: 2, params: {}, w: 'constructor'},
  'toString world': {v: 2, params: {}, w: 'toString'},
  'number world': {v: 2, params: {}, w: 7},
  'object world': {v: 2, params: {}, w: {}},
  'toString condition': {v: 2, params: {}, c: 'toString'},
  'number condition': {v: 2, params: {}, c: 3},
  'array params': {v: 2, params: []},
  'truncated': {v: 2},
  'string state': 'z:abc',
};
for(const [name, obj] of Object.entries(bad)){
  test(`merit-order decode: ${name} is unreadable, not a crash`, () => {
    assert.equal(decodeStateV2(obj), null);
  });
}
test('merit-order decode: an adv row named __proto__ is dropped and the prototype stays', () => {
  const adv = JSON.parse('{"__proto__":[1,2],"constructor":[3,4],"Gas CCGT":[10,50]}');
  const r = decodeStateV2({v: 2, params: {}, adv});
  assert.ok(!Object.hasOwn(r.adv, '__proto__')); assert.ok(Object.hasOwn(r.adv, 'Gas CCGT'));
  assert.equal(Object.getPrototypeOf(r.adv), Object.prototype);
});
test('merit-order decode: the page\'s own "custom" mark (a hand-edited state) still reads', () => {
  assert.equal(decodeStateV2({v: 2, c: 'custom', params: {gas: 120}}).condition, 'custom');
});
test('merit-order decode: a good link still reads', () => {
  const r = decodeStateV2({v: 2, params: {gas: 120}, w: 'ht', c: 'windy'});
  assert.equal(r.world, 'ht'); assert.equal(r.condition, 'windy'); assert.equal(r.params.gas, 120);
});
