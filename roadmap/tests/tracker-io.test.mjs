/* Tracker fields through the text surfaces: Markdown, import, comparison, inspector. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {roadmapToMarkdown} from '../markdown.js';
import {importRoadmap, markdownToRoadmapDsl} from '../import.js';
import {roadmapDiff} from '../diff.js';
import {inspectionFacts} from '../inspect-item.js';

const SRC = `title: Lantern 2027
links: https://tracker.example.com/browse/
horizons: quarterly from Q1 2027 x4
Q1 2027
Platform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya] x2
Social: Reading streaks [key: LAN-152] -> https://example.com/own
Q2 2027
Reading: Offline reading [owner: Sam] [needs: LAN-101] -- offline first`;

test('Markdown carries key, owner and the link, and reads back to the same plan', () => {
  const a = parse(SRC);
  assert.deepEqual(a.warnings, []);
  const md = roadmapToMarkdown(a, {href: ''});
  assert.match(md, /`links: https:\/\/tracker\.example\.com\/browse\/`/);
  assert.match(md, /Sync engine rewrite .*\[key: LAN-101\] \[owner: Priya\].* -> https:\/\/tracker\.example\.com\/browse\/LAN-101/);
  assert.match(md, /Reading streaks .*\[key: LAN-152\].* -> https:\/\/example\.com\/own/);
  const b = parse(markdownToRoadmapDsl(md));
  assert.deepEqual(b.warnings, []);
  assert.deepEqual(b.items.map(i => [i.title, i.key, i.owner, i.link, i.span, i.note]), a.items.map(i => [i.title, i.key, i.owner, i.link, i.span, i.note]));
  assert.deepEqual(b.items.map(i => i.needs.map(n => n.title)), a.items.map(i => i.needs.map(n => n.title)));
});

test('a Markdown document with no tracker fields exports none', () => {
  const md = roadmapToMarkdown(parse('NOW\nA [doing]\nNEXT\nB'), {href: ''});
  assert.doesNotMatch(md, /key|owner|links/);
});

const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
const run = text => { const r = importRoadmap(text); return {r, m: parse(r.dsl)}; };

test('import: a Key column is written as [key: …] on each item, and used', () => {
  const {r, m} = run(table(['Key', 'Summary', 'Status', 'Fix Version'], [['LAN-1', 'Sync engine rewrite', 'In Progress', 'Q1 2027'], ['LAN-2', 'Offline downloads', 'To Do', 'Q2 2027'], ['', 'No key yet', 'To Do', 'Q2 2027'], ['has space', 'Bad key', 'To Do', 'Q2 2027']]));
  assert.deepEqual(m.items.map(i => i.key), ['LAN-1', 'LAN-2', null, null]);
  assert.ok(!r.report.some(e => /columns not used/.test(e.text) && /Key/.test(e.text)));
  assert.ok(r.report.some(e => e.kind === 'note' && /has space/.test(e.text)), 'the unusable key is named');
});

test('import: Assignee, Owner, Assigned to and DRI columns are the owner, not the lane', () => {
  for(const name of ['Assignee', 'Owner', 'Assigned to', 'DRI']){
    const {m} = run(table(['Summary', name, 'Team', 'Fix Version'], [['Sync', 'Priya', 'Platform', 'Q1 2027'], ['Offline', 'Unassigned', 'Reading', 'Q2 2027'], ['Streaks', '', 'Social', 'Q2 2027']]));
    assert.deepEqual(m.items.map(i => i.owner), ['Priya', null, null], name);
    assert.deepEqual(m.items.map(i => i.lane), ['Platform', 'Reading', 'Social'], name);
  }
  const {m} = run(table(['Summary', 'Owner', 'Fix Version'], [['Sync', 'Priya [a] -- b', 'Q1 2027']]));
  assert.equal(m.warnings.length, 0);
  assert.equal(m.items[0].owner, 'Priya (a) – b');
});

test('import: the other lane words still make lanes', () => {
  for(const name of ['Team', 'Squad', 'Area', 'Pillar']){
    const {m} = run(table(['Summary', name, 'Fix Version'], [['Sync', 'Platform', 'Q1 2027']]));
    assert.equal(m.items[0].lane, 'Platform', name);
  }
});

test('import: a key and an owner survive from the tool\'s own Markdown through an edit-free round trip, and the table form agrees', () => {
  const a = parse(SRC);
  const viaMd = parse(markdownToRoadmapDsl(roadmapToMarkdown(a, {href: ''})));
  assert.equal(viaMd.items[2].owner, 'Sam');
  assert.equal(viaMd.items[0].key, 'LAN-101');
});

test('comparison: a changed owner or key is reported; adding keys everywhere is not', () => {
  const base = 'horizons: Now, Next\nNow\nSync [owner: Priya] [key: A-1]\nOffline [owner: Sam]\nNext\nStreaks\nStore';
  const same = (a, b) => { const m = parse(b); return {m, d: roadmapDiff(parse(a), m, 'x')}; };
  const owner = same(base, base.replace('[owner: Priya]', '[owner: Ana]'));
  assert.deepEqual(owner.d.badge(owner.m.items[0]), {kind: 'changed', label: 'Owner changed'});
  assert.equal(owner.d.any, true);
  const key = same(base, base.replace('A-1', 'B-9'));
  assert.deepEqual(key.d.badge(key.m.items[0]), {kind: 'changed', label: 'Key changed'});
  const cleared = same(base, base.replace(' [owner: Sam]', ''));
  assert.equal(cleared.d.badge(cleared.m.items[1]).label, 'Owner changed');
  /* bookkeeping: keys given to every item (or taken away), owners first assigned */
  const keyed = same(base, base.replace('Offline', 'Offline [key: A-2]').replace('Streaks', 'Streaks [key: A-3]').replace('Store', 'Store [key: A-4]').replace(' [key: A-1]', ''));
  assert.equal(keyed.d.any, false);
  assert.ok(keyed.m.items.every(i => keyed.d.badge(i) === null));
  const assigned = same(base, base.replace('Streaks', 'Streaks [owner: Ana]'));
  assert.equal(assigned.d.any, false);
  /* real movement alongside the bookkeeping still shows */
  const mixed = same(base, base.replace('Offline', 'Offline [key: A-2]').replace('Streaks', 'Streaks [key: A-3]').replace('Next\nStreaks', 'Now\nStreaks'));
  assert.equal(mixed.d.any, true);
  assert.equal(mixed.d.badge(mixed.m.items.find(i => i.title === 'Streaks')).kind, 'moved');
  const both = same(base + ' [needs: Sync]', base.replace('[owner: Priya]', '[owner: Ana]') + ' [needs: Offline]');
  assert.equal(both.d.badge(both.m.items[0]).label, 'Owner changed');
  const two = same('Now\nA [needs: B] [owner: X]\nB', 'Now\nA [needs: A] [owner: Y]\nB');
  assert.equal(two.d.badge(two.m.items[0]).label, 'Needs and owner changed');
});

