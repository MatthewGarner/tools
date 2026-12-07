/* Fixed dates: [fixed: 2027-11-30]. Parse, warnings, and the verdict. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseFixedDate, roadmapVerdict} from '../parse.js';
import {resolveVerdict} from '../../assets/verdict-core.js';

const Q = body => 'horizons: quarterly from Q1 2027 x4\n' + body;
const TODAY = {today: '2027-01-10'};

test('parseFixedDate reads ISO, month-only and written dates, and refuses the impossible', () => {
  assert.deepEqual(parseFixedDate('2027-11-30'), {iso: '2027-11-30', precision: 'day', y: 2027, m: 11, d: 30, label: '30 Nov 2027'});
  assert.deepEqual(parseFixedDate('2027-11'), {iso: '2027-11', precision: 'month', y: 2027, m: 11, d: null, label: 'Nov 2027'});
  assert.equal(parseFixedDate('30 Nov 2027').iso, '2027-11-30');
  assert.equal(parseFixedDate('30 november 2027').iso, '2027-11-30');
  assert.equal(parseFixedDate('1st Mar 2028').iso, '2028-03-01');
  assert.equal(parseFixedDate('Nov 2027').iso, '2027-11');
  assert.equal(parseFixedDate(' 2027-11-30 ').label, '30 Nov 2027');
  for(const bad of ['', 'soon', '2027-02-30', '2027-13-01', '31 Apr 2027', '2027', '11/30/2027', 'Sept 31 2027', '2027-11-30T10:00'])
    assert.equal(parseFixedDate(bad), null, bad);
  assert.equal(parseFixedDate('2028-02-29').iso, '2028-02-29', 'a leap day');
  assert.equal(parseFixedDate('2027-02-29'), null);
});

test('an item carries its fixed date; an item without one carries null', () => {
  const m = parse(Q('Q1 2027\nCore: Export [fixed: 2027-03-31]\nOther'), TODAY);
  assert.deepEqual(m.items[0].fixed, {iso: '2027-03-31', precision: 'day', y: 2027, m: 3, d: 31, label: '31 Mar 2027'});
  assert.equal(m.items[1].fixed, null);
  assert.equal(m.items[0].title, 'Export');
  assert.deepEqual(m.warnings, []);
});

test('written forms and month-only dates read; the label is the plain form', () => {
  const m = parse(Q('Q1 2027\nA [fixed: 30 Jun 2027]\nB [fixed: Mar 2027]'), TODAY);
  assert.equal(m.items[0].fixed.iso, '2027-06-30');
  assert.equal(m.items[1].fixed.label, 'Mar 2027');
});

test('a second [fixed] on one item warns and is ignored', () => {
  const m = parse(Q('Q1 2027\nA [fixed: 2027-03-31] [fixed: 2027-06-30]'), TODAY);
  assert.equal(m.items[0].fixed.iso, '2027-03-31');
  assert.deepEqual(m.warnings, ['line 3: second [fixed: 2027-06-30] on this line is ignored. The tool uses the first one']);
});

test('an unreadable or impossible date warns and the tag is ignored', () => {
  for(const bad of ['soon', '2027-02-30', '']){
    const m = parse(Q('Q1 2027\nA [fixed: ' + bad + ']'), TODAY);
    assert.equal(m.items[0].fixed, null, bad);
    assert.equal(m.warnings.length, 1, bad);
  }
  assert.deepEqual(parse(Q('Q1 2027\nA [fixed: soon]'), TODAY).warnings,
    ['line 3: [fixed: soon] wants a date like 2027-11-30, 30 Nov 2027 or Nov 2027. The tool ignores it']);
  assert.deepEqual(parse(Q('Q1 2027\nA [fixed:]'), TODAY).warnings,
    ['line 3: [fixed:] wants a date like 2027-11-30, 30 Nov 2027 or Nov 2027. The tool ignores it']);
});

test('the near-miss [fixed 2027-11-30] (missing colon) warns', () => {
  const m = parse(Q('Q1 2027\nA [fixed 2027-03-31]'), TODAY);
  assert.equal(m.items[0].fixed, null);
  assert.deepEqual(m.warnings, ['line 3: [fixed 2027-03-31]. Write "[fixed: 2027-03-31]" instead. The tool ignores it']);
});

test('on a generated axis, an item whose last column ends after the fixed date misses it', () => {
  const m = parse(Q('Q1 2027\nA [fixed: 30 Jun 2027] x4\nQ2 2027\nB [fixed: 2027-06-30]'), TODAY);
  assert.deepEqual(m.warnings, ['line 3: "A" runs to Q4 2027 but is fixed for 30 Jun 2027']);
});

test('the same period as the date is fine; so is a date after the axis', () => {
  assert.deepEqual(parse(Q('Q4 2027\nA [fixed: 2027-11-30]\nB [fixed: 2030-01-01]'), TODAY).warnings, []);
  assert.deepEqual(parse(Q('Q2 2027\nA [fixed: 2027-04-01] x1'), TODAY).warnings, []);
});

test('a fixed date before the axis starts is missed by anything on it', () => {
  assert.deepEqual(parse(Q('Q1 2027\nA [fixed: 2026-12-15]'), {today: '2026-11-01'}).warnings,
    ['line 3: "A" runs to Q1 2027 but is fixed for 15 Dec 2026']);
});

test('a monthly axis compares by month', () => {
  const src = 'horizons: monthly from Jan 2027 x6\nJan 2027\nA [fixed: 2027-02-10] x3\nB [fixed: 2027-03-31] x3';
  assert.deepEqual(parse(src, TODAY).warnings, ['line 3: "A" runs to Mar 2027 but is fixed for 10 Feb 2027']);
});

test('named columns (Now / Next / Later) never compare', () => {
  assert.deepEqual(parse('NOW\nA [fixed: 2020-01-01] [done]\nNEXT\nB [fixed: 2027-03-31]', TODAY).warnings, []);
});

test('a done item never misses', () => {
  assert.deepEqual(parse(Q('Q1 2027\nA [done] [fixed: 2027-03-31] x4'), TODAY).warnings, []);
});

test('a date already past relative to date: warns on an item not done', () => {
  const m = parse('date: 2027-07-01\nNOW\nA [fixed: 2027-06-30]\nB [fixed: 2027-06-30] [done]\nC [fixed: 2027-07-01]\nD [fixed: Jun 2027]\nE [fixed: Jul 2027]');
  assert.deepEqual(m.warnings, [
    'line 3: "A" is fixed for 30 Jun 2027, which is already past (2027-07-01)',
    'line 6: "D" is fixed for Jun 2027, which is already past (2027-07-01)']);
});

test('with no readable date: the check runs against today', () => {
  const m = parse('date: soon\nNOW\nA [fixed: 2027-01-09]', {today: '2027-01-10'});
  assert.deepEqual(m.warnings, ['line 3: "A" is fixed for 9 Jan 2027, which is already past (2027-01-10)']);
  assert.deepEqual(parse('NOW\nA [fixed: 2027-01-10]', {today: '2027-01-10'}).warnings, []);
  const off = parse('date: off\nNOW\nA [fixed: 2027-01-09]', {today: '2027-01-10'});
  assert.equal(off.warnings.length, 1);
});

test('a fixed date sits with status, needs, span, note and link', () => {
  const m = parse(Q('Q1 2027\nCore: Sync\nQ2 2027\nCore: Export [at risk] [fixed: 2027-06-30] [needs: Sync] x2 -- reg -> https://example.com/x'), TODAY);
  const it = m.items[1];
  assert.equal(it.status, 'risk'); assert.equal(it.span, 2); assert.equal(it.note, 'reg'); assert.equal(it.url, 'https://example.com/x');
  assert.equal(it.fixed.iso, '2027-06-30'); assert.deepEqual(it.needs.map(n => n.title), ['Sync']);
  assert.deepEqual(m.warnings, ['line 5: "Export" runs to Q3 2027 but is fixed for 30 Jun 2027']);
});

/* ---------- verdict ---------- */

