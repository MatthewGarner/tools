/* Energy faults batch 2026-12 (frequency): the nadir and RoCoF labels sit clear of every line, the trace and each
   other, in every preset, in both renderers. The check re-derives the boxes from what each renderer actually drew. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate} from '../engine.js';
import {paramsFromControls, PRESETS} from '../state.js';
import {buildTraceScene} from '../scene.js';
import {paintTraceScene, canvasTraceFrame} from '../canvas.js';
import {renderTraceScene, TRACE_SVG_FRAME} from '../render.js';

const SCENES = Object.entries({...PRESETS, hold: {inertia: 90, trip: 1.8, dr: 0, dm: 0, dc: 0, gfm: 0},
  fast: {inertia: 40, trip: 1.8, dr: 0, dm: 0, dc: 0, gfm: 0}, tiny: {inertia: 250, trip: 0.2, dr: 0, dm: 0, dc: 0, gfm: 0}})
  .map(([name, v]) => { const p = paramsFromControls(v); return [name, buildTraceScene(simulate(p), p)]; });

const segHitsBox = (a, b, box, pad) => {   // segment a-b against box grown by pad (Liang-Barsky)
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for(const [p, q] of [[-dx, a[0] - (box.x0 - pad)], [dx, box.x1 + pad - a[0]], [-dy, a[1] - (box.y0 - pad)], [dy, box.y1 + pad - a[1]]]){
    if(p === 0){ if(q < 0) return false; } else { const r = q / p; if(p < 0){ if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; } }
  }
  return true;
};
const boxHit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const textBox = (x, y, size, w, align) => {
  const x0 = align === 'center' || align === 'middle' ? x - w / 2 : align === 'right' || align === 'end' ? x - w : x;
  return {x0, x1: x0 + w, y0: y - size * 0.8, y1: y + size * 0.2};
};

/* canvas: a recording context. Lines = every stroked path segment; texts = every fillText with its alignment. */
function recordCanvas(scene, W, H){
  const segs = [], texts = [], dots = []; let cur = [], pen = null;
  const g = {globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: '',
    clearRect(){}, fillRect(){}, setLineDash(){}, fill(){},
    beginPath(){ cur = []; pen = null; }, moveTo(x, y){ pen = [x, y]; }, lineTo(x, y){ if(pen) cur.push([pen, [x, y]]); pen = [x, y]; },
    stroke(){ segs.push(...cur); }, arc(x, y, r){ dots.push({x0: x - r, x1: x + r, y0: y - r, y1: y + r}); },
    fillText(s, x, y){ texts.push({s, x, y, align: g.textAlign}); }};
  paintTraceScene(scene, g, W, H, Infinity);
  const f = canvasTraceFrame(W, H);
  return {segs, dots, frame: f, size: 11, texts: texts.map(t => ({s: t.s, ...textBox(t.x, t.y, 11, t.s.length * 6.5, t.align)}))};
}
/* svg: parse what renderTraceScene drew */
function recordSvg(scene){
  const svg = renderTraceScene(scene, {measure: s => s.length * 6.5});
  const num = (tag, a) => +tag.match(new RegExp('\\s' + a + "='([-\\d.]+)'"))[1];
  const segs = [], dots = [], texts = [];
  for(const l of svg.match(/<line [^>]*\/>/g) || []) segs.push([[num(l, 'x1'), num(l, 'y1')], [num(l, 'x2'), num(l, 'y2')]]);
  for(const pl of svg.match(/<polyline [^>]*\/>/g) || []){
    const pts = pl.match(/points='([^']*)'/)[1].split(' ').map(p => p.split(',').map(Number));
    for(let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
  }
  for(const c of svg.match(/<circle [^>]*\/>/g) || []){ const r = num(c, 'r'); dots.push({x0: num(c, 'cx') - r, x1: num(c, 'cx') + r, y0: num(c, 'cy') - r, y1: num(c, 'cy') + r}); }
  for(const t of svg.match(/<text [^>]*>[^<]*<\/text>/g) || []){
    const s = t.replace(/<[^>]+>/g, ''), x = +t.match(/ x="([-\d.]+)"/)[1], y = +t.match(/ y="([-\d.]+)"/)[1];
    texts.push({s, ...textBox(x, y, 12, s.length * 6.5, (t.match(/text-anchor="(\w+)"/) || [])[1] || 'start')});
  }
  const {x0, x1, y0, y1} = TRACE_SVG_FRAME;
  return {segs, dots, texts, size: 12, frame: {x0, x1, y0, y1}};
}

function check(label, rec, scene){
  const mine = rec.texts.filter(t => /^nadir /.test(t.s) || /^RoCoF /.test(t.s) || t.s === 'same grid, no battery');
  assert.equal(mine.length, 1 + (scene.rocof ? 1 : 0) + (scene.ghost ? 1 : 0), label + ': labels drawn');
  const {x0, x1, y0, y1} = rec.frame;
  for(const t of mine){
    assert.ok(t.x0 >= x0 && t.x1 <= x1 && t.y0 >= y0 && t.y1 <= y1, label + ' "' + t.s + '" inside the plot: ' + JSON.stringify(t));
    for(const [a, b] of rec.segs) if(segHitsBox(a, b, t, 1))
      assert.fail(label + ' "' + t.s + '" meets a line/trace segment ' + JSON.stringify([a, b]) + ' box ' + JSON.stringify(t));
    for(const d of rec.dots) if(boxHit(t, d)) assert.fail(label + ' "' + t.s + '" meets the nadir marker');
    for(const o of rec.texts) if(o !== t && boxHit(t, o)) assert.fail(label + ' "' + t.s + '" meets text "' + o.s + '"');
  }
}

for(const [name, scene] of SCENES){
  for(const [W, H] of [[1100, 380], [358, 260], [343, 260], [358, 300], [720, 320]])
    test('frequency labels: ' + name + ' canvas ' + W + 'x' + H + ' keeps nadir, RoCoF and ghost labels clear', () => check(name + ' ' + W + 'x' + H, recordCanvas(scene, W, H), scene));
  test('frequency labels: ' + name + ' svg export keeps nadir, RoCoF and ghost labels clear', () => check(name + ' svg', recordSvg(scene), scene));
}
