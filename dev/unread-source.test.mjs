/* "The tool did not read most of this": the pure test behind the line that points a foreign document at File > Copy syntax
   for an assistant. The warnings are the parsers' own, in the text the page lists them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parserFor} from './tool-dirs.mjs';
import {mostlyUnread, UNREAD, UNREAD_NOTE, PROSE_WARNING, warnedLines, proseOnly, isProse} from '../assets/unread-source.js';

const any = /not read/;
const lines = n => Array.from({length: n}, (_, i) => 'text ' + (i + 1)).join('\n');
const one = n => `line ${n}: not read`;

test('more than half unread is true; exactly half is false', () => {
  const src = lines(8);
  assert.equal(mostlyUnread(src, [1, 2, 3, 4, 5].map(one), any), true);
  assert.equal(mostlyUnread(src, [1, 2, 3, 4].map(one), any), false, '4 of 8 is exactly half');
});
test('a range counts every line in it', () => {
  const src = lines(30);
  assert.equal(mostlyUnread(src, ['lines 8-22: not read'], any), false, '15 of 30 is exactly half');
  assert.equal(mostlyUnread(src, ['lines 8-23: not read'], any), true, '16 of 30');
  assert.equal(mostlyUnread(src, ['lines 8–23: not read'], any), true, 'an en dash is a range too');
});
test('blank and comment lines are not counted, in the document or in a range', () => {
  const src = ['a', '', '// note', 'b', 'c', '', 'd', 'e'].join('\n');   // 5 countable
  assert.equal(mostlyUnread(src, ['lines 1-4: not read'], any), false, 'a and b only: 2 of 5');
  assert.equal(mostlyUnread(src, ['lines 1-5: not read'], any), true, 'a, b, c: 3 of 5 is more than half');
});
test('fewer than four countable lines is false whatever the warnings say', () => {
  assert.equal(mostlyUnread(lines(3), [1, 2, 3].map(one), any), false);
  assert.equal(mostlyUnread(['a', '// x', '', 'b', 'c', 'd'].join('\n'), [1, 4, 5, 6].map(one), any), true, 'exactly four countable lines is enough');
  assert.equal(mostlyUnread('', [], any), false);
});
test('a line warned twice counts once, and only warnings that say "not read" count', () => {
  const src = lines(6);
  assert.equal(mostlyUnread(src, [one(1), one(1), one(1), one(1)], any), false);
  assert.equal(mostlyUnread(src, [1, 2, 3, 4].map(n => `line ${n}: tag ignored`), any), false);
  assert.equal(mostlyUnread(src, [1, 2, 3, 4].map(one), any), true);
});
test('warnings without a line number are never counted; objects and singular "line" are read', () => {
  const src = lines(5);
  assert.equal(mostlyUnread(src, ['not read', 'not read', 'not read'], any), false);
  assert.equal(mostlyUnread(src, [{message: 'line 1: not read'}, {message: 'line 2: not read'}, {message: 'line 3: not read'}], any), true);
});
test('a tool with no pattern is never told it is unread', () => assert.equal(mostlyUnread(lines(9), [1, 2, 3, 4, 5, 6].map(one), null), false));
test('the note says what to do, in the words the owner gave', () =>
  assert.equal(UNREAD_NOTE('Case file'), 'The tool did not read most of this as Case file syntax. File > Copy syntax for an assistant gives a brief that turns notes like these into source.'));

/* The real parsers. A Markdown status note is the foreign document; each tool's own DSL.md example is the control. */
const md = readFileSync(new URL('../DSL.md', import.meta.url), 'utf8');
const example = tool => new RegExp('```dsl\\s+tool=' + tool.replace('/', '\\/') + '\\s*\\n([\\s\\S]*?)```').exec(md)[1].replace(/\n$/, '');
const note = `# Q2 build choice

Status: we are leaning to build.

## Options
- Build in house: 8 weeks, risky
- Buy a vendor tool: 3 weeks, costs money
- Do nothing

Owner: Sam
Review in March, see notes.
`;
const text = w => typeof w === 'string' ? w : w.message || (w.line ? `line ${w.line}: ${w.msg}` : w.msg);
const ROOT = new URL('..', import.meta.url).pathname;
for(const tool of Object.keys(UNREAD)){
  test(`${tool}: a Markdown note reads as mostly unread, its own example does not`, async () => {
    const {parse} = await import(ROOT + parserFor(tool));
    const foreign = parse(note).warnings.map(text);
    assert.equal(mostlyUnread(note, foreign, UNREAD[tool]), true, tool + ' foreign: ' + JSON.stringify(foreign));
    const own = example(tool);
    assert.equal(mostlyUnread(own, parse(own).warnings.map(text), UNREAD[tool]), false, tool + ' own example');
  });
}
test('the tools with a pattern are named here, so a tool left out is a decision and not an accident', () =>
  assert.deepEqual(Object.keys(UNREAD).sort(), ['case', 'gauge', 'proxy', 'roadmap', 'timeline']));

