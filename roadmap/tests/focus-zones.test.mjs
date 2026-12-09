/* Spotlight on a phone groups conditional work under "Only if the <bet> bet pays off" labels.
   Pure: parse -> layoutChapter / renderChapter. A plan with no open bet is not touched. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, applyWorld} from '../parse.js';
import {layoutChapter} from '../chapter-layout.js';
import {renderChapter, chapterColors} from '../chapter-svg.js';
import {betPhrase} from '../cond-parts.js';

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
  assert.deepEqual(zoneSections(L).map(label), ['Only if the reminders bet pays off', 'Only if the reminders bet does not pay off']);
  const next = L.rows.filter(r => r.item.h === 1).map(r => r.item.title);
  assert.deepEqual(next, ['Smart nudges', 'Manual digest']);
  const [a, b] = zoneSections(L);
  assert.equal(a.h, a.label.lines.length * a.label.step + 16);
  assert.equal(a.x, L.margin);
  assert.equal(a.label.weight, 600);
  const firstRow = L.rows.find(r => r.item.title === 'Smart nudges');
  assert.equal(firstRow.y, a.y + a.h);
  const lastIf = firstRow;
  assert.equal(b.y, lastIf.y + lastIf.h + 12 + 16);   // list leaves 12, the label sits 16 below that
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
  assert.deepEqual(zoneSections(L).map(label), ['Only if the x bet does not pay off']);
});

test('a bet that depends on another bet stays in that bet\'s group, and its own riders get their own group', () => {
  const m = parse('style: focus\nNOW\nCore: Root [bet: pricing]\nNEXT\nCore: Voices [bet: voices] [if pricing]\nCore: Extra [if voices]\nCore: Other [if pricing]');
  const L = zoneSections(layoutChapter(m, ctx()));
  assert.deepEqual(L.map(label), ['Only if the pricing bet pays off', 'Only if the voices bet pays off']);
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
    assert.equal(r.stroke, C.accent); assert.equal(r['stroke-width'], '1.5'); assert.equal(r['stroke-dasharray'], '5 5');
    assert.equal(r.x1, '5.75'); assert.equal(r.x1, r.x2);
  }
});

/* rows, heights and the picture's height in each drawn world; textModel keeps the groups where the text puts them */
const worldsOf = (doc, worlds) => {
  const m = parse(doc), out = {};
  for(const [name, assumed] of Object.entries(worlds)){
    const drawn = assumed ? applyWorld(m, assumed) : m;
    assert.deepEqual(drawn.items.map(i => i.title), m.items.map(i => i.title), 'applyWorld keeps item order and length');
    const c = ctx({textModel: m, textBets: m.bets}), L = layoutChapter(drawn, c);
    out[name] = {rows: L.rows.map(r => [r.item.title, r.y, r.h]), height: L.height, labels: zoneSections(L).map(label),
      rules: ruleTags(renderChapter(drawn, c)).map(r => r['data-zone'] + '=' + r['data-zone-rule'])};
  }
  return out;
};
const same = (w, names) => { for(const n of names.slice(1)){ assert.deepEqual(w[n].rows, w[names[0]].rows, n + ' rows'); assert.equal(w[n].height, w[names[0]].height, n + ' height'); assert.deepEqual(w[n].labels, w[names[0]].labels, n + ' labels'); } };

test('a what-if preview moves nothing: same rows, same height, only the rule states change', () => {
  const w = worldsOf(DOC, {open: null, won: {reminders: 'won'}, lost: {reminders: 'lost'}});
  same(w, ['open', 'won', 'lost']);
  assert.deepEqual(w.open.rules, ['reminders|if=open', 'reminders|unless=open']);
  assert.deepEqual(w.won.rules, ['reminders|if=live', 'reminders|unless=dropped']);
  assert.deepEqual(w.lost.rules, ['reminders|if=dropped', 'reminders|unless=live']);
});

