/* The Needs… checklist's data: what is ticked, what is disabled and why, what each click writes. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {needsChoices} from '../needs-menu.js';

const m = parse(`horizons: quarterly from Q1 2027 x4
Q1 2027
Platform: Sync engine rewrite
Reading: Resume position
Q2 2027
Reading: Offline reading [needs: Sync engine rewrite] [needs: Gone item] [needs: resume]
Growth: Reading reminders
Q3 2027
Growth: Reading reminders -- a duplicate title
Platform: Legacy [needs: Offline reading]`);
const by = t => m.items.find(i => i.title === t);

test('ticked rows, with lane and horizon beneath', () => {
  const {rows} = needsChoices(m, by('Offline reading'));
  const sync = rows.find(r => r.label === 'Sync engine rewrite');
  assert.deepEqual([sync.on, sync.sub, sync.reason], [true, 'Platform · Q1 2027', '']);
  assert.ok(rows.find(r => r.label === 'Resume position').on, 'a reference written as a prefix ticks the item it resolved to');
  assert.equal(rows.some(r => r.label === 'Offline reading'), false, 'an item is not offered itself');
});

test('a click writes the whole list: add appends the title, untick removes the tags that resolved to it', () => {
  const {rows} = needsChoices(m, by('Offline reading'));
  assert.deepEqual(rows.find(r => r.label === 'Sync engine rewrite').next, ['Gone item', 'resume']);
  assert.deepEqual(rows.find(r => r.label === 'Resume position').next, ['Sync engine rewrite', 'Gone item']);
  const none = needsChoices(m, by('Sync engine rewrite')).rows.find(r => r.label === 'Resume position');
  assert.deepEqual(none.next, ['Resume position']);
});

test('references that match nothing are listed, each with the list that removes it', () => {
  const {unresolved} = needsChoices(m, by('Offline reading'));
  assert.deepEqual(unresolved.map(u => [u.ref, u.next]), [['Gone item', ['Sync engine rewrite', 'resume']]]);
  assert.deepEqual(needsChoices(m, by('Sync engine rewrite')).unresolved, []);
});

test('an item that would close a loop is disabled with the reason; so is a duplicate title', () => {
  const {rows} = needsChoices(m, by('Sync engine rewrite'));
  const legacy = rows.find(r => r.label === 'Legacy');
  assert.match(legacy.reason, /loop/);
  assert.match(rows.find(r => r.label === 'Offline reading').reason, /loop/);
  assert.equal(rows.find(r => r.label === 'Resume position').reason, '');
  const dup = needsChoices(m, by('Legacy')).rows.filter(r => r.label === 'Reading reminders');
  assert.equal(dup.length, 2);
  assert.ok(dup.every(r => /another item has this title/.test(r.reason)));
  assert.notEqual(dup[0].sub, dup[1].sub, 'lane and horizon tell them apart');
});

test('nextNeeds: ticks and unticks are worked out from the list as it stands, so a checklist can stay open', async () => {
  const {nextNeeds} = await import('../needs-menu.js');
  const m = parse('NOW\nSync engine\nResume position\nNEXT\nOffline reading [needs: sync]');
  const item = m.items.find(i => i.title === 'Offline reading');
  const {rows} = needsChoices(m, item);
  const sync = rows.find(r => r.label === 'Sync engine'), resume = rows.find(r => r.label === 'Resume position');
  let refs = [...item.needRefs];
  refs = nextNeeds(refs, resume, false);
  assert.deepEqual(refs, ['sync', 'Resume position']);
  refs = nextNeeds(refs, sync, true);
  assert.deepEqual(refs, ['Resume position'], 'unticking removes the words that named it, whatever else was ticked since');
  refs = nextNeeds(refs, sync, false);
  assert.deepEqual(refs, ['Resume position', 'Sync engine']);
  assert.deepEqual(nextNeeds(refs, resume, true), ['Sync engine']);
});

test('an item with a key of its own is written into [needs:] by that key; one without, by its title; unticking removes either', async () => {
  const {nextNeeds} = await import('../needs-menu.js');
  const m = parse('NOW\nSync engine rewrite [key: LAN-101]\nNEXT\nOffline\nSearch\nSync engine rewrite 2 [key: LAN-101]');
  const by = t => m.items.find(i => i.title === t);
  const row = (me, t) => needsChoices(m, by(me)).rows.find(r => r.label === t);
  /* a key held by two items names neither, so those fall back to the title (and the duplicate-title rule) */
  assert.equal(row('Offline', 'Sync engine rewrite').write, 'Sync engine rewrite');
  const k = parse('NOW\nSync engine rewrite [key: LAN-101]\nNEXT\nOffline\nSearch');
  const kr = needsChoices(k, k.items[1]).rows.find(r => r.label === 'Sync engine rewrite');
  assert.equal(kr.write, 'LAN-101');
  assert.deepEqual(nextNeeds([], kr, false), ['LAN-101']);
  assert.deepEqual(nextNeeds(['LAN-101', 'Search'], kr, true), ['Search'], 'unticking removes the key form');
  assert.deepEqual(nextNeeds(['Sync engine rewrite', 'Search'], kr, true), ['Search'], 'and the title form');
  const plain = needsChoices(k, k.items[1]).rows.find(r => r.label === 'Search');
  assert.equal(plain.write, 'Search');
  assert.deepEqual(nextNeeds([], plain, false), ['Search']);
  /* a keyed item whose title is duplicated is still tickable, by its key */
  const d = parse('NOW\nA [key: X-1]\nA [key: X-2]\nNEXT\nB');
  const dr = needsChoices(d, d.items[2]).rows;
  assert.deepEqual(dr.map(r => [r.write, r.reason]), [['X-1', ''], ['X-2', '']]);
});
