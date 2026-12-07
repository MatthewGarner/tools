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
  for(const k of CYCLES_KEYS) assert.ok(!parseCycles(k + ': 1').warnings.some(w => /does not read/.test(w)), k + ' is a key the parser knows');
  assert.ok(parseCycles('colour: 1').warnings.some(w => /does not read/.test(w)), 'a known-positive: an unknown key does warn');
});

test('risk: the editor highlights exactly the keys the parser accepts', () => {
  assert.deepEqual(keywordsOf('../risk/editor.js'), [...RISK_KEYS].sort());
  for(const k of RISK_KEYS) assert.ok(!parseRisk(k + ': 1').warnings.some(w => /does not read this line/.test(w)), k + ' is a key the parser knows');
  assert.ok(parseRisk('colour: 1').warnings.some(w => /does not read this line/.test(w)));
});

/* The unit words a Cycles line may carry. Each line must be one the parser accepts as written (no unit warning), and every
   word listed for it must be coloured by the editor's atom matcher, case-insensitively as the parser reads it. */
const atomMatcher = (() => {
  const src = readFileSync(new URL('../cycles/editor.js', import.meta.url), 'utf8');
  const m = src.match(/stream\.match\((\/\^\((?:[^)]*)\)\\b\/i?)\)\) return 'atom'/);
  assert.ok(m, 'atom matcher found in the Cycles editor');
  return new Function('return ' + m[1])();
})();
const UNIT_LINES = [
  ['battery: 100MW / 200MWh', ['MW', 'MWh']],
  ['battery: 0.1GW / 0.2GWh', ['GW', 'GWh']],
  ['battery: 100mw / 200mwh', ['mw', 'mwh']],
  ['spread: 35..85 £/MWh', ['£/MWh']],
  ['augment: 120..180 £/kWh', ['£/kWh']],
  ['drift: -4..0 %/yr', ['%/yr']],
  ['calendar: 1.0..1.8 %/yr', ['%/yr']],
  ['fade: 0.006..0.012 %/cycle', ['%/cycle']],
  ['fade: 20% over 6000 cycles', ['over', 'cycles']],
  ['fade: 80% at 6000 cycle', ['at', 'cycle']],
  ['cycles: 6000 over 15yr', ['over', 'yr']],
  ['cycles: 6000 over 15 years', ['over', 'years']],
  ['cycles: 6000 over 15 year', ['over', 'year']],
  ['cycles: 6000 over 15yrs', ['over', 'yrs']],
  ['cycles: 1.5/day over 20 years', ['day', 'over', 'years']],
  ['cycles: 1.5 per day over 20 years', ['per', 'day']],
  ['cycles: 1.5 cycles a day over 20 years', ['cycles', 'day']],
  ['warranty: 20 years', ['years']],
];
test('cycles: every unit word the parser reads is coloured by the editor', () => {
  const base = ['battery: 100MW / 200MWh', 'spread: 35..85', 'rte: 86..90%', 'fade: 0.006..0.012 %/cycle', 'calendar: 1.0..1.8 %/yr', 'cycles: 6000 over 15yr'];
  for(const [line, words] of UNIT_LINES){
    const key = line.split(':')[0];
    const doc = base.filter(l => !l.startsWith(key + ':')).concat(line, key === 'warranty' ? 'cycles: 1.5/day' : []).filter((l, i, a) => !(key === 'warranty' && l === 'cycles: 6000 over 15yr' && a.includes('cycles: 1.5/day'))).join('\n');
    assert.ok(!parseCycles(doc).warnings.some(w => /unrecognised unit|must be like/.test(w)), line + ' is read as written: ' + parseCycles(doc).warnings.join(' | '));
    for(const w of words) assert.ok(atomMatcher.test(w), '"' + w + '" in "' + line + '" is coloured');
  }
  assert.ok(!atomMatcher.test('banana'));
});
