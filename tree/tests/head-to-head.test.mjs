import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parse} from '../parse.js';
import {evaluate, loadBearing} from '../engine.js';
import {evaluate as evaluateBase, loadBearing as fullScan} from './fixtures/engine-c1ed66bd.js';
import {encodeResults} from '../eval-wire.js';
import {mulberry32} from '../../assets/series.js';
import {STARTER} from '../starter.js';

const SIMS = 1500;
const run = (engine, text) => { const m = parse(text); return JSON.stringify(encodeResults(m.root, engine(m, {sims: SIMS}), [])); };

/* the examples the page ships, read out of app.js (which a test cannot import) */
const appText = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const block = appText.slice(appText.indexOf('const EXAMPLES = ['), appText.indexOf('\n];', appText.indexOf('const EXAMPLES = [')) + 3);
const EXAMPLES = [...new Function(block.replace('const EXAMPLES =', 'return'))(), {name: 'starter', src: STARTER}];

test('every example the page ships gives results identical to the base engine', () => {
  assert.equal(EXAMPLES.length, 3);
  for(const ex of EXAMPLES) assert.equal(run(evaluate, ex.src), run(evaluateBase, ex.src), ex.name);
});

function generated(seed){
  const rnd = mulberry32(seed), pick = n => Math.floor(rnd() * n);
  const range = () => { const a = pick(900) + 10; return rnd() < 0.5 ? a + 'k' : (-a) + 'k to ' + (a + pick(500)) + 'k'; };
  const lines = ['title: Generated ' + seed];
  const options = 2 + pick(19);   // 2 to 20, whatever the limit is set to
  for(let i = 0; i < options; i++){
    lines.push('Option ' + i + ': ' + range());
    if(rnd() < 0.7){
      lines.push('  Outcome ' + i);
      const p = 0.2 + pick(5) / 10;
      lines.push('    Up ' + i + ' (p=' + p.toFixed(1) + '): ' + range());
      lines.push('    Down ' + i + ' (p=rest): ' + range());
      if(rnd() < 0.3){ lines.push('    Mid ' + i + ' (p=0.1-0.2): ' + range()); }
    }
  }
  return lines.join('\n');
}

test('200 generated trees of 2 to 20 options give results identical to the base engine', () => {
  for(let seed = 1; seed <= 200; seed++){
    const text = generated(seed);
    assert.equal(run(evaluate, text), run(evaluateBase, text), 'seed ' + seed + '\n' + text);
  }
});

test('single-input scans preserve full-tree tracks, ties, rankings and fallback margins', () => {
  const cases = [
    // Only the large negative payoff gives Zero enough reach to cross the tied leaders.
    `Try
  Zero (p=0.1): 0
  Otherwise (p=rest): 0
Keep: 100
Keep: 100
Long shot: -10000`,
    `Choose: -20
  Wait: 60
  Test: -5
    Measure
      Yes (p=0.1-0.6): 110 to 130
      No (p=0.4): 1
    Pause: 60
  Try: 61
  Stay: 0`,
    'First: 100 to 101\nSecond: 10 to 12\nThird: 6 to 7\nFourth: -2 to -1',
    ...Array.from({length: 5}, (_, i) => generated(i + 1))
  ];
  for(const src of cases){
    const m = parse(src);
    assert.ok(m.root.children.length > 2);
    const expected = fullScan(m);
    if(src === cases[0]) assert.ok(expected.some(mark => mark.ref.line === 1 && mark.ref.kind === 'value'));
    if(src === cases[2]) assert.equal(expected[0].degenerate, true);
    assert.deepEqual(loadBearing(m), expected, src);
  }
});

test('nested rollback preserves every result across odd draw counts and reused buffers', () => {
  const text = [
    'Choose?: -15 to 10',
    '  Offer: 20 to 50',
    '    Test',
    '      Adopt (p=25-65%): 5 to 25',
    '      Defer (p=rest): -70 to 5',
    '    Hold: 0',
    '  Wait',
    '    Busy (p=0.15-0.45): 20 to 250',
    '    Quiet (p=rest): 0',
    '  Keep',
    '    Always (p=1): 9',
    '    Never (p=rest): 1 to 3'
  ].join('\n');
  const m = parse(text);
  // No node should retain temporary simulation arrays, even mid-evaluation.
  (function freeze(n){ n.children.forEach(freeze); Object.freeze(n); })(m.root);
  for(const sims of [37, 4096, 8193, 10001]){
    const options = {sims, seed: 7141};
    const reference = parse(text);
    assert.deepEqual(encodeResults(m.root, evaluate(m, options), []),
      encodeResults(reference.root, evaluateBase(reference, options), []));
  }
});

test('a tree of exactly 20 options is still compared in every pair', () => {
  const text = Array.from({length: 20}, (_, i) => 'Option ' + i + ': ' + (i * 10) + 'k to ' + (i * 10 + 50) + 'k').join('\n');
  const m = parse(text), r = evaluate(m, {sims: SIMS});
  assert.equal(r.headToHead.length, 190);
  assert.ok(!r.warnings.some(w => /Head-to-head/.test(w)));
});

test('past 20 options only the pairs with the recommended option are kept, they match the base engine, and the results say so', () => {
  const text = Array.from({length: 21}, (_, i) => 'Option ' + i + ': ' + (i * 10) + 'k to ' + (i * 10 + 50) + 'k').join('\n');
  const m = parse(text), r = evaluate(m, {sims: SIMS}), base = evaluateBase(parse(text), {sims: SIMS});
  const rec = r.policy.get(m.root);
  assert.equal(r.headToHead.length, 20);
  assert.ok(r.headToHead.every(h => h.aNode === rec || h.bNode === rec));
  assert.ok(r.warnings.some(w => /^Head-to-head shows the recommended option only\. This tree has 21 options/.test(w)), r.warnings.join('|'));
  const key = h => h.a + '|' + h.b + '|' + h.aShare;
  const baseKeys = new Set(base.headToHead.map(key));
  for(const h of r.headToHead) assert.ok(baseKeys.has(key(h)), 'pair ' + key(h) + ' differs from the base engine');
  assert.equal(JSON.stringify([...r.stats.values()]), JSON.stringify([...base.stats.values()]));
});
