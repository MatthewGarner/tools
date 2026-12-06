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

/* ---------- parameters a structure line does not read are named, and the line is not used ---------- */
const UNREAD = [
  ['floor: 70 share 80 kg', /^line 2: floor: unrecognised unit "kg", line not used\. A floor reads a level, "share N%" and "fee N"/],
  ['floor: 70 share 60 percent', /^line 2: floor: unrecognised unit "percent", line not used\./],
  ['floor: 70 shere 60%', /^line 2: floor: unrecognised "shere", line not used\. A floor reads/],
  ['toll: 95 fee 5 gbp', /^line 2: toll: unrecognised unit "gbp", line not used\. A toll reads a fixed payment and "fee N"/],
  ['toll: 95 fixd', /^line 2: toll: unrecognised "fixd", line not used\./],
  ['insure: premium 6 attach 65 limit 30 pounds', /^line 2: insure: unrecognised unit "pounds", line not used\. Cover reads "premium P", "attach A" and "limit L"/],
  ['insure: premium 6 attach 65 deductible 5', /^line 2: insure: unrecognised "deductible", line not used\./],
];
for(const [line, re] of UNREAD)
  test('unread parameter: "' + line + '" is named and the line is not used', () => {
    const m = parse('merchant: 60..180\n' + line);
    assert.ok(m.warnings.some(w => re.test(w)), m.warnings.join(' | '));
    assert.equal(m.structures.length, 0);
  });

test('unread parameter: every form accepted on purpose still reads, with no warning', () => {
  for(const line of ['floor: 70', 'floor: 70 share 60%', 'floor: 70 share 60 %', 'floor: 70 share 60% fee 5', 'floor: 70 fee 5 share 60%',
    'floor: 70 £k/MW/yr share 60%', 'toll: 95', 'toll: 95 fee 5', 'toll: 95 fee 5 "Fixed deal"', 'insure: premium 6 attach 65 limit 30',
    'insure: attach 65 premium 6', 'floor: 70 share 60% "Optimiser floor"']){
    const m = parse('merchant: 60..180\n' + line);
    assert.equal(m.structures.length, 1, line + ' ' + m.warnings.join(' | '));
    assert.ok(!m.warnings.some(w => /unrecognised/.test(w)), line + ' -> ' + m.warnings.join(' | '));
  }
  const frac = parse('merchant: 60..180\nfloor: 70 share 0.6');
  assert.equal(frac.structures.length, 1);
});
