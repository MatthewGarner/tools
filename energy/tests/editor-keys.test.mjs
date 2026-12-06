/* The source editors highlight a key only if their keyword list names it. Bind each list to its parser, so a key the parser
   accepts can never again be left uncoloured (Cycles' `warranty:` was). Reads the editor source: no browser, no CodeMirror. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KEYS as CYCLES_KEYS, parse as parseCycles} from '../cycles/parse.js';
import {KEYS as RISK_KEYS, parse as parseRisk} from '../risk/parse.js';

const keywordsOf = file => {
  const src = readFileSync(new URL(file, import.meta.url), 'utf8');
  const lists = [...src.matchAll(/stream\.match\(\/\^\\s\*\(([a-z|]+)\)\\s\*:\/i\)\)\s*return 'keyword'/g)].map(m => m[1].split('|'));
  assert.ok(lists.length >= 1, file + ': keyword matcher found');
  return lists.flat().sort();
};

test('cycles: the editor highlights exactly the keys the parser accepts', () => {
  assert.deepEqual(keywordsOf('../cycles/editor.js'), [...CYCLES_KEYS].sort());
  for(const k of CYCLES_KEYS) assert.ok(!parseCycles(k + ': 1').warnings.some(w => /don.t know/.test(w)), k + ' is a key the parser knows');
});

test('risk: the editor highlights exactly the keys the parser accepts', () => {
  assert.deepEqual(keywordsOf('../risk/editor.js'), [...RISK_KEYS].sort());
  for(const k of RISK_KEYS) assert.ok(!parseRisk(k + ': 1').warnings.some(w => /don.t know what this is/.test(w)), k + ' is a key the parser knows');
  assert.ok(parseRisk('colour: 1').warnings.some(w => /don.t know what this is/.test(w)));
});
