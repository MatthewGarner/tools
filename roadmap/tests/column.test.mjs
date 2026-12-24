/* column: fills Spotlight's side column (2026-12-24). Plain by default. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {setConfigKey} from '../edit-targets.js';
import {renderChapter, renderChapterPages, chapterColors, chapterContrast} from '../chapter-svg.js';
import {roadmapToMarkdown} from '../markdown.js';
import {markdownToRoadmapDsl} from '../import.js';
import {sameRevision} from '../planning/settings.js';

const BODY = 'NOW\nCore: Resume a book [doing]\n\nNEXT\nCore: Share a shelf [risk]\nGrowth: Digest [blocked]\n\nLATER\nPlatform: Sync [done]';
const doc = (column, style = 'focus') => `title: T\nstyle: ${style}\n${column ? 'column: ' + column + '\n' : ''}${BODY}`;
const draw = (src, ctx = {}) => renderChapter(parse(src), {width: 1280, ...ctx});
const filled = svg => svg.match(/<rect[^>]*data-rail=""[^>]*>/)?.[0].match(/ fill="([^"]+)"/)[1];

test('without column: Spotlight is divided by a hairline, and plain says the same', () => {
  assert.match(draw(doc()), /<line data-rail=""/);
  assert.equal(filled(draw(doc())), undefined);
  assert.equal(draw(doc('plain')), draw(doc()));
});

test('accent and a hex fill the column, on the page and on the slide', () => {
  assert.equal(filled(draw(doc('accent'))), chapterColors(parse(doc('accent')), {}).rail);
  assert.equal(filled(draw(doc('#0A5C4A'))), '#0a5c4a');
  const slides = renderChapterPages(parse(doc('#0A5C4A')), {}).pages;
  assert.equal(filled(slides[0]), '#0a5c4a');
});

test('every word on a filled column reads at 4.5:1, whatever the fill and theme', () => {
  for(const fill of ['#ffffff', '#ffe08a', '#808080', '#777777', '#604485', '#000000'])for(const dark of [false, true]){
    const svg = draw(doc(fill), {dark}), x = +svg.match(/<rect x="([\d.]+)"[^>]*data-rail/)[1];
    const words = [...svg.matchAll(/<text x="([\d.]+)"[^>]*? fill="([^"]+)"[^>]*>([^<]*)/g)].filter(m => +m[1] > x);
    assert.ok(words.length >= 8, fill + ': the column has its words');
    for(const [, , ink, word] of words) assert.ok(chapterContrast(ink, fill) >= 4.5, `${fill} ${dark ? 'dark' : 'light'}: ${word} in ${ink}`);
  }
});

test('the other views do not change', () => {
  for(const style of ['board', 'grid', 'register']) assert.equal(draw(doc('accent', style)), draw(doc('', style)), style);
});

test('a wrong value warns and stays plain', () => {
  const m = parse(doc('puce'));
  assert.equal(m.column, null);
  assert.match(m.warnings.join(), /column wants accent, plain or a 6-digit hex/);
});

test('a lane called Column stays a lane, and choosing a colour never overwrites it', () => {
  const src = 'style: focus\nNOW\nColumn: Rebuild the header\nNEXT\nCore: A';
  assert.deepEqual(parse(src).items.map(i => [i.lane, i.title]), [['Column', 'Rebuild the header'], ['Core', 'A']]);
  const next = setConfigKey(src, 'column', 'accent');
  assert.equal(next, 'style: focus\ncolumn: accent\nNOW\nColumn: Rebuild the header\nNEXT\nCore: A');
  assert.equal(setConfigKey(next, 'column', ''), src);
});

test('the colour survives Markdown out and back', () => {
  const md = roadmapToMarkdown(parse(doc('#0A5C4A')));
  assert.match(md, /`column: #0a5c4a`/);
  assert.match(markdownToRoadmapDsl(md), /column: #0a5c4a/);
});

test('a column colour is decoration to a returned proposal; a lane called Column is work', () => {
  const at = text => ({text, pins: []}), base = 'style: focus\nNOW\nColumn: Rebuild the header';
  assert.ok(sameRevision(at(base), at(setConfigKey(base, 'column', '#0a5c4a'))));
  assert.ok(!sameRevision(at(base), at(base.replace('Rebuild', 'Remove'))));
});
