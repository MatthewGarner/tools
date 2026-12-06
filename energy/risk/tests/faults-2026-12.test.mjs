/* Energy faults batch 2026-12 (risk): a protection level that can never matter is said so, with the figure. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate, verdict, bindChip, bindPercent} from '../engine.js';
import {render, toMarkdown} from '../render.js';

const ctx = {colors: {bg: '#fff', card: '#fff', ink: '#111', muted: '#666', border: '#ccc', accent: '#c05621', err: '#b00', ok: '#080'},
  measure: t => String(t).length * 6.5, dark: false};
const go = doc => { const m = parse(doc); const s = simulate(m); return {m, s, v: verdict(s.rows[1], m.unit), w: m.warnings}; };

test('floor below the 5th percentile: the verdict names it, with the tool’s own binding figure', () => {
  const {s, v} = go('merchant: 60..180\nfloor: 45 share 80% fee 1');
  const pct = bindPercent(s.rows[1].bind);
  assert.equal(pct, 1);
  assert.match(v, /^The floor binds in 1% of years\. Its level sits below the low end of your range \(the 5th percentile\), so it is unlikely to matter\. You sold /);
});

test('a floor so low it never binds says never, with the same reason', () => {
  const {v} = go('merchant: 60..180\nfloor: 20');
  assert.match(v, /^The floor never binds\. Its level sits below the low end of your range \(the 5th percentile\)/);
});

test('a floor that binds in 5% of years or more reads as an ordinary trade', () => {
  for(const doc of ['merchant: 60..180\nfloor: 60 share 80%', 'merchant: 60..180\nfloor: 62', 'merchant: 60..180\nfloor: 80'])
    assert.ok(!/5th percentile/.test(go(doc).v), doc);
});

test('toll after fees below the 5th percentile is said the same way; cover in the tail is not flagged', () => {
  assert.match(go('merchant: 60..180\ntoll: 50').v, /^The toll beats merchant in 1% of years\. Its payment after fees sits below the low end of your range \(the 5th percentile\)/);
  assert.ok(!/5th percentile/.test(go('merchant: 60..180\ninsure: premium 2 attach 50 limit 20').v), 'cover is meant to sit in the tail');
});

test('the picture and the markdown carry the same sentence, and the chip agrees with it', () => {
  const {m, s, v} = go('merchant: 60..180\nfloor: 45 share 80%');
  assert.ok(toMarkdown(m, s).includes(v));
  assert.equal(bindChip(s.rows[1]), 'binds 1%');
  assert.ok(render(m, s, ctx).replace(/<[^>]+>/g, ' ').includes('5th percentile'));
});

test('the parse warning no longer claims "never" when the figure is a few percent, and does not warn at 5%', () => {
  const w = go('merchant: 60..180\nfloor: 59 share 80%').w;
  assert.ok(w.some(x => /^line 2: floor at 59 is below your P5, so it binds in under 5% of years/.test(x)) && !w.some(x => /never binds/.test(x)), w.join(' | '));
  assert.deepEqual(go('merchant: 60..180\nfloor: 62').w, []);
});
