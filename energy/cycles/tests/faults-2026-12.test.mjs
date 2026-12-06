/* Energy faults batch 2026-12 (cycles): units on every line, a split warranty, the thin-spread label. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, complete} from '../parse.js';
import {simulate} from '../engine.js';
import {render, toMarkdown} from '../render.js';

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
