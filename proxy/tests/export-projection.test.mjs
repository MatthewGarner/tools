import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {fullHuntProjection} from '../export-projection.js';
import {INVITATION_HUNT, MONITOR_HUNT, TRADE_OFF_HUNT} from '../example.js';

const reasoned = INVITATION_HUNT.replace('basis: speculative-concern', 'basis: reasoned-mechanism');

test('X1: a hunt has one verdict, whatever is selected and whichever surface shows it', () => {
  for(const source of [INVITATION_HUNT, reasoned, MONITOR_HUNT, TRADE_OFF_HUNT]){
    const model = parse(source);
    const full = fullHuntProjection(model);
    for(const id of [null, ...model.failureTheories.map(theory => theory.id)])
      assert.deepEqual(project(model, id).verdict, full.verdict, `selection ${id} changes the verdict`);
  }
});

test('X1: bookkeeping is small print, never the headline', () => {
  const full = fullHuntProjection(parse(reasoned));
  assert.equal(full.failureTheories.length, 2);
  assert.equal(full.selectedTheoryId, null);
  assert.equal(full.selectedReceipt, null);
  assert.equal(full.status, 'ready');
  assert.equal(full.verdict.authoritative, true);
  assert.equal(full.verdict.line,
    'Do not optimise “Invitation rate” alone. Carry “Qualified group retention after seven days” and “Support requests per newly active group” as the paired measures.');
  assert.doesNotMatch(full.verdict.line, /fully stated|incomplete|scoped receipt/i);
  assert.equal(full.bookkeeping, '2 failure theories are fully stated; 0 are incomplete.');
  assert.equal(full.scopeNote, 'No receipt is selected in this full-hunt view.');
  assert.match(full.verdict.limit, /hypothesis. It does not prove a causal effect/i);
});

test('a speculative theory anywhere in the hunt keeps the whole verdict non-authoritative', () => {
  const full = fullHuntProjection(parse(INVITATION_HUNT));
  assert.equal(full.verdict.authoritative, false);
  assert.equal(full.verdict.line, 'Stress-test “support-load” before you make “Invitation rate” a target: it is a speculative concern.');
});

test('an incomplete theory names itself and what it lacks', () => {
  const full = fullHuntProjection(parse(`${INVITATION_HUNT}\n\nfailure-theory third:\n  mechanism: An incomplete concern`));
  assert.equal(full.failureTheories.length, 3);
  assert.equal(full.status, 'needs completion');
  assert.equal(full.verdict.authoritative, false);
  assert.equal(full.verdict.line, 'Complete the failure theories before you treat the review as a guardrail: “third” is missing harmed-outcome, guardrail, weaken-with and basis.');
  assert.equal(full.bookkeeping, '2 of 3 failure theories are fully stated; 1 is incomplete.');
});

test('a missing monitor pressure is the decisive global gate', () => {
  const full = fullHuntProjection(parse(MONITOR_HUNT.replace('optimisation-pressure: Quarterly activation target\n', '')));
  assert.equal(full.verdict.authoritative, false);
  assert.equal(full.verdict.line, 'Name the optimisation pressure this guardrail constrains.');
});

test('a ready monitor hunt reads in the monitor grammar with the author text quoted', () => {
  const full = fullHuntProjection(parse(MONITOR_HUNT));
  assert.equal(full.verdict.line, 'Monitor “Setup completion rate” against “Quarterly activation target”. Carry “Useful configurations still active after four weeks” as the paired measure.');
});

test('an undecided trade-off is preserved, not flattened', () => {
  const full = fullHuntProjection(parse(TRADE_OFF_HUNT));
  assert.equal(full.status, 'trade-off not decided');
  assert.equal(full.verdict.authoritative, false);
  assert.match(full.verdict.line, /The trade-off is not decided/);
  assert.match(full.verdict.line, /Add a decision-rule/);
});

test('X3: missing core fields are named in the syntax\'s own words', () => {
  const missing = source => fullHuntProjection(parse(source)).verdict.line;
  assert.equal(missing(MONITOR_HUNT.replace('action: Shorten guided setup and defer advanced choices\n', '')), 'Add the missing field before reviewing the proxy: action.');
  assert.equal(missing(MONITOR_HUNT.replace('  mechanism: A shorter setup gets teams to useful shared work sooner', '  mechanism:')),
    'Add the missing field before reviewing the proxy: intended-theory mechanism.');
  assert.equal(missing(MONITOR_HUNT.replace('outcome: New teams reach their first shared success\n', '').replace('proxy: Setup completion rate\n', '')),
    'Add the missing fields before reviewing the proxy: outcome and proxy.');
  assert.equal(missing(MONITOR_HUNT.replace('mode: monitor', 'mode: launch')), 'Add the missing field before reviewing the proxy: mode (optimise or monitor).');
  assert.doesNotMatch(missing(MONITOR_HUNT.replace('action: Shorten guided setup and defer advanced choices\n', '')), /target/i);
});

test('an author-stated annotation never changes the one verdict', () => {
  const plain = fullHuntProjection(parse(MONITOR_HUNT)), annotated = fullHuntProjection(parse(`${MONITOR_HUNT}\nverdict: Share this as a monitored trial.`));
  assert.deepEqual(annotated.authoredVerdict, {line: 'Share this as a monitored trial.', fig: ''});
  assert.deepEqual(annotated.verdict, plain.verdict);
});

test('X4: the causal limit is said once, with or without an applicable reported pattern', () => {
  for(const source of [INVITATION_HUNT, reasoned, MONITOR_HUNT]){
    const hunt = project(parse(source), 'low-intent');
    assert.equal((hunt.verdict.limit.match(/hypothesis/gi) || []).length, 1, hunt.verdict.limit);
  }
});

test('X4: author text is quoted into verdicts, never spliced into the grammar', () => {
  const hunt = project(parse(MONITOR_HUNT.replace('proxy: Setup completion rate', 'proxy: Day-ahead price forecast MAE')));
  assert.match(hunt.verdict.line, /^Monitor “Day-ahead price forecast MAE” against “Quarterly activation target”\./);
});
