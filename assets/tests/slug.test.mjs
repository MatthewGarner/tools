import {test} from 'node:test';
import assert from 'node:assert/strict';
// app-common.js builds a canvas context when it loads; a stub is enough to import slugify.
globalThis.document = {createElement: () => ({getContext: () => ({})})};
const {slugify} = await import('../app-common.js');
const bytes = s => new TextEncoder().encode(s).length;

test('slugify: ordinary titles are unchanged', () => {
  assert.equal(slugify('Pricing decision, Q3!', 'x'), 'pricing-decision-q3');
  assert.equal(slugify('', 'fallback'), 'fallback');
});

test('slugify: a long Latin title is capped at 80 bytes, never ending on a hyphen', () => {
  const s = slugify('word '.repeat(400), 'x');
  assert.ok(bytes(s) <= 80, String(bytes(s)));
  assert.ok(!s.endsWith('-') && !s.startsWith('-'));
  assert.ok(s.length > 60);
});

test('slugify: CJK and emoji titles cannot lengthen a name, and give the fallback when nothing is left', () => {
  assert.equal(slugify('決定'.repeat(300), 'decision'), 'decision');
  assert.equal(slugify('🙂'.repeat(500), 'decision'), 'decision');
  const mixed = slugify('決定 plan ' + '🙂 step '.repeat(100), 'x');
  assert.ok(bytes(mixed) <= 80);
  assert.match(mixed, /^[a-z0-9-]+$/);
});
