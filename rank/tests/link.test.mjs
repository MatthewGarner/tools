import {test} from 'node:test';
import assert from 'node:assert/strict';
import {linkShape, LINK_ITEMS_MAX} from '../engine.js';
const base = {c: [['Value', 1]], e: ['Effort', 1], i: [['a', 5, 5]], k: 1};

test('a link made by the page itself is readable and nothing is left out', () => {
  assert.deepEqual(linkShape(base), {rows: base.i, left: 0});
});
test('a link with no criteria, or none that are named, is not a Rank document', () => {
  for(const bad of [null, {}, {...base, c: []}, {...base, c: [[5, 1]]}, {...base, c: [null]}, {...base, e: []}, {...base, e: 'x'}, {...base, i: 'x'}, {...base, c: Array.from({length: 11}, () => ['c', 1])}])
    assert.equal(linkShape(bad), null, JSON.stringify(bad));
});
test('a link may carry only as many rows as the page handles at once, and says how many it left out', () => {
  const rows = Array.from({length: LINK_ITEMS_MAX + 37}, (_, i) => ['n' + i, 5, 5]);
  const shape = linkShape({...base, i: rows});
  assert.equal(shape.rows.length, LINK_ITEMS_MAX);
  assert.equal(shape.left, 37);
});
