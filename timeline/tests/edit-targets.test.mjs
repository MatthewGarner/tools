import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validators, editLabel, editDates, setStatus, setLead, setLane, editNote, addItemLine, addedItemTarget, removeItemLine}
  from '../edit-targets.js';

test('validators: labels reject dates/config/brackets; dates accept 1–2 parseable dates', () => {
  assert.ok(validators.label('Energisation works'));
  assert.ok(!validators.label('2026-08 thing'));
  assert.ok(!validators.label('title: x'));
  assert.ok(!validators.label('verdict: shipped'));
  assert.ok(!validators.label('with [tag]'));
  assert.ok(validators.dates('2026-08 .. 2026-10'));
  assert.ok(validators.dates('2026-08-03'));
  assert.ok(!validators.dates('soon .. later'));
  assert.ok(!validators.dates('2026-08 .. 2026-09 .. 2026-10'));
});

test('editLabel / editDates rewrite in place', () => {
  const line = 'Grid: Offer 2026-08 .. 2026-10 [risk] // note';
  assert.equal(editLabel(line, 'Offer', 'Connection offer'),
    'Grid: Connection offer 2026-08 .. 2026-10 [risk] // note');
  assert.equal(editDates(line, '2026-08 .. 2026-10', '2026-09 .. 2026-12'),
    'Grid: Offer 2026-09 .. 2026-12 [risk] // note');
});

test('editLabel never mistakes a matching lane name for the item label', () => {
  assert.equal(editLabel('Build: Build 2026-08 .. 2026-10', 'Build', 'Ship'),
    'Build: Ship 2026-08 .. 2026-10');
});

test('addItemLine: after the last item, dated around today, placeholder selectable', () => {
  const r = addItemLine('title: T\nGrid: Offer 2026-08 .. 2026-10', '2026-07-06');
  assert.equal(r.afterLine, 1);
  assert.equal(r.newLine, 'New milestone 2026-08 .. 2026-10');
  assert.equal(r.select, 'New milestone');
  const empty = addItemLine('title: T', '2026-12-15');
  assert.equal(empty.afterLine, 0);
  assert.equal(empty.newLine, 'New milestone 2027-01 .. 2027-03');
  assert.deepEqual(addItemLine('', '2026-12-15'),
    {afterLine: 0, newLine: 'New milestone 2027-01 .. 2027-03', select: 'New milestone'});
});

test('addItemLine with lane lands after that lane\'s last item, prefixed', () => {
  const doc = 'Grid: Offer 2026-08 .. 2026-10\nBuild: FID 2026-06-30 [done]\nGrid: Energisation 2027-02 .. 2027-06';
  const r = addItemLine(doc, '2026-07-10', 'Grid');
  assert.equal(r.afterLine, 2);
  assert.match(r.newLine, /^Grid: New milestone \d{4}-\d{2} \.\. \d{4}-\d{2}$/);
});

test('addItemLine without lane is byte-identical to the shipped behaviour', () => {
  const doc = 'Kickoff 2026-08 .. 2026-09';
  assert.deepEqual(addItemLine(doc, '2026-07-10'), {afterLine: 0, newLine: 'New milestone 2026-08 .. 2026-10', select: 'New milestone'});
});

test('addItemLine with a lane that has no items falls back to the whole-document behaviour', () => {
  const doc = 'Grid: Offer 2026-08 .. 2026-10';
  const r = addItemLine(doc, '2026-07-10', 'Build');
  assert.equal(r.afterLine, 0);
  assert.equal(r.newLine, 'New milestone 2026-08 .. 2026-10');
});

test('addedItemTarget preserves timeline\'s 0-based line and exact committed label', () => {
  const add = addItemLine('title: T\nGrid: Offer 2026-08 .. 2026-10', '2026-07-10');
  assert.deepEqual(addedItemTarget(add, '  Signed contract  '),
    {kind: 'label', line: 2, data: {raw: 'Signed contract'}});
});

test('removeItemLine: only item lines are removable', () => {
  const text = 'title: T\nGrid: Offer 2026-08 .. 2026-10';
  assert.ok(removeItemLine(text, 1));
  assert.ok(!removeItemLine(text, 0));
});

