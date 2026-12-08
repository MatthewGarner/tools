/* Spotlight on a phone groups conditional work under "Only if <bet> pays off" labels.
   Pure: parse -> layoutChapter / renderChapter. A plan with no open bet is not touched. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, applyWorld} from '../parse.js';
import {layoutChapter} from '../chapter-layout.js';
import {renderChapter, chapterColors} from '../chapter-svg.js';

const measure = (s, f) => (s ? s.length : 0) * ((/(\d+)px/.exec(String(f)) || [])[1] || 12) * 0.55;
const colors = {
  bg: '#fff', card: '#fff', border: '#ccc', ink: '#111', muted: '#666', accent: '#08c', accentInk: '#067', err: '#c00',
  status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'},
  statusInk: {done: '#1C753C', doing: '#0B709A', risk: '#8E6200', blocked: '#B3403A'},
};
const ctx = (extra = {}) => ({colors, measure, today: '2026-08-09', width: 360, edit: true, ...extra});
const DOC = 'style: focus\ntitle: T\nNOW\nCore: Foundation\nCore: Reminders engine [bet: reminders]\n' +
  'NEXT\nCore: Smart nudges [if reminders]\nCore: Manual digest [unless reminders]\nLATER\nCore: Later thing';
const zoneSections = L => L.sections.filter(s => s.zone);
const label = s => s.label.lines.join(' ');
const attrsOf = tag => Object.fromEntries([...tag.matchAll(/ ([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const ruleTags = svg => [...svg.matchAll(/<line [^>]*data-zone-rule="[^"]*"[^>]*\/>/g)].map(m => attrsOf(m[0]));
const condFacts = L => L.rows.flatMap(r => r.blocks.filter(b => b.kind === 'condition' && /^(if|unless) /.test(b.text)).map(b => b.text));

test('groups come after live rows, per zone: if side, then unless side, labelled with the bet', () => {
  const L = layoutChapter(parse(DOC), ctx());
  assert.deepEqual(zoneSections(L).map(label), ['Only if reminders pays off', 'Only if reminders does not pay off']);
  const next = L.rows.filter(r => r.item.h === 1).map(r => r.item.title);
  assert.deepEqual(next, ['Smart nudges', 'Manual digest']);
  const [a, b] = zoneSections(L);
  assert.equal(a.h, a.label.lines.length * a.label.step + 12);
  assert.equal(a.x, L.margin);
  assert.equal(a.label.weight, 600);
  const firstRow = L.rows.find(r => r.item.title === 'Smart nudges');
  assert.equal(firstRow.y, a.y + a.h);
  const lastIf = firstRow;
  assert.equal(b.y, lastIf.y + lastIf.h + 12 + 8);   // list leaves 12, the label sits 8 below that
  assert.equal(firstRow.x, L.margin);
  assert.equal(firstRow.w, L.width - 2 * L.margin);
});

test('live rows keep their order and come first; every item is drawn once under its own horizon', () => {
  const doc = 'style: focus\nNOW\nCore: A\nCore: B [bet: x]\nNEXT\nCore: C [if x]\nCore: D\nCore: E [unless x]\nCore: F';
  const m = parse(doc), L = layoutChapter(m, ctx());
  assert.deepEqual(L.rows.filter(r => r.item.h === 1).map(r => r.item.title), ['D', 'F', 'C', 'E']);
  assert.equal(L.rows.length, m.items.length);
  assert.deepEqual([...L.rows.map(r => r.item.title)].sort(), m.items.map(i => i.title).sort());
  const heads = L.sections.filter(s => !s.small).map(s => [s.name, s.y]);
  for(const r of L.rows){
    const at = heads.findIndex(([name]) => name === m.horizons[r.item.h]);
    assert.ok(r.y > heads[at][1] && (at === heads.length - 1 || r.y < heads[at + 1][1]), r.item.title + ' sits under its own horizon');
  }
});

test('the if / unless condition tag is gone from grouped rows in Spotlight on a phone, and stays in every other view', () => {
  assert.deepEqual(condFacts(layoutChapter(parse(DOC), ctx())), []);
  for(const style of ['grid', 'board', 'register']){
    const L = layoutChapter(parse(DOC.replace('style: focus', 'style: ' + style)), ctx());
    assert.deepEqual(condFacts(L).sort(), ['if reminders', 'unless reminders'], style);
    assert.equal(zoneSections(L).length, 0, style);
  }
  const wide = layoutChapter(parse(DOC), ctx({width: 1200}));
  assert.deepEqual(condFacts(wide).sort(), ['if reminders', 'unless reminders']);
  assert.equal(zoneSections(wide).length, 0);
});

test('other facts stay on a grouped row; a bet inside a group keeps its bet tag', () => {
  const m = parse('style: focus\nNOW\nCore: Root [bet: pricing]\nNEXT\nCore: Voices [bet: voices] [if pricing] [doing]\nCore: Extra [if voices]');
  const L = layoutChapter(m, ctx());
  const voices = L.rows.find(r => r.item.title === 'Voices').blocks.map(b => b.text);
  assert.ok(voices.includes('bet: voices') && voices.includes('Core') && voices.some(t => /progress/i.test(t)));
  assert.ok(!voices.includes('if pricing'));
});

test('a column with only an unless side draws one label', () => {
  const L = layoutChapter(parse('style: focus\nNOW\nCore: Root [bet: x]\nNEXT\nCore: Plan B [unless x]'), ctx());
  assert.deepEqual(zoneSections(L).map(label), ['Only if x does not pay off']);
});

test('a bet that depends on another bet stays in that bet\'s group, and its own riders get their own group', () => {
  const m = parse('style: focus\nNOW\nCore: Root [bet: pricing]\nNEXT\nCore: Voices [bet: voices] [if pricing]\nCore: Extra [if voices]\nCore: Other [if pricing]');
  const L = zoneSections(layoutChapter(m, ctx()));
  assert.deepEqual(L.map(label), ['Only if pricing pays off', 'Only if voices pays off']);
  const rows = layoutChapter(m, ctx()).rows.filter(r => r.item.h === 1).map(r => r.item.title);
  assert.deepEqual(rows, ['Voices', 'Other', 'Extra']);
});

test('done work with a condition is not grouped; a resolved bet and a condition cycle make no group', () => {
  const done = layoutChapter(parse('style: focus\nNOW\nCore: Root [bet: x]\nNEXT\nCore: Old [if x] [done]'), ctx());
  assert.equal(zoneSections(done).length, 0);
  const won = layoutChapter(parse('style: focus\nNOW\nCore: Root [bet: x won]\nNEXT\nCore: A [if x]\nCore: B [unless x]'), ctx());
  assert.equal(zoneSections(won).length, 0);
  const cyc = layoutChapter(parse('style: focus\nNOW\nCore: Foundation\nNEXT\nCore: P [bet: p] [if q]\nCore: Q [bet: q] [if p]\nCore: R [if p]'), ctx());
  assert.equal(zoneSections(cyc).length, 0);
});

test('a long title and a long bet name wrap inside the width', () => {
  const long = 'Rebuild the entire notification pipeline so every reminder reaches every device within a minute';
  const m = parse('style: focus\nNOW\nCore: Root [bet: a-rather-long-bet-name-that-keeps-going-and-going]\nNEXT\nCore: ' + long + ' [if a-rather-long-bet-name-that-keeps-going-and-going]');
  const L = layoutChapter(m, ctx());
  const [z] = zoneSections(L);
  assert.ok(z.label.lines.length >= 1);
  for(const b of [...L.rows.flatMap(r => r.blocks.map(x => ({...x, x: r.x + (x.x || 0)}))), ...L.sections.map(s => ({...s.label, x: s.x}))])
    for(const line of b.lines) assert.ok(b.x + measure(line, b.font) <= L.width - L.margin + 1, line);
  assert.ok(L.rows.find(r => r.item.title === long).blocks.find(b => b.kind === 'title').lines.length > 1);
});

test('a plan with no bets has no zone markup at all', () => {
  const svg = renderChapter(parse('style: focus\nNOW\nCore: A\nNEXT\nCore: B'), ctx());
  assert.ok(!svg.includes('data-zone'));
  const resolved = renderChapter(parse('style: focus\nNOW\nCore: Root [bet: x won]\nNEXT\nCore: A [if x]'), ctx());
  assert.ok(!resolved.includes('data-zone'));
});

test('open plan: rule states, one rule per group, clear of the text', () => {
  const svg = renderChapter(parse(DOC), ctx());
  const rules = ruleTags(svg), C = chapterColors(parse(DOC), ctx());
  assert.deepEqual(rules.map(r => [r['data-zone'], r['data-zone-rule'], r['data-zone-h']]),
    [['reminders|if', 'open', '1'], ['reminders|unless', 'open', '1']]);
  for(const r of rules){
    assert.equal(r.stroke, C.accent); assert.equal(r['stroke-width'], '1'); assert.equal(r['stroke-dasharray'], '5 5');
    assert.equal(r.x1, '6.5'); assert.equal(r.x1, r.x2);
  }
});

test('a what-if preview moves nothing: same rows, same height, only the rule states change', () => {
  const m = parse(DOC);
  const worlds = {};
  for(const w of ['open', 'won', 'lost']){
    const drawn = w === 'open' ? m : applyWorld(m, {reminders: w});
    assert.deepEqual(drawn.items.map(i => i.title), m.items.map(i => i.title), 'applyWorld keeps item order and length');
    const c = ctx({textModel: m, textBets: m.bets});
    const L = layoutChapter(drawn, c);
    worlds[w] = {rows: L.rows.map(r => [r.item.title, r.y, r.h]), height: L.height, labels: zoneSections(L).map(label), rules: ruleTags(renderChapter(drawn, c)).map(r => r['data-zone-rule'])};
  }
  assert.deepEqual(worlds.won.rows, worlds.open.rows); assert.deepEqual(worlds.lost.rows, worlds.open.rows);
  assert.equal(worlds.won.height, worlds.open.height); assert.equal(worlds.lost.height, worlds.open.height);
  assert.deepEqual(worlds.won.labels, worlds.open.labels);
  assert.deepEqual(worlds.open.rules, ['open', 'open']);
  assert.deepEqual(worlds.won.rules, ['live', 'dropped']);
  assert.deepEqual(worlds.lost.rules, ['dropped', 'live']);
});

test('live and dropped rule strokes', () => {
  const m = parse(DOC), c = ctx({textModel: m, textBets: m.bets}), C = chapterColors(m, c);
  const won = ruleTags(renderChapter(applyWorld(m, {reminders: 'won'}), c));
  assert.equal(won[0]['stroke-width'], '2'); assert.equal(won[0]['stroke-dasharray'], undefined); assert.equal(won[0].stroke, C.accent);
  assert.equal(won[0].x1, '6');
  assert.equal(won[1].stroke, C.border); assert.equal(won[1]['stroke-width'], '1'); assert.equal(won[1]['stroke-dasharray'], '5 5');
});

test('the what-if hit rect sits on the group label: full attributes on a fine pointer, bare on a coarse one, none unless editing', () => {
  const m = parse(DOC);
  const rects = svg => [...svg.matchAll(/<rect [^>]*data-zone="[^"]*"[^>]*\/>/g)].map(x => attrsOf(x[0]));
  const fine = rects(renderChapter(m, ctx({textBets: m.bets})));
  assert.equal(fine.length, 2);
  assert.equal(fine[0]['data-whatif'], 'reminders'); assert.equal(fine[0].role, 'button'); assert.equal(fine[0].tabindex, '0');
  assert.match(fine[0]['aria-label'], /what-if: reminders pays off or does not pay off/);
  assert.notEqual(fine[0]['data-zone'], fine[1]['data-zone']);
  const z = zoneSections(layoutChapter(m, ctx()))[0];
  assert.equal(+fine[0].y, z.y); assert.equal(+fine[0].width, z.w); assert.equal(+fine[0].height, z.h);
  const coarse = rects(renderChapter(m, ctx({textBets: m.bets, coarse: true})));
  assert.equal(coarse[0]['data-whatif'], 'reminders'); assert.equal(coarse[0].role, undefined); assert.equal(coarse[0].tabindex, undefined);
  assert.equal(rects(renderChapter(m, ctx({edit: false}))).length, 0);
  const resolved = parse(DOC.replace('[bet: reminders]', '[bet: reminders won]'));
  assert.equal(rects(renderChapter(resolved, ctx({textBets: resolved.bets}))).length, 0);
});
