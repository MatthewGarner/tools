/* The stack's axis furniture at phone width and at desk width: a rotated fuel label stays clear of the "0 GW"
   caption, and the "demand N GW" label clears the chart card's top line. Boxes come from the drawing's own text. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderStack, MERIT_PALETTE} from '../render.js';
import {buildStack} from '../stack.js';
import {DEFAULT_PARAMS, WORLDS} from '../scenarios.js';
import {runDay, DAY_DEFAULTS, PRESETS, hourStack, demandAt} from '../../intraday/day.js';
import {svgTexts} from '../../../dev/svg-geometry.mjs';

const colors = {bg: '#fff', card: '#fff', border: '#ccc', ink: '#111', muted: '#777', accent: '#c05621', err: '#b00'};
const measure = (t, f) => t.length * +String(f).match(/([\d.]+)px/)[1] * 0.55;
const wm = (t, size) => measure(t, size + 'px');
const palette = MERIT_PALETTE.light;
const stacks = [];
stacks.push(['merit-order default', {generators: buildStack(DEFAULT_PARAMS), demand: DEFAULT_PARAMS.demand}, {}]);
for(const [k, pr] of Object.entries(PRESETS)) for(const h of [2, 12, 20]){
  const p = {...DAY_DEFAULTS, ...pr.mutate};
  stacks.push([`intraday ${k} h${h}`, {generators: hourStack(p, h), demand: demandAt(h, p)}, {labelCollide: 'drop', demandLabel: `demand ${demandAt(h, p).toFixed(0)} GW`}]);
}

/* points along a rotated, end-anchored label's baseline and cap line */
function rotatedPoints(svg){
  const pts = [];
  for(const m of svg.matchAll(/<g transform='rotate\((-?[\d.]+) ([\d.]+) ([\d.]+)\)'><text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)){
    const [, deg, cx, cy, x, y, text] = m, a = deg * Math.PI / 180, w = wm(text, 10.5);
    for(let i = 0; i <= 12; i++) for(const dy of [0, -8]){
      const px = +x - w + w * i / 12, py = +y + dy, dx = px - cx, dyy = py - cy;
      pts.push({text, x: +cx + dx * Math.cos(a) - dyy * Math.sin(a), y: +cy + dx * Math.sin(a) + dyy * Math.cos(a)});
    }
  }
  return pts;
}

for(const width of [320, 390, 440]) test(`stack at ${width}px: no rotated fuel label reaches the "0 GW" caption`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure, palette}, opts);
    const cap = svgTexts(svg, wm).find(t => t.text === '0 GW');
    for(const pt of rotatedPoints(svg)) if(pt.x > cap.x0 - 2 && pt.x < cap.x1 + 2 && pt.y > cap.y0 - 2 && pt.y < cap.y1 + 2) bad.push(`${name}: "${pt.text}" over "0 GW"`);
  }
  assert.deepEqual([...new Set(bad)], []);
});

for(const width of [390, 768, 1100]) test(`stack at ${width}px: the demand label clears the chart card's top line by 2px`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure, palette}, opts);
    const cm = svg.match(/<rect x='([\d.-]+)' y='([\d.-]+)' width='([\d.]+)' height='([\d.]+)'[^>]*stroke='#ccc'/), card = cm && {y: +cm[2], h: +cm[4]};
    const lab = svgTexts(svg, wm).find(t => /^demand \d/.test(t.text));
    if(card && lab && (lab.y0 < card.y + 2 || lab.y1 > card.y + card.h)) bad.push(`${name}: label ${lab.y0.toFixed(1)}..${lab.y1.toFixed(1)} against the card top ${card.y}`);
  }
  assert.deepEqual(bad, []);
});
