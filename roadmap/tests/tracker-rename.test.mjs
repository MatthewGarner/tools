/* A rename carries the [needs: title] tags that pointed at the item; key references stay as they are. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {applies, renameKeepingNeeds} from '../edit-targets.js';

const rename = (src, line, to) => {
  const m = parse(src), it = m.items.find(i => i.srcLine === line);
  const lines = src.split('\n');
  return renameKeepingNeeds(src, m, line, applies.title(lines[line], it.title, to), to);
};

test('renaming an item rewrites exact and prefix needs on other lines, in one result', () => {
  const src = 'NOW\nSync engine rewrite [doing]\nNEXT\nOffline [needs: Sync engine rewrite]\nSearch [needs: sync eng] -- note\nOther [needs: Offline]';
  const out = rename(src, 1, 'Sync v2');
  assert.deepEqual(out.split('\n').slice(0, 2), ['NOW', 'Sync v2 [doing]']);
  assert.equal(out.split('\n')[3], 'Offline [needs: Sync v2]');
  assert.equal(out.split('\n')[4], 'Search [needs: Sync v2] -- note', 'the note is not touched');
  assert.equal(out.split('\n')[5], 'Other [needs: Offline]', 'an unrelated need is left');
  const m = parse(out);
  assert.deepEqual(m.warnings, []);
  assert.equal(m.items[1].needs[0].title, 'Sync v2');
  assert.equal(m.items[2].needs[0].title, 'Sync v2');
});

test('references by key are left alone, and a rename that touches nothing else is the plain rename', () => {
  const src = 'NOW\nSync [key: LAN-1]\nNEXT\nA [needs: LAN-1]\nB [needs: Sync]';
  const out = rename(src, 1, 'Sync two');
  assert.equal(out.split('\n')[3], 'A [needs: LAN-1]');
  assert.equal(out.split('\n')[4], 'B [needs: Sync two]');
  assert.deepEqual(parse(out).warnings, []);
  const lone = 'NOW\nA\nB';
  assert.equal(rename(lone, 1, 'Z'), 'NOW\nZ\nB');
});

test('without the dependents rewrite the old need would point at nothing', () => {
  const src = 'NOW\nSync\nNEXT\nA [needs: Sync]';
  const m = parse(src);
  const plain = src.split('\n'); plain[1] = 'Alpha';
  assert.ok(parse(plain.join('\n')).warnings.some(w => /no item titled "Sync"/.test(w)));
  assert.deepEqual(parse(rename(src, 1, 'Alpha')).warnings, []);
  void m;
});
