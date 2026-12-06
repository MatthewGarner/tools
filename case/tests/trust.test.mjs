/* Nothing an author writes may be silently misread: each case here was a line the parser
   reinterpreted or dropped (audit 2026-12). Fixtures are the audit's own documents, trimmed. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {setConfig, setBlockField, appendBlock} from '../edit-targets.js';
import {caseMarkdown} from '../markdown.js';

test('C1: a known key is that key whatever its value contains; an arrow links only before a URL or path', () => {
  const m = parse('decision: Intraday reopt -> v2\nunresolved: Rollout A -> B\nreconsider: spreads -> £40\nconstraints: Cost <= £50k -> board approval');
  assert.deepEqual([m.decision, m.unresolved, m.reconsider, m.constraints],
    ['Intraday reopt -> v2', 'Rollout A -> B', 'spreads -> £40', 'Cost <= £50k -> board approval']);
  assert.deepEqual(m.warnings, []);
  assert.equal(m.exhibits.length, 0);
  // The documented lane form still works when a real link follows.
  const lane = parse('Decision: Pilot model -> /fermi/#abc');
  assert.equal(lane.exhibits.length, 1);
  assert.equal(lane.decision, '');
});

test('C1: a bare arrow to non-link text is warned, quoting the text, not kept as an exhibit', () => {
  const m = parse('Rollout A -> B');
  assert.equal(m.exhibits.length, 0);
  assert.match(m.warnings[0], /^line 1: "->" needs a URL or site path after it .* "B"/);
});

test('C2: option and claim ids may start with a digit and use any case', () => {
  const m = parse('option 1: First\n  value: one\noption A: Second\n  value: two\nclaim Opt-2: Third\n  basis: model');
  assert.deepEqual(m.options.map(o => [o.id, o.value]), [['1', 'one'], ['A', 'two']]);
  assert.equal(m.claims[0].id, 'Opt-2');
  assert.deepEqual(m.warnings, []);
});

test('C2: an id with spaces is warned once, with a suggested id, and its fields are kept', () => {
  const m = parse('option big win: Ship it\n  value: lots\n  downside: cost');
  assert.equal(m.options[0].id, 'big-win');
  assert.equal(m.options[0].value, 'lots');
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /^line 1: option id "big win" is not a valid id: use one word of letters, digits, - or _\. Read as "big-win"; write "option big-win: …"/);
});

test('C2: prose that starts with the word review or option is not turned into a block', () => {
  const m = parse('Option B is clearly better: cheaper and faster');
  assert.equal(m.options.length, 0);
  assert.match(m.warnings[0], /not recognised/);
});

test('C3: enumerated values are case-insensitive; judgment is judgement', () => {
  const m = parse('claim a: A\n  basis: Observation\nclaim b: B\n  basis: JUDGMENT.\nclaim c: C\n  basis: Model\nstatus: DECIDED\nverdict: x\ndecision: y\nfont: DM Sans\ntheme: Dark');
  assert.deepEqual(m.claims.map(c => c.basis), ['observation', 'judgement', 'model']);
  assert.deepEqual([m.status, m.font, m.theme], ['decided', 'dm-sans', 'dark']);
  assert.deepEqual(m.warnings, []);
  const bad = parse('claim a: A\n  basis: gut feel');
  assert.match(bad.warnings[0], /^line 2: basis "gut feel" is not recognised\. Use observation, assumption, model or judgement/);
});

test('C4: keys match with spaces or hyphens and any case, everywhere', () => {
  const m = parse('Review by: end of March\nOWNER: Matt\nReview-By: 2026-11-13\nReviewBy: soon\nclaim a: A\n  Basis: model\n  Detail: d');
  assert.equal(m.reviewBy, 'soon');
  assert.equal(m.owner, 'Matt');
  assert.deepEqual([m.claims[0].basis, m.claims[0].detail], ['model', 'd']);
  assert.equal(m.reviews.length, 0, '"Review by:" is a setting, not a review called "by"');
  assert.deepEqual(m.warnings, []);
});

test('C4: a non-date value for a date field is kept as text; a near-miss date is warned', () => {
  assert.equal(parse('review-by: end of March').reviewBy, 'end of March');
  assert.equal(parse('date: last week').date, 'last week');
  assert.equal(parse('review r: x\n  date: next Tuesday').reviews[0].date, 'next Tuesday');
  const m = parse('review-by: 2026-02-30');
  assert.equal(m.reviewBy, '');
  assert.match(m.warnings[0], /^line 1: review-by "2026-02-30" is not a real calendar date/);
});

test('C5: an unknown block field names itself and lists the accepted ones', () => {
  const m = parse('option a: A\n  owner: Pat\n  value: v');
  assert.equal(m.options[0].value, 'v');
  assert.equal(m.warnings[0], 'line 2: unknown option field "owner:". Option fields are value, requires, downside and reconsider. Line ignored.');
});

test('C5: an indented line under a field continues it; a field-shaped line is a field', () => {
  const m = parse('option a: A\n  downside: helps calm days,\n    which is not where the money is\n  value: v\n\n    more value text');
  assert.equal(m.options[0].downside, 'helps calm days, which is not where the money is');
  assert.equal(m.options[0].value, 'v more value text');
  assert.deepEqual(m.warnings, []);
  assert.match(parse('option a: A\n  value: v\n    owner: 5').warnings[0], /unknown option field "owner:"/);
  assert.match(parse('option a: A\n  stray words').warnings[0], /^line 2: "stray words" is not a field of option "a"/);
  const cfg = parse('decision: Approve the pilot\n  within budget\nowner: M');
  assert.equal(cfg.decision, 'Approve the pilot within budget');
});

test('C5: editing a field replaces its continuation lines too', () => {
  const src = 'option a: A\n  downside: one\n    two\n  value: v';
  assert.equal(setBlockField(src, 'option', 'a', 'downside', 'new'), 'option a: A\n  downside: new\n  value: v');
  assert.equal(setBlockField(src, 'option', 'a', 'downside', ''), 'option a: A\n  value: v');
  assert.equal(setConfig('decision: one\n  two\nowner: M', 'decision', 'new'), 'decision: new\nowner: M');
  assert.equal(setConfig('Review by: x', 'review-by', 'y'), 'review-by: y');
  assert.match(appendBlock('option 1: x', 'option', {label: 'Y', id: 'option'}), /option option: Y/);
  assert.match(appendBlock('option 1: x', 'option', {label: 'Y', id: '1'}), /option 1-2: Y/);
});

test('C10: prose is one plain warning; a run of lines is one summary with the line range', () => {
  const one = parse('title: T\nTraders want it');
  assert.deepEqual(one.warnings, ['line 2: not recognised. Lines are a key and a value (question: …) or an option, claim or review block.']);
  const many = parse('title: T\nfirst\nsecond\nthird\nfourth\nquestion: q');
  assert.deepEqual(many.warnings, ['lines 2-5: not recognised. Lines are a key and a value (question: …) or an option, claim or review block.']);
  assert.equal(many.question, 'q');
  assert.equal(parse('a\nb').warnings.length, 2);
});

test('C10: a stray block field at the top level says where it belongs', () => {
  assert.match(parse('option a: A\nvalue: v').warnings[0], /^line 2: "value:" is a field, not a setting\. Indent it two spaces/);
});

test('the audit documents read as written', () => {
  const m = parse('title: Q2\nstatus: Decided\nquestion: Reopt or forecast?\ndecision: Intraday reopt -> v2\nverdict: reopt\n\noption 1: Reopt\n  value: 180k\n  cost: 3 engineers\noption 2: Forecast\n  value: 60k\n\nclaim traders: Traders want it\n  basis: Observation\n\nOwner: Matt\nReview by: end of March');
  assert.equal(m.status, 'decided');
  assert.equal(m.decision, 'Intraday reopt -> v2');
  assert.equal(m.options.length, 2);
  assert.equal(m.claims[0].basis, 'observation');
  assert.equal(m.reviewBy, 'end of March');
  assert.deepEqual(m.warnings, []);
  assert.equal(m.options[0].requires, '3 engineers');
});

test('C6: Markdown is a write-up for a reader outside the site', () => {
  const md = caseMarkdown(parse(['title: Paid tier', 'status: decided', 'question: Launch or learn?', 'verdict: Learn first.', 'decision: Approve the pilot', 'unresolved: Launch stays open', 'review-by: end of March', 'owner: Pat',
    'option pilot: Pilot', '  value: 16k', 'claim m: Margin', '  basis: model', '  detail: Includes cost.', '  url: /paths/#abc', 'claim e: External', '  basis: judgement', '  url: https://example.org/x'].join('\n')), {href: 'https://tools.matthewgarner.me/case/#z'});
  for(const want of ['# Paid tier', '**Status:** Decided', '**Verdict:** Learn first.', '**Question:** Launch or learn?', '## Decision and its scope', '## Alternatives', '**Basis, as the author classifies it:** model output', '## Still unresolved', '**Review by:** end of March', '(https://tools.matthewgarner.me/paths/#abc)', '(https://example.org/x)'])
    assert.ok(md.includes(want), want + '\n' + md);
  for(const never of ['reviewBy', 'basis: model', '(/paths/'])
    assert.ok(!md.includes(never), never);
  assert.ok(md.indexOf('Verdict') < md.indexOf('Question') && md.indexOf('Question') < md.indexOf('## Decision') && md.indexOf('## Still unresolved') < md.indexOf('Review by') && md.indexOf('Review by') < md.indexOf('## Links'));
});

const CASE_MESSY = `title: What do we build in Q2?
status: Decided
question: Intraday reopt or forecast v3?
decision: Intraday reopt -> v2
verdict: going with reopt, it pays back in <1 year

option 1: Intraday re-optimisation
  value: ~£180k/yr across 420MW fleet
  cost: 3 engineers x 10 weeks
  risk: trader trust in auto-rebids
option 2: Forecast v3
  value: 2-4% MAE improvement, maybe £60-90k/yr
  needs: 2 DS for 8 weeks
  downside: helps calm days more than spike days,
    which is where the money is

claim traders: Traders want it
  basis: Observation
  detail: 5 of 6 traders said in the retro they'd use it daily // Nov retro
claim backtest: Backtest says £180k
  basis: model
  url: see confluence page "Reopt backtest v2"

Owner: Matt
Review by: end of March
`;

test('C-R1: natural field names are read as the field they mean, with no warning', () => {
  const m = parse(['option a: A', '  Cost: 3 engineers', '  risk: trader trust', '  Benefits: 180k', '  Revisit if: spreads fall',
    'option b: B', '  needs: 2 DS', '  cons: slow', '  upside: 60k', '  reconsider if: never',
    'option c: C', '  depends on: data', '  Pros: cheap', '  dependencies: x', '  outcome: o', '  revisit: soon', '  downsides: d', '  effort: e'].join('\n'));
  assert.deepEqual(m.warnings, []);
  const [a, b, c] = m.options;
  assert.deepEqual([a.requires, a.downside, a.value, a.reconsider], ['3 engineers', 'trader trust', '180k', 'spreads fall']);
  assert.deepEqual([b.requires, b.downside, b.value, b.reconsider], ['2 DS', 'slow', '60k', 'never']);
  assert.deepEqual([c.requires, c.value, c.reconsider, c.downside], ['data; x; e', 'cheap; o', 'soon', 'd']);
});

test('C-R1: synonyms belong to options only; a claim keeps its own fields', () => {
  assert.match(parse('claim a: A\n  cost: 5').warnings[0], /unknown claim field "cost:"/);
  assert.match(parse('option a: A\n  owner: Pat').warnings[0], /unknown option field "owner:"/);
});

test('C-R1: two lines for one field are both kept, joined in source order', () => {
  const m = parse('option a: A\n  cost: 3 engineers x 10 weeks\n  needs: sign-off\n  requires: budget');
  assert.equal(m.options[0].requires, '3 engineers x 10 weeks; sign-off; budget');
  assert.deepEqual(m.warnings, []);
});

test('C-R1: editing writes back to the line the text came from; joined lines collapse onto the first', () => {
  const one = 'option a: A\n  Cost: 3 engineers\n  value: v';
  assert.equal(setBlockField(one, 'option', 'a', 'requires', '4 engineers'), 'option a: A\n  Cost: 4 engineers\n  value: v');
  assert.equal(setBlockField(one, 'option', 'a', 'requires', ''), 'option a: A\n  value: v');
  const two = 'option a: A\n  cost: one\n    more\n  value: v\n  needs: two';
  assert.equal(setBlockField(two, 'option', 'a', 'requires', 'one; two edited'), 'option a: A\n  cost: one; two edited\n  value: v');
});

test('C-R1: the audit messy case document gives exactly one warning, and the Markdown keeps the author\'s words', () => {
  const m = parse(CASE_MESSY);
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /^line 22: url "see confluence page/);
  const md = caseMarkdown(m);
  assert.match(md, /- \*\*What it requires:\*\* 3 engineers x 10 weeks/);
  assert.match(md, /- \*\*Main downside:\*\* trader trust in auto-rebids/);
});