const v = text => roadmapVerdict(parse(text, TODAY));

test('verdict: planned past the fixed date', () => {
  const r = v(Q('Q1 2027\nData export for readers [fixed: 2027-06-30] x4'));
  assert.equal(r.line, 'Data export for readers is planned to finish after its fixed date, 30 Jun 2027.');
  assert.equal(r.fig, '30 Jun 2027');
});

test('verdict: the earliest missed date speaks', () => {
  const r = v(Q('Q1 2027\nLater one [fixed: 2027-09-30] x4\nEarly one [fixed: 2027-03-31] x4'));
  assert.match(r.line, /^Early one is planned to finish after its fixed date, 31 Mar 2027\.$/);
});

test('verdict: a fixed item waiting on something at risk or blocked says so', () => {
  const src = Q('Q1 2027\nSync engine rewrite [at risk]\nQ4 2027\nData export for readers [fixed: 2027-11-30] [needs: Sync engine rewrite]');
  assert.equal(v(src).line, 'Data export for readers is fixed for 30 Nov 2027 and waits on Sync engine rewrite, which is at risk.');
  assert.equal(v(src.replace('[at risk]', '[blocked]')).line, 'Data export for readers is fixed for 30 Nov 2027 and waits on Sync engine rewrite, which is blocked.');
});

