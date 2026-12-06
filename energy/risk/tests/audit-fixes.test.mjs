/* Energy audit 2026-12: the false sentences, refused-but-reasonable input and missing warnings
   found in /risk (items R1-R7, C10 and C11 for this tool). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '../parse.js';
import * as engine from '../engine.js';
import {simulate, verdict, fmtUnit} from '../engine.js';
import {render, toMarkdown} from '../render.js';
import {editField} from '../edit-targets.js';

const LEAVES_OUT = engine.LEAVES_OUT || [];
const M = '£k/MW/yr';
const ctx = {colors: {bg: '#fff', card: '#fff', ink: '#111', muted: '#666', border: '#ccc', accent: '#c05621', err: '#b00', ok: '#080'},
  measure: t => String(t).length * 6.5, dark: false};
const flat = svg => svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const run = doc => { const m = parse(doc); return {m, s: simulate(m), w: m.warnings}; };
const row = (doc, i = 1) => { const {s} = run(doc); return s.rows[i]; };

/* ---------- R1 ---------- */
test('R1: insure with limit 0 warns, and the verdict says the cover never pays and costs its premium', () => {
  const {m, s, w} = run('merchant: 40..110\ninsure: premium 4 attach 50 limit 0');
  assert.ok(w.some(x => /^line 2: .*limit 0 can never pay/.test(x)), w.join('|'));
  const v = verdict(s.rows[1], M);
  assert.match(v, /^Cover never pays\. The £4k\/MW\/yr premium buys nothing/);
  assert.ok(!/expected payout|£0k/.test(v), v);
  assert.equal(s.rows[1].bind, null, 'no "binds" chip for cover that cannot pay');
  assert.ok(!/binds \d/.test(flat(render(m, s, ctx))));
});

test('R1: a negative limit is clamped to 0 with a warning', () => {
  const {m, w} = run('merchant: 40..110\ninsure: premium 4 attach 50 limit -5');
  assert.equal(m.structures[0].params.limit, 0);
  assert.ok(w.some(x => /negative limit/.test(x)));
});

/* ---------- R2 ---------- */
test('R2: a floor with a 0% share is a toll: it warns and the verdict does not say it binds', () => {
  const {m, s, w} = run('merchant: 40..110\nfloor: 60 share 0%');
  assert.ok(w.some(x => /^line 2: .*0% share keeps none of the upside.*fixed 60 \(a toll\)/.test(x)), w.join('|'));
  const v = verdict(s.rows[1], M);
  assert.ok(!/binds/.test(v), v);
  assert.match(v, /^This floor keeps none of the upside, so it is a fixed £60k\/MW\/yr \(a toll\)\./);
  assert.equal(s.rows[1].bind, null);
  assert.ok(!/binds \d/.test(flat(render(m, s, ctx))));
});

test('R2: with a fee the fixed payment is net of it', () => {
  const {w, s} = run('merchant: 40..110\nfloor: 60 share 0% fee 5');
  assert.ok(w.some(x => /fixed 55 \(a toll\)/.test(x)), w.join('|'));
  assert.match(verdict(s.rows[1], M), /fixed £55k\/MW\/yr/);
});

/* ---------- R3 ---------- */
test('R3: toll honesty checks mirror the floor checks (above P95, at or below P5)', () => {
  const hi = run('merchant: 40..110\ntoll: 130').w;
  assert.ok(hi.some(x => /^line 2: toll at 130 is above your P95 — it always beats merchant/.test(x)), hi.join('|'));
  const eq = run('merchant: 40..110\ntoll: 110').w;
  assert.ok(eq.some(x => /above your P95/.test(x)), 'same >= threshold as the floor check');
  const lo = run('merchant: 40..110\ntoll: 30').w;
  assert.ok(lo.some(x => /^line 2: toll at 30 is below your P5, so it beats merchant in under 5% of years/.test(x)), lo.join('|'));
  assert.ok(run('merchant: 40..110\ntoll: 40').w.some(x => /at your P5/.test(x)), 'same <= threshold as the floor check');
  assert.deepEqual(run('merchant: 40..110\ntoll: 75').w, []);
});

test('R3: the toll check uses the payment after its fee, because that is what beats merchant', () => {
  assert.deepEqual(run('merchant: 40..110\ntoll: 115 fee 20').w, []);
  assert.ok(run('merchant: 40..110\ntoll: 115 fee 2').w.some(x => /above your P95/.test(x)));
});

/* ---------- R4 ---------- */
test('R4: attach above P95 says it pays in almost every year (a fixed transfer, not cover)', () => {
  const w = run('merchant: 40..110\ninsure: premium 4 attach 120 limit 20').w;
  assert.ok(w.some(x => /attach at 120 is above your P95 — it pays in almost every year, so it is a fixed transfer, not cover/.test(x)), w.join('|'));
  assert.ok(!w.some(x => /median/.test(x)));
});

