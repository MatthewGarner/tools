/* The expedite panel: no tick or rule of the drawing runs through a text, for any reading. Boxes come from the drawing's own text. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderExpedite} from '../render.js';
import {expediteSensitivity} from '../expedite.js';
import {svgTexts, svgSegments, segNearBox} from '../../dev/svg-geometry.mjs';

const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33', track: '#edf0ee'}, measure: t => t.length * 7};
const wm = (t, size) => t.length * size * 0.58;
const inputs = [
  ['healthy 1/week', {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5}, 1],
  ['heavy 2/week', {demandPerWeek: 5, itemDays: 8, team: 4, wipLimit: 6, cov: 1}, 2],
  ['off', {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5}, 0],
];
for(const [name, params, rate] of inputs) test(`expedite panel (${name}): no line crosses a text`, () => {
  const svg = renderExpedite(expediteSensitivity(params, {expeditePerWeek: rate}), ctx);
  const texts = svgTexts(svg, wm), bad = [];
  assert.ok(texts.some(t => /^STANDARD$/.test(t.text)) && svgSegments(svg).length >= 2, 'known positive: the drawing has texts and ticks');
  for(const {seg} of svgSegments(svg)) for(const t of texts) if(segNearBox(seg, t, 1)) bad.push(`"${t.text}" against ${JSON.stringify(seg)}`);
  assert.deepEqual(bad, []);
});
