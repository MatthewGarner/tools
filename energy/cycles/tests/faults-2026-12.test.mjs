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
  ['drift', 'drift: -4 %/cycle', /drift: unrecognised unit "%\/cycle", line not used\. .*%\/yr/],
  ['drift', 'drift: -4..0 %/day', /drift: unrecognised unit/],
  ['calendar', 'calendar: 1.0..1.8 %/cycle', /calendar: unrecognised unit "%\/cycle", line not used/],
  ['fade', 'fade: 0.006 %/yr', /fade: unrecognised unit "%\/yr", line not used\. .*%\/cycle/],
  ['rte', 'rte: 85..88 %/yr', /rte: unrecognised unit "%\/yr", line not used/],
  ['rte', 'rte: 85..88 %/cycle', /rte: unrecognised unit/],
  ['battery', 'battery: 50kW / 100kWh', /battery: unrecognised unit "kW \/ kWh", line not used\. .*MW.*MWh/],
  ['cycles', 'cycles: 5475 over 15 months', /cycles: unrecognised unit "months", line not used\. .*years/],
  ['cycles', 'cycles: 1.5/week over 20 years', /cycles: unrecognised unit "per week", line not used\. .*per day|\/day/],
];
for(const [key, line, re] of WRONG)
  test('units: "' + line + '" warns by name and is not used', () => {
    const m = parse(swap(key, line));
    assert.ok(m.warnings.some(w => re.test(w)), m.warnings.join(' | '));
    assert.ok(m.missing.includes(key) || key === 'drift' || key === 'second', 'a required key refused this way counts as missing');
    if(key === 'drift') assert.equal(m.drift, null);
  });

test('units: second and discount refuse a rate unit too', () => {
  for(const line of ['second: 35..60 %/cycle', 'discount: 8 %/yr'])
    assert.ok(parse(DOC + '\n' + line).warnings.some(w => /unrecognised unit/.test(w)), line);
});

test('units: every form accepted on purpose still reads, with no warning from the unit check', () => {
  const ok = [
    'drift: -4..0', 'drift: -4..0 %', 'drift: -4..0 %/yr', 'drift: -4..0 % / year',
    'calendar: 1..1.8', 'calendar: 1..1.8 %', 'calendar: 1..1.8 %/yr',
    'fade: 0.006', 'fade: 0.006 %', 'fade: 0.006 %/cycle', 'fade: 20% over 6000 cycles', 'fade: 80% at 6000 cycles',
    'rte: 85..88', 'rte: 85..88%', 'rte: 0.88',
    'cycles: 6000 over 15 years', 'cycles: 1.5/day over 20 years', 'cycles: 1.5 per day over 20 years',
    'battery: 0.05GW / 0.1GWh',
  ];
  for(const line of ok){
    const key = line.split(':')[0];
    const m = parse(swap(key, line));
    assert.ok(!m.warnings.some(w => /unrecognised unit|wants/.test(w)), line + ' -> ' + m.warnings.join(' | '));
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
  assert.ok(rate.missing.includes('cycles'));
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
  assert.ok(parse(withPair('cycles: 1.5/day', 'warranty: 20 months')).warnings.some(w => /warranty: unrecognised unit "months", line not used/.test(w)));
  assert.ok(parse(withPair('cycles: 1.5/day', 'warranty: 20')).warnings.some(w => /warranty wants a term in years/.test(w)));
  const short = parse(withPair('cycles: 1.5/day', 'warranty: 0.2 years'));
  assert.ok(short.refused.length > 0);
});

test('warranty: with the pair read, the pill for the year count edits the warranty line', () => {
  const text = withPair('cycles: 1.5/day', 'warranty: 20 years');
  const m = parse(text);
  const svg = render(m, simulate(m, N), ctx, {edit: true});
  assert.ok(svg.includes('10950') && svg.includes('(1.5/day)'));
  assert.equal(editField('warranty: 20 years', 'warrantyYears', '15'), 'warranty: 15 years');
});
