import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, displayTitle, TITLE_MAX} from '../parse.js';
import {BLANK} from '../starter.js';
import {renderOverlay} from '../render-overlay.js';
import {sessionStats, markdownSummary} from '../engine.js';

const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33',
  status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'}}, measure: t => t.length * 7};

test('the blank start is one question, anonymous, no title line, no warnings', () => {
  const m = parse(BLANK);
  assert.equal(m.warnings.length, 0);
  assert.equal(m.title, '');
  assert.equal(m.names, false);
  assert.deepEqual(m.questions.map(q => [q.text, q.type]), [['Your question', 'prob']]);
  assert.ok(!/^title\s*:/mi.test(BLANK));
});

test('without a title, the first question names the session; a title still wins', () => {
  assert.equal(displayTitle(parse('Will Lantern ship in March? :: prob')), 'Will Lantern ship in March?');
  assert.equal(displayTitle(parse('title: Q3 review\nA :: prob')), 'Q3 review');
  assert.equal(displayTitle(parse('')), 'Group estimates');
  assert.equal(displayTitle(parse(''), 'gauge'), 'gauge');
});

test('a long first question is shortened at a word boundary, never mid-word', () => {
  const long = 'How many weeks will it take the Lantern team to migrate every reading list to the new storage layer without downtime';
  const t = displayTitle(parse(long + ' :: range weeks'));
  assert.ok(t.length <= TITLE_MAX);
  assert.ok(t.endsWith('…'));
  assert.ok(long.startsWith(t.slice(0, -1)));
  assert.equal(long.slice(t.length - 1, t.length), ' ');   // the cut fell on a space
});

test('exports of an untitled session use the question, not "Gauge the room" or "Gauge session"', () => {
  const m = parse(BLANK);
  const stats = sessionStats(m, [{values: [60]}, {values: [70]}, {values: [65]}]);
  const svg = renderOverlay(m, stats, ctx);
  assert.match(svg, />Your question<\/text>/);
  assert.ok(!svg.includes('Gauge the room'));
  assert.match(markdownSummary(m, stats), /^# Your question\n/);
  assert.doesNotMatch(svg + markdownSummary(m, stats), /Untitled/i);
});
