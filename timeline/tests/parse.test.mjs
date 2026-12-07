import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate, fmtDay, dayToISO, isPointDate} from '../parse.js';

test('parseDate: ISO day, ISO month (→ its 15th), garbage', () => {
  assert.equal(dayToISO(parseDate('2026-08-03')), '2026-08-03');
  assert.equal(dayToISO(parseDate('2026-08')), '2026-08-15');
  assert.equal(parseDate('soon'), null);
  assert.equal(parseDate('2026-13-40'), null);
});

test('full line: lane, label, range, status, note', () => {
  const m = parse('title: T\nGrid: Energisation 2027-02-15 .. 2027-06-01 [risk] // DNO dependent');
  assert.equal(m.title, 'T');
  const it = m.items[0];
  assert.equal(it.lane, 'Grid');
  assert.equal(it.label, 'Energisation');
  assert.equal(dayToISO(it.p50), '2027-02-15');
  assert.equal(dayToISO(it.p90), '2027-06-01');
  assert.equal(it.status, 'risk');
  assert.equal(it.note, 'DNO dependent');
  assert.equal(it.srcLine, 1);
  assert.equal(m.warnings.length, 0);
});

test('laneless items land in the unnamed lane; lanes keep source order', () => {
  const m = parse('Kickoff 2026-08\nGrid: Offer 2026-09 .. 2026-11\nBuild: FID 2026-10 .. 2026-12\nGrid: Second 2027-01 .. 2027-03');
  assert.deepEqual(m.lanes, ['', 'Grid', 'Build']);
  assert.equal(m.items[0].lane, '');
});

test('single date: parses, flagged single, soft warning about false precision', () => {
  const m = parse('Vendor selection 2026-11');
  const it = m.items[0];
  assert.equal(it.single, true);
  assert.equal(it.p50, it.p90);
  assert.ok(m.warnings.some(w => /line 1/.test(w) && /range/i.test(w)));
});

test('done milestones expect a single date and never warn about it', () => {
  const m = parse('Build: FID 2026-09-30 [done]');
  assert.equal(m.items[0].status, 'done');
  assert.equal(m.warnings.length, 0);
  const m2 = parse('Build: FID 2026-09 .. 2026-11 [done]');
  assert.ok(m2.warnings.some(w => /done/.test(w) && /range/i.test(w)));
});

test('reversed range warns and swaps', () => {
  const m = parse('X 2026-11 .. 2026-08');
  assert.ok(m.items[0].p50 < m.items[0].p90);
  assert.ok(m.warnings.some(w => /swapped|reversed/i.test(w)));
});

test('unknown status warns softly and is dropped', () => {
  const m = parse('X 2026-08 .. 2026-09 [urgent]');
  assert.equal(m.items[0].status, null);
  assert.ok(m.warnings.some(w => /urgent/.test(w)));
});

test('no date at all: line warns and is skipped', () => {
  const m = parse('Grid: Something without a date');
  assert.equal(m.items.length, 0);
  assert.ok(m.warnings.some(w => /date/i.test(w)));
});

test('today: config parses; comments and blanks skip; unknown config warns', () => {
  const m = parse('today: 2026-07-06\n// a comment\n\nbogus: 3\nX 2026-08 .. 2026-09');
  assert.equal(dayToISO(m.today), '2026-07-06');
  assert.equal(m.items.length, 1);
  assert.ok(m.warnings.some(w => /bogus/.test(w)));
});

test('fmtDay renders compact UK-style dates', () => {
  assert.equal(fmtDay(parseDate('2026-08-15')), '15 Aug 2026');
  assert.equal(fmtDay(parseDate('2026-08-15'), {month: true}), 'Aug 2026');
});

test('a lane named after a config key still parses as a milestone', () => {
  const m = parse('Title: Big launch 2026-09-01 .. 2026-10-01');
  assert.equal(m.title, '');
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].lane, 'Title');
  assert.equal(m.items[0].label, 'Big launch');
  assert.equal(dayToISO(m.items[0].p50), '2026-09-01');
});

test('today: keeps its date even though the value looks like an item', () => {
  const m = parse('today: 2026-08-01\ntitle: Launch plan');
  assert.equal(dayToISO(m.today), '2026-08-01');
  assert.equal(m.title, 'Launch plan');
  assert.equal(m.items.length, 0);
});

