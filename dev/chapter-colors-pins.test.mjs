import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse as timelineParse} from '../timeline/parse.js';
import {EXAMPLES as TIMELINE} from '../timeline/examples.js';
import {observatoryColors} from '../timeline/observatory.js';
import {parse as caseParse} from '../case/parse.js';
import {EXAMPLES as CASES} from '../case/examples.js';
import {reviewColors} from '../case/render.js';
import {schemeColors} from '../assets/chapter-schemes.js';

const pick = c => [c.bg, c.ink, c.muted, c.accent, c.rail, c.tint, c.band, c.status.risk];

const strip = s => s.split('\n').filter(l => !/^(palette|accent|paper|ink)\s*:/i.test(l)).join('\n');

test('all unbranded chapter views use the same house roles in both themes', () => {
  for(const dark of [false,true]){
    const want = schemeColors({palette:'house'}, {dark});
    for(const ex of CASES) assert.deepEqual(reviewColors(caseParse(strip(ex.text)), {dark}),want);
    for(const ex of TIMELINE) {
      const got = observatoryColors(timelineParse(strip(ex.src)), {dark});
      for(const key of Object.keys(want))assert.deepEqual(got[key],want[key],key);
    }
  }
});

test('a chosen palette, paper, ink or accent draws the same scheme on Timeline and Case as on Roadmap', () => {
  for(const line of ['palette: sage', 'palette: ember', 'accent: #C05621', 'paper: #0F1B2D', 'ink: #3A2A1F'])for(const dark of [false, true]){
    const want = schemeColors({palette: '', ...Object.fromEntries([line.split(': ')])}, {dark});
    const t = observatoryColors(timelineParse(strip(TIMELINE[0].src) + '\n' + line), {dark}), c = reviewColors(caseParse(strip(CASES[0].text) + '\n' + line), {dark});
    for(const [name, got] of [['Timeline', t], ['Case', c]]) assert.deepEqual(pick(got), pick(want), name + ' ' + line + (dark ? ' dark' : ''));
  }
  assert.match(TIMELINE[0].src, /^palette: sage$/m, 'the Timeline example shows a palette (it set accent: #326752 before)');
});