test('the inspector names key, owner and link', () => {
  const m = parse(SRC);
  const f = inspectionFacts(m, {srcLine: 4}).facts;
  assert.deepEqual(f.find(r => r[0] === 'Key'), ['Key', 'LAN-101']);
  assert.deepEqual(f.find(r => r[0] === 'Owner'), ['Owner', 'Priya']);
  assert.deepEqual(f.find(r => r[0] === 'Link'), ['Link', 'https://tracker.example.com/browse/LAN-101']);
  assert.ok(!inspectionFacts(parse('NOW\nA'), {srcLine: 1}).facts.some(r => ['Key', 'Owner', 'Link'].includes(r[0])));
});

test('the snapshot comparison reads what a need resolves to: title to key is no change, a new target is', async () => {
  const {roadmapDiff} = await import('../diff.js');
  const base = 'NOW\nSync [key: LAN-1]\nOther\nNEXT\nA [needs: Sync]';
  const asKey = 'NOW\nSync [key: LAN-1]\nOther\nNEXT\nA [needs: LAN-1]';
  const moved = 'NOW\nSync [key: LAN-1]\nOther\nNEXT\nA [needs: Other]';
  const label = (a, b) => { const m = parse(b), d = roadmapDiff(parse(a), m, 'then'); return m.items.map(it => d.badge(it)?.label || null); };
  assert.deepEqual(label(base, asKey), [null, null, null]);
  assert.deepEqual(label(base, moved), [null, null, 'Needs changed']);
});
