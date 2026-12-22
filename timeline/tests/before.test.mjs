import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate, dayToISO} from '../parse.js';

const CHAIN = `today: 2027-02-01
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w]
App: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference]
App: Beta [after: QA] [takes: 2w] [before: Publisher conference by 2w]
Publisher conference 2027-07-10 [fixed]`;
const pct = (m, label) => m.items.find(i => i.label === label).deadline.p * 100;
/* Reference figures come from a separate simulation of the definitions (1.5M runs, Python): Sync engine is open, so its
   finish is drawn given it is after today, which rules out the 12% of its written range that lies before 1 February. */
const near = (a, b) => assert.ok(Math.abs(a - b) <= 0.7, a.toFixed(2) + ' vs ' + b);

test('reference figures: the chance each milestone finishes by its deadline', () => {
  const m = parse(CHAIN);
  assert.deepEqual(m.warnings, []);
  near(pct(m, 'Store review'), 85.2);
  near(pct(m, 'Beta'), 71.8);
  assert.equal(dayToISO(m.items.find(i => i.label === 'Beta').deadline.day), '2027-06-26');
});
test('reference figures: other references', () => {
  near(pct(parse(CHAIN.replace('[after: QA] [takes: 2w] [before: Publisher conference by 2w]', '[after: QA] [takes: 2w] [before: Publisher conference]')), 'Beta'), 83.5);
  near(pct(parse(CHAIN.replace('QA [after: Offline reading] [takes: 3w]', 'QA [after: Offline reading] [takes: 3w] [before: Publisher conference by 2w]')), 'QA'), 83.5);
  const cut = parse(CHAIN.replace('Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]', 'Engineering: Offline reading [after: Sync engine] [takes: 6w..8w] [before: Cut-off]') + '\nCut-off 2027-05-31 [fixed]');
  near(pct(cut, 'Offline reading'), 79.7);
});
test('case 2: placed backwards from the deadline', () => {
  const m = parse('today: 2027-02-01\nPress kit [takes: 2w..3w] [before: Publisher conference by 1w]\nPublisher conference 2027-07-10 [fixed]');
  assert.deepEqual(m.warnings, []);
  const it = m.items.find(i => i.label === 'Press kit');
  assert.equal(dayToISO(it.deadline.day), '2027-07-03');
  assert.equal(dayToISO(it.startBy.p90Day), '2027-06-12');
  assert.equal(dayToISO(it.startBy.p50Day), '2027-06-19');
  assert.equal(it.deadline.p, undefined);
});