test('validators.lane rejects brackets/dates/config/nested-colon; accepts a bare name', () => {
  assert.ok(validators.lane('Grid'));
  assert.ok(validators.lane('Route to market'));
  assert.ok(!validators.lane('with [tag]'));
  assert.ok(!validators.lane('2026-08'));
  assert.ok(!validators.lane('title'));
  assert.ok(!validators.lane('A: B'));
  /* a lane named Verdict would parse as the verdict: config key and silently
     DELETE the milestone (its dates becoming the artefact's verdict) */
  assert.ok(!validators.lane('Verdict'));
  assert.ok(!validators.lane('verdict'));
  assert.ok(!validators.lane(''));
});

test('validators.note accepts any single line (parse peels it first, so [ and : are safe)', () => {
  assert.ok(validators.note('external firm, long tail'));
  assert.ok(validators.note('see [ref]: page 3'));
  assert.ok(!validators.note('two\nlines'));
});

test('setStatus: set / replace / clear, note preserved, unknown is a no-op', () => {
  const base = 'Grid: Offer 2026-08 .. 2026-10 // note';
  assert.equal(setStatus(base, 'done'), 'Grid: Offer 2026-08 .. 2026-10 [done] // note');
  assert.equal(setStatus('Grid: Offer 2026-08 .. 2026-10 [risk] // note', 'done'),
    'Grid: Offer 2026-08 .. 2026-10 [done] // note');
  assert.equal(setStatus('Grid: Offer 2026-08 .. 2026-10 [risk] // note', ''),
    'Grid: Offer 2026-08 .. 2026-10 // note');
  assert.equal(setStatus(base, ''), base);                 // already clear → unchanged
  assert.equal(setStatus(base, 'bogus'), base);            // unknown status → no-op
});

test('setStatus does not rewrite bracket-shaped literal note text and accepts parser-valid spaced tags', () => {
  assert.equal(setStatus('Gate 2026-10-01 [ fixed ] [ lead : 6w ] // previously [done]', 'risk'),
    'Gate 2026-10-01 [risk] // previously [done]');
  assert.equal(setStatus('Gate 2026-10-01 [ fixed ] [ lead : 6w ] // external', 'fixed'),
    'Gate 2026-10-01 [fixed] [ lead : 6w ] // external');
});

test('setStatus reproduces the fine-pointer step chain none→done→risk→none', () => {
  const base = 'Grid: Offer 2026-08 .. 2026-10 // note';
  const done = setStatus(base, 'done');
  assert.equal(done, 'Grid: Offer 2026-08 .. 2026-10 [done] // note');
  const risk = setStatus(done, 'risk');
  assert.equal(risk, 'Grid: Offer 2026-08 .. 2026-10 [risk] // note');
  assert.equal(setStatus(risk, ''), base);
});

test('setStatus clears a decision lead when the source is no longer fixed', () => {
  const src='Gate 2026-10-01 [fixed] [lead: 6w] // external';
  assert.equal(setStatus(src, 'risk'), 'Gate 2026-10-01 [risk] // external');
  assert.equal(setStatus(src, 'fixed'), src);
});

test('setLead only changes a fixed event and keeps its note', () => {
  const fixed = 'Gate 2026-10-01 [fixed] // external';
  assert.equal(setLead(fixed, '6 w'), 'Gate 2026-10-01 [fixed] [lead: 6w] // external');
  assert.equal(setLead('Gate 2026-10-01 [fixed] [lead: 6w] // external', '3d'),
    'Gate 2026-10-01 [fixed] [lead: 3d] // external');
  assert.equal(setLead('Gate 2026-10-01 [fixed] [lead: 6w] // external', ''), fixed);
  const forecast = 'Gate 2026-10 .. 2026-12 // estimate';
  assert.equal(setLead(forecast, '6w'), forecast);
  assert.equal(setLead(fixed, 'soon'), fixed);
  assert.equal(setLead('Gate 2026-10-01 [ fixed ] [ lead : 6w ] // external', '3d'),
    'Gate 2026-10-01 [ fixed ] [lead: 3d] // external');
});

