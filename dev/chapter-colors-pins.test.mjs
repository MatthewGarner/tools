/* Timeline and Case share the Chapter colour engine with Roadmap, and must not move when Roadmap's colour schemes arrive.
   The values below were taken from main before the schemes were written: a few readable hexes, and a digest of every role
   for each example, in light and dark, plain and with an accent or palette written over it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse as timelineParse} from '../timeline/parse.js';
import {EXAMPLES as TIMELINE} from '../timeline/examples.js';
import {observatoryColors} from '../timeline/observatory.js';
import {parse as caseParse} from '../case/parse.js';
import {EXAMPLES as CASES} from '../case/examples.js';
import {reviewColors} from '../case/render.js';

const digest = o => createHash('sha256').update(JSON.stringify(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1))).digest('hex').slice(0, 16);
const pick = c => [c.bg, c.ink, c.muted, c.accent, c.rail, c.tint, c.band, c.status.risk];

test('Timeline colours for its first example are what main produced', () => {
  const m = timelineParse(TIMELINE[0].src);
  assert.deepEqual(pick(observatoryColors(m, {})), ['#F6F3ED', '#171914', '#656762', '#326752', '#326752', '#ebebe4', '#e7e9e1', '#895f01']);
  assert.deepEqual(pick(observatoryColors(m, {dark: true})), ['#171A18', '#F6F3ED', '#B8BDB8', '#658d7d', '#326752', '#1b2520', '#1c2822', '#D2AE5B']);
});

test('Case colours for its first example are what main produced', () => {
  const m = caseParse(CASES[0].text);
  assert.deepEqual(pick(reviewColors(m, {})), ['#F6F3ED', '#171914', '#656762', '#516d63', '#526F65', '#edece6', '#eae9e3', '#895f01']);
  assert.deepEqual(pick(reviewColors(m, {dark: true})), ['#171A18', '#F6F3ED', '#B8BDB8', '#758c84', '#526F65', '#1f2623', '#222926', '#D2AE5B']);
});

test('every Timeline and Case colour role is unchanged, with and without a palette or accent', () => {
  const pins = {
    'timeline-false': '1c225dbbbd27d237', 'timeline-ember-false': '1c225dbbbd27d237', 'timeline-accent-false': '06aaf61a05bda087',
    'case-false': '245f5ae1985dedd3', 'case-accent-false': '65b37448e88a9f0a', 'case-plum-false': 'e4a2aa6799cb7949',
    'timeline-true': 'd34196b431f4c9bf', 'timeline-ember-true': 'd34196b431f4c9bf', 'timeline-accent-true': '83ee9cda3bc7b8c1',
    'case-true': '820849aa04f52dea', 'case-accent-true': '7aafeab2d6221096', 'case-plum-true': 'c1081e0d675db390',
  };
  const got = {};
  for(const dark of [false, true]){
    got['timeline-' + dark] = digest(observatoryColors(timelineParse(TIMELINE[0].src), {dark}));
    got['timeline-ember-' + dark] = digest(observatoryColors(timelineParse(TIMELINE[0].src + '\npalette: ember'), {dark}));
    got['timeline-accent-' + dark] = digest(observatoryColors(timelineParse(TIMELINE[0].src + '\naccent: #E8C100'), {dark}));
    got['case-' + dark] = digest(reviewColors(caseParse(CASES[0].text), {dark}));
    got['case-accent-' + dark] = digest(reviewColors(caseParse(CASES[0].text + '\naccent: #C05621'), {dark}));
    got['case-plum-' + dark] = digest(reviewColors(caseParse(CASES[0].text + '\npalette: plum'), {dark}));
  }
  assert.deepEqual(got, pins);
});