test('R4: the median test uses the fitted median, not the midpoint of lo and hi', () => {
  /* 40..110 fits a lognormal whose median is sqrt(40*110) = 66.3; the midpoint is 75 */
  assert.ok(run('merchant: 40..110\ninsure: premium 4 attach 70 limit 20').w.some(x => /insures the median year/.test(x)), '70 is above the fitted median');
  assert.ok(!run('merchant: 40..110\ninsure: premium 4 attach 60 limit 20').w.some(x => /median/.test(x)));
  /* a range reaching zero is fitted as a normal: its median IS the midpoint */
  assert.ok(!run('merchant: 0..100\ninsure: premium 4 attach 40 limit 20').w.some(x => /median/.test(x)));
  assert.ok(run('merchant: 0..100\ninsure: premium 4 attach 55 limit 20').w.some(x => /median/.test(x)));
});

/* ---------- R5 and R7: one rounded figure, honest extremes ---------- */
test('R5: toll 0 never beats merchant; extremes read as never / every year, not "in almost never"', () => {
  const v = verdict(row('merchant: 40..110\ntoll: 0'), M);
  assert.match(v, /^The toll never beats merchant\./);
  assert.ok(!/in almost never|in never/.test(v));
});

test('R5: a toll above the whole range beats merchant in 99% of years (as its chip says), not "10 years in 10"', () => {
  const v = verdict(row('merchant: 40..110\ntoll: 130'), M);
  assert.match(v, /^The toll beats merchant in 99% of years\./);
  assert.ok(!/ in 10(?![\d%])/.test(v));
  assert.match(verdict({kind: 'toll', bind: {p: 0.998, lo: 0.998, hi: 0.998, sensitive: false}, params: {fixed: 1, fee: 0}, trade: {upsideSold: 1, downsideBought: 1, fees: 0, typicalDelta: 1, worstDelta: 1}}, M), /^The toll beats merchant in almost every year\./);
});

test('R5: a binding share of exactly 100% says every year; exactly 0 says never', () => {
  const fake = (kind, p) => ({kind, bind: {p, lo: p, hi: p, sensitive: false, tailCheck: true},
    trade: {upsideSold: 1, downsideBought: 2, fees: 0, typicalDelta: 1, worstDelta: 1}, params: {level: 5, share: 1, fee: 0, limit: 10}});
  assert.match(verdict(fake('floor', 1), M), /^The floor binds in every year\./);
  assert.match(verdict(fake('floor', 0), M), /^The floor never binds\./);
  assert.match(verdict(fake('insure', 1), M), /^Cover pays in every year\./);
  assert.match(verdict(fake('insure', 0), M), /^Cover never pays\./);
  assert.match(verdict(fake('insure', 0.002), M), /^Cover almost never pays\./);
});

test('R7: the chip and the verdict state the same percentage, from one rounded figure', () => {
  for(const doc of ['merchant: 40..110\nfloor: 45 share 80%', 'merchant: 60..180\ntoll: 95', 'merchant: 40..110\ninsure: premium 4 attach 50 limit 20']){
    const {m, s} = run(doc);
    const r = s.rows[1];
    const text = flat(render(m, s, ctx));
    const v = verdict(r, M);
    if(r.bind.sensitive){
      const c = text.match(/(?:binds|beats merchant) (\d+)–(\d+)%/);
      assert.ok(c, 'sensitive chip: ' + doc);
      assert.ok(v.includes(c[1] + '%–' + c[2] + '% of years'), doc + ' → ' + v);
      continue;
    }
    const chip = text.match(/(?:binds|beats merchant) (\d+)%/);
    assert.ok(chip, doc);
    assert.match(v, new RegExp('in ' + chip[1] + '% of years'), doc + ' → ' + v);
    assert.ok(!/ in 10(?![\d%])/.test(v), v);
  }
});

test('R7: the merchant diamond is labelled as the median (P50) on the page and the canvas', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /class="method">[^<]*diamond[^<]*median \(P50\)/);
  const {m, s} = run('merchant: 40..110\ntoll: 75');
  assert.match(flat(render(m, s, ctx)), /diamond = median \(P50\)/);
});

/* ---------- R6 ---------- */
test('R6: natural spellings of the merchant range are read', () => {
  for(const body of ['40..110', '40..110 £k/MW/yr', '£40..£110', '£40..£110 £k/MW/yr', '40 to 110', '40–110', '40 – 110', '40—110', '40.5..110']){
    const m = parse('merchant: ' + body);
    assert.ok(m.merchant, body);
    assert.equal(m.merchant.hi, 110, body);
    assert.deepEqual(m.warnings, [], body);
  }
  assert.equal(parse('merchant: 40.5..110').merchant.lo, 40.5);
});

test('R6: a unit that differs from unit: is a warning and the line is not used', () => {
  const m = parse('unit: £/kW/yr\nmerchant: 40..110 £k/MW/yr');
  assert.equal(m.merchant, null);
  assert.ok(m.warnings.some(w => /^line 2: merchant is in £k\/MW\/yr but unit: says £\/kW\/yr, line not used/.test(w)), m.warnings.join('|'));
  const order = parse('merchant: 40..110 £k/MW/yr\nunit: £/kW/yr');
  assert.equal(order.merchant, null, 'unit: may come after the merchant line');
  assert.ok(parse('unit: £/kW/yr\nmerchant: 40..110 £/kW/yr').merchant);
});