const warnsOf = text => parse(text).warnings;
test('warnings: a target that is not fixed names the way out', () => {
  const w = warnsOf('today: 2027-02-01\nBeta 2027-05-01 .. 2027-06-01 [before: Launch]\nLaunch 2027-07-01 .. 2027-08-01');
  assert.deepEqual(w, ['line 2: [before:] checks against a fixed date. To say "Launch" comes after "Beta", write [after: Beta] on "Launch"']);
});
test('warnings: unknown, near-miss, several, itself, second, done, bad gap', () => {
  const base = 'today: 2027-02-01\nConference 2027-07-10 [fixed]\nConference two 2027-08-10 [fixed]\n';
  assert.match(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before: Confrence]')[0], /no milestone called "Confrence"\. Write "Conference" instead\. The tool ignores the deadline/);
  assert.match(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before: Conf]')[0], /"Conf" matches more than one milestone \(lines 2, 3\)/);
  assert.match(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before: Conference] [before: Conference two]')[0], /more than one \[before:\]/);
  assert.match(warnsOf(base + 'A 2027-05-01 [done] [before: Conference]')[0], /does not apply to a \[done\]/);
  assert.match(warnsOf(base + 'Conference three 2027-09-10 [fixed] [before: Conference]')[0], /does not apply to a \[fixed\]/);
  assert.equal(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before: Conference by soon2]')[0], 'line 4: "soon2" is not a duration. Write [before: Conference by 2w]');
  assert.equal(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before: Conference by 2w..3w]')[0], 'line 4: "2w..3w" is not a duration. Write [before: Conference by 2w]');
  assert.match(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before Conference]')[0], /needs a colon/);
  assert.match(warnsOf(base + 'A 2027-05-01 .. 2027-06-01 [before:]')[0], /names no milestone/);
});
test('a label that contains "by" is a label, not a gap', () => {
  const m = parse('today: 2027-02-01\nSign off by legal 2027-07-10 [fixed]\nA 2027-05-01 .. 2027-06-01 [before: Sign off by legal]');
  assert.deepEqual(m.warnings, []);
  assert.equal(m.items[1].deadline.day, m.items[0].p50);
});
test('a point milestone and a plain range both get a chance; decimals work', () => {
  const m = parse('today: 2027-02-01\nConf 2027-07-10 [fixed]\nA 2027-05-01 .. 2027-06-01 [before: Conf by 1.5w]');
  assert.equal(m.items[1].deadline.day, m.items[0].p50 - 11);
  assert.ok(m.items[1].deadline.p > 0.99);
});
test('case 2 never reaches a forecast, and a later [after:] on it is dropped', () => {
  const m = parse('today: 2027-02-01\nPress kit [takes: 2w..3w] [before: Conf]\nPrint [after: Press kit] [takes: 1w]\nConf 2027-07-10 [fixed]\nOps: X 2027-04-01 .. 2027-05-01');
  assert.ok(m.warnings.some(w => /"Print" comes after "Press kit", which has a start-by date but no forecast finish, so "Print" is left off the chart/.test(w)), m.warnings.join('|'));
  assert.ok(!m.items.some(i => i.label === 'Print'));
  const kit = m.items.find(i => i.label === 'Press kit');
  assert.ok(kit.startBy);
  assert.equal(kit.after.length, 0);
});
test('case 2 with a failed [before:] is the old "nothing to start from"', () => {
  const m = parse('today: 2027-02-01\nPress kit [takes: 2w] [before: Nowhere]');
  assert.ok(m.warnings.some(w => /cannot be placed because it has nothing to start from/.test(w)));
  assert.equal(m.items.length, 0);
});
test('[before:] with [started:] or [after:] is case 1', () => {
  const m = parse('today: 2027-02-01\nA [started: 2027-02-01] [takes: 4w..6w] [before: Conf]\nConf 2027-07-10 [fixed]');
  assert.ok(m.items[0].deadline.p > 0.99 && !m.items[0].startBy);
});

test('the direction of the warning follows the sentence: A before B means B comes after A', () => {
  const w = warnsOf('today: 2027-02-01\nA 2027-03-15 .. 2027-04-30 [before: B]\nB 2027-05-01 .. 2027-06-01');
  assert.deepEqual(w, ['line 2: [before:] checks against a fixed date. To say "B" comes after "A", write [after: A] on "B"']);
});
test('a gap that is not a duration is named, when the rest resolves to a milestone', () => {
  const w = warnsOf('today: 2027-02-01\nConf 2027-07-10 [fixed]\nE [takes: 2w] [before: Conf by soon]');
  assert.equal(w[0], 'line 3: "soon" is not a duration. Write [before: Conf by 2w]');
  assert.equal(w.length, 2);                                          // and the milestone is then "nothing to start from"
  assert.match(warnsOf('today: 2027-02-01\nConf 2027-07-10 [fixed]\nE 2027-03-01 .. 2027-04-01 [before: Nope by soon]')[0], /no milestone called "Nope by soon"/);
});
test('a deadline already in the past is a warning and has no chance', () => {
  const m = parse('today: 2027-02-01\nConf 2027-07-10 [fixed]\nH 2027-03-15 .. 2027-04-30 [before: Conf by 30w]\nK [takes: 2w] [before: Conf by 30w]');
  assert.deepEqual(m.warnings, ['line 3: the deadline for "H", 12 Dec 2026, is before today', 'line 4: the deadline for "K", 12 Dec 2026, is before today']);
  assert.equal(m.items.find(i => i.label === 'H').deadline.passed, true);
  assert.equal(m.items.find(i => i.label === 'K').deadline.passed, true);
  const ok = parse('today: 2027-02-01\nConf 2027-02-01 [fixed]\nH 2027-01-15 .. 2027-01-30 [before: Conf]');
  assert.equal(ok.items[1].deadline.passed, undefined, 'a deadline on today is not past');
});
test('warnings come out in line order, whichever phase found them', () => {
  const m = parse('today: 2027-02-01\nA 2027-03-01 .. 2027-04-01 [bogus]\nB [after: C] [takes: 1w]\nC [after: Nowhere] [takes: 1w]\nD 2027-03-01 .. 2027-03-02 [wat]\nE [takes: 2w]');
  const lines = m.warnings.map(w => +w.match(/^line (\d+)/)[1]);
  assert.deepEqual(lines, [...lines].sort((a, b) => a - b), m.warnings.join(' | '));
});
