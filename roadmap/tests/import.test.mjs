/* Import reads the documents people already have: a Markdown status note, an issue-tracker export, a
   spreadsheet paste. Every case asserts on the roadmap the output parses to, so the contract is "valid source
   that renders without warnings", not a particular spelling of it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {importRoadmap, formatImportReport} from '../import.js';

const run = text => {
  const r = importRoadmap(text);
  const m = parse(r.dsl);
  return {r, m,
    cards: m.items.map(it => [m.horizons[it.h], it.lane, it.title, it.status, it.note]),
    skipped: r.report.filter(e => e.kind === 'skipped').map(e => [e.from, e.to]),
    notes: r.report.filter(e => e.kind === 'note')};
};
/* the three promises every import keeps */
const clean = ({r, m}, n) => {
  assert.deepEqual(m.warnings, [], 'the output parses without warnings');
  assert.equal(m.items.length, n, 'cards on the roadmap');
  assert.equal(r.count, n, 'the reported count is the number of cards');
};

const STATUS_NOTE = `# Lantern status, December

## Q1 2027

- [x] Offline reading
- [ ] Sync across devices
- [ ] Reading streaks — in progress

| Item | Team | Status |
|---|---|---|
| Annotations export | Platform | In progress |
| Family sharing | Growth | At risk |
| Store review prompts | Growth | Not started |

## Q2 2027

- [ ] Audiobook pairing
- [x] Dark mode polish

## Later

* Library lending
* Translation mode (at risk)
`;

test('a status note: # title, ## quarter headings with task bullets and a table, ## Later with * bullets', () => {
  const got = run(STATUS_NOTE);
  clean(got, 10);
  assert.equal(got.m.title, 'Lantern status, December');
  assert.deepEqual(got.m.horizons, ['Q1 2027', 'Q2 2027', 'Later']);
  assert.deepEqual(got.cards, [
    ['Q1 2027', '', 'Offline reading', 'done', ''],
    ['Q1 2027', '', 'Sync across devices', null, ''],
    ['Q1 2027', '', 'Reading streaks', 'doing', ''],
    ['Q1 2027', 'Platform', 'Annotations export', 'doing', ''],
    ['Q1 2027', 'Growth', 'Family sharing', 'risk', ''],
    ['Q1 2027', 'Growth', 'Store review prompts', null, ''],
    ['Q2 2027', '', 'Audiobook pairing', null, ''],
    ['Q2 2027', '', 'Dark mode polish', 'done', ''],
    ['Later', '', 'Library lending', null, ''],
    ['Later', '', 'Translation mode', 'risk', ''],
  ]);
  assert.deepEqual(got.skipped, [], 'nothing left out');
  assert.equal(formatImportReport(got.r).summary, 'Imported 10 items into 3 columns.');
});

test('headings at any level are columns; the first is the title only when deeper headings follow', () => {
  const flat = run('# Now\n- Offline reading\n# Next\n- Sync');
  clean(flat, 2);
  assert.equal(flat.m.title, '');
  assert.deepEqual(flat.cards.map(c => c[0]), ['Now', 'Next']);
  assert.doesNotMatch(flat.r.dsl, /^horizons:/m, 'Now / Next / Later need no horizons line');

  const own = run('## Lantern\n\n### Now\n\n- **Core:** Probe _(in progress)_ — Talk to users\n\n### Next\n\n- **Core:** Ship');
  clean(own, 2);
  assert.equal(own.m.title, 'Lantern');
  assert.deepEqual(own.cards, [['Now', 'Core', 'Probe', 'doing', 'Talk to users'], ['Next', 'Core', 'Ship', null, '']]);

  const custom = run('# Plan\n## Discovery\n- Interviews\n## Build\n- Prototype\n## Launch\n- Press day');
  clean(custom, 3);
  assert.match(custom.r.dsl, /^horizons: Discovery, Build, Launch$/m);
  assert.deepEqual(custom.cards.map(c => c[0]), ['Discovery', 'Build', 'Launch']);
});

