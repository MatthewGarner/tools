import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate, dayToISO} from '../parse.js';
import {parseTakes} from '../derive.js';
import {takesText} from '../duration.js';

const iso = it => [dayToISO(it.p50), dayToISO(it.p90)];
const near = (day, isoDate, tol = 1) => assert.ok(Math.abs(day - parseDate(isoDate)) <= tol, dayToISO(day) + ' vs ' + isoDate);
const by = (m, label) => m.items.find(i => i.label === label);

const WORKED = `title: Offline launch
today: 2027-02-01
Product: Spec signed off 2027-01-20 [done]
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w]
App: Store review [after: QA] [takes: 1w..3w] // took three weeks last time
Publisher conference 2027-07-10 [fixed] [lead: 2w]`;

test('parseTakes: units, shared unit, single value, spelled out, reversed, refusals', () => {
  const core = r => ({ok: r.ok, p50: r.p50, p90: r.p90, single: r.single, swapped: r.swapped});
  assert.deepEqual(core(parseTakes('6w..8w')), {ok: true, p50: 42, p90: 56, single: false, swapped: false});
  assert.deepEqual(core(parseTakes('6..8w')), {ok: true, p50: 42, p90: 56, single: false, swapped: false});
  assert.deepEqual(core(parseTakes('3 weeks')), {ok: true, p50: 21, p90: 21, single: true, swapped: false});
  assert.deepEqual(core(parseTakes('10 days .. 3 weeks')), {ok: true, p50: 10, p90: 21, single: false, swapped: false});
  assert.equal(parseTakes('8w..6w').swapped, true);
  assert.equal(parseTakes('8w..6w').p50, 42);
  assert.equal(parseTakes('0w').reason, 'zero');
  assert.equal(parseTakes('-2w').reason, 'zero');
  assert.equal(parseTakes('600w').reason, 'long');
  assert.equal(parseTakes('soon').reason, 'unreadable');
  assert.equal(parseTakes('6..8').reason, 'unreadable');
});

test('a duration prints the way it was written, decimals included', () => {
  const t = s => takesText(parseTakes(s));
  assert.equal(t('1.5w'), '1.5 weeks');
  assert.equal(t('6w..8w'), '6 to 8 weeks');
  assert.equal(t('1w..3w'), '1 to 3 weeks');
  assert.equal(t('1 week'), '1 week');
  assert.equal(t('10d..3w'), '10 days to 3 weeks');
  assert.equal(t('10d'), '10 days');
  assert.equal(t('1.5w..2.5w'), '1.5 to 2.5 weeks');
  assert.equal(t('8w..6w'), '6 to 8 weeks');
});

test('the worked example parses clean and matches the pinned reference', () => {
  const m = parse(WORKED);
  assert.deepEqual(m.warnings, []);
  const off = by(m, 'Offline reading'), qa = by(m, 'QA'), store = by(m, 'Store review');
  assert.equal(off.derived, true);
  near(off.p50, '2027-05-03'); near(off.p90, '2027-06-17');
  near(qa.p50, '2027-05-24'); near(qa.p90, '2027-07-08');
  near(store.p50, '2027-06-03'); near(store.p90, '2027-07-20');
  // the naive sum of late cases is 25 Jun and 16 Jul: the tool must not give it
  assert.ok(off.p90 < parseDate('2027-06-25') - 5);
  assert.ok(qa.p90 < parseDate('2027-07-16') - 5);
});

test('a point start plus a ranged duration is exact to the day', () => {
  const m = parse('today: 2027-01-01\nPred 2027-03-01 [done]\nNext [after: Pred] [takes: 4w..9w]');
  assert.deepEqual(m.warnings, []);
  assert.deepEqual(iso(by(m, 'Next')), [dayToISO(parseDate('2027-03-01') + 28), dayToISO(parseDate('2027-03-01') + 63)]);
  const s = parse('today: 2027-01-01\nWork [started: 2027-02-01] [takes: 4w..9w]');
  assert.deepEqual(iso(by(s, 'Work')), ['2027-03-01', '2027-04-05']);
});

test('a ranged predecessor plus a point duration shifts both ends exactly', () => {
  const m = parse('today: 2027-01-01\nPred 2027-04-01 .. 2027-05-20\nNext [after: Pred] [takes: 3w]');
  const p = by(m, 'Pred'), n = by(m, 'Next');
  assert.equal(n.p50, p.p50 + 21);
  assert.equal(n.p90, p.p90 + 21);
  assert.equal(n.single, false);
});

