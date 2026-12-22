/* A bare line that reads as a period but is not one of this document's columns becomes a card (the artefact is
   unchanged) and says so with one soft warning, so a mistyped column header does not pass silently. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';

const stray = m => m.warnings.filter(w => w.includes('is not one of this roadmap'));

test('a bare Q3 on a default Now / Next / Later roadmap stays a card and warns once', () => {
  const m = parse('Now\nSearch\nQ3\nPayments');
  assert.equal(m.items.some(i => i.title === 'Q3'), true, 'still an item');
  const w = stray(m);
  assert.equal(w.length, 1);
  assert.match(w[0], /^line 3: "Q3" is not one of this roadmap's columns \(Now \/ Next \/ Later\)/);
  assert.match(w[0], /horizons:/);
});

test('a bare March on a quarters roadmap warns, naming that roadmap\'s columns', () => {
  const m = parse('horizons: Q1, Q2, Q3\nQ1\nSearch\nMarch');
  const w = stray(m);
  assert.equal(w.length, 1);
  assert.match(w[0], /"March" is not one of this roadmap's columns \(Q1 \/ Q2 \/ Q3\)/);
});

test('other temporal words warn: years, halves, months, now-ish words', () => {
  for(const t of ['Q3 2027', 'Q3 27', 'sep', 'September 2027', 'H2', 'H1 2028', '2027', 'Soon', 'backlog', 'DONE', 'Future']){
    const m = parse('Now\nSearch\n' + t);
    assert.equal(stray(m).length, 1, t);
  }
});

test('silent when the word is one of this document\'s columns', () => {
  const m = parse('horizons: Q2, Q3\nQ2\nSearch\nQ3\nPayments');
  assert.equal(stray(m).length, 0);
  assert.equal(m.items.length, 2);
});

test('silent for a title that merely starts with a period word, and for a lane-prefixed one', () => {
  const m = parse('Now\nQ3 planning offsite\nTeam: Q3\nSearch [done]\nQ3 -- note\nQ3 -> https://example.com');
  assert.equal(stray(m).length, 0);
});

test('does not double up with the near-miss column warning', () => {
  const m = parse('Now\nNext\nSearch\nNex:\nLater');
  assert.equal(stray(m).length, 0);
  assert.equal(m.warnings.filter(w => w.includes('Write "Next"')).length, 1);
});

test('a period one character from a column is another period, not a typo of it', () => {
  const m = parse('horizons: quarterly from Q1 2027 x4\nQ1 2027\nCore: A\nQ1 2028\nCore: B');
  assert.match(m.warnings.join('\n'), /line 4: "Q1 2028" is not one of this roadmap's columns/);
  for(const [axis, first, header] of [['Q1, Q2, Q3', 'Q1', 'Q4'], ['Now, Next, Later', 'Now', 'Nov'], ['monthly from Sep 2026 x8', 'Sep 2026', 'May 2027']])
    assert.equal(stray(parse('horizons: ' + axis + '\n' + first + '\nCore: A\n' + header + '\nCore: B')).length, 1, header);
  assert.equal(parse('NOW\nNew').warnings.length, 0, 'a title one letter from a column is still just a title');
});

test('a stray period written as a header is never told to become its neighbour', () => {
  for(const text of ['Q1 2027\nCore: A\nQ1 2028:\nCore: B', 'Q1 2028\nCore: B']){
    const m = parse('horizons: quarterly from Q1 2027 x4\n' + text);
    assert.match(stray(m)[0], /The tool skips the line\. To make it a column/);
    assert.doesNotMatch(m.warnings.join('\n'), /Write "Q1 2027" instead/);
    assert.ok(!m.items.some(i => /2028/.test(i.title)));
  }
});

test('a generated axis outside 2 to 8 columns says what it draws, and a full axis offers no extra column', () => {
  const long = parse('horizons: quarterly from Q1 2027 x12\nQ1 2027\nCore: A\nQ1 2029\nCore: B');
  assert.equal(long.horizons.length, 8);
  assert.match(long.warnings[0], /^line 1: horizons: a generated axis has 2–8 columns\. The tool draws 8, Q1 2027 to Q4 2028/);
  assert.doesNotMatch(stray(long)[0], /To make it a column/);
  assert.match(parse('horizons: monthly from Sep 2026 x1\nSep 2026\nCore: A').warnings[0], /The tool draws 2, Sep 2026 to Oct 2026/);
  for(const n of [2, 8]) assert.deepEqual(parse('horizons: monthly from Sep 2026 x' + n + '\nSep 2026\nCore: A').warnings, []);
});
