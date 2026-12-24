import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SHARED_FILES, crossings, reachesFigures} from './shared-figures.mjs';
import {repositoryGraph} from './test-plan.mjs';

test('Volvelle and Decisions use only the listed tool files', () => {
  const listed = new Set(Object.entries(SHARED_FILES).flatMap(([tool, files]) => files.map(file => tool + '/' + file))), used = crossings();
  assert.ok(used.size > 50, 'the imports were found');
  assert.deepEqual([...used].filter(([file]) => !listed.has(file)).map(([file, by]) => file + ' (used by ' + by.join(', ') + ')'), [],
    'Volvelle or Decisions now depends on another tool file. If that is intended, add it to SHARED_FILES in dev/shared-figures.mjs');
  assert.deepEqual([...listed].filter(file => !used.has(file)), [], 'no longer used: remove from SHARED_FILES in dev/shared-figures.mjs');
});

test('a change is traced to Volvelle through other files, and a page of its own is not', () => {
  const {references} = repositoryGraph();
  assert.deepEqual(reachesFigures(['tree/parse.js', 'tree/format.js', 'tree/app.js', 'flow/engine.js', 'assets/svg.js'], references),
    ['tree/parse.js', 'tree/format.js']);
});