test('a point predecessor plus a point duration is a point, and says so', () => {
  const m = parse('today: 2027-01-01\nPred 2027-03-01 [done]\nNext [after: Pred] [takes: 3w]');
  const n = by(m, 'Next');
  assert.equal(n.p50, n.p90);
  assert.equal(n.single, true);
  assert.ok(m.warnings.some(w => /line 3/.test(w) && /no range/.test(w) && /\[takes: 3w\.\.4w\]/.test(w)), m.warnings.join('\n'));
});

test('work that has not started cannot start before today', () => {
  const m = parse('today: 2027-06-01\nPred 2027-03-01 [done]\nNext [after: Pred] [takes: 2w..4w]');
  const n = by(m, 'Next');
  assert.equal(n.p50, parseDate('2027-06-01') + 14);
  assert.equal(n.p90, parseDate('2027-06-01') + 28);
  assert.equal(n.startP50, parseDate('2027-06-01'));
});

test('[started:] overrides predecessors', () => {
  const m = parse('today: 2027-01-01\nPred 2027-09-01 .. 2027-12-01\nNext [after: Pred] [started: 2027-02-01] [takes: 2w..4w]');
  const n = by(m, 'Next');
  assert.deepEqual(iso(n), ['2027-02-15', '2027-03-01']);
  assert.equal(n.startExpected, false);
});

test('two independent predecessors finish later in the middle than either alone', () => {
  const base = 'today: 2027-01-01\nA 2027-04-01 .. 2027-05-01\nB 2027-04-01 .. 2027-05-01\n';
  const both = by(parse(base + 'N [after: A] [after: B] [takes: 2w]'), 'N');
  const one = by(parse(base + 'N [after: A] [takes: 2w]'), 'N');
  assert.ok(both.p50 > one.p50, both.p50 + ' vs ' + one.p50);
  assert.equal(both.after.length, 2);
});

test('an implied ancestor is left out of the maximum', () => {
  const doc = 'today: 2027-01-01\nA 2027-04-01 .. 2027-05-01\nB [after: A] [takes: 2w]\n';
  const viaChain = by(parse(doc + 'N [after: A] [after: B] [takes: 2w]'), 'N');
  const direct = by(parse(doc + 'N [after: B] [takes: 2w]'), 'N');
  assert.equal(viaChain.p50, direct.p50);
  assert.equal(viaChain.p90, direct.p90);
});

test('after resolution: case, unique prefix, did-you-mean, several, itself', () => {
  const m = parse('today: 2027-01-01\nEng: Sync engine 2027-03-01 .. 2027-04-01\nOther: Sync engine v2 2027-03-01 .. 2027-04-01\nQA [after: sync ENGINE] [takes: 2w]\nWait [after: Syn] [takes: 2w]\nTypo [after: Sync engne] [takes: 2w]\nFar [after: Sink egine] [takes: 2w]\nNowhere [after: Quux] [takes: 2w]\nLoop [after: Loop] [takes: 2w]');
  assert.equal(by(m, 'QA').after[0].label, 'Sync engine');
  assert.ok(m.warnings.some(w => /line 5/.test(w) && /more than one/.test(w) && /Syn/.test(w)), m.warnings.join('\n'));
  assert.ok(m.warnings.some(w => /line 6/.test(w) && /Write "Sync engine" instead/.test(w)), m.warnings.join('\n'));
  assert.ok(m.warnings.some(w => /line 7/.test(w) && /Sink egine/.test(w) && !/instead/.test(w)));   // too far to guess
  const u = parse('today: 2027-01-01\nSync engine 2027-03-01 .. 2027-04-01\nQA [after: Sync] [takes: 2w]');   // a unique prefix
  assert.equal(u.items[1].after[0].label, 'Sync engine');
  assert.ok(m.warnings.some(w => /line 8/.test(w) && /Quux/.test(w) && !/instead/.test(w)));
  assert.ok(m.warnings.some(w => /line 9/.test(w) && /itself/.test(w)));
});

test('a dated milestone keeps its dates; the link is checked', () => {
  const m = parse('today: 2027-01-01\nOffline 2027-06-01 .. 2027-07-01\nQA 2027-05-10 .. 2027-06-10 [after: Offline]');
  const qa = by(m, 'QA');
  assert.equal(qa.derived, undefined);
  assert.deepEqual(iso(qa), ['2027-05-10', '2027-06-10']);
  assert.equal(qa.after.length, 1);
  assert.ok(m.warnings.some(w => /line 3/.test(w) && /"QA" is forecast for 10 May 2027, before "Offline" \(1 Jun 2027\), which it comes after/.test(w)), m.warnings.join('\n'));
  const ok = parse('today: 2027-01-01\nOffline 2027-06-01 .. 2027-07-01\nQA 2027-06-10 .. 2027-07-10 [after: Offline]');
  assert.deepEqual(ok.warnings, []);
});