test('quarter and month headings write the generator, so the roadmap gets its time axis', () => {
  const quarters = run('## Q1 2027\n- Offline reading\n## Q2 2027\n- Sync');
  clean(quarters, 2);
  assert.match(quarters.r.dsl, /^horizons: quarterly from Q1 2027 x2$/m);
  assert.equal(quarters.m.timeAxis, true);

  const gap = run('## Q1 2027\n- Offline reading\n## Q3 2027\n- Sync');
  clean(gap, 2);
  assert.deepEqual(gap.m.horizons, ['Q1 2027', 'Q2 2027', 'Q3 2027'], 'a missing quarter is an empty column');
  assert.deepEqual(gap.cards.map(c => c[0]), ['Q1 2027', 'Q3 2027']);

  const months = run('## January 2027\n- Offline reading\n## Feb 2027\n- Sync\n## March 2027\n- Lending');
  clean(months, 3);
  assert.match(months.r.dsl, /^horizons: monthly from Jan 2027 x3$/m);
  assert.deepEqual(months.cards.map(c => c[0]), ['Jan 2027', 'Feb 2027', 'Mar 2027']);

  const one = run('## Q4 2026\n- Offline reading');
  clean(one, 1);
  assert.equal(one.m.horizons.length, 2, 'a roadmap needs two columns: a lone quarter gets the next one');
  assert.equal(one.cards[0][0], 'Q4 2026');
});

test('bullets written with -, *, + or numbers, and task-list boxes', () => {
  const got = run('## Now\n- Offline reading\n* Sync\n+ Streaks\n1. Lending\n2) Family plans\n- [x] Dark mode\n- [X] Search\n- [ ] Tablet layout\n* [x] Widgets');
  clean(got, 9);
  assert.deepEqual(got.cards.map(c => [c[2], c[3]]), [
    ['Offline reading', null], ['Sync', null], ['Streaks', null], ['Lending', null], ['Family plans', null],
    ['Dark mode', 'done'], ['Search', 'done'], ['Tablet layout', null], ['Widgets', 'done'],
  ]);
});

test('a list with no headings at all lands in Now, and says so', () => {
  const got = run('- Offline reading\n- Sync\n- Streaks');
  clean(got, 3);
  assert.deepEqual(got.cards.map(c => c[0]), ['Now', 'Now', 'Now']);
  assert.ok(got.notes.some(n => /Now/.test(n.text)), 'the guess is reported');
});

test('a Markdown table with a period column: each row goes to its own column', () => {
  const got = run(`| Epic | Team | Quarter | Status |
| --- | --- | --- | --- |
| Offline reading | App | Q1 2027 | Shipped |
| Sync across devices | Platform | Q1 2027 | In progress |
| Library lending | Growth | Q2 2027 | Backlog |`);
  clean(got, 3);
  assert.match(got.r.dsl, /^horizons: quarterly from Q1 2027 x2$/m);
  assert.deepEqual(got.cards, [
    ['Q1 2027', 'App', 'Offline reading', 'done', ''],
    ['Q1 2027', 'Platform', 'Sync across devices', 'doing', ''],
    ['Q2 2027', 'Growth', 'Library lending', null, ''],
  ]);
});

test('status words from trackers and sheets map onto the four statuses', () => {
  const words = {
    'Done': 'done', 'Closed': 'done', 'Shipped': 'done', 'Complete': 'done', 'Released': 'done', 'Resolved': 'done',
    'In progress': 'doing', 'In Progress': 'doing', 'IN PROGRESS': 'doing', 'Doing': 'doing', 'Started': 'doing', 'In review': 'doing',
    'At risk': 'risk', 'AT RISK': 'risk', 'Delayed': 'risk', 'Off track': 'risk',
    'Blocked': 'blocked', 'On hold': 'blocked', 'Paused': 'blocked',
    'Selected for Development': null, 'Not started': null, 'To do': null, 'To Do': null, 'Backlog': null, 'Open': null, 'Planned': null, '': null,
  };
  const rows = Object.keys(words);
  const got = run('| Item | Status |\n|---|---|\n' + rows.map((w, i) => `| Card ${i} | ${w} |`).join('\n'));
  clean(got, rows.length);
  assert.deepEqual(got.cards.map(c => c[3]), rows.map(w => words[w]));
  assert.deepEqual(got.notes.filter(n => /status/i.test(n.text)), [], 'none of these words is reported as unknown');

  const odd = run('| Item | Status |\n|---|---|\n| Offline reading | Deferred |\n| Sync | Done |');
  clean(odd, 2);
  assert.deepEqual(odd.cards.map(c => c[3]), [null, 'done']);
  assert.ok(odd.notes.some(n => /Deferred/.test(n.text) && n.from === 3), 'an unknown status word is named, with its line');
});

