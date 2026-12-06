import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitTitle, pageTitle, TITLE_MAX_LINES} from '../../assets/energy-title-fit.js';

const measure = t => t.length * 10;
test('a title that fits is returned untouched', () => assert.deepEqual(fitTitle('Wexcombe base case', '18px x', 400, measure), ['Wexcombe base case']));
test('a long title wraps inside the width and stops at the line cap with an ellipsis', () => {
  const lines = fitTitle('word '.repeat(200), '18px x', 300, measure);
  assert.equal(lines.length, TITLE_MAX_LINES);
  assert.ok(lines.every(l => measure(l) <= 300), lines.join('|'));
  assert.ok(lines.at(-1).endsWith('…'));
});
test('one unbroken word wider than the line is cut with an ellipsis, not split over lines', () => {
  const lines = fitTitle('W'.repeat(300), '18px x', 300, measure);
  assert.equal(lines.length, 1); assert.ok(lines[0].endsWith('…') && measure(lines[0]) <= 300);
});
test('the page row cuts only words over the limit', () => {
  assert.equal(pageTitle('Wexcombe 100MW/2h'), 'Wexcombe 100MW/2h');
  assert.equal(pageTitle('W'.repeat(300)).length, 40);
});
