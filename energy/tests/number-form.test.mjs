// Risk and Cycles share one decision about numbers they cannot read whole: the line is not used
// and the warning quotes what was written and the form that is read. Nothing is half-read, and
// no warning prints Infinity, NaN or an exponent the author did not write.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse as risk} from '../risk/parse.js';
import {parse as cycles} from '../cycles/parse.js';
import {decodeState} from '../cycles/state.js';
import {chances} from '../cycles/life.js';

const TOKENS = {'1e3': '1000', '9e1': '90', '1e999': 'the number out in full', '5,000': '5000', '--5': '-5', '50%%': '50%', '5k': '5000'};
const R0 = 'merchant: 60..180\n';
/* [name, line template, what must be empty afterwards] */
const RISK = [
  ['floor level', 'floor: {T}'], ['floor share', 'floor: 70 share {T}'], ['floor fee', 'floor: 70 fee {T}'],
  ['toll fixed', 'toll: {T}'], ['toll fee', 'toll: 90 fee {T}'],
  ['insure premium', 'insure: premium {T} attach 50'], ['insure attach', 'insure: premium 5 attach {T}'], ['insure limit', 'insure: premium 5 attach 50 limit {T}'],
];
for(const [tok, write] of Object.entries(TOKENS)) for(const [name, tpl] of RISK){
  if(name === 'floor share' && tok === '50%%') continue;   // covered below with the percent in the template
  test(`risk ${name} ${tok}: line not used, warning says what to write`, () => {
    const m = risk(R0 + tpl.replace('{T}', tok));
    assert.equal(m.structures.length, 0, 'the line must not be half-read: ' + JSON.stringify(m.structures[0]?.params));
    assert.ok(m.warnings.some(w => w.startsWith('line 2:') && w.includes(tok + ' cannot be read as a number. Write ' + write.split(' ')[0])), m.warnings.join(' | '));
  });
}
for(const [tok] of Object.entries(TOKENS)) for(const tpl of ['merchant: {T}..200', 'merchant: 10..{T}']){
  if(tok === '5k') continue;   // a k on a merchant range has its own wording (thousands units), tested in audit-fixes
  test(`risk ${tpl} ${tok}: the merchant line is not used and is not called missing`, () => {
    const m = risk(tpl.replace('{T}', tok) + '\nfloor: 90');
    assert.equal(m.merchant, null);
    assert.ok(m.warnings.some(w => w.includes(tok + ' cannot be read as a number')), m.warnings.join(' | '));
    assert.ok(!m.warnings.some(w => /no merchant: line/i.test(w)), 'a merchant line is there: ' + m.warnings.join(' | '));
  });
}
test('risk: floor: 70 share 50%% names the doubled percent, not a stray "%"', () => {
  const m = risk(R0 + 'floor: 70 share 50%%');
  assert.deepEqual(m.warnings.filter(w => /line 2/.test(w)).map(w => w.replace(/ — .*$/, '')), ['line 2: floor: 50%% cannot be read as a number. Write 50%. This line is not used']);
  assert.equal(risk(R0 + 'floor: 70 share 50%').structures[0].params.share, 0.5, 'the single percent reads');
});
test('risk: the no-merchant warning still appears when there really is no merchant line', () => {
  assert.ok(risk('floor: 90').warnings.some(w => /no merchant: line/i.test(w)));
});

const CBASE = {battery: 'battery: 100MW / 200MWh', spread: 'spread: 30..80', charge: 'charge: 15..40', drift: 'drift: -4..0', rte: 'rte: 85..90',
  fade: 'fade: 0.006..0.012', calendar: 'calendar: 1.0..1.8', cycles: 'cycles: 6000 over 15yr'};
