import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeDayState} from '../state.js';

const bad = {
  '__proto__ preset': {v: 2, c: '__proto__', p: {}},
  'constructor preset': {v: 2, c: 'constructor', p: {}},
  'toString preset': {v: 2, c: 'toString', p: {}},
  'number preset': {v: 2, c: 5, p: {}},
  'array p': {v: 2, c: null, p: []},
  'truncated': {v: 2},
  'string state': 'z:abc',
};
for(const [name, obj] of Object.entries(bad)){
  test(`intraday decode: ${name} is unreadable`, () => {
    assert.equal(decodeDayState(obj), null);
  });
}
test('intraday decode: inherited param names are not read', () => {
  const r = decodeDayState({v: 2, c: null, p: JSON.parse('{"__proto__":{"gas":999},"toString":4}')});
  assert.ok(r.p.gas <= 300);
});
