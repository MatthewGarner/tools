/* The house face for charts: same local files and loader as portable figures, a stable default independent of host colour,
   and a face that is never in force without a registration. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadChapterFonts, chapterFontsReady, embedChapterFonts} from '../assets/chapter-font-loader.js';
import {loadHouseFont, houseFontReady, embedHouseFont} from '../assets/house-font.js';
import {chartColors, chartAccent} from '../assets/accent.js';
import {PALETTES} from '../assets/series.js';
import {createFace} from '../assets/face.js';
test('native tools use the same display, body and number fallback fonts as portable figures', () => {
  assert.equal(loadHouseFont, loadChapterFonts);
  assert.equal(houseFontReady, chapterFontsReady);
  assert.equal(embedHouseFont, embedChapterFonts);
});
const colors = {accent: '#594278', bg: '#faf8f2', card: '#eee9f3', border: '#c9c2d1', ink: '#111111'};
test('no palette or accent: the house paper is stable on any host', () => {
  const c = chartColors({palette: '', accent: null}, {colors, dark: false});
  assert.equal(c.accent, '#594278');
  assert.deepEqual(c,chartColors({palette:'house'},{colors,dark:false}));
});
test('a named palette or an accent keeps its own hue and the fixed neutral wash', () => {
  assert.equal(chartAccent({palette: 'ocean'}, {colors, dark: false}), PALETTES.ocean.light);
  assert.equal(chartAccent({palette: 'ocean'}, {colors, dark: true}), PALETTES.ocean.dark);
  assert.equal(chartAccent({palette: '', accent: '#C05621'}, {colors}), '#C05621');
  const ocean = chartColors({palette: 'ocean'}, {colors, dark: false});
  assert.equal(ocean.accent, '#1F4FD8');
  assert.equal(ocean.bg, chartColors({palette: 'ocean'}, {colors: {...colors, bg: '#000000'}, dark: false}).bg, 'the base does not depend on the page');
});
test('a host cannot inject an unrelated accent into the figure', () => {
  assert.equal(chartColors({palette: ''}, {colors: {accent: 'rebeccapurple'}}).accent,'#594278');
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
