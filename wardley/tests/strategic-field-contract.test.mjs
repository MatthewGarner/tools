import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {layoutMap} from '../layout.js';
import {renderMap, GEOM} from '../render.js';

const ctx = {
  colors: {card:'#fff', border:'#d6d9d7', ink:'#182022', muted:'#667074', accent:'#1f4fd8',
    bg:'#f7f8f6', err:'#b3403a'},
  measure: text => String(text).length * 7,
  today: '2026-08-21',
};
const render = (src, intent = 'native', opts = {}) => {
  const model = parse(src);
  return renderMap(model, layoutMap(model, {measure:ctx.measure, intent, geom:GEOM}), {...ctx, intent}, {intent, ...opts});
};
const source = `title: Lantern platform
anchor: Reading
Recommendations @ custom
Catalogue DB @ commodity
Analytics pipeline
Reading -> Recommendations -> Catalogue DB
Reading -> Analytics pipeline`;

test('Strategic Field makes a single neutral evolution ruler and names vertical order as dependency projection', () => {
  const svg = render(source);
  assert.match(svg, /data-wardley-strategic-field/);
  assert.match(svg, /data-evolution-ruler/);
  assert.match(svg, /data-dependency-projection/);
  assert.ok(!svg.includes('VISIBLE ↑'), 'the source has no measured visibility value');
  assert.equal((svg.match(/data-stage-colour/g) || []).length, 0, 'evolution is not encoded as decorative stage colour');
});

test('dependency relationships are direct straight lines between value-chain nodes', () => {
  const svg = render('anchor: Need\nCapability @ product\nNeed -> Capability');
  const edge = svg.match(/<path class="edge" d="([^"]+)"/);
  assert.ok(edge, 'the dependency remains a visible map relationship');
  assert.match(edge[1], /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/, 'a Wardley relationship is one direct line, not a routed curve');
  assert.doesNotMatch(edge[1], /\b[CSQTA]\b/, 'the line contains no curve or arc command');
});

