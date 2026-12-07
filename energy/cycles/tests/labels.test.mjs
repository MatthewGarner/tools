/* Cycles canvas legibility (polish 2026-12): the shared price axis lives inside the band it scales, and every label in the
   asset-life card clears every other label, every stroked line and the card edge, in every built-in example and a few edited
   states, wide and narrow, live and exported. The check re-derives the boxes from the SVG the renderer drew. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {render} from '../render.js';
import {placeLabels} from '../labels.js';

const ctx = {colors: {bg: '#fff', card: '#fff', ink: '#111', muted: '#666', border: '#ccc', accent: '#c05621', err: '#b00', ok: '#080'},
  measure: t => String(t).length * 6.5, dark: false};
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const EXAMPLES = [...app.matchAll(/\{name: '([^']+)', src:\n`([^`]*)`\}/g)].map(m => [m[1], m[2]]);
const BASE = EXAMPLES[0][1];
const edit = (from, to) => BASE.replace(from, to);
const STATES = [...EXAMPLES,
  ['short life', edit('cycles: 6000 over 15yr', 'cycles: 900 over 3yr')],
  ['one year', edit('cycles: 6000 over 15yr', 'cycles: 400 over 1yr')],
  ['steep drift', edit('drift: -4..0 %/yr', 'drift: -12..-8 %/yr')],
  ['long life', edit('cycles: 6000 over 15yr', 'cycles: 12000 over 30yr')],
  ['big budget', edit('cycles: 6000 over 15yr', 'cycles: 60000 over 15yr')],
  ['no augment', BASE.replace(/augment: .*\n?/, '').replace(/discount: .*\n?/, '')],
  ['no second', BASE.replace(/second: .*\n?/, '')],
  ['neither', BASE.replace(/second: .*\n?/, '').replace(/augment: .*\n?/, '').replace(/discount: .*\n?/, '')]];
const WIDTHS = [['canonical', undefined], ['slide', 1280], ['390', 390], ['375', 375]];

const attr = (tag, a) => { const r = tag.match(new RegExp('\\s' + a + "='([^']*)'")) || tag.match(new RegExp('\\s' + a + '="([^"]*)"')); return r ? r[1] : null; };
const hit = (a, b, pad = 0) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
function segHitsBox(a, b, box, pad){
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for(const [p, q] of [[-dx, a[0] - (box.x0 - pad)], [dx, box.x1 + pad - a[0]], [-dy, a[1] - (box.y0 - pad)], [dy, box.y1 + pad - a[1]]]){
    if(p === 0){ if(q < 0) return false; } else { const r = q / p; if(p < 0){ if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; } }
  }
  return true;
}
function read(svg, measure = ctx.measure){
  const texts = [], segs = [], cards = [];
  for(const t of svg.match(/<text [^>]*>[^<]*<\/text>/g) || []){
    const size = +attr(t, 'font-size'), s = t.replace(/<[^>]+>/g, ''), w = measure(s);
    const x = +attr(t, 'x'), anchor = attr(t, 'text-anchor');
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    texts.push({s, size, x0, x1: x0 + w, y0: +attr(t, 'y') - size * 0.8, y1: +attr(t, 'y') + size * 0.2});
  }
  for(const l of svg.match(/<line [^>]*\/>/g) || [])
    segs.push([[+attr(l, 'x1'), +attr(l, 'y1')], [+attr(l, 'x2'), +attr(l, 'y2')]]);
  for(const p of svg.match(/<path [^>]*fill='none'[^>]*\/>/g) || []){
    const pts = [...attr(p, 'd').matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
    for(let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i]]);
  }
  for(const r of svg.match(/<rect [^>]*\/>/g) || [])
    if(attr(r, 'x') === '24' && attr(r, 'stroke')) cards.push({x0: 24, y0: +attr(r, 'y'), x1: 24 + +attr(r, 'width'), y1: +attr(r, 'y') + +attr(r, 'height')});
  return {texts, segs, cards, W: +attr(svg.match(/<svg [^>]*>/)[0], 'width')};
}

for(const [name, src] of STATES) for(const [wn, width] of WIDTHS) for(const editMode of [false, true])
  test('cycles labels: ' + name + ' @ ' + wn + (editMode ? ' (edit)' : ''), () => {
    const m = parse(src);
    assert.deepEqual(m.refused, [], name);
    const svg = render(m, simulate(m, {seed: 1, n: 400}), {...ctx, width, slide: width === 1280}, {edit: editMode});
    const {texts, segs, cards, W} = read(svg);
    assert.equal(cards.length, 3, 'three cards');
    const [c1, c2, c3] = cards;

    /* (a) the shared price axis sits wholly inside the second band's card, clear of everything */
    const ticks = texts.filter(t => t.size === 11 && /^\d+$/.test(t.s) && t.y0 > c2.y0 && t.y1 < c3.y0 - 4);
    assert.ok(ticks.length >= 3, 'price ticks are inside the second band: ' + texts.filter(t => t.size === 11 && /^\d+$/.test(t.s)).map(t => t.s + '@' + t.y0.toFixed(0)).join(' '));
    const axisRow = texts.filter(t => (t.size === 11 && /^\d+$/.test(t.s)) || t.s === '£/MWh net');
    for(const t of axisRow){
      assert.ok(t.y0 >= c2.y0 + 4 && t.y1 <= c2.y1 - 6, '"' + t.s + '" clear of the card edges: ' + JSON.stringify(t) + ' card ' + c2.y0 + '..' + c2.y1);
      for(const o of texts) if(o !== t && hit(t, o, 2) && !axisRow.includes(o)) assert.fail('"' + t.s + '" meets "' + o.s + '"');
    }
    for(const t of axisRow) for(const o of axisRow) if(t !== o && hit(t, o, 1)) assert.fail('axis labels "' + t.s + '" and "' + o.s + '" meet');

    /* (b) every label in the asset-life card */
    const inCard = texts.filter(t => t.y0 >= c3.y0 && t.y1 <= c3.y1 + 1 && t.y0 < c3.y1);
    const life = texts.some(t => t.s === 'augment window') || texts.some(t => /^SoH /.test(t.s));
    if(!life) return;
    const lines = segs.filter(([p, q]) => p[1] > c3.y0 && q[1] > c3.y0 && p[1] < c3.y1 && q[1] < c3.y1);
    for(const t of inCard){
      assert.ok(t.x0 >= c3.x0 + 4 && t.x1 <= c3.x1 - 4 && t.y0 >= c3.y0 + 4 && t.y1 <= c3.y1 - 4, '"' + t.s + '" inside the card: ' + JSON.stringify(t));
      for(const o of inCard) if(o !== t && hit(t, o, 0)) assert.fail('"' + t.s + '" meets "' + o.s + '"');
      for(const [p, q] of lines) if(segHitsBox(p, q, t, 1)) assert.fail('"' + t.s + '" meets a line ' + JSON.stringify([p, q]) + ' box ' + JSON.stringify(t));
    }
    /* (c0) the window label stays inside the card's content edges (the caption's own left edge, and the same on the right) */
    const winLabel = inCard.find(t => t.s === 'augment window');
    if(winLabel){
      assert.ok(winLabel.x0 >= c3.x0 + 20 - 0.5 && winLabel.x1 <= c3.x1 - 20 + 0.5, 'the window label sits inside the content edges: ' + winLabel.x0.toFixed(1) + '..' + winLabel.x1.toFixed(1) + ' card content ' + (c3.x0 + 20) + '..' + (c3.x1 - 20));
    }
    /* (c) the window label sits inside or directly above the window it names, never below it */
    const win = (svg.match(/<rect [^>]*\/>/g) || []).map(r => ({x0: +attr(r, 'x'), y0: +attr(r, 'y'), w: +attr(r, 'width'), h: +attr(r, 'height')}))
      .find(r => r.h === 190 && r.y0 > c3.y0 && r.y0 < c3.y1);
    const label = inCard.find(t => t.s === 'augment window');
    if(label && win){
      assert.ok(label.y1 <= win.y0 + win.h, 'the window label is not below its window: label bottom ' + label.y1.toFixed(1) + ' window bottom ' + (win.y0 + win.h).toFixed(1));
      assert.ok(label.y0 >= win.y0 - 40, 'and not far above it: label top ' + label.y0.toFixed(1) + ' window top ' + win.y0.toFixed(1));
      const cx = (label.x0 + label.x1) / 2;
      assert.ok(label.x1 > win.x0 && label.x0 < win.x0 + win.w, 'and over it: label ' + label.x0.toFixed(0) + '..' + label.x1.toFixed(0) + ' window ' + win.x0.toFixed(0) + '..' + (win.x0 + win.w).toFixed(0));
      assert.ok(label.y1 <= win.y0 + 2 || label.y0 >= win.y0 && label.y1 <= win.y0 + win.h / 3, 'directly above the window or in its top third: label ' + label.y0.toFixed(1) + '..' + label.y1.toFixed(1) + ' window top ' + win.y0.toFixed(1));
    }
    /* (d) wide: the plot uses the card's width: no empty quarter on the left (first-year figure sits just left of the line) */
    const fanXs = () => segs.filter(([p, q]) => p[1] > c3.y0 && p[1] === q[1] && q[0] - p[0] > 100 && p[1] < c3.y1).flat().map(pt => pt[0]);   // the baseline under the state strip starts where the plot does
    if(W >= 900 && fanXs().length){
      const fan = fanXs();
      assert.ok(Math.min(...fan) - c3.x0 <= 160, 'the asset-life plot starts within 160px of the card edge: starts ' + (Math.min(...fan) - c3.x0).toFixed(0));
    }
    for(const want of [/^SoH \d+%$/, / cycles left$/, /^augment window$/, /^revenue fan|^fan P10/, /^£[\d.]+[kM]?\/yr$/])
      if(!inCard.some(t => want.test(t.s)) && !(want.source.includes('augment') && !texts.some(t => t.s === 'augment window')))
        assert.fail('label ' + want + ' drawn in the asset-life card: ' + inCard.map(t => t.s).join(' | '));
  });

