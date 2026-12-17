/* The stack's axis furniture at phone width and at desk width: a rotated fuel label stays clear of the "0 GW"
   caption, and the "demand N GW" label clears the plot's top. Boxes come from the drawing's own text; the plot box is the
   stack's data-plot (x0 y0 x1 y1), since the stack draws on the page with no card around it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderStack, MERIT_PALETTE} from '../render.js';
import {buildStack} from '../stack.js';
import {DEFAULT_PARAMS, WORLDS} from '../scenarios.js';
import {runDay, DAY_DEFAULTS, PRESETS, hourStack, demandAt} from '../../intraday/day.js';
import {svgTexts, svgSegments, segNearBox, boxesNear} from '../../../dev/svg-geometry.mjs';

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

const plotBox = svg => { const [x0, y0, x1, y1] = svg.match(/data-plot='([^']+)'/)[1].split(' ').map(Number); return {x0, y0, x1, y1}; };
const frameBottom = svg => plotBox(svg).y1;   // the plot's foot

for(const width of [320, 390, 440]) test(`stack at ${width}px: every rotated fuel label clears the frame's bottom line by 2px and the axis captions`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure, palette}, opts);
    const caps = svgTexts(svg, wm).filter(t => t.text === '0 GW' || /GW offered$/.test(t.text)), fb = frameBottom(svg);
    for(const pt of rotatedPoints(svg)){
      if(pt.y < fb + 2) bad.push(`${name}: "${pt.text}" reaches ${pt.y.toFixed(1)} against the frame bottom ${fb}`);
      for(const cap of caps) if(pt.x > cap.x0 - 2 && pt.x < cap.x1 + 2 && pt.y > cap.y0 - 2 && pt.y < cap.y1 + 2) bad.push(`${name}: "${pt.text}" over "${cap.text}"`);
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('stack at desk width: no rotated labels, the caption row stays clear under the plot', () => {
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width: 900, colors, measure, palette}, opts);
    assert.doesNotMatch(svg, /rotate\(-35/);
    const gap = svgTexts(svg, wm).find(t => t.text === '0 GW').y0 - frameBottom(svg);
    assert.ok(gap >= 28 && gap <= 70, `${name}: the caption row sits ${gap.toFixed(1)}px under the plot`);
  }
});

for(const width of [390, 768, 1100]) test(`stack at ${width}px: the demand label sits above the plot, 2px clear`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure, palette}, opts);
    const p = plotBox(svg), lab = svgTexts(svg, wm).find(t => /^demand \d/.test(t.text));
    if(lab && (lab.y0 < 2 || lab.y1 > p.y0 - 2)) bad.push(`${name}: label ${lab.y0.toFixed(1)}..${lab.y1.toFixed(1)} against the plot top ${p.y0}`);
  }
  assert.deepEqual(bad, []);
});

/* Class check, phone widths: no text touches the plot box's edges, no two texts overlap, and every text is
   2px inside the drawing. Measure: 0.58em per character, no narrower than DM Sans (0.55 to 0.6em; the repo holds no glyph
   metrics table). Rotated fuel labels are checked as points (above); here they are checked against other texts.
   Nothing is exempt: the price label stands above its dashed line, and no label is meant to sit on the frame. */
const wide = (t, f) => t.length * +String(f).match(/([\d.]+)px/)[1] * 0.58;
for(const width of [320, 360, 390, 440]) test(`stack at ${width}px: no text touches the frame, overlaps another text or sits within 2px of the edge`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure: wide, palette}, opts);
    const W = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1];
    const p = plotBox(svg), [fx, fy, fw, fh] = [p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0];
    const frame = [[[fx, fy], [fx + fw, fy]], [[fx + fw, fy], [fx + fw, fy + fh]], [[fx + fw, fy + fh], [fx, fy + fh]], [[fx, fy + fh], [fx, fy]]];
    const rotated = [...svg.matchAll(/<g transform='rotate[^>]*><text[^>]*>[^<]*<\/text><\/g>/g)].map(r => r.index);
    const texts = svgTexts(svg, (t, size) => wide(t, size + 'px')).filter(t => !rotated.some(at => t.at > at && t.at < at + 200 && /^<g transform='rotate/.test(svg.slice(at, at + 20))));
    for(const t of texts){
      if(t.x0 < 2 || t.x1 > W - 2) bad.push(`${name}: "${t.text}" ${t.x0.toFixed(1)}..${t.x1.toFixed(1)} of ${W}`);
      for(const seg of frame) if(segNearBox(seg, t, 2)) bad.push(`${name}: "${t.text}" within 2px of the frame line ${JSON.stringify(seg)}`);
    }
    texts.forEach((a, i) => texts.slice(i + 1).forEach(b => { if(boxesNear(a, b, 0)) bad.push(`${name}: "${a.text}" overlaps "${b.text}"`); }));
    for(const pt of rotatedPoints(svg)) for(const t of texts) if(pt.x > t.x0 && pt.x < t.x1 && pt.y > t.y0 && pt.y < t.y1) bad.push(`${name}: rotated "${pt.text}" over "${t.text}"`);
  }
  assert.deepEqual([...new Set(bad)].slice(0, 60), []);
});