test('a preview that takes a column back under its wip limit keeps the heading line as the open plan writes it', () => {
  const doc = 'style: focus\ntitle: T\nwip: 2\nNOW\nCore: Pricing test [bet: pricing]\nNEXT\nCore: A\nCore: Storefront [if pricing]\nCore: Pre-orders [if pricing]\nCore: Affiliate links [unless pricing]\nLATER\nCore: Later thing';
  const m = parse(doc), hints = world => layoutChapter(world ? applyWorld(m, world) : m, ctx({textModel: m, textBets: m.bets})).sections.filter(s => s.hint).map(s => s.name);
  assert.deepEqual(hints(null), ['Next'], 'the open plan is over its limit in Next');
  assert.deepEqual(hints({pricing: 'lost'}), ['Next'], 'a preview changes no words: the line stays');
  same(worldsOf(doc, {open: null, won: {pricing: 'won'}, lost: {pricing: 'lost'}}), ['open', 'won', 'lost']);
});

test('no row grows in a preview: lane-less rows, a row with several facts, nested bets', () => {
  const bare = 'style: focus\nNOW\nFoundation [bet: reminders]\nNEXT\nSmart nudges [if reminders]\nManual digest [unless reminders]\nSecond fallback [unless reminders]';
  same(worldsOf(bare, {open: null, won: {reminders: 'won'}, lost: {reminders: 'lost'}}), ['open', 'won', 'lost']);
  const busy = 'style: focus\nNOW\nRoot [bet: a]\nNEXT\nPlatform: Voices [bet: b] [if a] [doing] -- Let readers hear a page read aloud, on every device they own\n' +
    'Extra [if b]\nPlatform: Other [unless b] [risk] -- A fallback with a note\nPlain [if a]\nLATER\nLater [unless a]';
  const w = worldsOf(busy, {open: null, won: {a: 'won'}, lost: {a: 'lost'}, vwon: {b: 'won'}, vlost: {b: 'lost'}});
  same(w, ['open', 'won', 'lost', 'vwon', 'vlost']);
  /* long bet names: a grouped row's "Depends on …" chain names the bets and leaves their state to the rule and the struck titles,
     so the one fact that used to change length between worlds no longer does */
  const long = 'style: focus\nNOW\nRoot [bet: publisher-pricing]\nNEXT\nVoices [bet: narrator-voices] [if publisher-pricing]\n' +
    'Premium narrators [if narrator-voices]\nCommunity recordings [unless narrator-voices]';
  const lw = worldsOf(long, {open: null, won: {'publisher-pricing': 'won'}, lost: {'publisher-pricing': 'lost'}, vlost: {'narrator-voices': 'lost'}});
  same(lw, ['open', 'won', 'lost', 'vlost']);
  for(const world of [{}, {'publisher-pricing': 'lost'}]){
    const m = parse(long), L = layoutChapter(applyWorld(m, world), ctx({textModel: m, textBets: m.bets}));
    const chain = L.rows.find(r => r.item.title === 'Premium narrators').blocks.find(b => /^Depends on /.test(b.text));
    assert.equal(chain.text, 'Depends on publisher-pricing → narrator-voices');
  }
});

test('rule states follow the drawn bet: moot drops both sides, resolved sides split, open stays open', () => {
  const doc = 'style: focus\nNOW\nRoot [bet: pricing]\nNEXT\nVoices [bet: voices] [if pricing]\nExtra [if voices]\nOther [unless voices]';
  const w = worldsOf(doc, {open: null, won: {pricing: 'won'}, lost: {pricing: 'lost'}, vwon: {voices: 'won'}});
  assert.deepEqual(w.open.rules.filter(r => r.startsWith('voices')), ['voices|if=open', 'voices|unless=open']);
  assert.deepEqual(w.won.rules.filter(r => r.startsWith('voices')), ['voices|if=open', 'voices|unless=open']);
  assert.deepEqual(w.lost.rules.filter(r => r.startsWith('voices')), ['voices|if=dropped', 'voices|unless=dropped'], 'voices never runs');
  assert.deepEqual(w.lost.rules.filter(r => r.startsWith('pricing')), ['pricing|if=dropped']);
  assert.deepEqual(w.vwon.rules.filter(r => r.startsWith('voices')), ['voices|if=live', 'voices|unless=dropped']);
});

