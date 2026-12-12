/* Timeline and Case share the Chapter colour engine with Roadmap, and must not move when no colour is chosen.
   The values below were taken from main: a few readable hexes, and a digest of every role for each example with its colour
   lines removed, in light and dark. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse as timelineParse} from '../timeline/parse.js';
import {EXAMPLES as TIMELINE} from '../timeline/examples.js';
import {observatoryColors} from '../timeline/observatory.js';
import {parse as caseParse} from '../case/parse.js';
import {EXAMPLES as CASES} from '../case/examples.js';
import {reviewColors} from '../case/render.js';
import {schemeColors} from '../assets/chapter-schemes.js';

const digest = o => createHash('sha256').update(JSON.stringify(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1))).digest('hex').slice(0, 16);
const pick = c => [c.bg, c.ink, c.muted, c.accent, c.rail, c.tint, c.band, c.status.risk];

const strip = s => s.split('\n').filter(l => !/^(palette|accent|paper|ink)\s*:/i.test(l)).join('\n');

test('Case colours for its first example are what main produced', () => {
  const m = caseParse(CASES[0].text);
  assert.deepEqual(pick(reviewColors(m, {})), ['#F6F3ED', '#171914', '#656762', '#516d63', '#526F65', '#edece6', '#eae9e3', '#895f01']);
  assert.deepEqual(pick(reviewColors(m, {dark: true})), ['#171A18', '#F6F3ED', '#B8BDB8', '#758c84', '#526F65', '#1f2623', '#222926', '#D2AE5B']);
});

/* 2026-12-12 (Matt: Case and Timeline take the eight palettes): with no colour chosen they keep the Chapter colours, every
   role as main drew it (digests taken from origin/main a5c37e7f). A chosen colour draws the whole scheme, as on Roadmap. */
test('every Timeline and Case colour role is unchanged when no colour is chosen', () => {
  const pins = {'timeline-false': '010d9c64e331d94e', 'timeline-true': '2d17df0711e5509e', 'case-false': '245f5ae1985dedd3', 'case-true': '820849aa04f52dea'};
  const got = {};
  for(const dark of [false, true]){
    got['timeline-' + dark] = digest(observatoryColors(timelineParse(strip(TIMELINE[0].src)), {dark}));
    got['case-' + dark] = digest(reviewColors(caseParse(strip(CASES[0].text)), {dark}));
  }
  assert.deepEqual(got, pins);
});

test('a chosen palette, paper, ink or accent draws the same scheme on Timeline and Case as on Roadmap', () => {
  for(const line of ['palette: sage', 'palette: ember', 'accent: #C05621', 'paper: #0F1B2D', 'ink: #3A2A1F'])for(const dark of [false, true]){
    const want = schemeColors({palette: '', ...Object.fromEntries([line.split(': ')])}, {dark});
    const t = observatoryColors(timelineParse(strip(TIMELINE[0].src) + '\n' + line), {dark}), c = reviewColors(caseParse(strip(CASES[0].text) + '\n' + line), {dark});
    for(const [name, got] of [['Timeline', t], ['Case', c]]) assert.deepEqual(pick(got), pick(want), name + ' ' + line + (dark ? ' dark' : ''));
  }
  assert.match(TIMELINE[0].src, /^palette: sage$/m, 'the Timeline example shows a palette (it set accent: #326752 before)');
});
