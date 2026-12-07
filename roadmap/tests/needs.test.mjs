/* Dependencies: [needs: Title of another item]. Parse, warnings, worlds. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, applyWorld} from '../parse.js';

const doc = body => 'horizons: quarterly from Q1 2027 x4\n' + body;
const titles = list => list.map(n => n.title);

test('a need resolves to another item by title, case-insensitively and trimmed', () => {
  const m = parse('NOW\nCore: Sync engine rewrite\nNEXT\nCore: Offline downloads [needs:   sync ENGINE rewrite ]');
  assert.deepEqual(m.warnings, []);
  const [sync, offline] = m.items;
  assert.deepEqual(titles(offline.needs), ['Sync engine rewrite']);
  assert.equal(offline.needs[0].index, 0);
  assert.deepEqual(titles(sync.waiters), ['Offline downloads']);
  assert.deepEqual(offline.waiters, []);
  assert.equal(offline.title, 'Offline downloads', 'the tag is not part of the title');
});

test('several needs keep source order; each needed item records who waits on it', () => {
  const m = parse('NOW\nA\nB\nNEXT\nC [needs: B] [needs: A]\nD [needs: A]');
  const [a, b, c, d] = m.items;
  assert.deepEqual(titles(c.needs), ['B', 'A']);
  assert.deepEqual(titles(a.waiters), ['C', 'D']);
  assert.deepEqual(titles(b.waiters), ['C']);
  assert.deepEqual(m.warnings, []);
});

test('a reference with no exact match takes the one item whose title starts with it', () => {
  const m = parse('NOW\nSync engine rewrite\nNEXT\nOffline [needs: Sync engine]');
  assert.deepEqual(titles(m.items[1].needs), ['Sync engine rewrite']);
  assert.deepEqual(m.warnings, []);
});

test('an exact title wins over a longer title that merely starts with it', () => {
  const m = parse('NOW\nSync\nSync engine rewrite\nNEXT\nOffline [needs: sync]');
  assert.deepEqual(titles(m.items[2].needs), ['Sync']);
  assert.deepEqual(m.warnings, []);
});

test('a reference that matches nothing warns, with a did-you-mean within edit distance 2', () => {
  const m = parse('NOW\nSync engine rewrite\nNEXT\nOffline [needs: Sync engin rewrit]');
  assert.deepEqual(m.items[1].needs, []);
  assert.deepEqual(m.warnings, ['line 4: no item titled "Sync engin rewrit". Write "Sync engine rewrite" instead. The tool ignores the need']);
  assert.deepEqual(m.items[1].needRefs, ['Sync engin rewrit'], 'the written reference stays, so an edit can show it');
});

test('a reference too far from every title warns without a suggestion', () => {
  const m = parse('NOW\nSync engine rewrite\nNEXT\nOffline [needs: Licensing]');
  assert.deepEqual(m.warnings, ['line 4: no item titled "Licensing". The tool ignores the need']);
});

test('a reference matching several items is ambiguous and links to none', () => {
  const dup = parse('NOW\nSync\nSync\nNEXT\nOffline [needs: Sync]');
  assert.deepEqual(dup.items[2].needs, []);
  assert.deepEqual(dup.warnings, ['line 5: "Sync" matches more than one item (lines 2, 3). The tool ignores the need']);
  const pre = parse('NOW\nSync engine\nSync client\nNEXT\nOffline [needs: Sync]');
  assert.deepEqual(pre.items[2].needs, []);
  assert.deepEqual(pre.warnings, ['line 5: "Sync" matches more than one item (lines 2, 3). The tool ignores the need']);
});

test('an item that needs itself warns and links to nothing', () => {
  const m = parse('NOW\nSync engine rewrite [needs: Sync engine rewrite]');
  assert.deepEqual(m.items[0].needs, []);
  assert.deepEqual(m.warnings, ['line 2: "Sync engine rewrite" needs itself. The tool ignores the need']);
});

test('a cycle is named once; its links still show but read unresolved for ordering', () => {
  const m = parse('NOW\nA [needs: B]\nNEXT\nB [needs: A]');
  assert.deepEqual(m.warnings, ['line 2: "A" sits in a needs cycle (A → B → A). The tool treats those links as unresolved']);
  assert.ok(m.items[0].needs[0].cycle && m.items[1].needs[0].cycle);
});

test('a longer cycle is one warning; links outside it are untouched', () => {
  const m = parse('NOW\nA [needs: B]\nB [needs: C]\nC [needs: A]\nD [needs: A]');
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /^line 2: "A" sits in a needs cycle \(A → B → C → A\)/);
  assert.ok(!m.items[3].needs[0].cycle);
});

test('an item in an earlier column than what it needs warns; the same column is fine', () => {
  const m = parse(doc('Q1 2027\nOffline [needs: Sync]\nQ2 2027\nSync\nLater thing\nQ3 2027\nTail [needs: Later thing]'));
  assert.deepEqual(m.warnings, ['line 3: "Offline" is in Q1 2027 but needs "Sync", which is in Q2 2027']);
  const same = parse(doc('Q1 2027\nSync\nOffline [needs: Sync]'));
  assert.deepEqual(same.warnings, []);
});

test('the near-miss [needs Title] (missing colon) warns like [bet x] does', () => {
  const m = parse('NOW\nSync\nNEXT\nOffline [needs Sync]');
  assert.deepEqual(m.items[1].needs, []);
  assert.deepEqual(m.warnings, ['line 4: [needs Sync]. Write "[needs: Sync]" instead. The tool ignores it']);
});

test('an empty [needs:] names nothing and says so', () => {
  const m = parse('NOW\nOffline [needs:]');
  assert.deepEqual(m.warnings, ['line 2: [needs:] names no item. Example: [needs: Sync engine rewrite]. The tool ignores it']);
});

test('a status word is never mistaken for a needs tag, nor a needs title for a status', () => {
  const m = parse('NOW\nIn progress\nNEXT\nOffline [at risk] [needs: In progress] [in progress]');
  assert.deepEqual(m.warnings, []);
  assert.equal(m.items[1].status, 'doing');
  assert.deepEqual(titles(m.items[1].needs), ['In progress']);
});

test('needs sit with a note, a link and a span without disturbing them', () => {
  const m = parse(doc('Q1 2027\nSync\nQ2 2027\nOffline [needs: Sync] x2 -- waits for sync -> https://example.com/a'));
  const it = m.items[1];
  assert.equal(it.span, 2); assert.equal(it.note, 'waits for sync'); assert.equal(it.url, 'https://example.com/a');
  assert.deepEqual(titles(it.needs), ['Sync']);
});

test('worlds: a needed item dropped by its bet keeps the tag, and the warning says it never runs', () => {
  const m = parse('NOW\nCore: Base [bet: base lost]\nNEXT\nCore: Extra [if base]\nCore: Thing [needs: Extra]');
  assert.equal(m.items[1].worldState, 'dropped');
  assert.deepEqual(titles(m.items[2].needs), ['Extra']);
  assert.deepEqual(m.warnings, ['line 5: "Thing" needs "Extra", which never runs. It is not needed under its condition ("base")']);
  const item = m.items[2];
  assert.equal(item.worldState, null, 'the dependent is not dropped by this');
});

test('worlds: a what-if preview neither changes the needs nor repeats the warning', () => {
  const m = parse('NOW\nCore: Base [bet: base]\nNEXT\nCore: Extra [if base]\nCore: Thing [needs: Extra]');
  const lost = applyWorld(m, {base: 'lost'});
  assert.deepEqual(titles(lost.items[2].needs), ['Extra']);
  assert.deepEqual(lost.warnings, m.warnings);
});

test('a document with no needs tags: every item has empty needs and no new warning', () => {
  const m = parse('NOW\nA [doing]\nB -- n\nNEXT\nC [bet: x]\nD [if x]');
  for(const it of m.items){ assert.deepEqual(it.needs, []); assert.deepEqual(it.waiters, []); assert.deepEqual(it.needRefs, []); }
  assert.deepEqual(m.warnings, []);
});

const LANTERN = `title: Lantern 2027 plan
headline: Sync engine gates half the year, and the data export is due 30 Nov
horizons: quarterly from Q1 2027 x4
Q1 2027
Core: Resume where you left off [in progress] -- top-requested fix
Growth: Referral flow [at risk] -- waiting on app-store review
Platform: Sync engine rewrite [at risk] x2 -- conflicts are the top support driver
Q2 2027
Platform: Offline downloads [needs: Sync engine rewrite]
Growth: Publisher licensing sign-off [blocked] -- legal review outstanding
Q3 2027
Core: Book clubs x2
Q4 2027
Growth: Publisher storefront [needs: Publisher licensing sign-off]
Platform: E-reader sync [needs: Sync engine rewrite]
Platform: Data export for readers [needs: Sync engine rewrite] -- regulatory deadline`;

test('the Lantern fixture reads with no warnings and the expected wait counts', () => {
  const m = parse(LANTERN, {today: '2027-01-10'});
  assert.deepEqual(m.warnings, []);
  const by = t => m.items.find(i => i.title === t);
  assert.equal(by('Sync engine rewrite').waiters.length, 3);
  assert.equal(by('Publisher licensing sign-off').waiters.length, 1);
  assert.equal(by('Data export for readers').needs[0].status, 'risk');
});