test('live and dropped rule strokes', () => {
  const m = parse(DOC), c = ctx({textModel: m, textBets: m.bets}), C = chapterColors(m, c);
  const won = ruleTags(renderChapter(applyWorld(m, {reminders: 'won'}), c));
  assert.equal(won[0]['stroke-width'], '2'); assert.equal(won[0]['stroke-dasharray'], undefined); assert.equal(won[0].stroke, C.accent);
  assert.equal(won[0].x1, '6');
  assert.equal(won[1].stroke, C.border); assert.equal(won[1]['stroke-width'], '1.5'); assert.equal(+won[0].x1 - 1, +won[1].x1 - .75, 'dashed and live share a left edge');
  assert.equal(won[1].x1, '5.75'); assert.equal(won[1]['stroke-dasharray'], '5 5');
});

test('the what-if hit rect is a 44px target on the group label for every pointer, clear of every row', () => {
  const m = parse(DOC);
  const rects = svg => [...svg.matchAll(/<rect [^>]*data-zone="[^"]*"[^>]*\/>/g)].map(x => attrsOf(x[0]));
  for(const coarse of [false, true]){
    const L = layoutChapter(m, ctx({textBets: m.bets, coarse}));
    const found = rects(renderChapter(m, ctx({textBets: m.bets, coarse})));
    assert.equal(found.length, 2);
    found.forEach((r, i) => {
      const z = zoneSections(L)[i], textH = z.label.lines.length * z.label.step;
      assert.equal(r['data-whatif'], 'reminders'); assert.equal(r.role, 'button'); assert.equal(r.tabindex, '0');
      assert.match(r['aria-label'], /^What if the reminders bet (pays off|does not pay off)\? Press to preview\.$/);
      assert.equal(+r.x, z.x - 6); assert.equal(+r.width, z.w + 12);
      assert.ok(+r.height >= 44);
      assert.ok(Math.abs(+r.y + +r.height / 2 - (z.y + textH / 2)) < .01, 'centred on the text');
      assert.ok(+r.y + +r.height <= z.y + z.h, 'never below the label box');
      for(const row of L.rows) assert.ok(+r.y + +r.height <= row.y || +r.y >= row.y + row.h, 'clear of ' + row.item.title);
    });
    assert.notEqual(found[0]['data-zone'], found[1]['data-zone']);
  }
  assert.equal(rects(renderChapter(m, ctx({edit: false}))).length, 0);
  const resolved = parse(DOC.replace('[bet: reminders]', '[bet: reminders won]'));
  assert.equal(rects(renderChapter(resolved, ctx({textBets: resolved.bets}))).length, 0);
});

/* the "What if?" cue on each group label */
const cueTexts = svg => [...svg.matchAll(/<text [^>]*text-anchor="end"[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
const zoneRects = svg => [...svg.matchAll(/<rect [^>]*data-zone="[^"]*"[^>]*\/>/g)].map(x => attrsOf(x[0]));
const worldSvg = (doc, world, extra = {}) => { const m = parse(doc), c = ctx({textModel: m, textBets: m.bets, ...extra}); return {m, c, svg: renderChapter(world ? applyWorld(m, world) : m, c), L: layoutChapter(world ? applyWorld(m, world) : m, c)}; };

test('the cue reads What if? on both labels, and Previewing on the side that is the plan', () => {
  assert.deepEqual(cueTexts(worldSvg(DOC, null).svg), ['What if?', 'What if?']);
  assert.deepEqual(cueTexts(worldSvg(DOC, {reminders: 'won'}).svg), ['Previewing', 'What if?']);
  assert.deepEqual(cueTexts(worldSvg(DOC, {reminders: 'lost'}).svg), ['What if?', 'Previewing']);
  const {svg, c, m} = worldSvg(DOC, null), C = chapterColors(m, c);
  assert.match(svg, new RegExp('<text [^>]*font-size="' + layoutChapter(m, c).sections.find(s => s.zone).label.size + '"[^>]*font-weight="600"[^>]*fill="' + C.accent + '"[^>]*>What if\\?'));
});

test('a bet that never runs (moot) shows What if? on both sides; no cue when not editable or with no open bet', () => {
  const doc = 'style: focus\nNOW\nRoot [bet: pricing]\nNEXT\nVoices [bet: voices] [if pricing]\nExtra [if voices]\nOther [unless voices]';
  const lost = worldSvg(doc, {pricing: 'lost'}).svg;
  assert.ok(!cueTexts(lost).includes('Previewing'));
  assert.deepEqual(cueTexts(worldSvg(DOC, null, {edit: false}).svg), []);
  assert.deepEqual(cueTexts(renderChapter(parse('style: focus\nNOW\nCore: Root [bet: x won]\nNEXT\nCore: A [if x]'), ctx())), []);
});

test('the label wraps within the width less the cue room, the same in every state; with no cue it wraps within the full width', () => {
  const long = 'style: focus\nNOW\nRoot [bet: a-rather-long-bet-name-for-wrapping]\nNEXT\nA [if a-rather-long-bet-name-for-wrapping]\nB [unless a-rather-long-bet-name-for-wrapping]';
  const m = parse(long), inner = layoutChapter(m, ctx()).width - 2 * layoutChapter(m, ctx()).margin;
  const lines = (world, extra) => zoneSections(layoutChapter(world ? applyWorld(m, world) : m, ctx({textModel: m, textBets: m.bets, ...extra}))).map(s => s.label.lines);
  const L = layoutChapter(m, ctx({textModel: m, textBets: m.bets})), sz = zoneSections(L)[0].label.size;
  const room = inner - (measure('Previewing', `600 ${sz}px "x"`) + 12);
  for(const ls of lines(null)) for(const line of ls) assert.ok(measure(line, `600 ${sz}px "x"`) <= room + .01, line);
  assert.deepEqual(lines(null), lines({a: 'won'})); assert.deepEqual(lines(null), lines({a: 'lost'}));
  assert.ok(lines(null, {edit: false}).flat().length < lines(null).flat().length, 'without a cue the label has more room');
  for(const ls of lines(null, {edit: false})) for(const line of ls) assert.ok(measure(line, `600 ${sz}px "x"`) <= inner + .01);
});

test('the hit rect says whether its side is being previewed', () => {
  const states = [[null, ['false', 'false']], [{reminders: 'won'}, ['true', 'false']], [{reminders: 'lost'}, ['false', 'true']]];
  for(const [world, pressed] of states){
    const r = zoneRects(worldSvg(DOC, world).svg);
    assert.deepEqual(r.map(x => x['aria-pressed']), pressed);
  }
  assert.deepEqual(zoneRects(worldSvg(DOC, null).svg).map(x => x['aria-label']),
    ['What if the reminders bet pays off? Press to preview.', 'What if the reminders bet does not pay off? Press to preview.']);
  assert.deepEqual(zoneRects(worldSvg(DOC, {reminders: 'won'}).svg).map(x => x['aria-label']),
    ['Previewing: the reminders bet pays off. Press to stop.', 'What if the reminders bet does not pay off? Press to preview.']);
  assert.deepEqual(zoneRects(worldSvg(DOC, {reminders: 'lost'}).svg).map(x => x['aria-label']),
    ['What if the reminders bet pays off? Press to preview.', 'Previewing: the reminders bet does not pay off. Press to stop.']);
});

test('betPhrase wraps a bet name, without doubling a trailing "bet"', () => {
  assert.equal(betPhrase('reminders'), 'the reminders bet');
  assert.equal(betPhrase('pricing bet'), 'the pricing bet');
  assert.equal(betPhrase('Pricing BET'), 'the Pricing BET');
  assert.equal(betPhrase('alphabet'), 'the alphabet bet');
});

test('the Register group label names the bet, and the second label is unchanged', () => {
  const m = parse(DOC.replace('style: focus', 'style: register\ngroup: outcome'));
  const svg = renderChapter(m, ctx({width: 1200}));
  assert.ok(svg.includes('Only if the reminders bet pays off'));
  assert.ok(svg.includes('Only if it does not pay off'));
});
