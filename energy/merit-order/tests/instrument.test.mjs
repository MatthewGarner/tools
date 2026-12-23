/* The instrument's picture: every label inside the frame and clear of every other label, at phone and desk widths,
   in every starting day and at every hour (the live chart is a canvas, so this is where its labels are held apart). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runDay, SCENES} from '../day.js';
import {scene, restingView, palette, toSVG, summary, markdown, receipt} from '../instrument.js';

const C = {ink: '#111', muted: '#666', bg: '#fff', line: '#999', hair: '#eee', accent: '#b04e1e', accentInk: '#a34413', storage: '#00747c'};
/* DM Sans runs about 0.56 em a character, digits a little wider; this errs wide, so a pass here holds in the browser */
const measure = (s, font) => String(s).length * parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)[1]) * 0.6;
const box = t => {
  const w = measure(t.s, `${t.weight} ${t.size}px x`), x0 = t.align === 'right' ? t.x - w : t.align === 'center' ? t.x - w / 2 : t.x;
  return {s: t.s, x0, x1: x0 + w, y0: t.y - t.size * .78, y1: t.y + t.size * .22};
};
const overlaps = (a, b) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
const sizes = [[340, 280], [600, 360], [880, 470], [1200, 520]];

for(const sc of SCENES) test(`${sc.label}: labels stay in the frame and apart, at every width and hour`, () => {
  const day = runDay(sc.p ?? sc.params ?? {}), bad = [];
  for(const [width, height] of sizes) for(let t = 0; t <= 23; t += 1){
    const s = scene(day, restingView(day, t), {width, height, C, P: palette(false), measure});
    const texts = s.items.filter(i => i.k === 'text').map(box);
    for(const b of texts) if(b.x0 < 0 || b.x1 > width + .5 || b.y0 < 0 || b.y1 > height + .5) bad.push(`${width}px ${t}h: "${b.s}" leaves the frame`);
    for(let i = 0; i < texts.length; i++) for(let j = i + 1; j < texts.length; j++)
      if(overlaps(texts[i], texts[j])) bad.push(`${width}px ${t}h: "${texts[i].s}" meets "${texts[j].s}"`);
  }
  assert.deepEqual([...new Set(bad)].slice(0, 12), []);
});

test('the export is well-formed SVG and says the hour in words', () => {
  for(const sc of SCENES){
    const day = runDay(sc.p ?? sc.params ?? {});
    const svg = toSVG(scene(day, restingView(day, 18), {width: 1200, height: 520, C, P: palette(false), measure}), {title: 'Merit order & co'});
    assert.match(svg, /^<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.doesNotMatch(svg.replace(/&(?:amp|lt|gt|quot|#\d+);/g, ''), /&/, sc.label + ': a bare ampersand');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, sc.label);
    assert.match(summary(day, 18), /^At 18:00 .+ sets the price at .?£[\d,+]+\/MWh( and [\d.]+ GW is exported)?\. Your \d+ MW, \d+-hour battery /);
    assert.equal(markdown(day, 18, sc.label).split('\n').filter(l => /^\| \d\d:00 /.test(l)).length, 24, sc.label + ': 24 hourly rows');
    assert.ok(receipt(day, sc.label).length >= 2);
    assert.equal(/ exported/.test(svg) && /exports up to 4 GW/.test(receipt(day, sc.label).join()), sc.key === 'crisis', sc.label + ': exports are named only where there are some');
  }
});
