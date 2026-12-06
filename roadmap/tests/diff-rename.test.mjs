/* A rename is one item with a new title, not one removed and one added. Identity, in order: the same [key:] on both
   sides; otherwise a removed and an added item in the same lane that are identical in everything but the title, and
   only when each has exactly one such partner. Anything else stays removed plus new. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {roadmapDiff} from '../diff.js';

const H = 'horizons: Now, Next, Later\n';
const run = (a, b) => {
  const before = parse(H + a), after = parse(H + b);
  return {before, after, diff: roadmapDiff(before, after, 'Baseline')};
};
const badgeOf = (r, title) => r.diff.badge({...r.after.items.find(i => i.title === title)});   // renderers hand over copies of the items

test('the same key is the same item whatever its title', () => {
  const r = run('Now\nCore: Sync engine rewrite [key: LAN-1] [doing]', 'Now\nCore: Sync rebuild [key: LAN-1] [doing]');
  assert.deepEqual(r.diff.added, []);
  assert.deepEqual(r.diff.dropped, []);
  assert.deepEqual(r.diff.renamed, [{from: 'Sync engine rewrite', to: 'Sync rebuild'}]);
  assert.deepEqual(badgeOf(r, 'Sync rebuild'), {kind: 'renamed', label: 'Renamed from "Sync engine rewrite"'});
  assert.equal(r.diff.any, true);
});

test('a keyed rename that also moved or changed status reports both facts', () => {
  const r = run('Now\nCore: Sync engine rewrite [key: LAN-1] [doing] [owner: Priya]', 'Next\nCore: Sync rebuild [key: LAN-1] [doing] [owner: Sam]');
  assert.deepEqual(badgeOf(r, 'Sync rebuild'),
    {kind: 'moved', label: 'Renamed from "Sync engine rewrite" · was Now · owner changed'});
  assert.deepEqual(r.diff.dropped, []);
});

test('an unkeyed rename pairs only when the lane and everything else match and each side has one candidate', () => {
  const r = run('Now\nCore: Resume position [doing] -- keep the place', 'Now\nCore: Resume reading [doing] -- keep the place');
  assert.deepEqual(r.diff.renamed, [{from: 'Resume position', to: 'Resume reading'}]);
  assert.deepEqual(r.diff.added, []);
  assert.deepEqual(r.diff.dropped, []);
});

test('a different lane, status, column or note is not a rename', () => {
  for(const after of ['Now\nGrowth: Resume reading [doing] -- keep the place', 'Now\nCore: Resume reading [risk] -- keep the place',
    'Next\nCore: Resume reading [doing] -- keep the place', 'Now\nCore: Resume reading [doing] -- another note']){
    const r = run('Now\nCore: Resume position [doing] -- keep the place', after);
    assert.deepEqual(r.diff.renamed, [], after);
    assert.deepEqual(r.diff.dropped, ['Resume position'], after);
    assert.deepEqual(r.diff.added, ['Resume reading'], after);
  }
});

test('two identical candidates on either side stay removed plus new', () => {
  const r = run('Now\nCore: A [doing]\nCore: B [doing]', 'Now\nCore: C [doing]\nCore: D [doing]');
  assert.deepEqual(r.diff.renamed, []);
  assert.deepEqual(r.diff.dropped.sort(), ['A', 'B']);
  assert.deepEqual(r.diff.added.sort(), ['C', 'D']);
  const one = run('Now\nCore: A [doing]\nCore: B [doing]', 'Now\nCore: C [doing]');
  assert.deepEqual(one.diff.renamed, []);
});

test('a key given to or taken from an item is not enough to pair a rename', () => {
  const r = run('Now\nCore: Old name [doing]', 'Now\nCore: New name [doing] [key: LAN-5]');
  assert.deepEqual(r.diff.renamed, []);
  assert.deepEqual(r.diff.added, ['New name']);
});

test('items that depend on a renamed item do not read as changed', () => {
  const r = run('Now\nCore: Sync [key: LAN-1]\nNext\nCore: Offline [needs: Sync]', 'Now\nCore: Sync rebuild [key: LAN-1]\nNext\nCore: Offline [needs: LAN-1]');
  assert.equal(badgeOf(r, 'Offline'), null);
});

test('an unchanged plan still reads as no change', () => {
  const r = run('Now\nCore: A [key: LAN-1]', 'Now\nCore: A [key: LAN-1]');
  assert.equal(r.diff.any, false);
  assert.deepEqual(r.diff.renamed, []);
});
