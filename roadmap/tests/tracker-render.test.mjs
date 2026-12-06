/* Tracker fields on the artefact: the quiet line, the Key and Owner columns, group: owner, the undated break. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {renderChapter, renderChapterPages} from '../chapter-svg.js';
import {layoutChapter} from '../chapter-layout.js';
import {registerOwnerGroups} from '../cond-parts.js';

const ctx = {today: '2027-01-10'};
const styles = ['grid', 'board', 'focus', 'register'];
const visible = s => s.replace(/<desc>[\s\S]*?<\/desc>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const SRC = `links: https://tracker.example.com/browse/
horizons: quarterly from Q1 2027 x4, Later
Q1 2027
Platform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya] x2
Social: Reading streaks [risk] [key: LAN-152] [owner: Sam]
Q2 2027
Reading: Offline reading [key: LAN-114] [needs: LAN-101] -> https://example.com/own
Platform: Accessibility audit fixes [owner: Ana] [fixed: 2027-06-28]
Q3 2027
Platform: Plain card
Later
Reading: Audiobook pilot [blocked] [key: LAN-171] -- waiting on the licensing deal`;
const doc = style => 'style: ' + style + '\n' + SRC;

test('the quiet line sits under the title in every live view: key, then owner, with the key as the link', () => {
  for(const style of styles){
    const m = parse(doc(style));
    assert.deepEqual(m.warnings, [], style);
    const svg = renderChapter(m, ctx);
    if(style === 'register') assert.match(visible(svg), /LAN-101 Priya/, style + ' key and owner are columns');
    else assert.match(visible(svg), /LAN-101 · Priya/, style);
    if(style !== 'register') assert.match(visible(svg), /LAN-152 · Sam/, style);
    assert.match(svg, /<a href="https:\/\/tracker\.example\.com\/browse\/LAN-101"[^>]*>\s*<text[^>]*>LAN-101<\/text>/, style + ' key links via links:');
    assert.match(svg, /<a href="https:\/\/example\.com\/own"[^>]*>\s*<text[^>]*>LAN-114<\/text>/, style + ' an own url wins');
  }
  /* an owner alone, no key */
  assert.match(visible(renderChapter(parse(doc('board')), ctx)), /Accessibility audit fixes[\s\S]*Ana/);
});

test('a card with neither field is no taller than before, and one with them is no more than one line taller', () => {
  for(const style of ['grid', 'board', 'focus']){
    const grid = style === 'grid';   // a grid row takes its track's height, so only the blocks can be compared there
    const withTags = parse(doc(style)), without = parse(doc(style).replace(/ \[key: [^\]]+\]| \[owner: [^\]]+\]/g, ''));
    const a = layoutChapter(withTags, ctx).rows, b = layoutChapter(without, ctx).rows;
    const h = (rows, t) => rows.find(r => r.item.title === t).h;
    assert.ok(!a.find(r => r.item.title === 'Plain card').blocks.some(x => x.kind === 'key' || x.kind === 'owner'), style);
    if(!grid){
      assert.equal(h(a, 'Plain card'), h(b, 'Plain card'), style);
      const extra = h(a, 'Reading streaks') - h(b, 'Reading streaks');
      assert.ok(extra > 0 && extra <= 24, style + ' ' + extra);
    }
    const line = a.find(r => r.item.title === 'Reading streaks').blocks.filter(x => x.kind === 'key' || x.kind === 'owner');
    assert.equal(line.length, 2); assert.equal(line[0].y, line[1].y, 'key and owner share a line');
    assert.ok(line[0].size < a.find(r => r.item.title === 'Reading streaks').blocks.find(x => x.kind === 'title').size, 'quieter than the title');
  }
});

test('titles-only slides leave the line out, as they leave out notes', () => {
  for(const style of styles){
    const full = renderChapterPages(parse(doc(style)), {...ctx, measure: t => t.length * 7}).pages.map(visible).join(' ');
    const titles = renderChapterPages(parse(doc(style)), {...ctx, titlesOnly: true, measure: t => t.length * 7}).pages.map(visible).join(' ');
    assert.match(full, /LAN-101/, style); assert.doesNotMatch(titles, /LAN-101|Priya/, style);
  }
});

test('the register gains Key and Owner columns only when some item has the field', () => {
  const head = text => (renderChapter(parse('style: register\n' + text), ctx).match(/>(Initiative &amp; commentary|Key|Owner|Workstream|Horizon|Status &amp; condition)</g) || []).map(x => x.slice(1, -1));
  assert.deepEqual(head(SRC), ['Initiative &amp; commentary', 'Key', 'Owner', 'Workstream', 'Horizon', 'Status &amp; condition']);
  assert.deepEqual(head('NOW\nA'), ['Initiative &amp; commentary', 'Workstream', 'Horizon', 'Status &amp; condition']);
  assert.deepEqual(head('NOW\nA [key: X-1]'), ['Initiative &amp; commentary', 'Key', 'Workstream', 'Horizon', 'Status &amp; condition']);
  assert.deepEqual(head('NOW\nA [owner: Sam]'), ['Initiative &amp; commentary', 'Owner', 'Workstream', 'Horizon', 'Status &amp; condition']);
  const l = layoutChapter(parse('style: register\n' + SRC), ctx);
  assert.ok(l.fits, 'the wider register still fits');
});

