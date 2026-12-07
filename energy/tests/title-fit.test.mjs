import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitTitle, pageTitle, TITLE_MAX_LINES} from '../../assets/energy-title-fit.js';

const measure = t => t.length * 10;
test('a title that fits is returned untouched', () => assert.deepEqual(fitTitle('Wexcombe base case', '18px x', 400, measure), ['Wexcombe base case']));
test('a long title wraps inside the width and stops at the line cap with an ellipsis', () => {
  const lines = fitTitle('word '.repeat(200), '18px x', 300, measure);
  assert.equal(lines.length, TITLE_MAX_LINES);
  assert.ok(lines.every(l => measure(l) <= 300), lines.join('|'));
  assert.ok(lines.at(-1).endsWith('…'));
});
test('one unbroken word wider than the line is cut with an ellipsis, not split over lines', () => {
  const lines = fitTitle('W'.repeat(300), '18px x', 300, measure);
  assert.equal(lines.length, 1); assert.ok(lines[0].endsWith('…') && measure(lines[0]) <= 300);
});
test('the page row cuts only words over the limit', () => {
  assert.equal(pageTitle('Wexcombe 100MW/2h'), 'Wexcombe 100MW/2h');
  assert.equal(pageTitle('W'.repeat(300)).length, 40);
});

/* The title is drawn at weight 700, so it must be measured at 700: measured lighter, it overran its margin on fonts whose bold
   runs wider (CI, 2026-12-07: "the artefact title runs to 365 of 370"). */
const COLORS = {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#C05621', bg: '#f7f8f6', err: '#b33', track: '#edf0ee', status: {}};
for(const [tool, doc] of [
  ['cycles', 'battery: 100MW / 200MWh\nspread: 35..85\ncharge: 15..45\nrte: 86..90%\nfade: 0.006..0.012 %/cycle\ncalendar: 1.0..1.8 %/yr\ncycles: 6000 over 15yr'],
  ['risk', 'merchant: 60..180\nfloor: 70 share 60% fee 5\ntoll: 95'],
]) for(const width of [370, 1200]) test(`${tool} at ${width}: the artefact title is measured at the weight it is drawn`, async () => {
  const {parse} = await import(`../${tool}/parse.js`), {simulate} = await import(`../${tool}/engine.js`), {render} = await import(`../${tool}/render.js`);
  const fonts = [];
  const measure = (t, font = '') => { if(/Wexcombe/.test(t)) fonts.push(font); return t.length * 7; };
  const m = parse('title: ' + 'Wexcombe long title '.repeat(60) + '\n' + doc);
  assert.ok(render(m, simulate(m, {seed: 1, n: 400}), {colors: COLORS, measure, width}).includes('Wexcombe'));
  assert.ok(fonts.length > 0 && fonts.every(f => /^700 /.test(f)), `measured as ${[...new Set(fonts)].join(' | ')}`);
});