const CYC = [
  ['battery MW', 'battery', 'battery: {T}MW / 200MWh'], ['battery MWh', 'battery', 'battery: 100MW / {T}MWh'],
  ['spread lo', 'spread', 'spread: {T}..80'], ['spread hi', 'spread', 'spread: 30..{T}'], ['charge', 'charge', 'charge: {T}'],
  ['drift', 'drift', 'drift: {T}'], ['rte', 'rte', 'rte: {T}'], ['fade', 'fade', 'fade: {T}'], ['calendar', 'calendar', 'calendar: {T}'],
  ['cycles budget', 'cycles', 'cycles: {T} over 15yr'], ['cycles years', 'cycles', 'cycles: 6000 over {T}yr'],
  ['second', null, 'second: {T}'], ['augment', null, 'augment: {T}'], ['discount', null, 'discount: {T}'],
];
const csrc = (key, line) => Object.entries(CBASE).filter(([k]) => k !== key).map(([, v]) => v).join('\n') + '\n' + line;
for(const [tok, write] of Object.entries(TOKENS)) for(const [name, key, tpl] of CYC){
  if(tok === '5k' && /MW|yr/.test(tpl)) continue;   // a k run into a unit word (5kMW) is read as a unit by the existing rules
  test(`cycles ${name} ${tok}: line not used, warning says what to write, reported unreadable not missing`, () => {
    const m = cycles(csrc(key, tpl.replace('{T}', tok)));
    const field = name.split(' ')[0];
    if(key === 'charge') assert.ok(m.chargeDefaulted, 'the charge line is unused, so the default stands, and says so');
    else if(key) assert.equal(m[key], null);
    else if(field !== 'discount') assert.equal(m[field], null);
    else assert.deepEqual(m.discount, {lo: 0.08, hi: 0.08});
    if(tok === '5k') assert.ok(m.warnings.some(w => /unrecognised unit "k"|wants/.test(w)), 'k on a figure is refused by the unit rule: ' + m.warnings.join(' | '));
    else assert.ok(m.warnings.some(w => w.includes(tok + ' cannot be read as a number. Write ' + write.split(' ')[0])), m.warnings.join(' | '));
    assert.ok(!m.missing.includes(key), key + ' is on a line; it is unreadable, not missing');
    if(['battery', 'spread', 'rte', 'fade', 'calendar', 'cycles'].includes(key)) assert.ok(m.unreadable.includes(key), 'unreadable lists ' + key);
  });
}
test('cycles: a model with an unreadable line is not complete, and a missing line is still missing', () => {
  const bad = cycles(csrc('battery', 'battery: 1e999MW / 200MWh'));
  assert.deepEqual(bad.missing, []); assert.deepEqual(bad.unreadable, ['battery']);
  const none = cycles(csrc('battery', ''));
  assert.deepEqual(none.missing, ['battery']); assert.deepEqual(none.unreadable, []);
});

/* the hostile set: no warning prints Infinity, NaN or an exponent */
const HOSTILE = ['1e999', '1e3', '9e1', '5,000', '£5k', '--5', '50%%', '99999999999999999999', '999999999999999', '0.0000000001', '1e-7', '-1e999', '1,5'];
const FORBID = /Infinity|NaN|e\+|\d[eE]-\d/;
test('no warning on Cycles or Risk prints Infinity, NaN or an exponent, over the hostile set', () => {
  const bad = [];
  const scan = (label, src, ws) => { for(const w of ws) if(FORBID.test(w.replace(/\b\d+(?:\.\d+)?[eE][+-]?\d+\b/g, m => src.includes(m) ? '' : m))) bad.push(label + ' → ' + w); };
  for(const t of HOSTILE){
    for(const [, key, tpl] of CYC){ const src = csrc(key, tpl.replace('{T}', t)); scan('cycles ' + tpl + ' ' + t, src, cycles(src).warnings); }
    for(const [, tpl] of RISK){ const src = R0 + tpl.replace('{T}', t); scan('risk ' + tpl + ' ' + t, src, risk(src).warnings); }
    for(const tpl of ['merchant: {T}..200', 'merchant: 10..{T}']){ const src = tpl.replace('{T}', t) + '\nfloor: 90'; scan('risk ' + tpl + ' ' + t, src, risk(src).warnings); }
  }
  // plain-digit extremes that parse: compounding must not print an exponent
  for(const src of [csrc('drift', 'drift: 900'), csrc('drift', 'drift: 99999999999999'), csrc('fade', 'fade: 99999999999999'), csrc('rte', 'rte: 99999999999999..99999999999999'),
    csrc('cycles', 'cycles: 999999999999999 over 30yr'), csrc('charge', 'charge: 999999999999999'), csrc('spread', 'spread: 1..999999999999999')])
    scan('cycles ' + src.split('\n').pop(), src, cycles(src).warnings);
  assert.deepEqual(bad, []);
});

test('an old Cycles link with a spread from zero keeps a charge price of 45% of the median spread', () => {
  const old = extra => 'battery: 100MW / 200MWh\nrte: 87%\nfade: 0.004%\ncalendar: 1.2%\ncycles: 6000 over 15 years\ndiscount: 8%\n' + extra;
  const median = chances({lo: 0, hi: 80, second: 0}).median;
  assert.equal(median, 40);
  for(const extra of ['spread: 0..80', 'spread: 0..80\ncharge: 45% of spread']){
    assert.deepEqual(cycles(old(extra)).charge, {lo: 0.45 * median, hi: 0.45 * median}, extra);
    assert.equal(decodeState({t: old(extra)}).p.charge, 20, extra + ': 18, on the page\u2019s £5 steps');
  }
  assert.equal(cycles(old('spread: 10..90')).charge.lo, 0.45 * 30, 'above zero the median is the geometric middle');
});
