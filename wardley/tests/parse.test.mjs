import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, STAGES} from '../../volvelle/wardley/parse.js';

const DOC = `title: Lantern platform
anchor: Reading

// the platform
Recommendations @ custom
Catalogue DB @ 0.83
Push gateway

Reading -> Recommendations -> Catalogue DB
Recommendations -> Push gateway`;

test('config + anchor + components + chained edges parse', () => {
  const m = parse(DOC);
  assert.equal(m.title, 'Lantern platform');
  assert.deepEqual(m.anchors, [{name: 'Reading', srcLine: 1}]);
  const rec = m.components.get('recommendations');
  assert.equal(rec.name, 'Recommendations');
  assert.equal(rec.x, 0.375);                 // custom midpoint
  assert.equal(rec.stage, 'custom');
  assert.equal(rec.ghost, false);
  assert.equal(rec.srcLine, 4);
  assert.equal(m.components.get('catalogue db').x, 0.83);
  assert.equal(m.components.get('catalogue db').stage, null);
  assert.deepEqual(m.edges, [
    {from: 'reading', to: 'recommendations', srcLine: 8},
    {from: 'recommendations', to: 'catalogue db', srcLine: 8},
    {from: 'recommendations', to: 'push gateway', srcLine: 9},
  ]);
  assert.equal(m.warnings.length, 1);            // only the bare Push gateway
});

test('stage names snap to midpoints', () => {
  const m = parse('anchor: A\nG @ genesis\nC @ custom\nP @ product\nK @ commodity\nA -> G');
  assert.equal(m.components.get('g').x, 0.125);
  assert.equal(m.components.get('c').x, 0.375);
  assert.equal(m.components.get('p').x, 0.625);
  assert.equal(m.components.get('k').x, 0.875);
});

test('bare component is a ghost with a warning', () => {
  const m = parse('anchor: A\nPush gateway\nA -> Push gateway');
  const g = m.components.get('push gateway');
  assert.equal(g.ghost, true);
  assert.equal(g.x, null);
  assert.ok(m.warnings.some(w => w.includes('line 2') && w.includes('no position')));
});

test('edge naming an undeclared component auto-creates a ghost + warning', () => {
  const m = parse('anchor: A\nB @ custom\nA -> B -> Mystery');
  const g = m.components.get('mystery');
  assert.equal(g.ghost, true);
  assert.equal(g.name, 'Mystery');
  assert.ok(m.warnings.some(w => w.includes('line 3') && w.toLowerCase().includes('undeclared')));
});

test('duplicate component warns, first declaration wins', () => {
  const m = parse('anchor: A\nB @ custom\nb @ product\nA -> B');
  assert.equal(m.components.get('b').x, 0.375);
  assert.ok(m.warnings.some(w => w.includes('line 3') && w.includes('duplicate')));
});

test('missing anchor: placeholder + warning', () => {
  const m = parse('B @ custom');
  assert.equal(m.anchors.length, 1);
  assert.equal(m.anchors[0].name, 'User need');
  assert.ok(m.warnings.some(w => w.toLowerCase().includes('anchor')));
});

test('unknown stage word: warning, unplaced ghost', () => {
  const m = parse('anchor: A\nB @ bespoke\nA -> B');
  assert.equal(m.components.get('b').x, null);
  assert.equal(m.components.get('b').ghost, true);
  assert.ok(m.warnings.some(w => w.includes('line 2') && w.includes('bespoke')));
});

test('numeric position outside 0–1 clamps with a warning', () => {
  const m = parse('anchor: A\nB @ 1.4\nA -> B');
  assert.equal(m.components.get('b').x, 1);
  assert.ok(m.warnings.some(w => w.includes('line 2')));
});

test('edges match case-insensitively; display name preserved', () => {
  const m = parse('anchor: A\nBook Clubs @ custom\nA -> book clubs');
  assert.equal(m.components.get('book clubs').name, 'Book Clubs');
  assert.deepEqual(m.edges[0], {from: 'a', to: 'book clubs', srcLine: 2});
});

test('self-edges and empty segments warn and are skipped', () => {
  const m = parse('anchor: A\nB @ custom\nB -> B\nA -> \nA -> B');
  assert.equal(m.edges.length, 1);
  assert.ok(m.warnings.some(w => w.includes('line 3') && w.includes('itself')));
  assert.ok(m.warnings.some(w => w.includes('line 4')));
});

test('comments and blanks are skipped; config after content warns', () => {
  const m = parse('anchor: A\nB @ custom\ntitle: Late\nA -> B');
  assert.equal(m.title, '');
  assert.ok(m.warnings.some(w => w.includes('line 3')));
});

test('palette and accent validate like the house DSLs', () => {
  const ok = parse('title: T\npalette: ocean\naccent: #C05621\nanchor: A\nB @ custom\nA -> B');
  assert.equal(ok.palette, 'ocean');
  assert.equal(ok.accent, '#C05621');
  const bad = parse('palette: nope\naccent: red\nanchor: A\nB @ custom\nA -> B');
  assert.equal(bad.palette, '');                 // default kept: no palette, so the site accent
  assert.equal(bad.accent, null);
  assert.equal(bad.warnings.filter(w => w.includes('line 1') || w.includes('line 2')).length, 2);
});

test('STAGES exports the four bands', () => {
  assert.deepEqual(STAGES.map(s => s.name), ['genesis', 'custom', 'product', 'commodity']);
});

test('trailing // comments are stripped from content lines', () => {
  const m = parse('anchor: A\nAnalytics pipeline    // drag me\nA -> Analytics pipeline');
  assert.ok(m.components.has('analytics pipeline'));
  assert.equal(m.components.size, 1);              // no bogus second ghost
  assert.equal(m.components.get('analytics pipeline').name, 'Analytics pipeline');
});

/* ---------- `verdict:` (2026-07-31) ----------
   The parser's whole job is to hand the RAW value on: what "off" means, and the
   difference between an absent key and a cleared one, lives once in
   assets/verdict.js (resolveVerdict) so seven parsers cannot drift on it. */
test('verdict: is stored raw, and an absent key stays null', () => {
  assert.equal(parse(`anchor: Customer
Storefront @ product`).verdict, null);
  assert.equal(parse(`verdict: We ship in March
anchor: Customer
Storefront @ product`).verdict, 'We ship in March');
});

test('verdict: off is stored verbatim — suppression is the resolver\'s call, not the parser\'s', () => {
  assert.equal(parse(`verdict: off
anchor: Customer
Storefront @ product`).verdict, 'off');
  assert.equal(parse(`verdict: OFF
anchor: Customer
Storefront @ product`).verdict, 'OFF');
});

test('verdict: an emptied value is NOT the same as an absent key', () => {
  assert.equal(parse(`verdict:
anchor: Customer
Storefront @ product`).verdict, '');
});

test('verdict: a line merely STARTING with off is authored text, not suppression', () => {
  assert.equal(parse(`verdict: Off the back of Q3 we hold the date
anchor: Customer
Storefront @ product`).verdict,
    'Off the back of Q3 we hold the date');
});
