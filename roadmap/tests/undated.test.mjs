/* A generated time axis followed by undated columns: `horizons: quarterly from Q1 2027 x4, Later`. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, genHorizons, roadmapVerdict} from '../parse.js';
import {roadmapToMarkdown} from '../markdown.js';
import {markdownToRoadmapDsl} from '../import.js';

const TODAY = {today: '2027-01-10'};
const Q = (tail, body = '') => 'horizons: quarterly from Q1 2027 x4' + tail + '\n' + body;

test('trailing names after a generated axis are undated columns; the axis stays a time axis', () => {
  for(const tail of [', Later', ' then Later', ' + Later', ' , Later', ',Later']){
    const m = parse(Q(tail), TODAY);
    assert.deepEqual(m.horizons, ['Q1 2027', 'Q2 2027', 'Q3 2027', 'Q4 2027', 'Later'], tail);
    assert.equal(m.timeAxis, true, tail);
    assert.equal(m.datedCount, 4, tail);
    assert.deepEqual(m.warnings, [], tail);
  }
  const monthly = parse('horizons: monthly from Aug 2026 x6, Later', TODAY);
  assert.equal(monthly.horizons.length, 7); assert.equal(monthly.datedCount, 6);
  const two = parse(Q(', Later, Not planned'), TODAY);
  assert.deepEqual(two.horizons.slice(4), ['Later', 'Not planned']); assert.equal(two.datedCount, 4);
  assert.equal(parse(Q(''), TODAY).datedCount, 4);
  assert.equal(parse('NOW\nA').datedCount, 3, 'a named axis is all "dated" columns: nothing is undated');
  assert.deepEqual(genHorizons('quarterly from Q1 2027 x2, Later'), ['Q1 2027', 'Q2 2027', 'Later']);
});

test('a third name, a period of the same cadence and a duplicate each warn and are dropped', () => {
  const three = parse(Q(', Later, Someday, Never'), TODAY);
  assert.deepEqual(three.horizons.slice(4), ['Later', 'Someday']);
  assert.match(three.warnings[0], /^line 1: horizons: at most 2 undated columns.*The tool drops "Never"/);
  const period = parse(Q(', Q2 2028'), TODAY);
  assert.equal(period.horizons.length, 4);
  assert.match(period.warnings[0], /"Q2 2028" is a period of the generated axis/);
  const dup = parse(Q(', Later, later'), TODAY);
  assert.equal(dup.horizons.length, 5);
  assert.match(dup.warnings[0], /"later" is named twice/);
  assert.match(parse('horizons: monthly from Aug 2026 x3, Dec 2026', TODAY).warnings[0], /"Dec 2026" is a period/);
  assert.equal(parse(Q(', Q1 2027'), TODAY).horizons.length, 4, 'a name already on the axis is a period too');
});

test('a span clips at the last dated column and never enters an undated one', () => {
  const m = parse(Q(', Later', 'Q3 2027\nCore: Rewrite x5\nLater\nCore: Someday x2\nCore: Tail x1'), TODAY);
  const [a, b] = m.items;
  assert.equal(a.span, 2);
  assert.equal(a.declaredSpan, 5);
  assert.equal(a.spanEnd, 'Q3 2028', 'the continuation counts on from the last dated column, not from Later');
  assert.equal(b.span, 1);
  assert.equal(b.declaredSpan, 1);
  assert.equal(b.title, 'Someday');
  assert.equal(m.warnings.length, 2);
  assert.match(m.warnings[0], /line 5: .*Later.*no dates.*x2 is ignored/);
  assert.match(m.warnings[1], /line 6:/);
});

test('a fixed date: an item in an undated column is late when the dated columns reach its date, quiet beyond', () => {
  const body = 'Later\nCore: Publisher data export [fixed: 2027-11-30]\nCore: Far away [fixed: 2030-01-31]';
  const m = parse(Q(', Later', body), TODAY);
  assert.equal(m.warnings.length, 1);
  assert.equal(m.warnings[0], 'line 3: "Publisher data export" is in Later but is fixed for 30 Nov 2027');
  assert.deepEqual(roadmapVerdict(m), {fig: '30 Nov 2027', line: 'Publisher data export is planned to finish after its fixed date, 30 Nov 2027.'});
  const beyond = parse(Q(', Later', 'Later\nCore: Far away [fixed: 2030-01-31]'), TODAY);
  assert.deepEqual(beyond.warnings, []);
  assert.notEqual(roadmapVerdict(beyond)?.fig, '31 Jan 2030');
  const done = parse(Q(', Later', 'Later\nCore: Export [done] [fixed: 2027-11-30]'), TODAY);
  assert.deepEqual(done.warnings, []);
});

test('dated items still check against the dated columns only', () => {
  const m = parse(Q(', Later', 'Q4 2027\nCore: Export x3 [fixed: 2027-11-30]'), TODAY);
  assert.match(m.warnings[0], /runs to Q2 2028 but is fixed for 30 Nov 2027/);
  const ok = parse(Q(', Later', 'Q4 2027\nCore: Export [fixed: 2027-11-30]'), TODAY);
  assert.deepEqual(ok.warnings, []);
});

test('column-order rules apply unchanged: needing something in a later column warns', () => {
  const m = parse(Q(', Later', 'Q4 2027\nCore: Dated [needs: Undated]\nLater\nCore: Undated'), TODAY);
  assert.match(m.warnings[0], /"Dated" is in Q4 2027 but needs "Undated", which is in Later/);
});

test('Markdown writes the axis back with its undated columns', () => {
  const a = parse(Q(', Later, Not planned', 'Q1 2027\nCore: A x2\nLater\nCore: B'), TODAY);
  const md = roadmapToMarkdown(a, {href: ''});
  assert.match(md, /`horizons: quarterly from Q1 2027 x4, Later, Not planned`/);
  const b = parse(markdownToRoadmapDsl(md), TODAY);
  assert.deepEqual(b.horizons, a.horizons); assert.equal(b.datedCount, 4); assert.equal(b.items[0].declaredSpan, 2);
});

/* ---------- import ---------- */
import {importRoadmap} from '../import.js';
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');