const TRACKER_TSV = [
  'Key\tSummary\tStatus\tComponent\tSprint\tAssignee',
  'LAN-101\tOffline reading\tDone\tApp\tSprint 14\tSam',
  'LAN-102\tSync across devices\tIn Progress\tPlatform\tSprint 14\tAda',
  'LAN-107\tReading streaks\tTo Do\tApp\tSprint 15\tSam',
  'LAN-110\tFamily sharing\tBlocked\tGrowth\tSprint 15\tLee',
  'LAN-113\tLibrary lending\tBacklog\tGrowth\t\tLee',
].join('\n');

test('a tab-separated tracker export with a header row', () => {
  const got = run(TRACKER_TSV);
  clean(got, 5);
  assert.deepEqual(got.m.horizons, ['Sprint 14', 'Sprint 15', 'Unscheduled']);
  assert.deepEqual(got.cards, [
    ['Sprint 14', 'App', 'Offline reading', 'done', ''],
    ['Sprint 14', 'Platform', 'Sync across devices', 'doing', ''],
    ['Sprint 15', 'App', 'Reading streaks', null, ''],
    ['Sprint 15', 'Growth', 'Family sharing', 'blocked', ''],
    ['Unscheduled', 'Growth', 'Library lending', null, ''],
  ]);
  assert.deepEqual(got.skipped, []);
  assert.ok(got.notes.some(n => n.from === 6 && /Unscheduled/.test(n.text)), 'the row with no sprint says where it went');
  assert.deepEqual(got.m.items.map(i => [i.key, i.owner]), [['LAN-101', 'Sam'], ['LAN-102', 'Ada'], ['LAN-107', 'Sam'], ['LAN-110', 'Lee'], ['LAN-113', 'Lee']], 'Key and Assignee are the item\'s key and owner');
  assert.ok(!got.notes.some(n => /columns not used/.test(n.text)), 'every column was used');
});

test('a comma-separated export: quoted commas and quotes, Fix Version as the period, Component/s as the lane', () => {
  const got = run(`Issue key,Summary,Status,Fix Version/s,Component/s
LAN-201,"Search, filters and sort",In Review,Q1 2027,App
LAN-202,"Export ""highlights"" to notes",Closed,Q1 2027,Platform
LAN-203,Tablet layout,Open,Q2 2027,App`);
  clean(got, 3);
  assert.deepEqual(got.cards, [
    ['Q1 2027', 'App', 'Search, filters and sort', 'doing', ''],
    ['Q1 2027', 'Platform', 'Export "highlights" to notes', 'done', ''],
    ['Q2 2027', 'App', 'Tablet layout', null, ''],
  ]);
});

test('a comma-separated export: a quoted cell that runs over lines, and a header with no item column', () => {
  const got = run('Summary,Status,Description\nOffline reading,Done,"First line\n\nsecond, line"\nSync,In progress,ok\n\nA closing remark.');
  clean(got, 2);
  assert.deepEqual(got.cards, [['Now', '', 'Offline reading', 'done', 'First line second, line'], ['Now', '', 'Sync', 'doing', 'ok']]);
  assert.deepEqual(got.skipped, [[7, 7]], 'the lines inside the cell are not counted as left out');

  const open = run('Summary,Status\nOffline reading,"Done\nSync,In progress');
  clean(open, 1);
  assert.deepEqual(open.cards.map(c => c[2]), ['Sync'], 'a quote that never closes costs its own line only');
  assert.deepEqual(open.skipped, [[2, 2]]);

  const noItem = run('Thing,Status\nOffline reading,Done\nSync,In progress');
  clean(noItem, 2);
  assert.deepEqual(noItem.cards.map(c => [c[2], c[3]]), [['Offline reading', 'done'], ['Sync', 'doing']]);
  assert.ok(noItem.notes.some(n => /Thing/.test(n.text)));

  const prose = run('## Now\n- Offline reading\nStatus, owner and date are below.\nMore to follow, we think.');
  clean(prose, 1);
  assert.deepEqual(prose.skipped, [[3, 4]], 'a sentence with commas is not a table');
});

