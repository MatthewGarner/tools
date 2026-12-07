/* Energy faults batch 2026-12 (cycles): units on every line, a split warranty, the thin-spread label. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, complete} from '../parse.js';
import {simulate} from '../engine.js';
import {render, toMarkdown} from '../render.js';
import * as R from '../render.js';
import {editField} from '../edit-targets.js';
const receiptLines = (...a) => R.receiptLines(...a);

const DOC = `battery: 50MW / 100MWh
spread: 30..110
charge: 50..90
drift: -4..0 %/yr
rte: 85..88%
fade: 0.003..0.006 %/cycle
calendar: 1.0..1.8 %/yr
cycles: 5475 over 15yr`;
const swap = (line, to) => DOC.split('\n').map(l => l.startsWith(line) ? to : l).join('\n');
const N = {seed: 1, n: 400};
const ctx = {colors: {bg: '#fff', card: '#fff', ink: '#111', muted: '#666', border: '#ccc', accent: '#c05621', err: '#b00', ok: '#080'},
  measure: t => String(t).length * 6.5, dark: false};

/* ---------- fault 1: a unit the key does not read is named and the line is not used ---------- */
const WRONG = [
  ['drift', 'drift: -4 %/cycle', /drift: unrecognised unit "%\/cycle". The tool does not use this line\. .*%\/yr/],
  ['drift', 'drift: -4..0 %/day', /drift: unrecognised unit/],
  ['calendar', 'calendar: 1.0..1.8 %/cycle', /calendar: unrecognised unit "%\/cycle". The tool does not use this line/],
  ['fade', 'fade: 0.006 %/yr', /fade: unrecognised unit "%\/yr". The tool does not use this line\. .*%\/cycle/],
  ['rte', 'rte: 85..88 %/yr', /rte: unrecognised unit "%\/yr". The tool does not use this line/],
  ['rte', 'rte: 85..88 %/cycle', /rte: unrecognised unit/],
  ['battery', 'battery: 50kW / 100kWh', /battery: unrecognised unit "kW \/ kWh". The tool does not use this line\. .*MW.*MWh/],
  ['cycles', 'cycles: 5475 over 15 months', /cycles: unrecognised unit "months". The tool does not use this line\. .*years/],
  ['cycles', 'cycles: 1.5/week over 20 years', /cycles: unrecognised unit "per week". The tool does not use this line\. .*per day|\/day/],
];
for(const [key, line, re] of WRONG)
  test('units: "' + line + '" warns by name and is not used', () => {
    const m = parse(swap(key, line));
    assert.ok(m.warnings.some(w => re.test(w)), m.warnings.join(' | '));
    assert.ok(m.unreadable.includes(key) || key === 'drift' || key === 'second', 'a required key refused this way is unreadable (its line is there)');
    if(key === 'drift') assert.equal(m.drift, null);
  });

test('units: second and discount refuse a rate unit too', () => {
  for(const line of ['second: 35..60 %/cycle', 'discount: 8 %/cycle'])
    assert.ok(parse(DOC + '\n' + line).warnings.some(w => /unrecognised unit/.test(w)), line);
});

test('units: every form accepted on purpose still reads, with no warning from the unit check', () => {
  const ok = [
    'drift: -4..0', 'drift: -4..0 %', 'drift: -4..0 %/yr', 'drift: -4..0 % / year',
    'calendar: 1..1.8', 'calendar: 1..1.8 %', 'calendar: 1..1.8 %/yr',
    'fade: 0.006', 'fade: 0.006 %', 'fade: 0.006 %/cycle', 'fade: 20% over 6000 cycles', 'fade: 80% at 6000 cycles',
    'rte: 85..88', 'rte: 85..88%', 'rte: 0.88', 'discount: 8 %/yr', 'discount: 7..10%',
    'cycles: 6000 over 15 years', 'cycles: 1.5/day over 20 years', 'cycles: 1.5 per day over 20 years',
    'battery: 0.05GW / 0.1GWh',
  ];
  for(const line of ok){
    const key = line.split(':')[0];
    const m = parse(swap(key, line));
    assert.ok(!m.warnings.some(w => /unrecognised unit|must be like/.test(w)), line + ' -> ' + m.warnings.join(' | '));
    assert.ok(!m.missing.includes(key), line);
  }
});

