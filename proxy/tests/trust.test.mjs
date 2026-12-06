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
  assert.ok(!m.warnings.some(w => /unknown basis/.test(w)), 'gut feel is read as a speculative concern');
});

test('X3: the review state names the missing field in the syntax\'s own words', () => {
  const p = project(parse(MONITOR_HUNT.replace('  mechanism: A shorter setup gets teams to useful shared work sooner', '')));
  assert.equal(p.verdict.line, 'Add the missing field before reviewing the proxy: intended-theory mechanism.');
});

test('C-R2: consecutive indented lines with no block above them are one warning', () => {
  const m = parse('title: T\nquestion: Q?\n  one\n  two\n  three\n  four\nowner: O');
  assert.ok(m.warnings.includes('lines 3-6: 4 indented lines have no block above them and were ignored'), m.warnings.join('\n'));
  assert.equal(parse('title: T\n  one\n  two').warnings.filter(w => /no block above/.test(w)).length, 2, 'one or two stay separate');
  const split = parse('a: 1\n  x\n  y\n  z\nb: 2\n  x\n  y\n  z').warnings.filter(w => /no block above/.test(w));
  assert.equal(split.length, 2);
});

test('C-R2: a Case document pasted into Proxy is a few warnings, not one per line', () => {
  const doc = `title: Fleet optimiser / Q2 build choice
question: In Q2, do we build intraday re-optimisation, a better day-ahead forecast, or the balancing-mechanism adaptor?
headline: Build intraday re-optimisation first; forecast second.
status: decided
decision: Fund intraday re-optimisation for Q2 (3 engineers, 10 weeks, £120k)
unresolved: Whether the forecast retrain also starts in Q2 depends on two extra data-science hires
verdict: Intraday re-optimisation returns about £180k a year for £120k of build; the forecast returns less and needs people we do not have yet.
owner: Head of product
date: 2026-12-05
review-by: 2027-03-31
reconsider: Trader overrides in the shadow trial exceed 10 a day, or wholesale spreads fall below £40/MWh.
constraints: Capacity is 6 engineers and 3 data scientists. Warranty limit of 1.5 cycles a day is non-negotiable.
view: brief
option intraday: Intraday re-optimisation
  value: About £180k a year across the 420 MW fleet (backtest, 2025 prices)
  requires: 3 engineers for 10 weeks (£120k); trader sign-off on automated re-bids
  downside: Traders may override too often for the uplift to show
  reconsider: If the shadow trial shows more than 10 overrides a day
option forecast: Day-ahead forecast retrain
  value: £60–90k a year from a 2–4% MAE improvement
  requires: 2 data scientists for 8 weeks, plus 2 hires not yet approved
  downside: Gains concentrate on calm days; spike days may not improve
option bm: Balancing-mechanism adaptor
  value: Opens a new revenue stack, unpriced until registration is approved
  requires: Registration approval (due 30 Nov, still outstanding); 3 engineers for 8 weeks
  downside: Build may sit idle if approval slips
claim uplift: Re-optimisation is worth about £180k a year
  basis: model
  detail: Backtest of 2025 half-hourly prices with the current dispatch engine and a 30-minute re-optimisation loop.
  qualification: 2025 spreads were wide; a calmer year would reduce the uplift.
  assumptions: Spreads average £55/MWh; 92% availability; no trader overrides.
  url: https://example.com/wiki/intraday-backtest
claim traders: Traders will use automated re-bids
  basis: observation
  detail: Five of six traders said in the November retro they would use it daily.
  qualification: Stated intent, not observed behaviour.
claim plan: The plan keeps the forecast path open
  basis: judgement
  detail: The Paths plan holds the forecast retrain behind the hiring decision.
  url: /paths/
review hires: Hiring round result
  date: 2027-01-20
  change: Two data-science hires approved for April starts.
  implication: Forecast retrain can start in May without slowing re-optimisation.
  decision: Start the forecast retrain in May; re-optimisation scope unchanged.
`;
  const m = parse(doc);
  assert.ok(m.warnings.length <= 8, m.warnings.length + '\n' + m.warnings.join('\n'));
  assert.ok(m.warnings.some(w => /^lines \d+-\d+: \d+ indented lines have no block above them/.test(w)));
});

test('C-R3: basis takes natural words, in any case, with hyphens or spaces, without a warning', () => {
  const basisOf = word => parse('failure-theory a:\n  basis: ' + word);
  for(const word of ['speculative', 'Speculation', 'concern', 'hunch', 'guess', 'gut feel', 'Gut-Feel'])
    assert.equal(basisOf(word).failureTheories[0].basis, 'speculative-concern', word);
  for(const word of ['reasoned', 'reasoning', 'mechanism', 'Reasoned argument', 'reasoned-argument'])
    assert.equal(basisOf(word).failureTheories[0].basis, 'reasoned-mechanism', word);
  assert.deepEqual(basisOf('gut feel').warnings.filter(w => /basis/.test(w)), []);
  assert.match(basisOf('proven').warnings.join('\n'), /unknown basis "proven" \u2014 use reasoned-mechanism or speculative-concern/);
});

test('C-R3: the audit\'s messy document reads its first theory as a speculative concern missing only weaken-with', () => {
  const m = parse(MESSY);
  assert.equal(m.failureTheories[0].basis, 'speculative-concern');
  assert.ok(!m.warnings.some(w => /unknown basis/.test(w)));
  assert.ok(m.warnings.includes('line 14: failure theory "1" is missing weaken-with'), m.warnings.join('\n'));
});
