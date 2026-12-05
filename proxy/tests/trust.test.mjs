/* X2/X3: what an assistant naturally writes is read as meant, or warned about by line. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {MONITOR_HUNT} from '../example.js';

const MESSY = `Title: Auto-accept rate
outcome: revenue
proxy: % of bids auto-accepted without trader review
action: push auto-accept rate to 90%
mode: Optimize

intended-theory:
    mechanism: fewer manual reviews = faster bids = more fills

protects:
  * battery warranty
  * trader trust

failure-theory 1:
  mechanism: traders stop looking at bids at all, miss bad ones
  harmed-outcome: Revenue
  guardrail: loss from bad fills per week
  basis: gut feel
failure-theory 2:
  mechanism: model gets gamed - thresholds loosened to hit 90%
  harmed outcome: revenue
  guardrail: ??
failure-theory 3:
  mechanism: more cycling
  harmed-outcome: battery warranty
  guardrail: cycles/day
  basis: reasoned-mechanism
  weaken-with: cycles flat
failure-theory 4:
  mechanism: ops team overloaded by alerts
  harmed-outcome: trader trust
  guardrail: alerts/day
  basis: speculative-concern
  weaken-with: alerts flat
`;

test('X2: a 4-space indent, * bullets, Optimize and spaced keys are all read as meant', () => {
  const model = parse([
    'Title: Auto-accept rate', 'Outcome: Revenue', 'Proxy: Bids auto-accepted', 'Action: Push to 90%', 'Mode: Optimize', '',
    'Intended Theory:', '    Mechanism: fewer reviews, faster bids', '',
    'Protects:', '    * Battery warranty', '    *Trader trust', '    - Fill quality', '',
    'Failure Theory one:', '    Mechanism: traders stop looking', '    Harmed outcome: revenue.', '    Guardrail: loss from bad fills',
    '    Basis: Reasoned Mechanism', '    Weaken with: loss stays flat',
  ].join('\n'));
  assert.deepEqual(model.warnings, []);
  assert.equal(model.mode, 'optimise');
  assert.equal(model.intendedTheory.mechanism, 'fewer reviews, faster bids');
  assert.deepEqual(model.protectedOutcomes.map(o => o.name), ['Battery warranty', 'Trader trust', 'Fill quality']);
  const theory = model.failureTheories[0];
  assert.equal(theory.basis, 'reasoned-mechanism');
  assert.deepEqual(theory.harmedOutcomeRef, {kind: 'desired', name: 'Revenue'});
  assert.equal(project(model).status, 'ready');
});

test('X2: a tab indents a block; one space does not', () => {
  assert.deepEqual(parse('outcome: o\nproxy: p\naction: a\nintended-theory:\n\tmechanism: m').warnings, []);
  assert.match(parse('intended-theory:\n mechanism: m').warnings[0], /^line 2: indent lines inside a block by 2 or more spaces/);
});

test('X2: harmed-outcome matches ignoring case, punctuation and spacing; a miss lists the outcomes', () => {
  const base = ['outcome: Groups retain', 'protects:', '  - Qualified  retention', 'failure-theory a:', '  mechanism: m', '  guardrail: g', '  basis: reasoned-mechanism', '  weaken-with: w'];
  const ok = parse([...base, '  harmed-outcome: "qualified retention".'].join('\n'));
  assert.deepEqual(ok.failureTheories[0].harmedOutcomeRef, {kind: 'protected', name: 'Qualified  retention'});
  const bad = parse([...base, '  harmed-outcome: Revenue'].join('\n'));
  assert.equal(bad.failureTheories[0].harmedOutcomeRef, null);
  assert.equal(bad.warnings[0], 'line 9: harmed-outcome "Revenue" matches no outcome in this hunt (case and punctuation are ignored). Use one of \u201cGroups retain\u201d, \u201cQualified  retention\u201d.');
});

test('X2: the same fault on many lines is one warning with the line range', () => {
  const many = parse(['outcome: o', 'protects:', ...Array.from({length: 200}, (_, i) => `  - Outcome ${i}`)].join('\n'));
  assert.equal(many.protectedOutcomes.length, 20);
  assert.deepEqual(many.warnings, ['lines 23-202: at most 20 protected outcomes are retained \u2014 the extra 180 items were ignored']);
  const prose = parse(['protects:', '  one', '  two', '  three', '  four'].join('\n'));
  assert.deepEqual(prose.warnings, ['lines 2-5: 4 lines under protects: are not "- Outcome name" bullets (- or *) \u2014 those lines were ignored']);
  assert.equal(parse('protects:\n  one\n  two').warnings.length, 2, 'one or two stay separate');
});

test('X2: unknown keys and fields list what is accepted', () => {
  const m = parse('colour: red\nfailure-theory a:\n  cost: 5');
  assert.ok(m.warnings.some(w => /^line 1: unknown top-level key "colour" \u2014 line ignored\. Keys: title, date, outcome, proxy, action, mode, optimisation-pressure/.test(w)));
  assert.ok(m.warnings.some(w => /^line 3: unknown failure-theory field "cost" \u2014 line ignored\. Fields: mechanism, harmed-outcome, guardrail, basis, support, weaken-with\.$/.test(w)));
});

test('X2: a whole document written for another tool is one summary, not a warning per line', () => {
  const m = parse('title: T\nquestion: Q?\nstatus: open\ndecision: D\nverdict: V\nowner: O');
  assert.deepEqual(m.warnings.filter(w => /unknown top-level key/.test(w)), []);
  const summary = m.warnings.find(w => /^lines 2-6: 4 lines start with keys this tool does not read \(question, status, decision, owner\)/.test(w));
  assert.ok(summary, m.warnings.join('\n'));
});

test('X2: the audit\'s messy document reads with only real warnings', () => {
  const m = parse(MESSY);
  assert.equal(m.mode, 'optimise');
  assert.equal(m.intendedTheory.mechanism, 'fewer manual reviews = faster bids = more fills');
  assert.deepEqual(m.protectedOutcomes.map(o => o.name), ['battery warranty', 'trader trust']);
  assert.ok(!m.warnings.some(w => /indent|unknown mode|top-level key "title"/.test(w)), m.warnings.join('\n'));
  assert.ok(m.warnings.some(w => /unknown basis "gut feel"/.test(w)));
});

test('X3: the review state names the missing field in the syntax\'s own words', () => {
  const p = project(parse(MONITOR_HUNT.replace('  mechanism: A shorter setup gets teams to useful shared work sooner', '')));
  assert.equal(p.verdict.line, 'Add the missing field before reviewing the proxy: intended-theory mechanism.');
});
