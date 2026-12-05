/* Paste import says what it changed and what it skipped, with true counts. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../engine.js';
const {parsePaste} = engine;

test('a score outside 1–10 is stored clamped and reported with its column, typed and stored value', () => {
  const r = parsePaste('Wind ramp nowcast, 8, 7, 5, 13\nLegacy migration, 40, 3, 3, 4\nFine, 5, 5, 5, 5');
  assert.equal(r.items.length, 3);
  assert.deepEqual(r.items[0], {name: 'Wind ramp nowcast', s: [8, 7, 5], e: 10}, 'items are stored exactly as before');
  assert.deepEqual(r.changed, [
    {name: 'Wind ramp nowcast', column: 'Effort', typed: 13, stored: 10},
    {name: 'Legacy migration', column: 'Value', typed: 40, stored: 10},
  ]);
});

test('the app\'s own (renamed) column names are used in the report', () => {
  const r = parsePaste('A, 1, 1, 1, 99', ['Reach', 'Impact', 'Confidence', 'Cost']);
  assert.equal(r.changed[0].column, 'Cost');
});

test('a fractional score under 1 is a change too (0.5 is stored as 1)', () => {
  const r = parsePaste('A, 5, 5, 5, 0.5');
  assert.deepEqual(r.changed, [{name: 'A', column: 'Effort', typed: 0.5, stored: 1}]);
});

test('zero and negative cells skip the row, with its line number, text and a reason', () => {
  const r = parsePaste('Good, 5, 5, 5, 5\nZero, 0, 5, 5, 5\nNeg, 5, -2, 5, 5');
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.bad.map(b => b.line), [2, 3]);
  assert.equal(r.bad[0].text, 'Zero, 0, 5, 5, 5');
  assert.ok(r.bad.every(b => typeof b.reason === 'string' && b.reason.length > 0));
});

test('a first all-non-numeric row is the header: accepted, not counted as skipped', () => {
  const r = parsePaste('Name\tValue\tTime\tRisk\tEffort\nA\t5\t5\t5\t5');
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.bad, []);
  assert.equal(r.header.line, 1);
  assert.match(r.header.text, /^Name/);
});

test('an all-non-numeric row after a data row is skipped and reported, not taken as a header', () => {
  const r = parsePaste('A, 5, 5, 5, 5\nTBD, n/a, n/a, n/a, n/a\nB, 6, 6, 6, 6');
  assert.equal(r.items.length, 2);
  assert.equal(r.header, null);
  assert.equal(r.bad.length, 1);
  assert.equal(r.bad[0].line, 2);
});

test('only the first non-numeric row is the header; a second one is skipped', () => {
  const r = parsePaste('Name, V, T, R, E\nName, V, T, R, E\nA, 5, 5, 5, 5');
  assert.equal(r.header.line, 1);
  assert.deepEqual(r.bad.map(b => b.line), [2]);
});

test('a row with too few cells is skipped with the reason', () => {
  const r = parsePaste('A, 5, 5, 5, 5\nTBD, ?, ?, ?');
  assert.deepEqual(r.bad, [{line: 2, text: 'TBD, ?, ?, ?', reason: 'needs a name and four numbers'}]);
});

test('markdown table: the separator row is neither an item nor a skip, and the header is accepted', () => {
  const r = parsePaste('| Name | Value | Time | Risk | Effort |\n|---|---|---|---|---|\n| A | 5 | 5 | 5 | 5 |\n| B | 7 | 7 | 7 | 11 |');
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.bad, []);
  assert.equal(r.header.line, 1);
  assert.deepEqual(r.changed, [{name: 'B', column: 'Effort', typed: 11, stored: 10}]);
});

test('line numbers count blank lines of the pasted text', () => {
  const r = parsePaste('A, 5, 5, 5, 5\n\nbroken\nB, 5, 5, 5, 5');
  assert.equal(r.bad[0].line, 3);
});

test('message: the full report in one sentence run, with true counts', () => {
  const r = parsePaste('A, 5, 5, 5, 5\nWind ramp nowcast, 8, 7, 5, 13\nLegacy migration, 40, 3, 3, 4\nTBD, ?, ?, ?');
  assert.equal(engine.pasteMessage(r),
    '3 imported. Changed to fit the 1–10 scale: Wind ramp nowcast (Effort 13 → 10); Legacy migration (Value 40 → 10). ' +
    'Skipped: line 4 “TBD, ?, ?, ?” (needs a name and four numbers).');
});

test('message: silent when nothing changed and nothing was skipped; the header is not a skip', () => {
  assert.equal(engine.pasteMessage(parsePaste('Name, V, T, R, E\nA, 5, 5, 5, 5')), '');
});

test('message: more than six changes or skips lists six and counts the rest', () => {
  const rows = Array.from({length: 9}, (_, i) => 'Item ' + (i + 1) + ', 20, 5, 5, 5').concat(Array.from({length: 8}, (_, i) => 'bad' + (i + 1)));
  const msg = engine.pasteMessage(parsePaste(rows.join('\n')));
  assert.match(msg, /^9 imported\./);
  assert.match(msg, /Item 6 \(Value 20 → 10\) and 3 more\./);
  assert.doesNotMatch(msg, /Item 7/);
  assert.match(msg, /and 2 more\./);
});

test('message: nothing imported says so, and still lists what was skipped', () => {
  const msg = engine.pasteMessage(parsePaste('nonsense'));
  assert.match(msg, /^No rows parsed — expected: name, then 4 numbers per line\./);
  assert.match(msg, /line 1 “nonsense”/);
});