/* ---------- fault 2: a datasheet rate and a separate warranty read as the equivalent total ---------- */
const withPair = (cyclesLine, warrantyLine) =>
  DOC.split('\n').map(l => l.startsWith('cycles') ? [cyclesLine, warrantyLine].filter(Boolean).join('\n') : l).join('\n');

test('warranty: "cycles: 1.5/day" with "warranty: 20 years" reads as 1.5 x 365 x 20 over 20 years', () => {
  const m = parse(withPair('cycles: 1.5/day', 'warranty: 20 years'));
  assert.deepEqual({budget: m.cycles.budget, years: m.cycles.years, perDay: m.cycles.perDay}, {budget: 10950, years: 20, perDay: 1.5});
  assert.ok(complete(m), JSON.stringify(m.missing) + m.warnings.join('|'));
  assert.ok(!m.warnings.some(w => /warranty|needs a term/.test(w)), m.warnings.join(' | '));
  /* the same model as the one-line form */
  const one = parse(withPair('cycles: 1.5/day over 20 years'));
  assert.deepEqual(m.cycles, {...one.cycles, readAs: m.cycles.readAs, fromWarranty: true});
  assert.equal(simulate(m, N).threshold.p50, simulate(one, N).threshold.p50);
});

test('warranty: the order of the two lines does not matter, and year spellings all work', () => {
  const a = parse(withPair('warranty: 20 yrs', 'cycles: 1.5/day'));
  assert.equal(a.cycles.budget, 10950);
  for(const u of ['20 year', '20yr', '20 Years'])
    assert.equal(parse(withPair('cycles: 1.5/day', 'warranty: ' + u)).cycles.years, 20, u);
});

test('warranty: the receipt and the markdown say how the pair was read', () => {
  const m = parse(withPair('cycles: 1.5/day', 'warranty: 20 years'));
  assert.equal(m.cycles.readAs, '1.5 cycles a day × 365 days × 20 years = 10,950 cycles over 20 years');
  const out = simulate(m, N);
  assert.ok(toMarkdown(m, out).includes(m.cycles.readAs));
  assert.ok(receiptLines(m, 'x\ncycles: 1.5/day\nwarranty: 20 years').includes('Read as: ' + m.cycles.readAs));
  assert.ok(!receiptLines(parse(DOC), DOC).some(l => /^Read as/.test(l)), 'a plain total needs no note');
});

test('warranty: one of the pair alone warns with what is missing', () => {
  const rate = parse(withPair('cycles: 1.5/day'));
  assert.ok(rate.warnings.some(w => /^line 8: cycles: 1\.5\/day needs a term.*warranty:/.test(w)), rate.warnings.join(' | '));
  assert.ok(rate.unreadable.includes('cycles'));
  const only = parse(withPair('', 'warranty: 20 years'));
  assert.ok(only.warnings.some(w => /warranty: 20 years has no cycles line to go with it.*cycles: 1\.5\/day/.test(w)), only.warnings.join(' | '));
  assert.ok(only.missing.includes('cycles'));
});

test('warranty: a full cycles line keeps its own term and the warranty line says it is not used', () => {
  const m = parse(withPair('cycles: 6000 over 15yr', 'warranty: 20 years'));
  assert.deepEqual(m.cycles, {budget: 6000, years: 15});
  assert.ok(m.warnings.some(w => /warranty: .*not used.*15 years/.test(w)), m.warnings.join(' | '));
});

test('warranty: a bad unit or a term under a year is named', () => {
  assert.ok(parse(withPair('cycles: 1.5/day', 'warranty: 20 months')).warnings.some(w => /warranty: unrecognised unit "months". The tool does not use this line/.test(w)));
  assert.ok(parse(withPair('cycles: 1.5/day', 'warranty: 20')).warnings.some(w => /warranty needs a term in years/.test(w)));
  const short = parse(withPair('cycles: 1.5/day', 'warranty: 0.2 years'));
  assert.ok(short.refused.length > 0);
});