test('import: quarters plus an undated word become a generated axis with that column after it', () => {
  for(const word of ['Later', 'Backlog', 'Someday', 'TBD', 'Unscheduled']){
    const r = importRoadmap(table(['Summary', 'Fix Version', 'Deadline'], [['Sync', 'Q1 2027', ''], ['Export', word, '15 Jun 2027'], ['Offline', 'Q2 2027', '']]));
    const m = parse(r.dsl, TODAY);
    assert.match(r.dsl, new RegExp('horizons: quarterly from Q1 2027 x2, ' + word), word);
    assert.equal(m.timeAxis, true, word); assert.equal(m.datedCount, 2, word);
    assert.deepEqual(m.warnings.length, 1, word + ' ' + r.dsl);
    assert.match(m.warnings[0], /is in .* but is fixed for 15 Jun 2027/, word);
  }
});

test('import: a blank period beside quarters lands in Unscheduled on the axis; months work too; three undated words fall back', () => {
  const blank = importRoadmap(table(['Summary', 'Fix Version'], [['Sync', 'Q1 2027'], ['Offline', 'Q2 2027'], ['Idea', '']]));
  assert.match(blank.dsl, /horizons: quarterly from Q1 2027 x2, Unscheduled/);
  const months = importRoadmap(table(['Summary', 'Fix Version'], [['Sync', 'Aug 2026'], ['Offline', 'Oct 2026'], ['Idea', 'Later']]));
  assert.match(months.dsl, /horizons: monthly from Aug 2026 x3, Later/);
  const many = importRoadmap(table(['Summary', 'Fix Version'], [['A', 'Q1 2027'], ['B', 'Later'], ['C', 'Backlog'], ['D', 'Someday']]));
  assert.doesNotMatch(many.dsl, /quarterly from/);
  const plain = importRoadmap(table(['Summary', 'Fix Version'], [['A', 'Q1 2027'], ['B', 'Q2 2027']]));
  assert.match(plain.dsl, /horizons: quarterly from Q1 2027 x2\n/);
});

test('moving an item into an undated column drops its span; moving out of one is plain', async () => {
  const {moveHorizon} = await import('../edit-targets.js');
  const text = Q(', Later', 'Q1 2027\nCore: Rewrite x3 [key: LAN-1] -- n\nLater\nCore: Idea');
  const moved = moveHorizon(text, 2, 'Later');
  const m = parse(moved, TODAY);
  assert.deepEqual(m.warnings, []);
  const it = m.items.find(i => i.title === 'Rewrite');
  assert.equal(it.h, 4); assert.equal(it.declaredSpan, 1); assert.equal(it.key, 'LAN-1'); assert.equal(it.note, 'n');
  const back = moveHorizon(moved, it.srcLine, 'Q2 2027');
  assert.equal(parse(back, TODAY).items.find(i => i.title === 'Rewrite').h, 1);
  const plain = moveHorizon(Q(', Later', 'Q1 2027\nCore: Rewrite\nLater\nCore: Idea'), 2, 'Later');
  assert.equal(parse(plain, TODAY).items.find(i => i.title === 'Rewrite').declaredSpan, 1);
});
