/* The three Fermi exports (distribution, driver tree, cashflow) share one outer padding, and the cashflow carries the model's title
   above its kicker as the other two do. Margins are read from each drawing: the leftmost and rightmost ink against the artboard. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderResultCard, RESULT_CW} from '../result-card.js';
import {renderDriverTree} from '../render-driver.js';
import {renderCashflow} from '../render-cashflow.js';
import {simulateCashflow} from '../cashflow.js';
import {histLayout} from '../histlayout.js';
import {tokenize, parse, collectVars, simulateModel, computeSensitivity} from '../engine.js';
import {svgTexts, svgRects} from '../../dev/svg-geometry.mjs';
import '../face-house.js';

const colors = {card: '#fff', ink: '#111', muted: '#555', border: '#ccc', accent: '#2a55d6', accent2: '#c62', bg: '#f7f8f6', err: '#c33'};
const measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 12) * 0.55);
const wm = (t, size) => t.length * size * 0.55;
const ctx = {colors, measure, intent: 'native'};
const sorted = Array.from({length: 2000}, (_, i) => 50 + (i / 2000) * 400);
const card = renderResultCard({question: 'How many piano tuners does Chicago need?', unit: 'tuners', formula: 'a * b', p10: 78, p50: 183, p90: 430,
  p10Text: '78', p50Text: '183', p90Text: '430', verdict: 'Probably around 183 tuners.', spread: 'Spread: x5.5', method: '20,000 samples',
  layout: histLayout(sorted, {width: RESULT_CW}), fill: '#2a55d6', threshold: null, loText: '50', hiText: '450'}, ctx);
const ast = parse(tokenize('a * b')), varNames = collectVars(ast, []), ranges = {a: [2, 4], b: [3, 9]};
const m = {ast, varNames, ranges, dists: {a: 'auto', b: 'auto'}};
const {sorted: s2} = simulateModel(m, {seed: 1, n: 4000});
const q = p => s2[Math.floor(p * (s2.length - 1))];
const tree = renderDriverTree({...m, p10: q(.1), p50: q(.5), p90: q(.9), ...computeSensitivity(m, {seed: 1, p10: q(.1), p90: q(.9)}), title: 'A fictional estimate'}, ctx);
const spec = {periods: [{lo: -250e3, hi: -180e3}, {lo: -40e3, hi: 20e3}, {lo: 30e3, hi: 90e3}, {lo: 60e3, hi: 140e3}], horizon: 5, grain: 'year', rate: {lo: 8, hi: 12}};
const cash = renderCashflow(simulateCashflow(spec, {seed: 2, n: 4000}), spec, {...ctx, title: 'A fictional model'});

function margins(svg){
  const W = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1];
  const xs = [], rs = [];
  for(const t of svgTexts(svg, wm)){ xs.push(t.x0); rs.push(t.x1); }
  for(const r of svgRects(svg)) if(r.w && Math.abs(r.w - W) > 1 && r.x >= 0){ xs.push(r.x); rs.push(r.x + r.w); }
  return {left: Math.round(Math.min(...xs)), right: Math.round(W - Math.max(...rs))};
}

test('the three exports have the distribution export\'s outer padding at the left (36)', () => {
  assert.deepEqual([margins(card).left, margins(tree).left, margins(cash).left], [36, 36, 36]);
});
test('and at the right, the cashflow and the tree no more than the distribution\'s padding away', () => {
  const r = [margins(card).right, margins(tree).right, margins(cash).right];
  for(const v of r) assert.ok(v >= 36 && v <= 40, 'right margins ' + r);
});
test('the cashflow export carries the model title above its answer', () => {
  const t = svgTexts(cash, wm).map(x => x.text);
  assert.equal(t[0], 'A fictional model');
  assert.match(t[1], /^NPV P50/);
  assert.ok(svgTexts(cash, wm)[0].y1 < svgTexts(cash, wm)[1].y0 + 4, 'the title is above the answer');
  assert.match(svgTexts(renderCashflow(simulateCashflow(spec, {seed: 2, n: 4000}), spec, ctx), wm)[0].text, /^NPV P50/, 'no title given: the answer leads');
});
