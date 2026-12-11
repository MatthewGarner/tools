/* Roadmap palettes: a palette is a whole scheme (paper, ink, accent; a light and a dark form). The engine's floors hold for
   every named scheme and for arbitrary custom hexes, and the one list of names is read by everything that needs it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse, PALETTE_NAMES} from '../parse.js';
import {SCHEME_NAMES} from '../../assets/palette-names.js';
import {SCHEMES, schemeColors, schemeRoles} from '../../assets/chapter-schemes.js';
import {chapterContrast as cc} from '../../assets/chapter-colors.js';
import {renderChapter} from '../chapter-paint.js';
import {inspectRoadmapProjection} from '../../paths/handoff-roadmap.js';

const NAMES = ['house', 'sage', 'ocean', 'slate', 'ember', 'plum', 'tide', 'plain'];
const FLOOR = 4.5;
const text = file => readFileSync(new URL(file, import.meta.url), 'utf8');

function floors(C, label){
  for(const ground of ['bg', 'tint', 'band']){
    for(const [name, fg] of [['ink', C.ink], ['muted', C.muted], ['accent', C.accent], ['lit', C.lit], ...Object.entries(C.status).map(([k, v]) => ['status ' + k, v])])
      assert.ok(cc(fg, C[ground]) >= FLOOR, `${label}: ${name} ${fg} on ${ground} ${C[ground]} is ${cc(fg, C[ground]).toFixed(2)}`);
  }
  for(const [name, fg] of [['railInk', C.railInk], ['railMuted', C.railMuted], ...Object.entries(C.railStatus).map(([k, v]) => ['rail status ' + k, v])])
    assert.ok(cc(fg, C.rail) >= FLOOR, `${label}: ${name} ${fg} on the side panel ${C.rail} is ${cc(fg, C.rail).toFixed(2)}`);
}

test('the palette names are one list, in swatch order', () => {
  assert.deepEqual(SCHEME_NAMES, NAMES);
  assert.deepEqual(PALETTE_NAMES, NAMES, 'the parser reads the shared list');
  assert.deepEqual(Object.keys(SCHEMES), NAMES, 'the scheme table is keyed by the same list');
  const handoff = text('../../paths/handoff-roadmap.js');
  assert.match(handoff, /palette-names\.js/, 'the Paths hand-off imports the list');
  assert.doesNotMatch(handoff, /'ocean'\s*,\s*'slate'/, 'and carries no second copy');
  for(const palette of NAMES){
    const r = inspectRoadmapProjection({palette, version: 1, title: 'x'});
    assert.notEqual(r.code, 'unsupported-palette', palette + ' is a Roadmap palette the hand-off accepts');
  }
});

test('the house default is purple on cream, and lime on a dark violet at night', () => {
  const light = schemeColors(parse('NOW\nOne'), {});
  assert.equal(light.bg, '#FAF8F2'); assert.equal(light.rail, '#594278'); assert.equal(light.ink, '#1D1A22');
  const dark = schemeColors(parse('NOW\nOne'), {dark: true});
  assert.equal(dark.bg, '#24212C'); assert.equal(dark.ink, '#F3F0E8');
  assert.equal(schemeRoles(parse('NOW\nOne'), true).accent, '#D6EC79');
});

test('every scheme, in both forms, keeps text above 4.5:1 on every surface it sits on', () => {
  for(const palette of NAMES) for(const dark of [false, true]) floors(schemeColors({palette}, {dark}), palette + (dark ? ' dark' : ' light'));
});

test('dark side panels take the deep tone: the background mixed 30% towards the accent', () => {
  for(const palette of NAMES){
    const C = schemeColors({palette}, {dark: true}), roles = schemeRoles({palette}, true);
    const mixed = [1, 3, 5].map(i => Math.round(parseInt(C.bg.slice(i, i + 2), 16) + (parseInt(roles.accent.slice(i, i + 2), 16) - parseInt(C.bg.slice(i, i + 2), 16)) * .3).toString(16).padStart(2, '0')).join('');
    assert.equal(C.rail, '#' + mixed, palette);
  }
  assert.match(text('../../assets/chapter-schemes.js').split('\n').slice(0, 12).join('\n'), /const DARK_RAIL\s*=\s*'deep'/, 'one named constant near the top');
});

test('a lone accent derives its own paper, in both forms', () => {
  for(const dark of [false, true]){
    const plain = schemeColors({palette: 'house'}, {dark}), own = schemeColors({palette: 'house', accent: '#E8C100'}, {dark});
    assert.notEqual(own.bg, plain.bg, 'the paper is not the default paper');
    assert.notEqual(schemeColors({palette: 'house', accent: '#1F8A5B'}, {dark}).bg, own.bg, 'and follows the accent');
    floors(own, 'lone accent ' + (dark ? 'dark' : 'light'));
  }
});

test('paper and ink override those roles, each on its own', () => {
  const p = schemeColors({palette: 'house', paper: '#0F1B2D'}, {});
  assert.equal(p.bg, '#0F1B2D');
  const i = schemeColors({palette: 'house', ink: '#222222'}, {});
  assert.equal(i.bg, '#FAF8F2'); assert.equal(i.ink, '#222222');
  assert.deepEqual(schemeRoles({palette: 'house', paper: '#0F1B2D', ink: '#222222', accent: '#E8C100'}, false), {paper: '#0F1B2D', ink: '#222222', accent: '#E8C100'});
});

const HOSTILE = [
  ['#FFF3B0', '#FFF3B0', '#FFF3B0'], ['#FFFFFF', '#FFFFFF', '#FFFFFF'], ['#000000', '#000000', '#000000'],
  ['#777777', '#777777', '#777777'], ['#7B7B7B', '#707070', '#808080'], ['#767676', '#FFFFFF', '#000000'],
  ['#FFFFFF', '#141414', '#FFFF00'], ['#FFFF00', '#FFFF00', '#FFFF00'], ['#0F1B2D', '#0F1B2D', '#0F1B2D'],
  ['#808080', '#808080', '#00FF00'], ['#757575', '#8A8A8A', '#6E6E6E'], ['#FF00FF', '#00FFFF', '#FFFF00'],
  ['#2B2B2B', '#2B2B2B', '#E8C100'], ['#C0C0C0', '#C8C8C8', '#B8B8B8'], ['#7F7F7F', '#7F7F7F', '#7F7F7F'],
];
function randomTriples(n){
  let s = 20261211; const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const hex = () => '#' + [0, 0, 0].map(() => Math.floor(next() * 256).toString(16).padStart(2, '0')).join('').toUpperCase();
  return Array.from({length: n}, () => [hex(), hex(), hex()]);
}
test('arbitrary custom paper, ink and accent keep every floor, hostile ones included', () => {
  const triples = [...HOSTILE, ...randomTriples(45)];
  assert.ok(triples.length >= 30);
  for(const [paper, ink, accent] of triples) for(const dark of [false, true]) for(const set of [{paper, ink, accent}, {paper}, {ink, accent}, {paper, accent}, {ink}, {accent}])
    floors(schemeColors({palette: 'house', ...set}, {dark}), JSON.stringify(set) + (dark ? ' dark' : ' light'));
});

test('the page says when it moved a custom ink or accent', () => {
  const model = {palette: 'house', paper: '#FFF3B0', ink: '#FFF3B0'}, C = schemeColors(model, {});
  assert.notEqual(C.ink, model.ink, 'ink equal to paper is rescued, so the menu can say it moved the ink');
  assert.ok(cc(C.ink, C.bg) >= FLOOR);
  const kept = schemeColors({palette: 'house', paper: '#FFF3B0', ink: '#222222'}, {});
  assert.equal(kept.ink, '#222222', 'a readable ink is left as written');
});

test('paper: and ink: parse; a bad value warns in the accent style', () => {
  const ok = parse('paper: #0F1B2D\nink: #f3f0e8\nNOW\nOne');
  assert.equal(ok.paper, '#0F1B2D'); assert.equal(ok.ink, '#f3f0e8'); assert.deepEqual(ok.warnings, []);
  const bad = parse('paper: navy\nink: #12345\nNOW\nOne');
  assert.equal(bad.paper, null); assert.equal(bad.ink, null);
  assert.match(bad.warnings.join('\n'), /line 1: paper wants a 6-digit hex like #FAF8F2/);
  assert.match(bad.warnings.join('\n'), /line 2: ink wants a 6-digit hex like #1D1A22/);
  for(const name of NAMES) assert.equal(parse('palette: ' + name + '\nNOW\nOne').palette, name);
  assert.equal(parse('NOW\nOne').palette, 'house', 'the default palette is house');
  assert.match(parse('palette: neon\nNOW\nOne').warnings.join(' '), /Options: house, sage, ocean, slate, ember, plum, tide, plain/);
});

test('the paint reaches the artefact: the default Roadmap sits on cream, a lone accent on its own paper', () => {
  const measure = (s, f) => s.length * (+f.match(/([\d.]+)px/)[1]) * .48;
  const svg = m => renderChapter(parse(m), {measure, today: '2026-09-04', width: 1440});
  assert.match(svg('NOW\nCore: One'), /<rect[^>]*fill="#FAF8F2"/);
  const lone = svg('accent: #E8C100\nNOW\nCore: One');
  assert.doesNotMatch(lone, /fill="#FAF8F2"/);
  assert.match(svg('paper: #0F1B2D\nNOW\nCore: One'), /<rect[^>]*fill="#0F1B2D"/);
});
