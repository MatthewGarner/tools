/* The source editor highlights a key only if its keyword list names it. Bind the list to its parser, so a key the parser
   accepts can never again be left uncoloured (the earlier Cycles editor's `warranty:` was). Reads the editor source: no
   browser, no CodeMirror. Cycles has no source editor since December 2026. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KEYS as RISK_KEYS, parse as parseRisk} from '../risk/parse.js';

const keywordsOf = file => {
  const src = readFileSync(new URL(file, import.meta.url), 'utf8');
  const lists = [...src.matchAll(/stream\.match\(\/\^\\s\*\(([a-z|]+)\)\\s\*:\/i\)\)\s*return 'keyword'/g)].map(m => m[1].split('|'));
  assert.ok(lists.length >= 1, file + ': keyword matcher found');
  return lists.flat().sort();
};

test('risk: the editor highlights exactly the keys the parser accepts', () => {
  assert.deepEqual(keywordsOf('../risk/editor.js'), [...RISK_KEYS].sort());
  for(const k of RISK_KEYS) assert.ok(!parseRisk(k + ': 1').warnings.some(w => /does not read this line/.test(w)), k + ' is a key the parser knows');
  assert.ok(parseRisk('colour: 1').warnings.some(w => /does not read this line/.test(w)));
});
