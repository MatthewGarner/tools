import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applies, validators} from '../edit-targets.js';
import {parse} from '../parse.js';

test('status rewrite replaces the tag anywhere on the line', () => {
  assert.equal(applies.status('    Reading reminders [testing]', 'testing', 'delivering'),
               '    Reading reminders [delivering]');
});
test('status rewrite appends when untagged (default-untested assumptions)', () => {
  assert.equal(applies.status('      ? users will invite friends', 'untested', 'testing'),
               '      ? users will invite friends [testing]');
});
test('label rewrite preserves prefix glyphs and tags', () => {
  assert.equal(applies.label('      ? old belief [holds]', 'old belief', 'new belief'),
               '      ? new belief [holds]');
  assert.equal(applies.label('outcome: Improve retention', 'Improve retention', 'Grow retention'),
               'outcome: Grow retention');
});
test('label rewrite leaves a stripped kind label in the source, even when the label repeats it', () => {
  assert.equal(applies.label('  Opportunity: Readers forget', 'Readers forget', 'Readers lose their place'),
               '  Opportunity: Readers lose their place');
  assert.equal(applies.label('  Opportunity: Opportunity', 'Opportunity', 'Need'), '  Opportunity: Need');
  assert.equal(applies.label('  Solution: Remind [testing]', 'Remind', 'Nudge'), '  Solution: Nudge [testing]');
  assert.equal(applies.label('    Opportunity: kept [x]', 'Opportunity: kept', 'Plain'), '    Plain [x]');
});
test('status rewrite edits the bracket the parser chose, not the first bracket', () => {
  assert.equal(applies.status('    Fix the [iOS] crash [shipped]', 'shipped', 'testing'), '    Fix the [iOS] crash [testing]');
  assert.equal(applies.status('    Fix the [iOS] crash [building]', 'delivering', 'parked'), '    Fix the [iOS] crash [parked]');
  assert.equal(applies.status('    Fix the [iOS] crash', 'candidate', 'testing'), '    Fix the [iOS] crash [testing]');
  assert.equal(applies.status('      ? Works on [iOS] too', 'untested', 'holds'), '      ? Works on [iOS] too [holds]');
  assert.equal(applies.status('    A [done] b [foo]', 'shipped', 'parked'), '    A [parked] b [foo]');
});
test('label rewrite works when the label holds a bracket', () => {
  assert.equal(applies.label('    Fix the [iOS] crash [shipped]', 'Fix the [iOS] crash', 'Fix the crash'), '    Fix the crash [shipped]');
  assert.equal(applies.label('    Fix the [iOS] crash', 'Fix the [iOS] crash', 'Fix it'), '    Fix it');
  assert.equal(applies.label('      ? Works on [iOS] too', 'Works on [iOS] too', 'Works'), '      ? Works');
});
test('label validator rejects structure-breaking input', () => {
  assert.ok(validators.label('Fine name'));
  assert.ok(!validators.label('[candidate]') && !validators.label('? doubt') && !validators.label('outcome: X'));
});

/* ---- add/remove (S1 parity) ---- */
import {subtreeRange, childLineFor} from '../edit-targets.js';

const DOC = [
  'outcome: Improve retention',        // 0
  '  Readers lose their place',             // 1
  '    Reading reminders [testing]',     // 2
  '      ? users tolerate pings',      // 3
  '',                                  // 4
  '    Resume where you left off [delivering]',    // 5
  '  Choosing the next book is work',         // 6
].join('\n');

test('subtreeRange: solution spans its assumptions, skipping inner blanks', () => {
  assert.deepEqual(subtreeRange(DOC, 2), {from: 2, to: 3});
  assert.deepEqual(subtreeRange(DOC, 1), {from: 1, to: 5});
  assert.deepEqual(subtreeRange(DOC, 0), {from: 0, to: 6});
});

test('subtreeRange: blank and comment lines are not removable', () => {
  assert.equal(subtreeRange(DOC, 4), null);
  assert.equal(subtreeRange('// x\noutcome: Y', 0), null);
});

test('childLineFor: outcome grows an opportunity', () => {
  const r = childLineFor(DOC, 0);
  assert.equal(r.newLine, '  New opportunity');
  assert.equal(r.afterLine, 6);
  assert.equal(r.select, 'New opportunity');
});

test('childLineFor: opportunity grows a candidate solution', () => {
  const r = childLineFor(DOC, 1);
  assert.equal(r.newLine, '    New solution [candidate]');
  assert.equal(r.afterLine, 5);
  assert.equal(r.select, 'New solution');
});

test('childLineFor: solution grows an assumption', () => {
  const r = childLineFor(DOC, 2);
  assert.equal(r.newLine, '      ? New assumption');
  assert.equal(r.afterLine, 3);
  assert.equal(r.select, 'New assumption');
});

test('childLineFor: unknown line returns null', () => {
  assert.equal(childLineFor(DOC, 4), null);
  assert.equal(childLineFor(DOC, 99), null);
});

test('status vocabularies are single-sourced from parse.js (no drift)', async () => {
  const p = await import('../parse.js');
  const et = await import('../edit-targets.js');
  assert.equal(et.ASSUMPTION_CYCLE, p.ASSUMPTION_STATUSES, 'ASSUMPTION_CYCLE re-exports parse.ASSUMPTION_STATUSES (same array)');
  assert.equal(et.SOLUTION_STATUSES, p.SOLUTION_STATUSES, 'SOLUTION_STATUSES single-sourced');
});

test('a rename applies when the status tag sits in the middle of the line, and the tag survives', () => {
  /* the label is what the parser gives, which has lost the tag: "Progress feels invisible  to new readers" */
  const rename = (line, to) => { const lines = ['outcome: Root', line], node = (function find(n){ return n.srcLine === 1 ? n : n.children.map(find).find(Boolean); })({children: parse(lines.join('\n')).outcomes});
    return applies.label(line, node.label, to); };
  assert.equal(rename('  Progress feels invisible [doing] to new readers', 'Readers cannot see progress'), '  Readers cannot see progress [doing]');
  assert.equal(rename('    ? old [holds] belief', 'new belief'), '    ? new belief [holds]');
  assert.equal(rename('  Opportunity: Fix [testing]the thing', 'Mend it'), '  Mend it [testing]');
  assert.equal(rename('  Remind [testing] readers', 'Nudge'), '  Nudge [testing]');
  assert.equal(rename('  Tag [at the end] of it [shipped]', 'Plain'), '  Plain [shipped]');
});
