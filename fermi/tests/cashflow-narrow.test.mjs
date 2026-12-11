/* The Cashflow artefact at phone width is laid out for that width (the page's phone bar is a relayout, not a pan):
   the drawing is as wide as it is given, every text box sits inside it, and no two text boxes touch. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulateCashflow} from '../cashflow.js';
import {renderCashflow} from '../render-cashflow.js';
import {svgTexts, svgSegments, segNearBox, boxesNear} from '../../dev/svg-geometry.mjs';

const colors = {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', accent2: '#c62', bg: '#f7f8f6', err: '#b33'};
const px = f => +String(f).match(/([\d.]+)px/)[1];
const measure = (t, f) => t.length * px(f) * 0.52;   // wider than the house face (about 0.46em)
const R = (lo, hi) => ({lo, hi});
const invest = {periods: [R(-250e3, -180e3), R(-40e3, 20e3), R(30e3, 90e3), R(60e3, 140e3)], horizon: 5, grain: 'year', rate: R(8, 12)};
const runway = {periods: [R(400e3, 400e3), R(-45e3, -25e3)], horizon: 24, grain: 'month', rate: R(0, 0)};
const geared = {periods: [R(-7.2e6, -6.8e6), ...Array(15).fill(R(880e3, 1.35e6))], horizon: 15, grain: 'year', rate: R(9, 11), debt: {dscr: 1.45, costOfDebt: 0.065, tenor: 9, sizingCase: 'central'}};
/* the page's own example with debt sized: a wide levered range puts the 0% and debt-rate gridlines close together */
const gearedWide = {...invest, debt: {dscr: 1.3, costOfDebt: 0.065, sizingCase: 'central'}};
const cases = [['invest', invest], ['runway', runway], ['geared', geared], ['geared, wide IRR range', gearedWide]];

for(const width of [366, 340, 320]) for(const [name, spec] of cases){
  test(`cashflow ${name} at ${width}px: drawn at that width, text inside it and clear of other text`, () => {
    const r = simulateCashflow(spec, {seed: 2, n: 3000});
    const svg = renderCashflow(r, spec, {colors, measure, width});
    assert.match(svg, new RegExp(`<svg[^>]* width="${width}"`), 'the drawing is as wide as the stage');
    const texts = svgTexts(svg, (t, size, wt) => measure(t, size + 'px'));
    const out = texts.filter(t => t.x0 < -0.5 || t.x1 > width + 0.5).map(t => `"${t.text.slice(0, 36)}" ${t.x0.toFixed(0)}..${t.x1.toFixed(0)}`);
    assert.deepEqual(out, [], 'text outside the drawing');
    const touching = [];
    texts.forEach((a, i) => texts.slice(i + 1).forEach(b => { if(boxesNear(a, b, 2)) touching.push(`"${a.text.slice(0, 24)}" / "${b.text.slice(0, 24)}"`); }));
    assert.deepEqual(touching, [], 'text touching text');
    const crossed = [];
    for(const {seg, a} of svgSegments(svg)) if(/stroke-dasharray="3 3"/.test(a) && seg[0][0] === seg[1][0])
      for(const t of texts) if(segNearBox(seg, t, 0)) crossed.push(`"${t.text}" under the gridline at ${seg[0][0]}`);
    assert.deepEqual(crossed, [], 'a gridline runs through a text');
  });
}

test('cashflow with a refused debt sizing wraps its reason at phone width', () => {
  const r = simulateCashflow(geared, {seed: 2, n: 3000});
  const svg = renderCashflow({...r, debt: {ok: false, reason: 'the cashflow never covers the interest in the first years at this tenor and rate'}}, geared, {colors, measure, width: 340});
  const out = svgTexts(svg, (t, size) => measure(t, size + 'px')).filter(t => t.x1 > 340.5);
  assert.deepEqual(out.map(t => t.text), []);
});

test('cashflow at the wide width is untouched by a width of 640 or more', () => {
  const r = simulateCashflow(invest, {seed: 2, n: 3000});
  assert.equal(renderCashflow(r, invest, {colors, measure, width: 700}), renderCashflow(r, invest, {colors, measure}));
});
