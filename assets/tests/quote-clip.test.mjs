import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clipQuoted, QUOTE_MAX} from '../quote-clip.js';

test('a short quotation is left alone, whatever quotes it', () => {
  for(const text of ['line 3: "Core: Resume" is not a field', 'line 3: “Core: Resume” is not a field', 'line 3: `kill: x by 2026-09-01` is odd'])
    assert.equal(clipQuoted(text), text);
});

test('a quoted source line of 20,000 characters is cut to about 60 with an ellipsis, inside its quotes', () => {
  const clipped = clipQuoted('line 5: "' + 'W'.repeat(20000) + '" is not a valid decision heading — its indented lines are ignored');
  assert.equal(clipped, 'line 5: "' + 'W'.repeat(QUOTE_MAX) + '…" is not a valid decision heading — its indented lines are ignored');
  assert.ok(clipped.length < 200);
});

test('each long quotation in one message is cut, the words around them stay', () => {
  const long = 'x '.repeat(100).trim();
  const clipped = clipQuoted('"' + long + '" appears before “' + long + '” and `' + long + '`');
  assert.equal(clipped.match(/…/g).length, 3);
  assert.ok(clipped.includes(' appears before '));
  assert.ok(clipped.length < 3 * (QUOTE_MAX + 4) + 40);
});

test('a cut lands on a word where there is one, and never leaves trailing spaces or punctuation before the ellipsis', () => {
  const clipped = clipQuoted('"' + 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho' + '"');
  assert.match(clipped, /^"[a-z ]+…"$/);
  assert.doesNotMatch(clipped, /[ ,;:.]…/);
  assert.ok(clipped.length <= QUOTE_MAX + 4);
});

test('an unmatched quote or a message with no quotes passes through unchanged', () => {
  assert.equal(clipQuoted('line 2: an odd " quote and no end'), 'line 2: an odd " quote and no end');
  assert.equal(clipQuoted(''), '');
  assert.equal(clipQuoted(undefined), '');
});
