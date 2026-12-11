/* The stack's axis furniture at phone width and at desk width: a rotated fuel label stays clear of the "0 GW"
   caption, and the "demand N GW" label clears the chart card's top line. Boxes come from the drawing's own text. */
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

/* the chart card's bottom edge: the card rect is the one stroked with the border colour */
const frameBottom = svg => { const m = svg.match(/<rect x='[\d.-]+' y='([\d.-]+)' width='[\d.]+' height='([\d.]+)'[^>]*stroke='#ccc'/); return +m[1] + +m[2]; };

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

test('stack at desk width: no rotated labels, the caption row stays 28px under the frame', () => {
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width: 900, colors, measure, palette}, opts);
    assert.doesNotMatch(svg, /rotate\(-35/);
    assert.equal(svgTexts(svg, wm).find(t => t.text === '0 GW').y1 - 0.22 * 11 - frameBottom(svg), 28, name);
  }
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

/* Class check, phone widths: no text touches the plot frame (the card rectangle), no two texts overlap, and every text is
   2px inside the drawing. Measure: 0.58em per character, no narrower than DM Sans (0.55 to 0.6em; the repo holds no glyph
   metrics table). Rotated fuel labels are checked as points (above); here they are checked against other texts.
   Nothing is exempt: the price label stands above its dashed line, and no label is meant to sit on the frame. */
const wide = (t, f) => t.length * +String(f).match(/([\d.]+)px/)[1] * 0.58;
for(const width of [320, 360, 390, 440]) test(`stack at ${width}px: no text touches the frame, overlaps another text or sits within 2px of the edge`, () => {
  const bad = [];
  for(const [name, state, opts] of stacks){
    const svg = renderStack(state, {width, colors, measure: wide, palette}, opts);
    const W = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1];
    const m = svg.match(/<rect x='([\d.-]+)' y='([\d.-]+)' width='([\d.]+)' height='([\d.]+)'[^>]*stroke='#ccc'/);
    const [fx, fy, fw, fh] = m.slice(1).map(Number);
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
