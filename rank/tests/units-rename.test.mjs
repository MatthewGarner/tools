/* R5: renaming an initiative rewrites the other rows' needs that matched its old name. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as units from '../units.js';

const rows = list => list.map(([name, needs = '']) => ({name, v: '10k', w: '2', needs}));
test('exact and unique-prefix needs follow the new name; separators and other needs stay', async () => {
  const items = rows([['Sync engine', ''], ['Offline reading', 'Sync engine'], ['Resume', 'sync; Offline'], ['Club', 'Resume, Sync engine rewrite ,Offline reading']]);
  items[0].name = 'Sync service';   // the state already holds the new name
  const out = units.renameNeeds(items, 0, 'Sync engine', 'Sync service');
  assert.deepEqual(out, [{index: 1, needs: 'Sync service'}, {index: 2, needs: 'Sync service; Offline'}]);
});
test('a need that matched another initiative, an unknown one, or an ambiguous prefix is left alone', () => {
  const items = rows([['Alpha one', ''], ['Alpha two', ''], ['B', 'Alpha, Alpha two, nothing']]);
  items[0].name = 'Renamed';
  assert.deepEqual(units.renameNeeds(items, 0, 'Alpha one', 'Renamed'), []);
  items[0].name = 'Alpha one'; items[1].name = 'Second';
  assert.deepEqual(units.renameNeeds(items, 1, 'Alpha two', 'Second'), [{index: 2, needs: 'Alpha, Second, nothing'}]);
});
test('a blank new name, or no change, rewrites nothing', () => {
  const items = rows([['A', ''], ['B', 'A']]);
  assert.deepEqual(units.renameNeeds(items, 0, 'A', ''), []);
  assert.deepEqual(units.renameNeeds(items, 0, 'A', 'A'), []);
});