test('verdict: the wait can be through a chain; the flagged link speaks', () => {
  const r = v(Q('Q1 2027\nSync [blocked]\nQ2 2027\nOffline [needs: Sync]\nQ4 2027\nExport [fixed: 2027-11-30] [needs: Offline]'));
  assert.equal(r.line, 'Export is fixed for 30 Nov 2027 and waits on Sync, which is blocked.');
});

test('verdict: planned past the date outranks the combined line, which outranks the plain dependency line', () => {
  const miss = Q('Q1 2027\nSync [at risk]\nQ2 2027\nExport [fixed: 2027-06-30] [needs: Sync] x3\nOther [needs: Sync]');
  assert.match(v(miss).line, /is planned to finish after its fixed date/);
  const combined = Q('Q1 2027\nSync [at risk]\nQ2 2027\nExport [fixed: 2027-06-30] [needs: Sync]\nOther [needs: Sync]\nThird [needs: Sync]');
  assert.match(v(combined).line, /^Export is fixed for 30 Jun 2027 and waits on Sync, which is at risk\.$/);
  const plain = Q('Q1 2027\nSync [at risk]\nQ2 2027\nOther [needs: Sync]\nThird [needs: Sync]');
  assert.equal(v(plain).line, '2 items wait on Sync, which is at risk.');
});

test('verdict: a fixed item that is done, or waits on nothing flagged, adds nothing', () => {
  const none = 'NOW\nSync [doing]\nExport [fixed: 2031-01-01] [needs: Sync]';
  assert.equal(v(none).line.includes('fixed'), false);
  const done = Q('Q1 2027\nSync [at risk]\nExport [done] [fixed: 2027-03-31] [needs: Sync] x4');
  assert.equal(v(done).line.includes('fixed'), false);
});

test('verdict: an authored verdict: still wins; a document with no fixed dates keeps its old verdict', () => {
  const m = parse(Q('verdict: Our line\nQ1 2027\nExport [fixed: 2027-06-30] x4'), TODAY);
  assert.equal(resolveVerdict(m.verdict, roadmapVerdict(m)).line, 'Our line');
  assert.equal(v('NOW\nA\nB\nNEXT\nC').line, '2 of 3 items sit in Now. The other items are shaped, not committed.');
});

test('the Lantern fixture: no warnings, and the combined verdict', () => {
  const src = `title: Lantern 2027 plan
headline: Sync engine gates half the year, and the data export is due 30 Nov
horizons: quarterly from Q1 2027 x4
Q1 2027
Core: Resume where you left off [in progress] -- top-requested fix
Growth: Referral flow [at risk] -- waiting on app-store review
Platform: Sync engine rewrite [at risk] x2 -- conflicts are the top support driver
Q2 2027
Platform: Offline downloads [needs: Sync engine rewrite]
Growth: Publisher licensing sign-off [blocked] -- legal review outstanding
Q3 2027
Core: Book clubs x2
Q4 2027
Growth: Publisher storefront [needs: Publisher licensing sign-off]
Platform: E-reader sync [needs: Sync engine rewrite]
Platform: Data export for readers [fixed: 2027-11-30] [needs: Sync engine rewrite] -- regulatory deadline`;
  const m = parse(src, TODAY);
  assert.deepEqual(m.warnings, []);
  assert.equal(roadmapVerdict(m).line, 'Data export for readers is fixed for 30 Nov 2027 and waits on Sync engine rewrite, which is at risk.');
  assert.equal(m.items.find(i => i.title === 'Sync engine rewrite').waiters.length, 3);
});
