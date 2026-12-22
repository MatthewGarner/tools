/* Copy PNG in Opportunity tree, Assumption map and Wardley map is Volvelle's
   figure on a 16:9 slide: the whole figure, readable, or nothing. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimate} from '../volvelle/engine.js';
import {catalog} from '../volvelle/catalog.js';
import {smallestCopied} from '../volvelle/slide-image.js';
import {slide as why} from '../why/slide.js';
import {slide as map} from '../map/slide.js';
import {slide as wardley} from '../wardley/slide.js';

const slides = {why, map, wardley};
const ctx = {dark: false, measure: estimate, today: '2026-12-22'};
const text = svg => svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Read the drawing back from the markup: its box on the slide and its smallest type.
function placed(svg){
  const inner = svg.match(/<svg\b[^>]*>/g)[1], at = name => +inner.match(new RegExp('\\s' + name + '="([\\d.]+)"'))[1];
  const scale = at('width') / +inner.match(/viewBox="([^"]+)"/)[1].split(' ')[2];
  return {width: at('width'), height: at('height'),
    points: Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map(m => +m[1])) * scale * .75};
}

test('the copied slide is 16:9, filled and readable', () => {
  for(const [tool, slide] of Object.entries(slides)) for(const view of tool === 'why' ? ['ost', 'map'] : [undefined]){
    const svg = slide({source: catalog[tool].source, view}, ctx), at = placed(svg), what = [tool, view, JSON.stringify(at)].join(' ');
    assert.match(svg, /^<svg [^>]*width="1280" height="720"/, what);
    assert.ok(at.width > 1280 * .9 || at.height > 720 * .9, what);
    assert.ok(at.points >= 8, what);
  }
});

test('the slide keeps every item, including unplaced ones and loops', () => {
  const cases = [
    [why, {source: 'outcome: Keep readers\n  Lost place\n    Bookmark sync [testing]\n      ? Readers want it', view: 'ost'}, ['Keep readers', 'Lost place', 'Bookmark sync', 'Readers want it']],
    [map, {source: 'preset: assumptions\nReaders pay @ 30,80\nNo place yet'}, ['Readers pay', 'No place yet']],
    [wardley, {source: 'anchor: Reader\nShop @ product\nReader -> Shop -> Later'}, ['Reader', 'Shop', 'Later']],
    [wardley, {source: 'anchor: Reader\nShop @ product\nStock @ custom\nReader -> Shop -> Stock -> Shop'}, ['Reader', 'Shop', 'Stock']],
  ];
  for(const [slide, figure, labels] of cases){
    const seen = text(slide(figure, ctx));
    for(const label of labels) assert.ok(seen.includes(label), label + ' in ' + seen);
  }
});

test('a computed line is copied only when the source asks for it', () => {
  const computed = {map: /assumptions? (?:is|are) in test first/, wardley: /direct dependant/};
  for(const [tool, line] of Object.entries(computed)){
    const source = catalog[tool].source;
    assert.doesNotMatch(text(slides[tool]({source}, ctx)), line, tool);
    assert.match(text(slides[tool]({source: 'verdict: auto\n' + source}, ctx)), line, tool);
    assert.match(text(slides[tool]({source: 'verdict: Our own words\n' + source}, ctx)), /Our own words/, tool);
  }
});

test('a comparison copies the drawing that shows it, without the computed line', () => {
  let given;
  const svg = map({source: 'A @ 10,10', model: {verdict: null},
    compare: model => { given = model; return '<svg viewBox="0 0 800 450"><rect fill="#ffffff"/><text font-size="12">WAS · GONE</text></svg>'; }}, ctx);
  assert.match(svg, /WAS · GONE/);
  assert.equal(given.verdict, 'off');
});

test('a figure too crowded to read is refused, not shrunk', () => {
  const crowded = 'title: Dense\nanchor: Need\n' + Array.from({length: 30}, (_, i) =>
    'Capability with a deliberately long strategic source claim ' + (i + 1) + ' @ custom').join('\n');
  assert.equal(wardley({source: crowded}, ctx), null);
  const full = 'preset: assumptions\n' + Array.from({length: 12}, (_, i) => `Belief number ${i + 1} about readers @ ${8 * i},${17 * i % 95}`).join('\n');
  assert.ok(placed(map({source: full}, ctx)).points >= smallestCopied, 'twelve items still copy, as they did before');
});