test('a spreadsheet paste with dates: months when they fit in eight, quarters when they do not', () => {
  const months = run('Initiative\tTeam\tTarget date\tNotes\nOffline reading\tApp\t2027-01-15\tBeta in December\nSync across devices\tPlatform\t2027-02-03\t\nLibrary lending\tGrowth\t2027-04-20\tNeeds a partner');
  clean(months, 3);
  assert.deepEqual(months.m.horizons, ['Jan 2027', 'Feb 2027', 'Mar 2027', 'Apr 2027']);
  assert.equal(months.m.timeAxis, true);
  assert.deepEqual(months.cards, [
    ['Jan 2027', 'App', 'Offline reading', null, 'Beta in December'],
    ['Feb 2027', 'Platform', 'Sync across devices', null, ''],
    ['Apr 2027', 'Growth', 'Library lending', null, 'Needs a partner'],
  ]);

  const quarters = run('Item\tDue\nOffline reading\t2027-01-10\nSync\t2027-11-05\nLending\t2028-03-01');
  clean(quarters, 3);
  assert.match(quarters.r.dsl, /^horizons: quarterly from Q1 2027 x5$/m);
  assert.deepEqual(quarters.cards.map(c => c[0]), ['Q1 2027', 'Q4 2027', 'Q1 2028']);

  const dayFirst = run('Item\tDue\nOffline reading\t15/01/2027\nSync\t03/02/2027');
  clean(dayFirst, 2);
  assert.deepEqual(dayFirst.cards.map(c => c[0]), ['Jan 2027', 'Feb 2027'], '15/01 settles the column as day first');

  const unsure = run('Item\tDue\nOffline reading\t03/02/2027\nSync\t04/05/2027');
  clean(unsure, 2);
  assert.deepEqual(unsure.cards.map(c => c[0]), ['Feb 2027', 'May 2027']);
  assert.ok(unsure.notes.some(n => /day first/i.test(n.text)), 'an ambiguous date order is read day first, and says so');
});

test('tables without a header the import knows: the first column is the item, and it says so', () => {
  const piped = run('| Thing | Who |\n|---|---|\n| Offline reading | Sam |\n| Sync | Ada |');
  clean(piped, 2);
  assert.deepEqual(piped.cards.map(c => c[2]), ['Offline reading', 'Sync']);
  assert.ok(piped.notes.some(n => /Thing/.test(n.text)));

  const bare = run('Offline reading\tDone\nSync across devices\tIn progress\nLending\tNot started');
  clean(bare, 3);
  assert.deepEqual(bare.cards.map(c => [c[2], c[3]]), [['Offline reading', 'done'], ['Sync across devices', 'doing'], ['Lending', null]]);
  assert.ok(bare.notes.some(n => /header/i.test(n.text)));
});

test('a trailing status phrase on a bullet is the status; a trailing team name stays in the title', () => {
  const got = run(`## Now
- Reading streaks — in progress
- Translation mode (at risk)
- Family plans - blocked
- Offline reading – done
- Annotations (Platform)
- Dark mode — not started
- Sync — in progress — waiting on the API
- ✅ Onboarding`);
  clean(got, 8);
  assert.deepEqual(got.cards.map(c => [c[1], c[2], c[3], c[4]]), [
    ['', 'Reading streaks', 'doing', ''],
    ['', 'Translation mode', 'risk', ''],
    ['', 'Family plans', 'blocked', ''],
    ['', 'Offline reading', 'done', ''],
    ['', 'Annotations (Platform)', null, ''],
    ['', 'Dark mode', null, 'not started'],
    ['', 'Sync', 'doing', 'waiting on the API'],
    ['', 'Onboarding', 'done', ''],
  ]);

  const withLane = run('| Item | Team |\n|---|---|\n| Annotations (Platform) | Platform |\n| Lending (beta) | Growth |');
  clean(withLane, 2);
  assert.deepEqual(withLane.cards.map(c => [c[1], c[2]]), [['Platform', 'Annotations'], ['Growth', 'Lending (beta)']],
    'with a lane column, a trailing copy of the lane is not kept twice');
});

test('text the roadmap syntax would misread is kept as title text', () => {
  const table = run(`| Item | Status |
|---|---|
| [LAN-12] Phase 2: rollout | Done |
| [Docs](https://example.test/docs) refresh | |
| Move billing -> ledger | |
| Date: pick the launch day | |`);
  clean(table, 4);
  const [a, b, c, d] = table.m.items;
  assert.equal(a.lane, ''); assert.match(a.title, /LAN-12/); assert.match(a.title, /Phase 2/); assert.match(a.title, /rollout/);
  assert.equal(b.title, 'Docs refresh'); assert.equal(b.url, 'https://example.test/docs');
  assert.match(c.title, /^Move billing .+ ledger$/); assert.equal(c.url, null);
  assert.equal(d.lane, ''); assert.match(d.title, /^Date .*pick the launch day$/);

  const bullets = run('## Now\n- LAN-123: Fix sign-in\n- Billing: Usage pricing\n- Later\n- Phase 2: publisher dashboard');
  clean(bullets, 4);
  assert.deepEqual(bullets.cards.map(c => c[1]), ['', 'Billing', '', ''], 'an issue key is not a lane; a short label is');
  assert.match(bullets.m.items[0].title, /LAN-123/);
  assert.match(bullets.m.items[2].title, /Later/, 'a bullet that spells a column name is still a card');
});