test('[fixed]: a point date with no ±? nag and no warning', () => {
  const m = parse('Ofgem decision 2026-12-01 [fixed]');
  const it = m.items[0];
  assert.equal(it.status, 'fixed');
  assert.equal(it.single, true);
  assert.equal(it.p90, it.p50);
  assert.deepEqual(m.warnings, []);
});

test('[fixed] with a range warns and collapses to the earlier date', () => {
  const m = parse('Gate 2026-10-01 .. 2026-12-01 [fixed]');
  assert.equal(dayToISO(m.items[0].p50), '2026-10-01');
  assert.equal(m.items[0].p90, m.items[0].p50);
  assert.equal(m.items[0].single, true);
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /fixed date has no range, so the tool uses the earlier date/);
});

test('[fixed] with a REVERSED range keeps the earlier date (swap runs first)', () => {
  const m = parse('Gate 2026-12-01 .. 2026-10-01 [fixed]');
  assert.equal(dayToISO(m.items[0].p50), '2026-10-01');
  assert.equal(m.warnings.length, 2);            // reversed + collapsed
});

test('a bare single date still warns, and names [fixed] as the escape hatch', () => {
  const m = parse('Vendor selection 2026-11');
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /A single date shows no uncertainty/);
  assert.match(m.warnings[0], /\[fixed\]/);
});

test('isPointDate: done and fixed are legitimate points, bare singles are not', () => {
  const m = parse('A 2026-08-01 [done]\nB 2026-09-01 [fixed]\nC 2026-10-01\nD 2026-11 .. 2026-12');
  assert.deepEqual(m.items.map(isPointDate), [true, true, false, false]);
});

/* ---------- `verdict:` (2026-07-31) ----------
   The parser's whole job is to hand the RAW value on: what "off" means, and the
   difference between an absent key and a cleared one, lives once in
   assets/verdict.js (resolveVerdict) so seven parsers cannot drift on it. */
test('verdict: is stored raw, and an absent key stays null', () => {
  assert.equal(parse(`Beta cut 2026-09 .. 2026-10`).verdict, null);
  assert.equal(parse(`verdict: We ship in March
Beta cut 2026-09 .. 2026-10`).verdict, 'We ship in March');
});

test('verdict: off is stored verbatim — suppression is the resolver\'s call, not the parser\'s', () => {
  assert.equal(parse(`verdict: off
Beta cut 2026-09 .. 2026-10`).verdict, 'off');
  assert.equal(parse(`verdict: OFF
Beta cut 2026-09 .. 2026-10`).verdict, 'OFF');
});

test('verdict: an emptied value is NOT the same as an absent key', () => {
  assert.equal(parse(`verdict:
Beta cut 2026-09 .. 2026-10`).verdict, '');
});

test('verdict: a line merely STARTING with off is authored text, not suppression', () => {
  assert.equal(parse(`verdict: Off the back of Q3 we hold the date
Beta cut 2026-09 .. 2026-10`).verdict,
    'Off the back of Q3 we hold the date');
});

/* The DATE_RE guard rescues a LANE that happens to share a config key's name, by
   re-reading the line as a milestone. `verdict:` is exempt from it, exactly as
   `today:` already is, because neither can be a lane and both take values that
   legitimately contain dates. The trade is explicit: a lane literally named
   "Verdict" is now unavailable, as one named "Today" already was. */
test('verdict: a date in the authored text does NOT turn the line into a phantom milestone', () => {
  const m = parse('verdict: We ship by 2027-03\nApp: Energisation 2027-02 .. 2027-06');
  assert.equal(m.verdict, 'We ship by 2027-03');
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].lane, 'App');
});

test('verdict: the exemption costs a lane named "Verdict" — the same trade today: makes', () => {
  assert.equal(parse('Verdict: Energisation 2027-02 .. 2027-06').items.length, 0);
  // a lane sharing a NON-exempt key's name still works, which is what the guard is for
  assert.equal(parse('Title: Energisation 2027-02 .. 2027-06').items.length, 1);
});

test('a milestone written twice in one lane warns on the second line, and both are kept', () => {
  const m = parse('Build: Beta 2026-05-01 .. 2026-06-01\nbuild:  beta 2026-05-01 .. 2026-06-01\nLaunch: Beta 2026-05-01 .. 2026-06-01', {today: parseDate('2026-01-01')});
  assert.equal(m.items.length, 3);
  assert.deepEqual(m.warnings, ['line 2: duplicate milestone "beta" in lane "Build". Already on line 1; both are drawn and counted. Rename one, so a [after:] can name it.']);
});