test('setLane: insert / replace / clear the prefix, keeping status + note', () => {
  assert.equal(setLane('Offer 2026-08 .. 2026-10 [risk] // note', 'Grid'),
    'Grid: Offer 2026-08 .. 2026-10 [risk] // note');
  assert.equal(setLane('Grid: Offer 2026-08 .. 2026-10 [risk] // note', 'Build'),
    'Build: Offer 2026-08 .. 2026-10 [risk] // note');
  assert.equal(setLane('Grid: Offer 2026-08 .. 2026-10 [risk]', ''),
    'Offer 2026-08 .. 2026-10 [risk]');
});

test('setLane is comment-aware (a colon inside the note is not mistaken for the prefix)', () => {
  assert.equal(setLane('Offer 2026-08 .. 2026-10 // see: page 3', 'Grid'),
    'Grid: Offer 2026-08 .. 2026-10 // see: page 3');
  // an invalid lane name is a no-op
  const bad = 'Grid: Offer 2026-08 .. 2026-10';
  assert.equal(setLane(bad, 'A: B'), bad);
  assert.equal(setLane(bad, '2026-08'), bad);
});

test('setLane round-trips through the real parser', async () => {
  const {parse} = await import('../parse.js');
  const out = setLane('Offer 2026-08 .. 2026-10 [risk] // note', 'Grid');
  const m = parse(out);
  assert.equal(m.warnings.length, 0);
  assert.equal(m.items[0].lane, 'Grid');
  assert.equal(m.items[0].label, 'Offer');
  assert.equal(m.items[0].status, 'risk');
  assert.equal(m.items[0].note, 'note');
});

test('editNote: add / replace / clear the // tail', () => {
  assert.equal(editNote('Grid: Offer 2026-08 .. 2026-10 [risk]', '', 'external firm'),
    'Grid: Offer 2026-08 .. 2026-10 [risk] // external firm');
  assert.equal(editNote('Grid: Offer 2026-08 .. 2026-10 // old', 'old', 'new one'),
    'Grid: Offer 2026-08 .. 2026-10 // new one');
  assert.equal(editNote('Grid: Offer 2026-08 .. 2026-10 // old', 'old', ''),
    'Grid: Offer 2026-08 .. 2026-10');
});

test('editNote round-trips through the real parser', async () => {
  const {parse} = await import('../parse.js');
  const m = parse(editNote('Grid: Offer 2026-08 [done]', '', 'signed off'));
  assert.equal(m.warnings.length, 0);
  assert.equal(m.items[0].note, 'signed off');
  assert.equal(m.items[0].status, 'done');
});

/* ---- dependencies and durations ---- */
import {editTakes, setAfter, afterTitleOk} from '../edit-targets.js';
import {parse as parseSrc} from '../parse.js';

test('takes: the validator reads the same grammar as the parser', () => {
  assert.ok(validators.takes('6w..8w'));
  assert.ok(validators.takes('3 weeks'));
  assert.ok(!validators.takes('soon'));
  assert.ok(!validators.takes('0w'));
  assert.ok(!validators.takes(''));
});

test('editTakes rewrites the duration of a derived milestone and nothing else', () => {
  const line = 'Eng: Offline reading [after: Sync engine] [takes: 6w..8w] [risk] // note';
  assert.equal(editTakes(line, '6w..8w', '5w .. 9w'), 'Eng: Offline reading [after: Sync engine] [takes: 5w .. 9w] [risk] // note');
  assert.equal(editTakes(line, '6w..8w', 'soon'), line);
  assert.equal(editTakes('Grid: Offer 2026-08 .. 2026-10', '', '3w'), 'Grid: Offer 2026-08 .. 2026-10');   // a dated line has no duration
});

test('a derived line can be renamed, re-laned and noted without losing its tags', () => {
  const line = 'QA [after: Offline reading] [takes: 3w]';
  assert.equal(editLabel(line, 'QA', 'Quality checks'), 'Quality checks [after: Offline reading] [takes: 3w]');
  assert.equal(setLane(line, 'App'), 'App: QA [after: Offline reading] [takes: 3w]');
  assert.equal(setLane('App: ' + line, ''), line);
  assert.equal(editNote(line, '', 'tight'), line + ' // tight');
  assert.equal(parseSrc('today: 2027-01-01\nOff 2027-04-01 .. 2027-05-01\n' + setLane(line.replace('Offline reading', 'Off'), 'App')).items[1].lane, 'App');
});

