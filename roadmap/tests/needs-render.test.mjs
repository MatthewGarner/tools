/* Dependencies on the artefact: the quiet lines, in every view and export. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {renderChapter, renderChapterPages, chapterColors} from '../chapter-svg.js';
import {layoutChapter, chapterFacts} from '../chapter-layout.js';

const visible = s => s.replace(/<desc>[\s\S]*?<\/desc>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ctx = {today: '2027-01-10'};
const styles = ['grid', 'board', 'focus', 'register'];
const SRC = `horizons: quarterly from Q1 2027 x4
Q1 2027
Platform: Sync engine rewrite [at risk] x2
Q2 2027
Platform: Offline downloads [needs: Sync engine rewrite]
Growth: Publisher licensing sign-off [blocked]
Q3 2027
Core: Old groundwork [done]
Q4 2027
Growth: Publisher storefront [needs: Publisher licensing sign-off]
Platform: E-reader sync [needs: Sync engine rewrite] [needs: Old groundwork]`;
const doc = style => 'style: ' + style + '\n' + SRC;

test('chapterFacts: a need is a quiet line, flagged needs carry the status word and colour key', () => {
  const m = parse(doc('grid'));
  const by = t => m.items.find(i => i.title === t);
  assert.deepEqual(chapterFacts(m, by('Offline downloads')).filter(f => f.kind === 'needs'),
    [{text: 'needs Sync engine rewrite (at risk)', kind: 'needs', status: 'risk'}]);
  assert.deepEqual(chapterFacts(m, by('Publisher storefront')).filter(f => f.kind === 'needs'),
    [{text: 'needs Publisher licensing sign-off (blocked)', kind: 'needs', status: 'blocked'}]);
  const er = chapterFacts(m, by('E-reader sync')).filter(f => f.kind === 'needs');
  assert.deepEqual(er.map(f => f.text), ['needs Sync engine rewrite (at risk)', 'needs Old groundwork (done)']);
  assert.equal(er[1].status, null, 'a done need is muted, not coloured');
});

test('chapterFacts: the needed item says how many wait on it', () => {
  const m = parse(doc('grid'));
  const by = t => m.items.find(i => i.title === t);
  assert.deepEqual(chapterFacts(m, by('Sync engine rewrite')).filter(f => f.kind === 'waits').map(f => f.text), ['2 wait on this']);
  assert.deepEqual(chapterFacts(m, by('Publisher licensing sign-off')).filter(f => f.kind === 'waits').map(f => f.text), ['1 waits on this']);
});

test('every view, live and exported, wide and narrow, shows both lines', () => {
  for(const style of styles){
    const m = parse(doc(style));
    const outputs = {
      wide: renderChapter(m, ctx), narrow: renderChapter(m, {...ctx, width: 360}), edit: renderChapter(m, {...ctx, edit: true}),
      slides: renderChapterPages(m, ctx).pages.join(' '),
    };
    for(const [name, svg] of Object.entries(outputs)){
      const text = visible(svg);
      assert.ok(text.includes('needs Sync engine rewrite (at risk)'), style + ' ' + name + ': needs line');
      assert.ok(text.includes('needs Publisher licensing sign-off (blocked)'), style + ' ' + name + ': blocked need');
      assert.ok(text.includes('2 wait on this') && text.includes('1 waits on this'), style + ' ' + name + ': waits line');
      assert.ok(text.includes('needs Old groundwork (done)'), style + ' ' + name + ': done need');
    }
  }
});

test('a flagged need is drawn in that status colour; a done need and the waits line stay muted', () => {
  const m = parse(doc('board')), C = chapterColors(m, ctx);
  const svg = renderChapter(m, ctx);
  const fillOf = phrase => (svg.match(new RegExp('<text[^>]*fill="([^"]+)"[^>]*>' + phrase.replace(/[()]/g, '\\$&'))) || [])[1];
  assert.equal(fillOf('needs Sync engine rewrite (at risk)'), C.status.risk);
  assert.equal(fillOf('needs Publisher licensing sign-off (blocked)'), C.status.blocked);
  assert.equal(fillOf('needs Old groundwork (done)'), C.muted);
  assert.equal(fillOf('2 wait on this'), C.muted);
});

test('a long need wraps and never truncates; the cards still fit and nothing overlaps', () => {
  const long = 'A very long title for the thing that must land first and keeps going for several words more than a card is wide';
  const src = 'horizons: quarterly from Q1 2027 x4\nQ1 2027\nPlatform: ' + long + ' [blocked]\nQ2 2027\nPlatform: Offline [needs: ' + long + ']';
  for(const style of styles) for(const width of [1440, 360]){
    const m = parse('style: ' + style + '\n' + src);
    const L = layoutChapter(m, {...ctx, width});
    // what the page already did with the long title alone (the default measure puts Spotlight's rail over the edge): needs must not make it worse
    const base = layoutChapter(parse('style: ' + style + '\n' + src.replace(' [needs: ' + long + ']', '')), {...ctx, width});
    assert.ok(L.fits || !base.fits, style + ' ' + width + ' fits');
    const svg = renderChapter(m, {...ctx, width});
    assert.ok(visible(svg).includes('needs ' + long + ' (blocked)'), style + ' ' + width + ': the whole title survives the wrap');
    for(const r of L.rows){   // blocks of one card never overlap vertically within a column of the card
      const ranges = r.blocks.filter(b => b.x === undefined || b.x === 0).map(b => [b.y, b.y + b.lines.length * b.step]).sort((a, b) => a[0] - b[0]);
      for(let i = 1; i < ranges.length; i++) assert.ok(ranges[i][0] >= ranges[i - 1][1] - 0.01, style + ' ' + width + ': overlap in ' + r.item.title);
    }
  }
});

test('a document without needs renders exactly as before (no new facts on any item)', () => {
  const m = parse('style: board\nNOW\nA [doing] -- n\nNEXT\nB [bet: x]\nC [if x]');
  for(const it of m.items) assert.deepEqual(chapterFacts(m, it).filter(f => f.kind === 'needs' || f.kind === 'waits'), []);
});

test('a need that never runs in the current world reads (dropped), muted, like the other states', () => {
  const m = parse('NOW\nRetention [bet: retention lost]\nNEXT\nNudges [if retention]\nSync [needs: Nudges]');
  assert.equal(m.items[1].worldState, 'dropped');
  const f = chapterFacts(m, m.items[2]).find(x => x.kind === 'needs');
  assert.deepEqual(f, {text: 'needs Nudges (dropped)', kind: 'needs', status: null});
  for(const style of styles) assert.ok(visible(renderChapter(parse('style: ' + style + '\n' + 'NOW\nRetention [bet: retention lost]\nNEXT\nNudges [if retention]\nSync [needs: Nudges]'), ctx)).includes('needs Nudges (dropped)'), style);
});