/* (e) every pill's value starts at least 4px after its label ends. The gap must not depend on how a trailing space measures
   (a phone render measured "fade " as if the space were not there), so this renders with a measure that drops trailing spaces. */
const TRIMMED = {...ctx, measure: t => String(t).trimEnd().length * 6.5};
for(const [name, src] of STATES) for(const [wn, width] of WIDTHS) for(const editMode of [false, true])
  test('cycles pills: label and value are apart: ' + name + ' @ ' + wn + (editMode ? ' (edit)' : ''), () => {
    const m = parse(src);
    const svg = render(m, simulate(m, {seed: 1, n: 400}), {...TRIMMED, width, slide: width === 1280}, {edit: editMode});
    const {texts} = read(svg, TRIMMED.measure);
    for(let i = 1; i < texts.length; i++){
      const a = texts[i - 1], b = texts[i];
      if(a.size !== 12 || b.size !== 12 || Math.abs(a.y0 - b.y0) > 0.01 || a.s === '..' || b.s === '..') continue;
      if(b.x0 < a.x1) continue;   // not left to right on one line: a different pill group
      assert.ok(b.x0 - a.x1 >= 4, '"' + a.s + '" then "' + b.s + '" are ' + (b.x0 - a.x1).toFixed(1) + 'px apart, needs 4');
    }
  });

test('placeLabels: a label with no clear spot says so instead of hiding it', () => {
  const r = placeLabels({frame: {x0: 0, x1: 60, y0: 0, y1: 20}, segs: [[[0, 10], [60, 10]]], labels: [{id: 'a', text: 'abcdefgh', x: 5, y: 12, anchor: 'start', size: 11}], measure: t => t.length * 6.5});
  assert.equal(r.a.ok, false);
  const free = placeLabels({frame: {x0: 0, x1: 200, y0: 0, y1: 80}, labels: [{id: 'a', text: 'ab', x: 5, y: 12, anchor: 'start', size: 11}], measure: t => t.length * 6.5});
  assert.deepEqual([free.a.x, free.a.y, free.a.ok], [5, 12, true]);
});
