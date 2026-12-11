/* The house face for charts: same unicode ranges as the Chapter faces (it cannot import them), the page accent as the unset default,
   and a face that is never in force without a registration. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FONT_FACES} from '../assets/chapter-fonts.js';
import {chartColors, chartAccent} from '../assets/accent.js';
import {PALETTES} from '../assets/series.js';
import {createFace} from '../assets/face.js';
const src = fs.readFileSync(new URL('../assets/house-font.js', import.meta.url), 'utf8');
test('house-font.js declares the Chapter DM Sans files and unicode ranges', () => {
  for(const f of FONT_FACES.filter(f => f.family === 'DM Sans')){
    assert.ok(src.includes(f.file), f.file);
    assert.ok(src.includes(f.unicodeRange), f.file + ' range');
  }
  assert.ok(!/from ['"][^'"]*chapter-font/.test(src), 'no import of the Chapter loader');
});
const colors = {accent: '#594278', bg: '#faf8f2', card: '#eee9f3', border: '#c9c2d1', ink: '#111111'};
test('no palette or accent: the chart takes the page accent, washed on the page paper', () => {
  const c = chartColors({palette: '', accent: null}, {colors, dark: false});
  assert.equal(c.accent, '#594278');
  assert.notEqual(c.bg, colors.bg);
  assert.equal(c.ink, '#111111');
});
test('a named palette or an accent keeps its own hue and the fixed neutral wash', () => {
  assert.equal(chartAccent({palette: 'ocean'}, {colors, dark: false}), PALETTES.ocean.light);
  assert.equal(chartAccent({palette: 'ocean'}, {colors, dark: true}), PALETTES.ocean.dark);
  assert.equal(chartAccent({palette: '', accent: '#C05621'}, {colors}), '#C05621');
  const ocean = chartColors({palette: 'ocean'}, {colors, dark: false});
  assert.equal(ocean.accent, '#1F4FD8');
  assert.equal(ocean.bg, chartColors({palette: 'ocean'}, {colors: {...colors, bg: '#000000'}, dark: false}).bg, 'the base does not depend on the page');
});
test('a page-less accent that is not a hex is left as given', () => {
  assert.deepEqual(chartColors({palette: ''}, {colors: {accent: 'rebeccapurple'}}), {accent: 'rebeccapurple'});
});
test('a face is the tool system stack until a house face is registered and live or leaving the page', () => {
  const f = createFace({sans: 'SYS', mono: 'MONO'});
  f.useFace({intent: 'native'}); assert.equal(String(f.SANS), 'SYS'); assert.equal(String(f.FIG), '');
  f.registerHouseFace('HOUSE');
  f.useFace({intent: 'live-wide'}); assert.equal(String(f.SANS), 'SYS');
  f.useFace({intent: 'native'}); assert.equal(String(f.SANS), 'HOUSE'); assert.equal(String(f.MONO_FONT), 'HOUSE'); assert.match(String(f.FIG), /tabular-nums/);
  f.useHouseLive(); f.useFace({intent: 'live-wide'}); assert.equal(String(f.SANS), 'HOUSE');
  assert.match(f.txt(1, 2, 'x', 10, '#000', {mono: true}), /font-family="HOUSE"/);
});
