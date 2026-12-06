import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate} from '../parse.js';
import {render, toMarkdown, timelineReadout, timelineDeadlines} from '../render.js';
import {layoutObservatory, observatoryPages} from '../observatory.js';
import {inspectorHTML} from '../inspector.js';
import {timelineDiff, timelineDiffView} from '../diff.js';
import {mergeBias, laneFits} from '../mergebias.js';
import {setBefore, renameMilestone, beforeGapOk} from '../edit-targets.js';
import {beforeChoices} from '../before-menu.js';

const ctx = {
  colors: {card: '#ffffff', border: '#c7ced9', ink: '#202124', muted: '#69707a', accent: '#2255cc', bg: '#f4f6fb', err: '#bc3127',
    status: {done: '#187a3e', doing: '#2255cc', risk: '#9a6a00', blocked: '#bc3127'}},
  measure: t => String(t).length * 7, today: parseDate('2027-02-01'), width: 1280,
};
const BOTH = `title: Offline launch
today: 2027-02-01
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w]
App: Beta [after: QA] [takes: 2w] [before: Publisher conference by 2w]
App: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Publisher conference 2027-07-10 [fixed]`;
const REVIEW = `title: Offline launch
today: 2027-02-01
Product: Spec signed off 2027-01-20 [done]
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w] [before: Publisher conference by 2w] // marketing need the build two weeks before
App: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference]
App: Beta with 200 readers [after: QA] [takes: 2w] [before: Publisher conference by 2w]
Marketing: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Marketing: Landing page 2027-05-01 .. 2027-06-20 [before: Publisher conf by 10d]
Publisher conference 2027-07-10 [fixed] [lead: 2w]`;
const texts = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1].replace(/&gt;/g, '>').replace(/&lt;/g, '<'));
const words = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' ');
const count = (svg, re) => (svg.match(re) || []).length;