test('a link may name a [done] or [fixed] milestone', () => {
  const m = parse('today: 2027-01-01\nSigned 2027-01-20 [done]\nGate 2027-03-01 [fixed]\nA [after: Signed] [takes: 2w..4w]\nB [after: Gate] [takes: 2w..4w]');
  assert.deepEqual(m.warnings, []);
  assert.equal(by(m, 'B').p50, parseDate('2027-03-01') + 14);
});

test('combinations each give one clear line-numbered warning', () => {
  const w = text => parse('today: 2027-01-01\nBase 2027-02-01 .. 2027-03-01\n' + text).warnings.filter(x => /^line 3/.test(x));
  let r = w('Lone [takes: 3w]');
  assert.equal(r.length, 1); assert.match(r[0], /Lone/); assert.match(r[0], /\[after:/); assert.match(r[0], /\[started:/);
  r = w('Lone [after: Base]');
  assert.equal(r.length, 1); assert.match(r[0], /\[takes:/);
  r = w('Both 2027-05-01 .. 2027-06-01 [takes: 3w]');
  assert.equal(r.length, 1); assert.match(r[0], /used as written/);
  r = w('Gone 2027-05-01 [done] [takes: 3w]');
  assert.equal(r.length, 1); assert.match(r[0], /\[done\]/);
  r = w('Gate 2027-05-01 [fixed] [takes: 3w]');
  assert.equal(r.length, 1); assert.match(r[0], /\[fixed\]/);
  assert.equal(w('X [after: Base] [takes: 0w]').length, 1);
  assert.equal(w('X [after: Base] [takes: 600w]').length, 1);
  assert.match(w('X [after: Base] [takes: 600w]')[0], /ten years/);
  assert.match(w('X [after: Base] [takes: 8w..6w]')[0], /swapped so/);
  assert.match(w('X [after Base] [takes: 3w]')[0], /write "\[after: Base\]" instead/);
  assert.match(w('X [after: Base] [takes 3w]')[0], /write "\[takes: 3w\]" instead/);
  assert.equal(w('X [after: Base] [takes: 3w] [takes: 4w]').length, 1);
});

test('the ordinary no-date warning still fires; the unknown-tag text lists the new tags', () => {
  const m = parse('Just words here\nX 2027-01 .. 2027-02 [wat]');
  assert.ok(m.warnings.some(w => /line 1: no date on this line/.test(w)));
  assert.ok(m.warnings.some(w => /after: Label/.test(w) && /takes: 6w\.\.8w/.test(w)));
});

test('a cycle of links is dropped, named, and an unplaceable milestone is left off', () => {
  const m = parse('today: 2027-01-01\nA [after: B] [takes: 2w]\nB [after: A] [takes: 2w]\nC [after: B] [takes: 2w]\nD 2027-05-01 .. 2027-06-01 [after: E]\nE 2027-04-01 .. 2027-05-01 [after: D]');
  assert.ok(m.warnings.some(w => /loop/.test(w) && /"A"/.test(w) && /"B"/.test(w)), m.warnings.join('\n'));
  assert.ok(m.warnings.some(w => /loop/.test(w) && /"D"/.test(w) && /"E"/.test(w)));
  assert.equal(by(m, 'A'), undefined);
  assert.equal(by(m, 'B'), undefined);
  assert.equal(by(m, 'C'), undefined);                      // after one that could not be placed
  assert.ok(m.warnings.some(w => /line 4/.test(w) && /"C"/.test(w) && /"B"/.test(w) && /could not be placed/.test(w)), m.warnings.join('\n'));
  assert.deepEqual(by(m, 'D').after || [], []);                 // dated items keep their dates, the links go
  assert.equal(by(m, 'D').p50, parseDate('2027-05-01'));
});

test('a loop is one warning: it names its members, says which cannot be placed and what to do', () => {
  const m = parse('today: 2027-01-01\nA [after: B] [takes: 2w]\nB [after: A] [takes: 2w]\nD 2027-05-01 .. 2027-06-01 [after: E]\nE 2027-04-01 .. 2027-05-01 [after: D]');
  assert.equal(m.warnings.length, 2, m.warnings.join('\n'));
  assert.match(m.warnings[0], /^line 2: these milestones come after each other in a loop: "A", "B"\. Those links are ignored, so neither can be placed\. Remove one of the links to break the loop$/);
  assert.match(m.warnings[1], /in a loop: "D", "E"\. Those links are ignored$/);          // dated ones keep their dates
  const three = parse('today: 2027-01-01\nA [after: C] [takes: 2w]\nB [after: A] [takes: 2w]\nC [after: B] [takes: 2w]');
  assert.equal(three.warnings.length, 1, three.warnings.join('\n'));
  assert.match(three.warnings[0], /so none of them can be placed/);
  const one = parse('today: 2027-01-01\nA [after: B] [takes: 2w..3w] [started: 2026-12-21]\nB [after: A] [takes: 2w..3w]');
  assert.equal(one.warnings.length, 1, one.warnings.join('\n'));
  assert.match(one.warnings[0], /Those links are ignored, so "B" cannot be placed\. Remove one of the links to break the loop$/);
  assert.ok(by(one, 'A'));                                    // it has an actual start, so it needs no link
});

test('a document with no links or durations is untouched', () => {
  const m = parse('today: 2027-01-01\nA 2027-04-01 .. 2027-05-01\nB 2027-06-01 [fixed]');
  assert.equal(m.items.every(i => !i.derived && !(i.after && i.after.length)), true);
});

import {inspectorHTML, derivedMechanism} from '../inspector.js';
const text = html => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('inspector receipt: starts after, takes, the dates, then the mechanism, in that order', () => {
  const m = parse(WORKED);
  const t = text(inspectorHTML(by(m, 'Offline reading'), m.today));
  const order = ['Starts after', 'Sync engine', 'Takes', '6 to 8 weeks', 'P50 finish', '3 May 2027', 'P90 finish', '17 Jun 2027', 'Adding the two late cases gives 25 Jun 2027', 'the 90% date is 17 Jun 2027', 'Sync engine is still open, so its dates up to today are ruled out. That puts its middle finish at 21 Mar 2027, not 15 Mar 2027.'];
  let at = -1;
  for(const part of order){ const i = t.indexOf(part, at + 1); assert.ok(i > at, part + ' in ' + t); at = i; }
  assert.match(t, /Then\|QA/);
  assert.match(t, /The middle date is 1 day later than adding the middles/);
});

test('inspector receipt: an actual start reads Started, and a dated milestone lists what it comes after', () => {
  const m = parse('today: 2027-02-10\nPred 2027-04-01 .. 2027-05-01\nWork [started: 2027-02-01] [takes: 4w..9w]\nLater 2027-06-01 .. 2027-07-01 [after: Pred]');
  const t = text(inspectorHTML(by(m, 'Work'), m.today));
  assert.match(t, /Started\|1 Feb 2027/);
  assert.doesNotMatch(t, /Starts after/);
  assert.match(text(inspectorHTML(by(m, 'Later'), m.today)), /Comes after\|Pred/);
  assert.match(text(inspectorHTML(by(m, 'Pred'), m.today)), /Then\|Later/);
});

test('the mechanism sentences are left out when several predecessors make them untrue', () => {
  const m = parse('today: 2027-01-01\nA 2027-03-01 .. 2027-05-01\nB 2027-03-01 .. 2027-05-01\nN [after: A] [after: B] [takes: 4w..9w]');
  assert.deepEqual(derivedMechanism(by(m, 'N')), []);
  assert.equal(derivedMechanism(by(parse(WORKED), 'Store review')).length, 2);
});

test('new warnings and receipts use no dashes as punctuation', () => {
  const docs = ['Lone [takes: 3w]', 'Lone [after: Base]', 'Gone 2027-05-01 [done] [takes: 3w]', 'Both 2027-05-01 .. 2027-06-01 [takes: 3w]',
    'X [after: Base] [takes: 0w]', 'X [after: Base] [takes: 600w]', 'X [after: Base] [takes: soon]', 'X [after: Base] [takes: 8w..6w]',
    'X [after Base] [takes: 3w]', 'X [after: Base] [takes 3w]', 'X [after: Nowhere] [takes: 3w]', 'X [after: X] [takes: 3w]', 'X [after: ] [takes: 3w]',
    'A [after: B] [takes: 2w]\nB [after: A] [takes: 2w]\nC [after: B] [takes: 2w]', 'Y 2027-01-01 .. 2027-01-10 [after: Base]', 'Z [after: Done1] [takes: 3w]'];
  for(const d of docs){
    const m = parse('today: 2027-01-01\nBase 2027-02-01 .. 2027-03-01\nDone1 2027-01-05 [done]\n' + d);
    assert.ok(m.warnings.length > 0, d);
    for(const w of m.warnings) assert.doesNotMatch(w.replace(/^line \d+: /, ''), /[—–]/, w);
  }
});
