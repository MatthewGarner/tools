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
  assert.equal(m.warnings.filter(w => w.includes('did you mean "Next"')).length, 1);
});