test('warranty: with the pair read, the pill for the year count edits the warranty line', () => {
  const text = withPair('cycles: 1.5/day', 'warranty: 20 years');
  const m = parse(text);
  const svg = render(m, simulate(m, N), ctx, {edit: true});
  assert.ok(svg.includes('10,950') && svg.includes('(1.5/day)'));
  assert.equal(editField('warranty: 20 years', 'warrantyYears', '15'), 'warranty: 15 years');
});

/* ---------- fault 3: the "don’t cycle" label sits clear of every mark ---------- */
const attr = (tag, a) => { const r = tag.match(new RegExp('\\s' + a + "='([^']*)'")) || tag.match(new RegExp('\\s' + a + '="([^"]*)"')); return r ? r[1] : null; };
function marks(svg){
  const out = [];
  for(const t of svg.match(/<text [^>]*>[^<]*<\/text>/g) || []){
    const size = +attr(t, 'font-size'), s = t.replace(/<[^>]+>/g, ''), w = ctx.measure(s) * size / 11;
    const x = +attr(t, 'x'), anchor = attr(t, 'text-anchor');
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    out.push({kind: 'text', s, x0, x1: x0 + w, y0: +attr(t, 'y') - size * 0.8, y1: +attr(t, 'y') + size * 0.2});
  }
  for(const l of svg.match(/<line [^>]*\/>/g) || []){
    const sw = +attr(l, 'stroke-width') || 1;
    out.push({kind: 'line', s: 'line', x0: Math.min(+attr(l, 'x1'), +attr(l, 'x2')) - sw / 2, x1: Math.max(+attr(l, 'x1'), +attr(l, 'x2')) + sw / 2,
      y0: Math.min(+attr(l, 'y1'), +attr(l, 'y2')), y1: Math.max(+attr(l, 'y1'), +attr(l, 'y2'))});
  }
  for(const r of svg.match(/<rect [^>]*height='8'[^>]*\/>/g) || [])   // the belief whisker
    out.push({kind: 'whisker', s: 'whisker', x0: +attr(r, 'x'), x1: +attr(r, 'x') + +attr(r, 'width'), y0: +attr(r, 'y'), y1: +attr(r, 'y') + 8});
  return out;
}
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const THIN = ['5..15', '10..30', '20..45', '3..9'];
for(const [label, width] of [['1200 canonical', undefined], ['1280 slide', 1280], ['375', 375], ['390', 390]])
  for(const sp of THIN)
    test('don’t cycle: label clear of every mark, spread ' + sp + ' at ' + label, () => {
      const m = parse(swap('spread', 'spread: ' + sp));
      const out = simulate(m, N);
      for(const dark of [false, true]){
        const svg = render(m, out, {...ctx, dark, width, slide: width === 1280});
        const all = marks(svg), me = all.filter(k => k.s === 'don’t cycle');
        assert.equal(me.length, 1, 'label drawn once');
        const W = +attr(svg.match(/<svg [^>]*>/)[0], 'width');
        assert.ok(me[0].x0 >= 24 && me[0].x1 <= W - 24, 'label inside the card: ' + me[0].x0 + '..' + me[0].x1);
        for(const k of all) if(k !== me[0] && hit(me[0], k))
          assert.fail('label (' + me[0].x0.toFixed(0) + '..' + me[0].x1.toFixed(0) + ') meets ' + k.kind + ' "' + k.s + '" (' + k.x0.toFixed(0) + '..' + k.x1.toFixed(0) + ')');
      }
    });

