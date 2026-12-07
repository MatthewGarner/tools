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
    '3 rows imported. Scores changed to fit 1–10: Wind ramp nowcast (Effort 13 → 10); Legacy migration (Value 40 → 10). ' +
    'Skipped lines: line 4 “TBD, ?, ?, ?” (needs a name and four numbers).');
});

test('message: silent when nothing changed and nothing was skipped; the header is not a skip', () => {
  assert.equal(engine.pasteMessage(parsePaste('Name, V, T, R, E\nA, 5, 5, 5, 5')), '');
});

test('message: more than six changes or skips lists six and counts the rest', () => {
  const rows = Array.from({length: 9}, (_, i) => 'Item ' + (i + 1) + ', 20, 5, 5, 5').concat(Array.from({length: 8}, (_, i) => 'bad' + (i + 1)));
  const msg = engine.pasteMessage(parsePaste(rows.join('\n')));
  assert.match(msg, /^9 rows imported\./);
  assert.match(msg, /Item 6 \(Value 20 → 10\) and 3 more\./);
  assert.doesNotMatch(msg, /Item 7/);
  assert.match(msg, /and 2 more\./);
});

test('message: nothing imported says so, and still lists what was skipped', () => {
  const msg = engine.pasteMessage(parsePaste('nonsense'));
  assert.match(msg, /^No rows found\. Each line needs a name and 4 numbers\./);
  assert.match(msg, /line 1 “nonsense”/);
});

/* ---------- paste faults found in the audit (red before green) ---------- */
const PAGE = ['Value', 'Time criticality', 'Risk reduction', 'Effort'];

test('FAULT 1a: a table of two criteria plus effort maps name + three numbers, not the last four cells', () => {
  const r = parsePaste('Alpha, 5, 6, 7\nBeta, 2, 3, 4', ['Reach', 'Impact', 'Cost']);
  assert.deepEqual(r.items, [{name: 'Alpha', s: [5, 6], e: 7}, {name: 'Beta', s: [2, 3], e: 4}]);
  assert.deepEqual(r.bad, []);
});
test('FAULT 1b: a header maps columns by name, whatever their order; extra columns are ignored and named', () => {
  const r = parsePaste('Item | Effort | Owner | Value | Time criticality | Risk reduction\nAlpha | 4 | Ana | 8 | 7 | 6', PAGE);
  assert.deepEqual(r.items, [{name: 'Alpha', s: [8, 7, 6], e: 4}]);
  assert.deepEqual(r.ignored, ['Owner']);
  assert.match(engine.pasteMessage(r), /Ignored columns: Owner\./);
});
test('FAULT 1c: the header matching is case-insensitive', () => {
  const r = parsePaste('name\tVALUE\ttime CRITICALITY\trisk reduction\teffort\nA\t1\t2\t3\t4', PAGE);
  assert.deepEqual(r.items, [{name: 'A', s: [1, 2, 3], e: 4}]);
});
test('FAULT 1d: a header that lacks one of the page\'s columns is an error that names it, and imports nothing', () => {
  const r = parsePaste('Name, Effort, Value, Risk reduction\nA, 4, 8, 6', PAGE);
  assert.deepEqual(r.items, []);
  assert.deepEqual(r.missing, ['Time criticality']);
  assert.match(engine.pasteMessage(r), /Time criticality/);
  assert.doesNotMatch(engine.pasteMessage(r), /No rows parsed/);
});
test('FAULT 1e: a row with more cells than the table has columns is skipped, not shifted', () => {
  const r = parsePaste('| A | 8 | 1 | 6 | 4 | 3 |', PAGE);
  assert.deepEqual(r.items, []);
  assert.equal(r.bad.length, 1);
  assert.match(r.bad[0].reason, /6 cells|name and four numbers/);
});
test('FAULT 2a: a markdown row with an empty cell (adjacent pipes) keeps its columns and is reported by column', () => {
  const r = parsePaste('| Name | Value | Time criticality | Risk reduction | Effort |\n|---|---|---|---|---|\n| A | 8 || 6 | 4 |', PAGE);
  assert.deepEqual(r.items, []);
  assert.deepEqual(r.bad, [{line: 3, text: '| A | 8 || 6 | 4 |', reason: 'Time criticality is empty'}]);
  assert.match(engine.pasteMessage(r), /line 3 “\| A \| 8 \|\| 6 \| 4 \|” \(Time criticality is empty\)/);
});
test('FAULT 2b: a markdown row with a spaced empty cell is the same', () => {
  const r = parsePaste('| A | 8 |  | 6 | 4 |', PAGE);
  assert.deepEqual(r.items, []);
  assert.equal(r.bad[0].reason, 'Time criticality is empty');
});
test('FAULT 2c: a good row after the bad one still imports, columns intact; a tab or comma gap is the same fault', () => {
  const r = parsePaste('| A | 8 || 6 | 4 |\n| B | 8 | 7 | 6 | 4 |\nC\t8\t\t6\t4\nD, 8, 7, , 4', PAGE);
  assert.deepEqual(r.items, [{name: 'B', s: [8, 7, 6], e: 4}]);
  assert.deepEqual(r.bad.map(b => b.reason), ['Time criticality is empty', 'Time criticality is empty', 'Risk reduction is empty']);
});
