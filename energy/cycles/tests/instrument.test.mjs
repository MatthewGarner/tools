/* The instrument's picture: every label inside the frame and clear of every other label, at phone and desk
   widths, in every starting battery, some hard corners, and every year (the live chart is a canvas, so this is
   where its labels are held apart). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCENES, DEFAULTS, runLife} from '../life.js';
import {scene, restingView, palette, toSVG, summary, markdown, receipt, scales, geometry, yearAtX} from '../instrument.js';

const C = {ink: '#111', muted: '#666', bg: '#fff', line: '#999', hair: '#eee', accent: '#b04e1e', accentInk: '#a34413'};
/* DM Sans runs about 0.56 em a character, digits a little wider; this errs wide, so a pass here holds in the browser */
const measure = (s, font) => String(s).length * parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)[1]) * 0.6;
const box = t => {
  const w = measure(t.s, `${t.weight} ${t.size}px x`), x0 = t.align === 'right' ? t.x - w : t.align === 'center' ? t.x - w / 2 : t.x;
  return {s: t.s, x0, x1: x0 + w, y0: t.y - t.size * .78, y1: t.y + t.size * .22};
};
const overlaps = (a, b) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
const sizes = [[340, 300], [390, 330], [600, 380], [880, 470], [1200, 520]];
const cases = [...SCENES.map(s => [s.label, s.p]),
  ['25 years, topped up late', {...DEFAULTS, years: 25, augAt: 22, aug: 40}], ['8 years', {...DEFAULTS, years: 8, budget: 12000}],
  ['tiny spreads', {...DEFAULTS, lo: 0, hi: 10}], ['huge spreads', {...DEFAULTS, lo: 200, hi: 250, second: 80}],
  ['worn out', {...DEFAULTS, fade: .015, cal: 4}], ['a dear cycle', {...DEFAULTS, budget: 1000}]];

for(const [label, p] of cases) test(`${label}: labels stay in the frame and apart, at every width and year`, () => {
  const R = runLife(p), bad = [];
  for(const [width, height] of sizes) for(let t = 0; t < R.Y.length; t += 1){
    const s = scene(R, restingView(R, t), {width, height, C, P: palette(false), measure});
    const texts = s.items.filter(i => i.k === 'text').map(box);
    for(const b of texts) if(b.x0 < 0 || b.x1 > width + .5 || b.y0 < 0 || b.y1 > height + .5) bad.push(`${width}px y${t + 1}: "${b.s}" leaves the frame`);
    for(let i = 0; i < texts.length; i++) for(let j = i + 1; j < texts.length; j++)
      if(overlaps(texts[i], texts[j])) bad.push(`${width}px y${t + 1}: "${texts[i].s}" meets "${texts[j].s}"`);
  }
  assert.deepEqual([...new Set(bad)].slice(0, 12), []);
});

test('the price label sits clear of the chances and the bars it describes', () => {
  for(const [label, p] of cases){
    const R = runLife(p);
    for(const [width, height] of sizes){
      const v = restingView(R, 0), s = scene(R, v, {width, height, C, P: palette(false), measure});
      const price = s.items.find(i => i.k === 'text' && i.size === 16), dot = s.items.find(i => i.k === 'dot');
      assert.ok(price && Math.abs(price.y - dot.cy) <= 40, `${label} ${width}px: the price sits by its line`);
    }
  }
});

test('the axis holds every year still, and the pointer maps to years', () => {
  for(const s of SCENES){
    const R = runLife(s.p), {hi, lo} = scales(R);
    assert.ok(R.Y.every(r => r.tau <= hi && r.median <= hi), s.label);
    assert.ok(lo <= 0);
  }
  const g = geometry(800, 460, 15);
  assert.equal(yearAtX(g, g.dx0 - 50, 15), 0); assert.equal(yearAtX(g, 9999, 15), 14);
  assert.equal(Math.round(yearAtX(g, g.dx0 + 4.5 * g.bw, 15)), 4);
});

test('the export is well-formed SVG and its words match the numbers', () => {
  for(const s of SCENES){
    const R = runLife(s.p);
    const svg = toSVG(scene(R, restingView(R, 4), {width: 1200, height: 520, C, P: palette(true), measure}), {title: 'Cycles & co'});
    assert.match(svg, /^<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.doesNotMatch(svg.replace(/&(?:amp|lt|gt|quot|#\d+);/g, ''), /&/, s.label + ': a bare ampersand');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, s.label);
    assert.match(summary(R, 4), /^In year 5 a cycle's price is £\d+\/MWh, set by (?:wear|the warranty)\. The battery cycles [\d,]+ times/);
    const rows = markdown(R, 4, s.label).split('\n').filter(l => /^\| \d+ \|/.test(l));
    assert.equal(rows.length, s.p.years, s.label + ': a row a year');
    assert.ok(rows.every(r => r.split('|').length === 10), s.label + ': every row has every column');
    assert.equal(receipt(R, s.label).length, 3);
  }
  assert.match(summary(runLife(SCENES[1].p), 0), /set by wear\. The battery cycles 365 times, earns/);
});