/* ---------- thousands separators: the pills agree with the receipt and warnings ("10,950", not "10950") ---------- */
test('pills: the cycle budget, MW and MWh carry thousands separators, and editing still hands over the bare number', () => {
  const m = parse(swap('cycles', 'cycles: 5475 over 15yr').replace('battery: 50MW / 100MWh', 'battery: 1200MW / 2400MWh'));
  const svg = render(m, simulate(m, N), ctx, {edit: true});
  const text = svg.replace(/<[^>]+>/g, '|');
  assert.ok(text.includes('budget 5,475'), 'budget pill');
  assert.ok(text.includes('1,200MW') && text.includes('2,400MWh'), 'battery pills');
  assert.ok(svg.includes("data-raw='5475'") && svg.includes("data-raw='1200'"), 'the edit target keeps the bare number');
  const pair = parse(withPair('cycles: 1.5/day', 'warranty: 20 years'));
  assert.ok(render(pair, simulate(pair, N), ctx).replace(/<[^>]+>/g, '|').includes('budget 10,950 (1.5/day)'));
  assert.ok(!/budget \d{4,}/.test(text), 'no four-digit budget left bare');
});

/* ---------- a yearly fade figure is calendar fade ---------- */
test('fade given per year: the warning sends a yearly figure to calendar:', () => {
  for(const unit of ['%/yr', '%/year', '% / yr']){
    const m = parse(swap('fade', 'fade: 1.5 ' + unit));
    const w = m.warnings.find(x => /^line 6: fade: unrecognised unit/.test(x));
    assert.ok(w && /a yearly figure is calendar fade: write it on the calendar: line, for example calendar: 1.5 %\/yr/i.test(w), unit + ' -> ' + m.warnings.join(' | '));
    assert.ok(m.unreadable.includes('fade'));
  }
  /* a unit that is not a year gets only the per-cycle advice */
  assert.ok(!/calendar/.test(parse(swap('fade', 'fade: 1.5 %/day')).warnings.join(' | ')));
});

/* ---------- polish 2026-12: a rate + warranty pair edits its total on the canvas ---------- */
import {pairBudgetEdit} from '../edit-targets.js';
const applyPair = (text, value) => {
  const e = pairBudgetEdit(text, value);
  const lines = text.split('\n');
  lines[e.line] = e.next;
  if(e.remove != null) lines.splice(e.remove, 1);
  return lines.join('\n');
};
test('pair: the budget pill of a rate + warranty pair edits; the source states the same total, with no warning, and edits again', () => {
  const text = withPair('cycles: 1.5/day   // datasheet', 'warranty: 20 years');
  const m = parse(text);
  const svg = render(m, simulate(m, N), ctx, {edit: true});
  assert.ok(/data-field='budget'/.test(svg), 'the budget pill is an edit target');
  const next = applyPair(text, '9000');
  const m2 = parse(next);
  assert.equal(m2.cycles.budget, 9000);
  assert.equal(m2.cycles.years, 20);
  assert.equal(m2.cycles.fromWarranty, undefined);
  assert.deepEqual(m2.warnings, []);
  assert.ok(/cycles: 9000 over 20yr\s+\/\/ datasheet/.test(next), next);
  assert.ok(!/warranty/.test(next));
  const again = next.split('\n').map(l => l.startsWith('cycles') ? editField(l, 'budget', '8000') : l).join('\n');
  assert.equal(parse(again).cycles.budget, 8000);
  assert.deepEqual(parse(again).warnings, []);
  assert.equal(pairBudgetEdit(swap('cycles', 'cycles: 6000 over 15yr'), '5000'), null, 'not a pair: nothing to do');
});

test('range pills group thousands like the single-value pills, and still hand the bare number to the editor', () => {
  const m = parse(swap('spread', 'spread: 1200..2500'));
  const svg = render(m, simulate(m, N), ctx, {edit: true});
  const t = svg.replace(/<[^>]+>/g, '|');
  assert.ok(t.includes('1,200') && t.includes('2,500'), 'grouped on the canvas');
  assert.ok(/data-raw='1200'[^>]*data-field='spreadLo'/.test(svg) && /data-raw='2500'[^>]*data-field='spreadHi'/.test(svg), 'bare in the edit target');
});