/* A meeting note about a reading app: the foreign document for every tool that reads prose as something. */
const meeting = `Reading app sync, Tuesday

Attendees: Priya, Tom, Aisha

We talked about the offline library. Priya thinks the download queue is the main risk.
Tom will look at the sync bug before the next release.
Aisha wants to cut the bookmarks redesign for now.

Next steps
- Priya to write up the queue problem
- Tom to fix sync
- Revisit bookmarks in the spring
`;
/* ...and a legitimate first draft is not: each tool's own way of starting is a list of short names. */
const drafts = {
  wardley: 'title: Lantern platform\nReader\nLibrary\nSync\nOffline store\nPayments\nCloud hosting\n',
  why: 'Improve 90-day retention\nGrow paid readers\nReduce support load\nShip the offline library\nFix sync\n',
  tree: 'Bid for the contract\n  Bid\n    Win\n    Lose\n  No bid\n  Partner\n',
  paths: 'title: Lantern plan\nLaunch prep\nBeta\nStore review\n  Fix the login bug\n  Write release notes\n  Ask for feedback\n',
  bets: 'Growth\n  Referral flow\n  Paid acquisition\nPlatform\n  Sync rewrite\n  Search\n',
  map: 'title: Lantern\nReader trust\nOffline mode\nSearch\nPayments\nBookmarks\n',
};
test('the prose test: sentences and Markdown markers count, short labels never do', () => {
  for(const t of ['We talked about the offline library.', '- Tom to fix sync', '# Q2 build choice', '1. First', 'a b c d e f g h i']) assert.equal(isProse(t), true, t);
  for(const t of ['Offline store', 'Reader', 'Attendees: Priya, Tom, Aisha', 'Reading app sync, Tuesday', 'Bid for the contract']) assert.equal(isProse(t), false, t);
});
for(const tool of ['why', 'wardley', 'tree', 'paths', 'bets', 'map']){
  test(`${tool}: the meeting note is mostly unread; a legitimate first draft is not`, async () => {
    const {parse} = await import(ROOT + parserFor(tool));
    const measure = tool === 'paths' || tool === 'bets' || tool === 'map'
      ? (await import(ROOT + tool + '/unread.js')).unreadLines : null;
    const lines = src => proseOnly(src, measure ? measure(parse(src)) : warnedLines(parse(src).warnings, PROSE_WARNING[tool]));
    assert.equal(mostlyUnread(meeting, [], lines), true, tool + ' meeting note');
    assert.equal(mostlyUnread(drafts[tool], [], lines), false, tool + ' first draft: ' + JSON.stringify(lines(drafts[tool])));
  });
}

/* Bets and Map read prose as something (a heading with no bets, a label with no position), so no warning says "not read":
   bets/unread.js and map/unread.js list the lines the parser made nothing of, and the page hands mostlyUnread that function. */
const prose = `Hi all,

Quick update on the project. We are behind on the migration because the vendor was late.
The team is tired but positive.
Next week we plan to finish testing and then decide on launch.
Let me know if you have any questions or concerns about this.

Thanks,
Sam
`;
for(const tool of ['bets', 'map', 'paths']){
  test(`${tool}: a status email reads as mostly unread; the shipped examples and the starter do not`, async () => {
    const {parse} = await import(ROOT + parserFor(tool)), {unreadLines} = await import(ROOT + tool + '/unread.js'), measure = src => proseOnly(src, unreadLines(parse(src)));
    assert.equal(mostlyUnread(prose, [], measure), true, tool + ' prose');
    /* Paths reads "Key: value" lines as items with a lane, so a Markdown list of them is read; only prose and bare lines are not */
    if(tool !== 'paths') assert.equal(mostlyUnread(note, [], measure), true, tool + ' markdown note');
    const own = [example(tool)];
    own.push((await import(ROOT + tool + '/starter.js')).STARTER);
    if(tool === 'map') for(const e of (await import(ROOT + 'map/examples.js')).EXAMPLES) own.push(e.src);
    for(const src of own) assert.equal(mostlyUnread(src, [], measure), false, tool + ' own: ' + src.slice(0, 60));
  });
}

test('bets/unread.js names the lines that turned into nothing, from the parsed model', async () => {
  const {parse} = await import(ROOT + 'bets/parse.js'), {unreadLines} = await import(ROOT + 'bets/unread.js');
  const doc = ['title: T', 'Empty heading', 'Group', '  Real: stake 10, odds 40-60%, payoff 20-30', '  Name only', '    not a kill', 'Heading: x'].join('\n');
  assert.deepEqual(unreadLines(parse(doc)), [2, 5, 6, 7]);   // the empty headings, the bare name and the stray indented line
});
test('map/unread.js names the labels with no position and no field', async () => {
  const {parse} = await import(ROOT + 'map/parse.js'), {unreadLines} = await import(ROOT + 'map/unread.js');
  assert.deepEqual(unreadLines(parse('title: T\nA claim @ 10,20\nBare words\nWith field :: test: x\nAnother bare line')), [3, 5]);
});