test('sub-headings under a column are lanes, whichever way round the document nests them', () => {
  const byQuarter = run('# Lantern\n## Q1 2027\n### Platform\n- Sync\n### Growth\n- Family sharing\n## Q2 2027\n### Platform\n- Lending');
  clean(byQuarter, 3);
  assert.equal(byQuarter.m.title, 'Lantern');
  assert.deepEqual(byQuarter.cards.map(c => [c[0], c[1], c[2]]),
    [['Q1 2027', 'Platform', 'Sync'], ['Q1 2027', 'Growth', 'Family sharing'], ['Q2 2027', 'Platform', 'Lending']]);

  const byTeam = run('## Platform\n### Now\n- Sync\n### Next\n- Lending\n## Growth\n### Now\n- Family sharing');
  clean(byTeam, 3);
  assert.deepEqual(byTeam.cards.map(c => [c[0], c[1], c[2]]),
    [['Now', 'Platform', 'Sync'], ['Next', 'Platform', 'Lending'], ['Now', 'Growth', 'Family sharing']]);
});

test('nested bullets are the parent\'s commentary, or its lane when the parent is a label', () => {
  const got = run(`## Now
- Onboarding revamp — in progress
  - Signup steps cut from seven to four
  - Waiting on legal copy
- **Platform**
  - Sync
  - Audit log
- Billing:
    - Usage pricing`);
  clean(got, 4);
  assert.deepEqual(got.cards, [
    ['Now', '', 'Onboarding revamp', 'doing', 'Signup steps cut from seven to four; Waiting on legal copy'],
    ['Now', 'Platform', 'Sync', null, ''],
    ['Now', 'Platform', 'Audit log', null, ''],
    ['Now', 'Billing', 'Usage pricing', null, ''],
  ]);
});

test('what cannot be placed is reported by line and reason, and the count stays true', () => {
  const got = run(`# Lantern plan
Updated 3 December by the product team.

- A bullet before any column
## Now
- Offline reading
Some context about why this matters.
It runs over two lines.
## Next
- Sync`);
  clean(got, 2);
  assert.deepEqual(got.skipped, [[2, 2], [4, 4], [7, 8]]);
  const shown = formatImportReport(got.r);
  assert.equal(shown.summary, 'Imported 2 items into 2 columns. 4 lines not imported.');
  assert.equal(shown.lines.length, 3);
  assert.match(shown.lines[0], /^line 2: not imported — /);
  assert.match(shown.lines[2], /^lines 7–8: not imported — /);

  const nine = run(Array.from({length: 9}, (_, i) => `## Stage ${i + 1}\n- Card ${i + 1}`).join('\n'));
  clean(nine, 8);
  assert.deepEqual(nine.skipped, [[18, 18]], 'the ninth column\'s card is named, not dropped');
  assert.match(nine.r.report.find(e => e.kind === 'skipped').text, /eight|8/);

  const prose = run('## Summary\nAll good this month.\n## Now\n- Offline reading\n## Next\n- Sync');
  clean(prose, 2);
  assert.deepEqual(prose.m.horizons, ['Now', 'Next', 'Later'], 'a heading with nothing to import under it is not a column');
  assert.deepEqual(prose.skipped, [[2, 2]]);

  const nothing = run('Just a paragraph.\nAnd another line.');
  assert.equal(nothing.r.count, 0);
  assert.equal(nothing.r.dsl.trim(), '');
  assert.equal(formatImportReport(nothing.r).summary, 'Nothing imported. 2 lines not imported.');
  const lost = run('## Now\n- Offline reading\n- [done]');
  assert.equal(lost.r.count, 1);
  assert.ok(lost.r.report.some(e => e.from === 3), 'a line the roadmap would read as nothing is reported, not counted');

  const indented = run('## Now\n- Offline reading\n\tA tab-indented remark, not a table.');
  clean(indented, 1);
  assert.match(indented.r.report.find(e => e.from === 3).text, /plain text/);

  assert.deepEqual(importRoadmap('').report, []);
  assert.equal(importRoadmap('').count, 0);
});
