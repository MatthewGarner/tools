/* Dependencies through the text surfaces: editing, Markdown, import, comparison, inspector, Paths handoff. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {setNeeds, splitNeeds, validators} from '../edit-targets.js';
import {roadmapToMarkdown} from '../markdown.js';
import {importRoadmap, markdownToRoadmapDsl} from '../import.js';
import {roadmapDiff} from '../diff.js';
import {inspectionFacts} from '../inspect-item.js';
import {roadmapToPathsStarter, roadmapConditionalityHealth} from '../handoff-paths.js';

/* ---------- editing: one text edit, tag written or removed ---------- */

test('setNeeds writes the tags after status/bet/condition and before the span, keeping note and link', () => {
  assert.equal(setNeeds('NOW\nOffline [at risk] x2 -- n -> https://example.com/a', 1, ['Sync']),
    'NOW\nOffline [at risk] [needs: Sync] x2 -- n -> https://example.com/a');
  assert.equal(setNeeds('NOW\nCore: Offline [bet: x] [if y]', 1, ['A', 'B']), 'NOW\nCore: Offline [bet: x] [if y] [needs: A] [needs: B]');
});

test('setNeeds replaces whatever was written and removes with an empty list; nothing else on the line moves', () => {
  const line = 'NOW\nOffline [needs: Old one] [blocked] [needs: Old two] -- n';
  assert.equal(setNeeds(line, 1, ['New']), 'NOW\nOffline [blocked] [needs: New] -- n');
  assert.equal(setNeeds(line, 1, []), 'NOW\nOffline [blocked] -- n');
  assert.equal(setNeeds('NOW\nOffline', 1, []), 'NOW\nOffline');
});

test('setNeeds writes a title that matches nothing — the warning explains it', () => {
  const text = setNeeds('NOW\nSync\nNEXT\nOffline', 3, ['Nothing like it']);
  assert.equal(text, 'NOW\nSync\nNEXT\nOffline [needs: Nothing like it]');
  assert.match(parse(text).warnings[0], /no item titled "Nothing like it"/);
});

test('setNeeds refuses text that would break the line, and a bad line number', () => {
  for(const bad of ['a]b', 'a [x', 'a -- b', 'a\nb', 'a -> b']) assert.equal(setNeeds('NOW\nOffline', 1, [bad]), 'NOW\nOffline', bad);
  assert.equal(setNeeds('NOW\nOffline', 9, ['A']), 'NOW\nOffline');
});

test('splitNeeds reads the field: semicolon-separated, trimmed, empties dropped; the validator agrees', () => {
  assert.deepEqual(splitNeeds(' A ;B;; C '), ['A', 'B', 'C']);
  assert.deepEqual(splitNeeds(''), []);
  assert.ok(validators.needs('A; B') && validators.needs('') && !validators.needs('A [B]') && !validators.needs('a -- b'));
});

/* ---------- Markdown out and back ---------- */

test('Markdown carries needs and reads back to the same links, resolved or not', () => {
  const a = parse('horizons: quarterly from Q1 2027 x4\nQ1 2027\nPlatform: Sync engine rewrite [at risk] x2 -- top driver\nQ2 2027\nPlatform: Offline downloads [needs: Sync engine rewrite] -- n\nGrowth: Storefront [needs: Missing thing] [needs: sync]');
  const md = roadmapToMarkdown(a, {href: ''});
  assert.match(md, /Offline downloads .*\[needs: Sync engine rewrite\]/);
  const b = parse(markdownToRoadmapDsl(md));
  assert.deepEqual(b.items.map(i => i.needRefs), a.items.map(i => i.needRefs));
  assert.deepEqual(b.items.map(i => i.needs.map(n => n.title)), a.items.map(i => i.needs.map(n => n.title)));
  assert.deepEqual(b.items.map(i => [i.title, i.note, i.status, i.span]), a.items.map(i => [i.title, i.note, i.status, i.span]));
});

test('a Markdown document with no needs exports no needs text', () => {
  assert.doesNotMatch(roadmapToMarkdown(parse('NOW\nA [doing]\nNEXT\nB'), {href: ''}), /needs/);
});

/* ---------- import: a Depends on / Blocked by / Needs column ---------- */

const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
const run = text => { const r = importRoadmap(text); return {r, m: parse(r.dsl)}; };

