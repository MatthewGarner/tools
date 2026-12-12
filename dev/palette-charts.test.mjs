/* Chart colours under the eight palettes (assets/accent.js chartColors, 2026-12-12). A chart that chooses no colour keeps
   the page's own; one that chooses a palette, paper, ink or accent takes every role from it, and every role that carries
   text stays readable on the paper and on the card. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartColors} from '../assets/accent.js';
import {mix} from '../assets/series.js';
import {SCHEMES, contrast} from '../assets/schemes.js';
import {SCHEME_NAMES} from '../assets/palette-names.js';

/* the page colours themeColors() reads, light and dark (assets/identity/identity.css, identity-tools.css) */
const PAGE = {
  light: {bg: '#faf8f2', card: '#eee9f3', border: '#c9c2d1', ink: '#24212c', muted: '#686170', accent: '#594278', accentInk: '#594278',
    err: '#a23431', brand: '#594278', brandText: '#594278', status: {done: '#216e3c', doing: '#594278', risk: '#825b00', blocked: '#a23431'},
    statusInk: {done: '#216e3c', doing: '#594278', risk: '#825b00', blocked: '#a23431'}},
  dark: {bg: '#24212c', card: '#35303e', border: '#62596d', ink: '#f4f0e6', muted: '#bdb5c8', accent: '#d6ec79', accentInk: '#d6ec79',
    err: '#f1948d', brand: '#d6ec79', brandText: '#d6ec79', status: {done: '#78c18d', doing: '#d6ec79', risk: '#e0b34e', blocked: '#f1948d'},
    statusInk: {done: '#78c18d', doing: '#d6ec79', risk: '#e0b34e', blocked: '#f1948d'}}};
const TEXT = c => [['ink', c.ink], ['muted', c.muted], ['accentInk', c.accentInk], ['brandText', c.brandText], ['err', c.err],
  ...Object.entries(c.statusInk).map(([k, v]) => ['statusInk.' + k, v])];

test('a chart with no colour chosen keeps the page colours, washed with its accent as before', () => {
  for(const dark of [false, true]){
    const k = PAGE[dark ? 'dark' : 'light'], c = chartColors({title: 'T', palette: '', accent: null}, {dark, colors: k});
    assert.equal(c.ink, k.ink); assert.equal(c.accent, k.accent); assert.equal(c.brandText, k.brandText);
    assert.equal(c.bg, mix(k.bg, k.accent, dark ? .06 : .05), 'the 6% / 5% accent wash on the page paper');
    assert.equal(c.card, mix(k.card, k.accent, dark ? .06 : .02));
    assert.equal(chartColors(null, {dark, colors: k}), k, 'no model: the page colours untouched');
  }
});

test('every palette, light and dark: the designed paper, and every text role readable on paper and card', () => {
  for(const palette of SCHEME_NAMES) for(const dark of [false, true]){
    const c = chartColors({palette}, {dark, colors: PAGE[dark ? 'dark' : 'light']}), [paper] = SCHEMES[palette][+dark];
    assert.equal(c.bg, paper, palette);
    for(const [role, col] of TEXT(c)) for(const surface of [c.bg, c.card])
      assert.ok(contrast(col, surface) >= 4.5, `${palette} ${dark ? 'dark' : 'light'} ${role} ${col} on ${surface}: ${contrast(col, surface).toFixed(2)}`);
    assert.ok(contrast(c.accent, c.bg) >= 3, palette + ' accent as a mark');
  }
});

test('the verdict figure takes the palette accent, not the page brand', () => {
  for(const dark of [false, true]){
    const c = chartColors({palette: 'sage'}, {dark, colors: PAGE[dark ? 'dark' : 'light']});
    assert.equal(c.brandText.toLowerCase(), SCHEMES.sage[+dark][2].toLowerCase());
  }
});

test('custom colours: paper, ink and accent win role by role; unreadable ink is moved', () => {
  const c = chartColors({palette: 'ocean', paper: '#0F1B2D'}, {dark: false, colors: PAGE.light});
  assert.equal(c.bg, '#0F1B2D'); assert.ok(contrast(c.ink, c.bg) >= 4.5, 'a dark custom paper takes the dark ink');
  const d = chartColors({accent: '#C05621'}, {dark: false, colors: PAGE.light});
  assert.equal(d.accent.toLowerCase(), '#c05621', 'the chosen accent marks as chosen');
  assert.ok(contrast(d.accentInk, d.card) >= 4.5, 'and its text form is readable');
  const e = chartColors({ink: '#eeeeee'}, {dark: false, colors: PAGE.light});
  assert.ok(contrast(e.ink, e.bg) >= 4.5 && e.ink !== '#eeeeee', 'a pale ink on pale paper is darkened');
});

test('a new setting joins the settings already at the top, not the content after a blank line', async () => {
  const {setConfigLine} = await import('../assets/config-line.js');
  const re = /^(title|names|palette|accent|paper|ink|verdict)\s*:/i;
  assert.equal(setConfigLine('title: Q3\nnames: off\n\nWe ship :: prob', 'palette', 'sage', re), 'title: Q3\nnames: off\npalette: sage\n\nWe ship :: prob');
  assert.equal(setConfigLine('\nWe ship :: prob', 'palette', 'sage', re), '\npalette: sage\nWe ship :: prob', 'no settings yet: before the first content line');
});