test('every rendered component carries its exact authored evolution position and the accent marks only the part the answer names', () => {
  const model = parse(source);
  const layout = layoutMap(model, {measure:ctx.measure, intent:'native', geom:GEOM});
  const svg = renderMap(model, layout, {
    ...ctx,
    colors: {...ctx.colors, accent:'#7b4a18'},
  }, {intent:'native'});
  assert.match(svg, /data-evolution-pin="" data-authored-x="0\.375"/, 'the named custom stage resolves to its exact authored coordinate');
  const placed = layout.nodes.filter(node => !node.anchor && node.x !== null).length;
  assert.equal((svg.match(/data-evolution-pin/g) || []).length, placed);
  assert.equal((svg.match(/data-evolution-pin[^>]*fill="#7b4a18"/g) || []).length, 1, 'one part is named, so one point is picked out');
  const named = layout.nodes.filter(node => !node.anchor).reduce((a, b) => (layout.needs.get(b.name.toLowerCase()) || 0) > (layout.needs.get(a.name.toLowerCase()) || 0) ? b : a);
  assert.equal((svg.match(/class="edge"[^>]*stroke="#7b4a18"/g) || []).length, layout.needs.get(named.name.toLowerCase()), 'with each dependency the answer counts');
  assert.equal((svg.match(/#7b4a18/g) || []).length, 1 + layout.needs.get(named.name.toLowerCase()), 'and the accent has no other role');
  const own = parse('verdict: My own words\n' + source), plain = renderMap(own, layoutMap(own, {measure:ctx.measure, intent:'native', geom:GEOM}), {...ctx, colors:{...ctx.colors, accent:'#7b4a18'}}, {intent:'native'});
  assert.doesNotMatch(plain, /class="edge"[^>]*stroke="#7b4a18"/, 'no part is picked out when the line on the map does not name one');
});

test('user needs that serve the same place stand side by side, inside the field', () => {
  const model = parse('anchor: Shopper\nanchor: Shop owner\nanchor: Auditor\nStore @ commodity\nShopper -> Store\nShop owner -> Store\nAuditor -> Store');
  const needs = layoutMap(model, {measure:ctx.measure, intent:'native', geom:GEOM}).nodes.filter(node => node.anchor).sort((a, b) => a.cardX - b.cardX);
  assert.equal(new Set(needs.map(node => node.y)).size, 1, 'on one row');
  needs.forEach((node, i) => assert.ok(node.cardX + node.cardW < (needs[i + 1]?.cardX ?? GEOM.w), node.name));
});

test('labels stand clear of the dependencies and of each other, and never move a point', () => {
  const model = parse('anchor: Need\nLeft @ genesis\nHub @ custom\nRight @ product\nBase @ commodity\nNeed -> Left -> Hub -> Base\nNeed -> Right -> Hub');
  const layout = layoutMap(model, {measure:ctx.measure, intent:'native', geom:GEOM}), parts = layout.nodes.filter(node => !node.anchor);
  for(const node of parts){
    assert.equal(node.px, GEOM.pad + node.x * (GEOM.w - 2 * GEOM.pad), node.name);
    for(const link of layout.links) for(let t = 0; t <= 1; t += .01){
      const from = link.fromNode, to = link.toNode, y1 = from.anchor ? from.y + from.cardH / 2 : from.pointY;
      const x = from.px + (to.px - from.px) * t, y = y1 + (to.pointY - y1) * t, box = node.label;
      assert.ok(!(x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h), node.name + ' is crossed by ' + from.name + ' to ' + to.name);
    }
    for(const other of layout.nodes) if(other !== node)
      assert.ok(node.cardX >= other.cardX + other.cardW || other.cardX >= node.cardX + node.cardW || Math.abs(node.y - other.y) >= (node.cardH + other.cardH) / 2, node.name + ' overlaps ' + other.name);
  }
});

test('phone Strategic Ledger keeps source-order rows and exposes factual dependency context', () => {
  const svg = render(source, 'live-narrow');
  assert.match(svg, /data-strategic-ledger/);
  const lines = [...svg.matchAll(/data-strategic-row="(\d+)"/g)].map(m => +m[1]);
  assert.deepEqual(lines, [...lines].sort((a, b) => a - b));
  assert.match(svg, /Needs Catalogue DB/);
  assert.match(svg, /Needed by Reading/);
  assert.match(svg, /Custom · 0\.38/);
});

test('direct numeric positions, tied ghost source order, and diagnostics remain exact in every factual projection', () => {
  const numeric = `anchor: Need
Core @ 0.3333
Need -> Core`;
  const numericModel = parse(numeric), numericLayout = layoutMap(numericModel, {measure:ctx.measure, intent:'native', geom:GEOM});
  for(const intent of ['native', 'live-narrow']){
    const svg = renderMap(numericModel, numericLayout, {...ctx, intent}, {intent});
    assert.match(svg, /Custom · 0\.3333/, intent + ' keeps a direct numeric source claim exact');
  }
  const tied = render('anchor: Need\nNeed -> Zed ghost -> Alpha ghost', 'live-narrow');
  assert.ok(tied.indexOf('Need') < tied.indexOf('Zed ghost') && tied.indexOf('Zed ghost') < tied.indexOf('Alpha ghost'),
    'edge-created ghosts sharing a source line preserve edge-segment order');
  const invalid = parse('anchor: Need\nA @ bespoke\nNeed -> A -> B');
  const invalidLayout = layoutMap(invalid, {measure:ctx.measure, intent:'native', geom:GEOM});
  const native = renderMap(invalid, invalidLayout, {...ctx, intent:'native'}, {intent:'native'});
  assert.match(native, /line 2: unknown stage &quot;bespoke&quot;/);
  assert.match(native, /line 3: undeclared &quot;B&quot;\. It has been added as a ghost/);
});

test('duplicate user needs are rejected as retained source diagnostics rather than silently collapsing', () => {
  const model = parse('anchor: Same need\nanchor: Same need\nA @ custom\nSame need -> A');
  assert.equal(model.anchors.length, 1, 'first declaration owns the shared user-need identity');
  assert.match(model.warnings.join('\n'), /line 2: duplicate anchor "Same need"\. Using the first declaration/);
  const layout = layoutMap(model, {measure:ctx.measure, intent:'native', geom:GEOM});
  const svg = renderMap(model, layout, {...ctx, intent:'native'}, {intent:'native'});
  assert.match(svg, /line 2: duplicate anchor &quot;Same need&quot;\. Using the first declaration/);
});

test('phone title and ruler targets meet the coarse 44px floor without competing, and desktop menus avoid other claims', () => {
  const phone = render(source, 'live-narrow', {edit:true});
  const track = phone.match(/<rect data-track=""[^>]*height="([\d.]+)"/);
  const titleHit = phone.match(/<rect data-title-hit=""[^>]*width="([\d.]+)" height="([\d.]+)"/);
  assert.ok(track && +track[1] >= 44, 'ruler hit plane is finger-sized');
  assert.ok(titleHit && +titleHit[1] >= 44 && +titleHit[2] >= 44, 'title hit plane is finger-sized');
  const crowded = render('anchor: Need\nAlpha @ 0.20\nBravo @ 0.30\nNeed -> Alpha\nNeed -> Bravo', 'native', {edit:true});
  const menus = [...crowded.matchAll(/data-menu-for="([^"]+)"[^>]*><rect data-hit="" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)];
  const planes = [...crowded.matchAll(/class="strategic-label-plane" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
  for(const menu of menus){
    const [x,y,w,h] = menu.slice(2).map(Number);
    assert.ok(planes.every(([px,py,pw,ph]) => x + w <= px || px + pw <= x || y + h <= py || py + ph <= y),
      'a contextual menu never sits over an unrelated field label');
  }
});

test('wide edit planes remain physically separate and comparison retains exact direct-coordinate changes', () => {
  const wide = render(source, 'native', {edit:true});
  const titlePlane = wide.match(/<rect data-title-hit=""[^>]*data-raw="Recommendations"[^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  const stagePlane = wide.match(/<rect data-stage-hit=""[^>]*data-raw="custom"[^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  assert.ok(titlePlane && stagePlane, 'the title and evolution planes are both emitted for a placed component');
  const [, tx, ty, tw, th] = titlePlane.map(Number);
  const [, sx, sy, sw, sh] = stagePlane.map(Number);
  assert.ok(tw >= 44 && th >= 44 && sw >= 44 && sh >= 44, 'both direct actions satisfy the same physical target floor');
  assert.ok(+tx + +tw <= +sx || +sx + +sw <= +tx || +ty + +th <= +sy || +sy + +sh <= +ty,
    'rename and evolution targets never compete for the same part of a live component');

  const prev = parse('anchor: Need\nCore @ 0.3333\nNeed -> Core');
  const cur = parse('anchor: Need\nCore @ 0.3349\nNeed -> Core');
  const layout = layoutMap(cur, {measure:ctx.measure, intent:'native', geom:GEOM});
  const diff = renderMap(cur, layout, {...ctx, intent:'native'}, {intent:'native', compare:{prev, label:'Before'}});
  assert.match(diff, /Core: was Custom · 0\.3333, now Custom · 0\.3349/,
    'a precise authored movement remains visible even below a visually convenient rounding threshold');
});

test('comparison facts remain textual in the exported field', () => {
  const prev = parse('anchor: Need\nCore @ custom\nOld cache @ product\nNeed -> Core -> Old cache');
  const cur = parse('anchor: Need\nCore @ product\nFresh cache @ genesis\nNeed -> Core -> Fresh cache');
  const layout = layoutMap(cur, {measure:ctx.measure, intent:'native', geom:GEOM});
  const svg = renderMap(cur, layout, {...ctx, intent:'native'}, {intent:'native', compare:{prev, label:'March'}});
  assert.match(svg, /data-strategic-diff/);
  assert.match(svg, /was Custom · 0\.38, now Product · 0\.63/);
  assert.match(svg, /NEW · Fresh cache/);
  assert.match(svg, /Dropped: Old cache/);
});