test('setAfter writes, replaces and clears every [after:] tag on a line', () => {
  assert.equal(setAfter('QA [takes: 3w]', ['Offline reading']), 'QA [after: Offline reading] [takes: 3w]');
  assert.equal(setAfter('QA [after: A] [takes: 3w]', ['A', 'B']), 'QA [after: A] [after: B] [takes: 3w]');
  assert.equal(setAfter('QA [after: A] [after: B] [takes: 3w] // note', []), 'QA [takes: 3w] // note');
  assert.equal(setAfter('Gate 2027-05-01 .. 2027-06-01 // note', ['A']), 'Gate 2027-05-01 .. 2027-06-01 [after: A] // note');
  assert.equal(setAfter('QA [takes: 3w]', ['bad [name]']), 'QA [takes: 3w]');
  assert.ok(afterTitleOk('Sync engine') && !afterTitleOk('a]b') && !afterTitleOk('a // b'));
});

import {afterChoices} from '../after-menu.js';
test('the Comes after… rows: ticks, loops and unreadable references', () => {
  const m = parseSrc('today: 2027-01-01\nEng: A 2027-03-01 .. 2027-04-01\nEng: B [after: A] [takes: 2w]\nApp: C [after: B] [after: Nowhere] [takes: 2w]\nApp: D 2027-05-01 .. 2027-06-01');
  const c = afterChoices(m, m.items.find(i => i.label === 'B'));
  assert.deepEqual(c.rows.map(r => [r.label, r.on, !!r.reason]), [['A', true, false], ['C', false, true], ['D', false, false]]);
  assert.match(c.rows[1].reason, /loop/);
  assert.deepEqual(afterChoices(m, m.items.find(i => i.label === 'C')).unresolved, ['Nowhere']);
  const dup = parseSrc('X 2027-03-01 .. 2027-04-01\nY: X 2027-03-01 .. 2027-04-01\nZ [after: X] [started: 2027-02-01] [takes: 1w]');
  assert.match(afterChoices(dup, dup.items[2]).rows[0].reason, /another milestone has this name/);
});

import {renameMilestone} from '../edit-targets.js';
const LINKED = 'today: 2027-02-01\nEng: Sync engine 2027-03-15 .. 2027-04-30\nEng: Offline reading [after: sync ENGINE] [takes: 6w..8w]\nApp: QA [after: Sync] [after: Offline reading] [takes: 3w]\nApp: Release 2027-07-01 .. 2027-07-20 [after: Sync engine]';

test('renaming a milestone rewrites every [after:] that resolved to it, exact or prefix, in one edit', () => {
  const next = renameMilestone(LINKED, 1, 'Sync engine', 'Sync service');
  const lines = next.split('\n');
  assert.equal(lines[1], 'Eng: Sync service 2027-03-15 .. 2027-04-30');
  assert.equal(lines[2], 'Eng: Offline reading [after: Sync service] [takes: 6w..8w]');
  assert.equal(lines[3], 'App: QA [after: Sync service] [after: Offline reading] [takes: 3w]');
  assert.equal(lines[4], 'App: Release 2027-07-01 .. 2027-07-20 [after: Sync service]');
  const m = parseSrc(next), before = parseSrc(LINKED);
  assert.deepEqual(m.warnings, before.warnings);
  assert.deepEqual(m.items.map(i => [i.p50, i.p90]), before.items.map(i => [i.p50, i.p90]));
  assert.equal(m.items[1].after[0].label, 'Sync service');
});

test('renaming leaves alone a reference that pointed at something else, and a name that cannot be written in a tag', () => {
  const next = renameMilestone(LINKED, 2, 'Offline reading', 'Offline mode');
  assert.match(next, /\[after: Offline mode\] \[takes: 3w\]/);
  assert.match(next, /\[after: Sync\] /);
  assert.equal(renameMilestone(LINKED, 1, 'Sync engine', 'Sync]engine').split('\n')[2], LINKED.split('\n')[2]);
  assert.equal(renameMilestone(LINKED, 1, 'Wrong', 'X'), LINKED);
});

test('a document with no links renames exactly as editLabel does', () => {
  const t = 'A 2027-03-01 .. 2027-04-01\nB 2027-03-01 .. 2027-04-01';
  assert.equal(renameMilestone(t, 0, 'A', 'Alpha'), 'Alpha 2027-03-01 .. 2027-04-01\nB 2027-03-01 .. 2027-04-01');
});