test('R6/E-R5: 40k..110k is read as 40..110 when the unit is already thousands, with ONE warning in the author’s own numbers', () => {
  const m = parse('merchant: 45k..130k');
  assert.deepEqual({lo: m.merchant.lo, hi: m.merchant.hi}, {lo: 45, hi: 130});
  assert.deepEqual(m.warnings, ['line 1: merchant 45k..130k read as 45..130, because the unit is already thousands (£k/MW/yr)']);
  const two = parse('title: x\nmerchant: 45k to 130k');
  assert.deepEqual(two.warnings, ['line 2: merchant 45k to 130k read as 45..130, because the unit is already thousands (£k/MW/yr)']);
  assert.ok(parse('merchant: £45k..£130k').merchant);
});

test('E-R5: when the unit is not thousands the refusal stays, in the author’s own numbers; one k alone is refused with one warning', () => {
  const other = parse('unit: £/kW/yr\nmerchant: 45k..130k');
  assert.equal(other.merchant, null);
  assert.equal(other.warnings.length, 1, other.warnings.join('|'));
  assert.match(other.warnings[0], /^line 2: merchant wants a 90% range like 60\.\.180; 45k\.\.130k carries a k, but the unit \(£\/kW\/yr\) is not in thousands/);
  const one = parse('merchant: 45..130k');
  assert.equal(one.merchant, null);
  assert.equal(one.warnings.length, 1, one.warnings.join('|'));
  assert.match(one.warnings[0], /45\.\.130k/);
  assert.ok(!/40|110/.test(one.warnings[0] + other.warnings[0]), 'never quotes numbers the author did not type');
});

test('R6: the editor’s on-canvas rewrite still finds both numbers in the new spellings', () => {
  assert.equal(editField('merchant: 40 to 110', 'merchantHi', '120'), 'merchant: 40 to 120');
  assert.equal(editField('merchant: £40..£110', 'merchantLo', '50'), 'merchant: £50..£110');
});

/* ---------- money (common rule) ---------- */
test('money: negative amounts print −£30, never £-30; axis minus is a true minus', () => {
  assert.equal(fmtUnit(-30, '£k/MW/yr'), '−£30k/MW/yr');
  assert.equal(fmtUnit(-2500, '£k/MW/yr'), '−£2.5m/MW/yr');
  assert.equal(fmtUnit(30, '£k/MW/yr'), '£30k/MW/yr');
  assert.equal(fmtUnit(-1e-12, '£k'), '£0k');
  assert.equal(fmtUnit(-5, 'MWh'), '−5 MWh');
  const {m, s} = run('merchant: -20..60\ntoll: 10');
  const svg = render(m, s, ctx);
  assert.ok(!/>-\d/.test(svg), 'no ASCII-hyphen negative in a drawn label');
});

/* ---------- C11 ---------- */
test('C11: markdown has "What this leaves out" from the page’s own strings; the page carries them', () => {
  const {m, s} = run('merchant: 40..110\ntoll: 75');
  const md = toMarkdown(m, s);
  const at = md.indexOf('### What this leaves out');
  assert.ok(at > 0, md);
  assert.ok(LEAVES_OUT.length >= 4);
  for(const x of LEAVES_OUT) assert.ok(md.slice(at).includes('- ' + x), x);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const text = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  for(const x of LEAVES_OUT) assert.ok(text.includes(x), 'not on the page: ' + x);
});

/* ---------- Polish 2026-12: what P5 and P95 are, said on the canvas and in every export ---------- */
test('P5/P95: the canvas and the markdown say what the merchant ends are, in the engine\'s own terms', () => {
  const key = engine.RANGE_KEY;
  assert.match(key || '', /P5.*P95/, 'engine owns one sentence');
  assert.match(key, /one year in 20/);
  const {m, s} = run('merchant: 40..110\ntoll: 75');
  for(const w of [1200, 390]){
    const t = flat(render(m, s, {...ctx, width: w}));
    assert.ok(t.includes(key), 'width ' + w + ': ' + t.slice(-300));
  }
  assert.ok(toMarkdown(m, s).includes(key), 'markdown');
});

test('phone: the verdict band keeps a readable measure beside its accent bar (a line holds 28 characters or more)', () => {
  const {m, s} = run('merchant: 60..180\nfloor: 70 share 60% fee 5\ntoll: 95');
  const real = t => String(t).length * 8;   // 16px Helvetica is about 8px a character
  for(const width of [342, 358, 390]){
    const svg = render(m, s, {...ctx, measure: real, width});
    const lines = [...svg.matchAll(/<text [^>]*font-size="16"[^>]*>([^<]*)<\/text>/g)].map(x => x[1]);
    assert.ok(lines.length >= 2, 'verdict drawn at ' + width);
    const longest = Math.max(...lines.map(l => l.length));
    assert.ok(longest >= 28, 'longest line at ' + width + ' is ' + longest + ' characters: ' + lines.join(' / '));
  }
});
