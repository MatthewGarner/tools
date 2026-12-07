import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, MAX_QUESTIONS} from '../parse.js';

const SPEC = [
  'title: Q3 commitment review',
  'names: off',
  '',
  'We ship the referral loop by end of Q3 :: prob',
  'Weeks to migrate billing :: range weeks',
  'Active teams at end of quarter :: range teams',
  '// comments allowed; blank lines ignored',
].join('\n');

test('spec doc parses', () => {
  const m = parse(SPEC);
  assert.equal(m.title, 'Q3 commitment review');
  assert.equal(m.names, false);
  assert.equal(m.questions.length, 3);
  assert.deepEqual(m.questions[0], {text: 'We ship the referral loop by end of Q3', type: 'prob', unit: null, srcLine: 3});
  assert.deepEqual(m.questions[1], {text: 'Weeks to migrate billing', type: 'range', unit: 'weeks', srcLine: 4});
  assert.equal(m.warnings.length, 0);
});

test('names on', () => {
  assert.equal(parse('names: on\nQ :: prob').names, true);
});

test('bad names value warned, default kept', () => {
  const m = parse('names: maybe\nQ :: prob');
  assert.equal(m.names, false);
  assert.ok(m.warnings.some(w => w.startsWith('line 1:')));
});

test('palette and accent as per series', () => {
  const m = parse('palette: ember\naccent: #C05621\nQ :: prob');
  assert.equal(m.palette, 'ember');
  assert.equal(m.accent, '#C05621');
  assert.ok(parse('palette: nope\nQ :: prob').warnings.length === 1);
  assert.ok(parse('accent: red\nQ :: prob').warnings.length === 1);
});

test('config after first question is warned and ignored', () => {
  const m = parse('Q :: prob\ntitle: late');
  assert.equal(m.title, '');
  assert.ok(m.warnings.some(w => w.includes('config')));
});

test('line without :: is skipped with a warning', () => {
  const m = parse('just some words');
  assert.equal(m.questions.length, 0);
  assert.ok(m.warnings[0].startsWith('line 1:'));
});

test('unknown type warned and skipped', () => {
  const m = parse('Q :: percentile');
  assert.equal(m.questions.length, 0);
  assert.ok(m.warnings[0].includes('percentile'));
});

test('range without unit warns but keeps the question', () => {
  const m = parse('Q :: range');
  assert.equal(m.questions.length, 1);
  assert.equal(m.questions[0].unit, null);
  assert.equal(m.warnings.length, 1);
});

test('missing question text warned', () => {
  const m = parse(':: prob');
  assert.equal(m.questions.length, 0);
  assert.ok(m.warnings[0].includes('text'));
});

test('cap at 20 questions with warning', () => {
  const doc = Array.from({length: 22}, (_, i) => 'Q' + i + ' :: prob').join('\n');
  const m = parse(doc);
  assert.equal(m.questions.length, MAX_QUESTIONS);
  assert.equal(m.warnings.length, 2);
});

test('type is case-insensitive, :: may have any spacing', () => {
  const m = parse('Q::PROB\nR  ::  Range Weeks');
  assert.equal(m.questions[0].type, 'prob');
  assert.equal(m.questions[1].unit, 'Weeks');
});

/* ---- chips question type ---- */
const {equal: eq, deepEqual: deq, ok: aok} = assert;
test('chips question parses options', () => {
  const m = parse('Pick a vendor :: chips Acme | BuildCo | In-house');
  eq(m.questions.length, 1);
  deq(m.questions[0], {text: 'Pick a vendor', type: 'chips',
    options: ['Acme', 'BuildCo', 'In-house'], unit: null, srcLine: 0});
});

test('chips warnings: <2 options, >8 options, duplicate, empty label', () => {
  aok(parse('Q :: chips OnlyOne').warnings.some(w => w.includes('at least 2')));
  const nine = parse('Q :: chips a|b|c|d|e|f|g|h|i');
  eq(nine.questions[0].options.length, 8);            // extras dropped
  aok(nine.warnings.some(w => w.includes('8')));
  aok(parse('Q :: chips A | a').warnings.some(w => w.includes('duplicate')));   // case-insensitive dupe
  aok(parse('Q :: chips A || B').warnings.some(w => w.includes('empty')));
});

/* ---------- `verdict:` (2026-07-31) ----------
   The parser's whole job is to hand the RAW value on: what "off" means, and the
   difference between an absent key and a cleared one, lives once in
   assets/verdict.js (resolveVerdict) so seven parsers cannot drift on it. */
test('verdict: is stored raw, and an absent key stays null', () => {
  assert.equal(parse(`Will it ship? :: prob`).verdict, null);
  assert.equal(parse(`verdict: We ship in March
Will it ship? :: prob`).verdict, 'We ship in March');
});

test('verdict: off is stored verbatim — suppression is the resolver\'s call, not the parser\'s', () => {
  assert.equal(parse(`verdict: off
Will it ship? :: prob`).verdict, 'off');
  assert.equal(parse(`verdict: OFF
Will it ship? :: prob`).verdict, 'OFF');
});

test('verdict: an emptied value is NOT the same as an absent key', () => {
  assert.equal(parse(`verdict:
Will it ship? :: prob`).verdict, '');
});

test('verdict: a line merely STARTING with off is authored text, not suppression', () => {
  assert.equal(parse(`verdict: Off the back of Q3 we hold the date
Will it ship? :: prob`).verdict,
    'Off the back of Q3 we hold the date');
});

/* ---- rank question type ---- */
test('rank question parses options', () => {
  const m = parse('What first? :: rank Offline | Book clubs | Onboarding');
  eq(m.warnings.length, 0);
  deq(m.questions[0], {text: 'What first?', type: 'rank',
    options: ['Offline', 'Book clubs', 'Onboarding'], unit: null, srcLine: 0});
});

test('rank warnings: <2 options, >8 options, duplicate, empty label', () => {
  const one = parse('Q :: rank OnlyOne');
  aok(one.warnings.some(w => w.includes('rank needs at least 2')));
  eq(one.questions.length, 0);
  const nine = parse('Q :: rank a|b|c|d|e|f|g|h|i');
  eq(nine.questions[0].options.length, 8);
  aok(nine.warnings.some(w => w.includes('rank takes at most 8')));
  aok(parse('Q :: rank A | a').warnings.some(w => w.includes('duplicate')));
  aok(parse('Q :: rank A || B').warnings.some(w => w.includes('empty')));
});

test('unknown-type warning lists rank', () => {
  aok(parse('Q :: nonsense').warnings.some(w => w.includes('rank A | B')));
});

test('a question written twice warns on the second line, and both are kept', () => {
  const m = parse('Will it ship? :: prob\nwill  it ship? :: prob\nHow long? :: range weeks');
  assert.equal(m.questions.length, 3);
  assert.deepEqual(m.warnings, ['line 2: duplicate question "will it ship?" is already on line 1. The group answers both. Delete one, or reword it if it asks something different.']);
});