test('every style carries the deadline lines whole, and the marks; the legend only when drawn', () => {
  for(const style of ['field', 'review', 'decisions', 'register']){
    const svg = render(parse(REVIEW + '\nstyle: ' + style), ctx);
    const t = texts(svg);
    for(const line of ['≈ 86% to finish by 26 Jun 2027', '2 weeks before Publisher conference', 'Start by 12 Jun 2027', 'to finish 1 week before Publisher conference', '19 Jun gives even odds', 'the day of Publisher conference'])
      assert.ok(t.includes(line), style + ': one whole line "' + line + '"');
    assert.equal(count(svg, /data-ms="deadline"/g), 5, style);
    assert.equal(count(svg, /data-ms="start-by"/g), 1, style);
    assert.ok(t.includes('Due by') && t.includes('Start by'));
  }
  const plain = render(parse(BOTH.replace(/ \[before:[^\]]*\]/g, '')), ctx);
  assert.ok(!texts(plain).includes('Due by'));
  assert.equal(count(plain, /data-ms="deadline"/g), 0);
});
test('a chance is printed with the readout caps', () => {
  const m = parse('today: 2027-02-01\nConf 2027-12-10 [fixed]\nA 2027-03-01 .. 2027-03-10 [before: Conf]\nB 2027-12-01 .. 2027-12-20 [before: Conf by 12w]');
  const t = texts(render(m, ctx));
  assert.ok(t.includes('>99% to finish by 10 Dec 2027')); assert.ok(t.some(x => x.startsWith('<1% to finish'))); assert.ok(!t.some(x => /≈ [<>]/.test(x)));
});
test('a start-by milestone has no P50 mark and no forecast mark of any kind', () => {
  const svg = render(parse(BOTH), ctx);
  const item = svg.split('data-field-item').find(x => x.includes('Press kit'));
  assert.doesNotMatch(item.split('data-field-item')[0], /data-ms="p50"|data-ms="whisker"|data-ms="p90"/);
});
test('Deadlines: one sentence each, worst first, start-by last, outside the run-on readout', () => {
  const m = parse(BOTH.replace('[before: Publisher conference by 1w]', '[before: Publisher conference by 1w]\nQA2 [after: QA] [takes: 1w] [before: Publisher conference]'));
  const list = timelineDeadlines(m);
  assert.equal(list[0], 'Beta: ≈ 75% to finish by 26 Jun 2027 (2 weeks before Publisher conference).');
  assert.ok(list[1].startsWith('QA2: '));
  assert.equal(list.at(-1), 'Press kit: start by 12 Jun 2027 to finish 1 week before Publisher conference (19 Jun gives even odds).');
  assert.doesNotMatch(timelineReadout(m, parseDate('2027-02-01')), /to finish by/);
  const worst = timelineDeadlines(parse('today: 2027-02-01\nConf 2027-07-10 [fixed]\nH 2027-03-15 .. 2027-04-30 [before: Conf by 30w]\nB 2027-03-15 .. 2027-04-30 [before: Conf]'));
  assert.equal(worst[0], 'H: deadline 12 Dec 2026 has passed (30 weeks before Conf).');
});
test('a passed deadline says so on the row and in the inspector, with no chance', () => {
  const m = parse('today: 2027-02-01\nConf 2027-07-10 [fixed]\nH 2027-03-15 .. 2027-04-30 [before: Conf by 30w]');
  const t = texts(render(m, ctx));
  assert.ok(t.includes('Deadline 12 Dec 2026 has passed')); assert.ok(t.includes('30 weeks before Conf'));
  assert.ok(!t.some(x => /% to finish/.test(x)));
  const html = inspectorHTML(m.items[1], parseDate('2027-02-01')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(html, /Deadline 12 Dec 2026 \(has passed\)/); assert.doesNotMatch(html, /Chance of finishing/);
  assert.match(toMarkdown(m, null, '', parseDate('2027-02-01')), /Deadline 12 Dec 2026 has passed; 30 weeks before Conf/);
});
test('merge risk and the next-up line ignore a start-by milestone', () => {
  const t = parseDate('2027-02-01');
  const m = parse('today: 2027-02-01\nEng: Build 2027-03-01 .. 2027-04-01\nOps: Rollout 2027-03-10 .. 2027-05-01\nMarketing: Press kit [takes: 2w..3w] [before: Conf]\nConf 2027-07-10 [fixed]');
  const lf = laneFits(m, t);
  assert.equal(lf.excludedSingle, 0, 'the start-by milestone is not a lane left out of the joint');
  assert.deepEqual(lf.lanes.map(l => l.name).sort(), ['Eng', 'Ops']);
  const without = parse('today: 2027-02-01\nEng: Build 2027-03-01 .. 2027-04-01\nOps: Rollout 2027-03-10 .. 2027-05-01\nConf 2027-07-10 [fixed]');
  assert.equal(mergeBias(m, t).pAll, mergeBias(without, t).pAll);
  const only = parse('today: 2027-02-01\nPress kit [takes: 2w..3w] [before: Conf]\nConf 2027-07-10 [fixed]');
  assert.match(timelineReadout(only, t), /Next up: Conf — fixed 10 Jul 2027/);
  assert.doesNotMatch(timelineReadout(only, t), /Next up: Press kit|Widest whisker/);
});
test('Markdown: a Deadline column, and unplaced milestones listed', () => {
  const md = toMarkdown(parse(BOTH + '\nOrphan [takes: 2w]'), null, '', parseDate('2027-02-01'));
  assert.match(md, /\| Deadline \|/);
  assert.match(md, /≈ 75% to finish by 26 Jun 2027; 2 weeks before Publisher conference/);
  assert.match(md, /Start by 12 Jun 2027; to finish 1 week before Publisher conference; 19 Jun gives even odds/);
  assert.match(md, /\*\*Not placed\*\*\n\n- Orphan\n/);
  assert.doesNotMatch(toMarkdown(parse(BOTH.replace(/ \[before:[^\]]*\]/g, '')), null, '', parseDate('2027-02-01')), /Deadline/);
});
test('inspector: the working', () => {
  const m = parse(BOTH), t = parseDate('2027-02-01');
  const beta = inspectorHTML(m.items.find(i => i.label === 'Beta'), t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(beta, /Deadline 26 Jun 2027/);
  assert.match(beta, /Formed as 2 weeks before Publisher conference \(10 Jul 2027\)/);
  assert.match(beta, /Chance of finishing by it ≈ 75%/);
  assert.match(beta, /P50 is 25 days inside it; P90 is 23 days past it\./);
  const kit = inspectorHTML(m.items.find(i => i.label === 'Press kit'), t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(kit, /Start by 12 Jun 2027/); assert.match(kit, /Even odds if started 19 Jun 2027/); assert.doesNotMatch(kit, /Starts after/);
});
test('a link is drawn behind every mark, and a mark a link passes under has a halo', () => {
  const doc = 'today: 2027-02-01\nA: One 2027-03-01 .. 2027-04-01\nB: Middle 2027-03-10 .. 2027-04-20\nC: Three [after: One] [takes: 3w..5w]';
  const svg = render(parse(doc), ctx);
  assert.ok(svg.indexOf('data-links') < svg.indexOf('data-ms="p50"'), 'links come before the first mark');
  assert.ok(/<rect[^>]*fill="#f4f6fb"[^>]*\/><rect[^>]*data-ms="started"|<circle[^>]*r="6.5"[^>]*fill="#f4f6fb"/.test(svg) || count(svg, /r="6.5"/g) > 0, 'a halo behind the crossed mark');
});
test('Register: the plot keeps 42% at 1280, no line wraps, and unplaced milestones sit under their own band', () => {
  const m = parse(REVIEW + '\nstyle: register\nOrphan [takes: 2w]');
  const L = layoutObservatory(m, ctx, null, {});
  assert.ok(L.plotW >= 0.42 * L.W - 1, L.plotW + ' of ' + L.W);
  for(const row of L.rows) for(const b of row.blocks.filter(x => ['deadline', 'after', 'takes'].includes(x.kind))) assert.equal(b.lines.length, 1, row.it.label + ': "' + b.lines[0] + '" wraps');
  assert.equal(L.sections.at(-1).label, 'Not placed');
  const svg = render(m, ctx);
  assert.doesNotMatch(words(svg), /Details/);
  assert.ok(texts(svg).includes('After Offline reading') && texts(svg).includes('Takes 3 weeks'));
});
test('Field: the deadline lines stay whole at 1280', () => {
  const L = layoutObservatory(parse(REVIEW), ctx, null, {});
  for(const row of L.rows) for(const b of row.blocks.filter(x => x.kind === 'deadline')) assert.equal(b.lines.length, 1, '"' + b.lines[0] + '" wraps');
});
test('the selected row tint is drawn before the links, and the links before every mark', () => {
  const m = parse(BOTH);
  const svg = render(m, {...ctx, selectedKey: 'app|beta'});
  const tint = svg.indexOf('data-selection-tint'), links = svg.indexOf('data-links'), mark = svg.indexOf('data-ms="p50"');
  assert.ok(tint > 0 && tint < links && links < mark, [tint, links, mark].join(' '));
  assert.doesNotMatch(svg.match(/<rect[^>]*data-selection=""[^>]*>/)[0], /fill="#[0-9a-f]{6}"/);
});
test('a changed or removed deadline is a change', () => {
  const a = parse(BOTH), b = parse(BOTH.replace('Publisher conference by 2w]', 'Publisher conference by 3w]')), c = parse(BOTH.replace(' [before: Publisher conference by 2w]', ''));
  assert.match(timelineDiffView(timelineDiff(a, b), 'last week').sinceLine, /1 deadline changed/);
  assert.match(timelineDiffView(timelineDiff(a, c), 'last week').sinceLine, /1 deadline changed/);
  assert.match(timelineDiffView(timelineDiff(c, a), 'last week').sinceLine, /1 deadline changed/);
  assert.match(words(render(b, ctx, timelineDiffView(timelineDiff(a, b), 'last week'))), /Deadline changed from 26 Jun 2027/);
  assert.match(words(render(c, ctx, timelineDiffView(timelineDiff(a, c), 'last week'))), /Deadline removed/);
  assert.match(timelineDiffView(timelineDiff(a, a), 'x').sinceLine, /nothing moved/);
});
test('setBefore writes, replaces and clears one tag, before the note', () => {
  const line = 'App: Beta [after: QA] [takes: 2w] // note';
  assert.equal(setBefore(line, 'Publisher conference', '2w'), 'App: Beta [after: QA] [takes: 2w] [before: Publisher conference by 2w] // note');
  assert.equal(setBefore('X [takes: 2w] [before: Old by 1w]', 'New', ''), 'X [takes: 2w] [before: New]');
  assert.equal(setBefore('X [takes: 2w] [before: Old by 1w]', '', ''), 'X [takes: 2w]');
  assert.equal(setBefore(line, 'Conf', 'soon'), line);
  assert.equal(setBefore(line, 'Bad [name]', ''), line);
  assert.ok(beforeGapOk('') && beforeGapOk('1.5w') && beforeGapOk('10d') && !beforeGapOk('2') && !beforeGapOk('2w..3w') && !beforeGapOk('0d'));
});
test('rename carries [before:] exactly as it carries [after:], gap and all', () => {
  const next = renameMilestone(BOTH, 7, 'Publisher conference', 'Reader summit');
  assert.match(next, /\[before: Reader summit by 2w\]/);
  assert.match(next, /\[before: Reader summit by 1w\]/);
  assert.deepEqual(parse(next).warnings, []);
});
test('Due before… choices: only fixed milestones, with the current one ticked', () => {
  const m = parse(BOTH), beta = m.items.find(i => i.label === 'Beta');
  const c = beforeChoices(m, beta);
  assert.deepEqual(c.rows.map(r => r.label), ['Publisher conference']);
  assert.equal(c.rows[0].on, true); assert.equal(c.gap, '2w');
  assert.equal(beforeChoices(m, m.items.find(i => i.label === 'QA')).rows[0].on, false);
});
test('every page of the deck carries the deadline marks for its own rows', () => {
  const set = observatoryPages(parse(BOTH), ctx, null);
  assert.ok(set.complete);
  assert.ok(set.pages.some(p => /data-ms="deadline"/.test(p.svg)));
});
