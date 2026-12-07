import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fmt} from '../series.js';
import {fmtBig} from '../big-number.js';

test('fmtBig: below 1e15 it is fmt, exactly', () => {
  for(const v of [0, 0.042, 1, 999, 1234, 5.6e6, 3e9, 999e12, -250000]) assert.equal(fmtBig(v), fmt(v));
});

test('fmtBig: from 1e15 a figure is written in powers of ten, never a run of digits', () => {
  assert.equal(fmtBig(1e15), '1e15');
  assert.equal(fmtBig(1.234e17), '1.23e17');
  assert.equal(fmtBig(-1e32), '−1e32');
  assert.ok(fmtBig(99999999999999999999999e9).length <= 7);
});

test('fmt itself is unchanged: Fermi and Rank still print every digit of the same number', () => {
  assert.equal(fmt(1e15), '1000T');
  assert.equal(fmt(1e23), '100000000000T');
});
