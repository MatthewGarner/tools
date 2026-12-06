/* Rank has one Markdown table-cell rule (md.js). A second copy in engine.js escaped less and was imported by nothing that used it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';

test('mdCell is defined once in rank/, in md.js', () => {
  const dir = new URL('../', import.meta.url);
  const defining = readdirSync(dir).filter(f => f.endsWith('.js') && /\b(?:const|function|let|var)\s+mdCell\b/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(defining, ['md.js']);
});