test('group: owner gives one section per owner in first-appearance order and a last "No owner"', () => {
  const m = parse('style: register\ngroup: owner\n' + SRC);
  assert.deepEqual(m.warnings, []);
  const groups = registerOwnerGroups(m, m.items);
  assert.deepEqual(groups.map(g => [g.label, g.items.map(i => i.title)]), [
    ['Priya', ['Sync engine rewrite']], ['Sam', ['Reading streaks']], ['Ana', ['Accessibility audit fixes']],
    ['No owner', ['Offline reading', 'Plain card', 'Audiobook pilot']]]);
  const svg = renderChapter(m, ctx), text = visible(svg);
  assert.ok(text.indexOf('Priya') < text.indexOf('Sam') && text.indexOf('Sam') < text.indexOf('Ana') && text.indexOf('Ana') < text.indexOf('No owner'));
  assert.doesNotMatch((svg.match(/>(Owner)</g) || []).join(), /Owner/, 'the section heading says it, so there is no Owner column');
  assert.match(text, /LAN-101/, 'rows keep their key');
  assert.match(text, /Q2 2027/); assert.match(text, /Accessibility audit fixes/); assert.match(text, /Fixed 28 Jun 2027/);
  assert.ok(layoutChapter(m, ctx).fits);
  assert.ok(parse('style: board\ngroup: owner\nNOW\nA').warnings.includes('group: only affects the register view'));
  const phone = renderChapter(m, {...ctx, width: 390});
  assert.ok(visible(phone).indexOf('Priya') < visible(phone).indexOf('No owner'));
  const slides = renderChapterPages(m, {...ctx, measure: t => t.length * 7}).pages.map(visible).join(' ');
  assert.ok(slides.indexOf('Priya') < slides.indexOf('No owner'));
});

test('the time grid draws undated columns after a break, headed "No date"; other styles treat them as ordinary columns', () => {
  const grid = parse(doc('grid'));
  const l = layoutChapter(grid, ctx);
  const sec = n => l.sections.find(s => s.name === n);
  const gap = sec('Later').x - (sec('Q4 2027').x + sec('Q4 2027').w);
  const plain = sec('Q4 2027').x - (sec('Q3 2027').x + sec('Q3 2027').w);
  assert.ok(gap >= plain + 30, 'a break of ' + (gap - plain) + ' beyond the usual gutter');
  assert.equal(sec('Later').role, 'muted');
  assert.match(visible(renderChapter(grid, ctx)), /Later No date/);
  assert.ok(l.fits);
  for(const style of ['board', 'focus', 'register']){
    const lo = layoutChapter(parse(doc(style)), ctx);
    assert.ok(!lo.sections.some(s => s.name === 'No date'), style);
  }
  assert.doesNotMatch(visible(renderChapter(parse(doc('grid').replace(', Later', '')).items.length ? parse('style: grid\nhorizons: quarterly from Q1 2027 x4\nQ1 2027\nA'): grid, ctx)), /No date/);
});

test('the widest case, x8 and two undated columns, lays out in every style and as a slide set', () => {
  const body = 'horizons: quarterly from Q1 2027 x8, Later, Not planned\nQ1 2027\nPlatform: Sync engine rewrite [key: LAN-101] [owner: Priya] x3\nQ4 2028\nGrowth: Storefront [key: LAN-9] [owner: Sam]\nLater\nReading: Audiobook pilot [key: LAN-171] [owner: Ana]\nNot planned\nReading: Translation mode';
  for(const style of styles){
    const m = parse('style: ' + style + '\n' + body);
    assert.deepEqual(m.warnings, [], style);
    assert.equal(m.horizons.length, 10);
    const l = layoutChapter(m, ctx);
    assert.ok(l.rows.length === 4, style);
    const set = renderChapterPages(m, {...ctx, measure: t => t.length * 7});
    assert.ok(set.complete, style + ' slides are complete');
  }
});

test('the separator in the quiet line is evenly spaced: the gap before the dot is the gap after it', () => {
  const measure = t => [...t].reduce((w, c) => w + (c === ' ' ? 3 : 7), 0);   // a space is narrower than a letter
  for(const style of ['grid', 'board', 'focus']){
    const lay = layoutChapter(parse(doc(style)), {...ctx, measure});
    const row = lay.rows.find(r => r.item.key === 'LAN-101');
    const key = row.blocks.find(b => b.kind === 'key'), owner = row.blocks.find(b => b.kind === 'owner');
    assert.equal(owner.lines[0], '· Priya');
    assert.equal(owner.x - Math.max(...key.lines.map(t => measure(t))), 3, style + ': the gap before the dot is one space wide, as the gap after it is');
  }
});

test('the phone grid says "No date" under an undated column heading, and dated ones stay as they were', () => {
  const m = parse(doc('grid'));
  const lay = layoutChapter(m, {...ctx, phone: true, width: 390});
  const hints = lay.sections.filter(s => s.hint).map(s => [s.name, s.hint.text]);
  assert.deepEqual(hints, [['Later', 'No date']]);
  assert.match(visible(renderChapter(m, {...ctx, phone: true, width: 390})), /Later No date/);
});