test('import: a "Blocked by" cell naming another row by title becomes a need', () => {
  const {r, m} = run(table(['Item', 'Status', 'Quarter', 'Blocked by'], [
    ['Sync engine rewrite', 'At risk', 'Q1 2027', ''],
    ['Offline downloads', 'To do', 'Q2 2027', 'Sync engine rewrite']]));
  assert.deepEqual(m.warnings, []);
  assert.deepEqual(m.items.map(i => i.needs.map(n => n.title)), [[], ['Sync engine rewrite']]);
  assert.equal(r.count, 2);
});

test('import: with a key column, a cell naming an issue key resolves to that row\'s title; several, and an unknown one is reported', () => {
  const {r, m} = run(table(['Key', 'Summary', 'Status', 'Fix Version', 'Depends on'], [
    ['LAN-1', 'Sync engine rewrite', 'In Progress', 'Q1 2027', ''],
    ['LAN-2', 'Licensing sign-off', 'Blocked', 'Q1 2027', ''],
    ['LAN-3', 'Offline downloads', 'To Do', 'Q2 2027', 'LAN-1, LAN-2'],
    ['LAN-4', 'Storefront', 'To Do', 'Q2 2027', 'LAN-2; LAN-99']]));
  assert.deepEqual(m.warnings, []);
  assert.deepEqual(m.items.map(i => i.needs.map(n => n.title)), [[], [], ['Sync engine rewrite', 'Licensing sign-off'], ['Licensing sign-off']]);
  assert.ok(r.report.some(e => e.kind === 'note' && /LAN-99/.test(e.text) && /Depends on/.test(e.text)), 'the unmatched reference is named');
  assert.ok(!r.report.some(e => /columns not used/.test(e.text) && /Key|Depends/.test(e.text)), 'both columns were used');
});

test('import: a need on a table with no dependency column changes nothing about the existing reports', () => {
  const {r} = run('Key\tSummary\tStatus\nLAN-1\tOffline reading\tDone');
  assert.ok(r.report.some(e => /columns not used: Key/.test(e.text)));
});

/* ---------- comparison, inspector, Paths ---------- */

test('comparison reports a changed need on an item that did not move', () => {
  const before = parse('NOW\nSync\nOther\nNEXT\nOffline [needs: Sync]\nSame [needs: Sync]');
  const after = parse('NOW\nSync\nOther\nNEXT\nOffline [needs: Other]\nSame [needs: Sync]');
  const diff = roadmapDiff(before, after, 'Last month');
  assert.deepEqual(diff.badge(after.items[2]), {kind: 'changed', label: 'Needs changed'});
  assert.equal(diff.badge(after.items[3]), null);
  assert.equal(diff.any, true);
  assert.equal(roadmapDiff(before, before, 'x').any, false);
});

test('comparison folds a changed need into a move rather than hiding it', () => {
  const before = parse('NOW\nSync\nOther\nNEXT\nOffline [needs: Sync]');
  const after = parse('NOW\nSync\nOther\nOffline [needs: Other]');
  assert.deepEqual(roadmapDiff(before, after, 'x').badge(after.items[2]), {kind: 'moved', label: 'was Next · needs changed'});
});

test('the inspector lists what an item needs and who waits on it, only when there is something to say', () => {
  const m = parse('NOW\nSync\nNEXT\nOffline [needs: Sync] [needs: Gone]');
  const get = (item, label) => (inspectionFacts(m, {srcLine: item.srcLine}).facts.find(([l]) => l === label) || [])[1];
  assert.equal(get(m.items[1], 'Needs'), 'Sync; Gone (matches no item)');
  assert.equal(get(m.items[0], 'Waited on by'), 'Offline');
  assert.equal(get(m.items[0], 'Needs'), undefined);
  const plain = inspectionFacts(parse('NOW\nA'), {srcLine: 1}).facts.map(([l]) => l);
  assert.deepEqual(plain, ['Plan state', 'Horizon', 'Lane', 'Status', 'Condition', 'Bet', 'Source']);
});

test('the Paths handoff refuses a roadmap whose needs it could not carry, rather than dropping them', () => {
  const base = 'title: Lantern\nhorizons: Now, Next, Later\nNow\nDiscovery: Price pilot [bet: Pricing]\nNext\nGrowth: Coach expansion [if Pricing]\nLater\nGrowth: Shared foundations\nGrowth: Later polish';
  assert.ok(roadmapToPathsStarter(parse(base)), 'known-positive: the base document hands off');
  const withNeed = parse(base.replace('Later polish', 'Later polish [needs: Shared foundations]'));
  assert.deepEqual(withNeed.warnings, [], 'known-positive: the need itself raises no warning, so only the handoff rule can refuse');
  assert.equal(roadmapToPathsStarter(withNeed), null);
  assert.equal(roadmapConditionalityHealth(withNeed).starter, null);
});
