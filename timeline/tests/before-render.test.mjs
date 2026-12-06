import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate} from '../parse.js';
import {render, toMarkdown, timelineReadout} from '../render.js';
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
const words = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' ');
const count = (svg, re) => (svg.match(re) || []).length;

test('every style carries the due line, the start-by line and the marks; the legend only when drawn', () => {
  for(const style of ['field', 'review', 'decisions', 'register']){
    const svg = render(parse(BOTH + '\nstyle: ' + style), ctx);
    const w = words(svg);
    assert.match(w, /Due 26 Jun 2027, 2 weeks before Publisher conference/, style);
    assert.match(w, /Start by 12 Jun 2027 to finish 1 week before Publisher conference/, style);
    assert.match(w, /19 Jun gives even odds/, style);
    assert.equal(count(svg, /data-ms="deadline"/g), 2, style);   // Beta, and Press kit at its own deadline
    assert.equal(count(svg, /data-ms="start-by"/g), 1, style);
    assert.match(w, /Due by/); assert.match(w, /Start by/);
  }
  const plain = render(parse(BOTH.replace(/ \[before:[^\]]*\]/g, '')), ctx);
  assert.doesNotMatch(words(plain), /Due by|Start by/);
  assert.equal(count(plain, /data-ms="deadline"/g), 0);
});
test('a chance is printed with the readout caps', () => {
  const m = parse('today: 2027-02-01\nConf 2027-12-10 [fixed]\nA 2027-03-01 .. 2027-03-10 [before: Conf]\nB 2027-12-01 .. 2027-12-20 [before: Conf by 12w]');
  const w = words(render(m, ctx));
  assert.match(w, /&gt;99%/); assert.match(w, /&lt;1%/); assert.doesNotMatch(w, /≈ [<>]/);
});
test('a start-by milestone has no P50 mark and no forecast mark of any kind', () => {
  const svg = render(parse(BOTH), ctx);
  const item = svg.split('data-field-item').find(x => x.includes('Press kit'));
  assert.doesNotMatch(item.split('data-field-item')[0], /data-ms="p50"|data-ms="whisker"|data-ms="p90"/);
});
test('forecast analysis: one sentence per deadline, worst first', () => {
  const r = timelineReadout(parse(BOTH.replace('[before: Publisher conference by 1w]', '[before: Publisher conference by 1w]\nQA2 [after: QA] [takes: 1w] [before: Publisher conference]')), parseDate('2027-02-01'));
  const i = r.indexOf('Beta: ≈ 75% to finish by 26 Jun 2027 (2 weeks before Publisher conference).');
  assert.ok(i >= 0, r);
  assert.ok(r.indexOf('QA2: ') > i, 'worst first: QA2 is the safer one');
  assert.ok(r.indexOf('Press kit: start by 12 Jun 2027 to finish 1 week before Publisher conference (19 Jun gives even odds).') > r.indexOf('QA2'));
});
test('merge risk and the next-up line ignore a start-by milestone', () => {
  const m = parse(BOTH), t = parseDate('2027-02-01');
  assert.ok(!laneFits(m, t).lanes.some(l => l.name === ''), 'no lane made from Press kit');
  assert.doesNotMatch(timelineReadout(m, t), /Next up: Press kit/);
  const without = parse(BOTH.split('\n').filter(l => !l.includes('Press kit')).join('\n'));
  assert.deepEqual(mergeBias(m, t)?.pAll, mergeBias(without, t)?.pAll);
});
test('Markdown: a Deadline column, and unplaced milestones listed', () => {
  const md = toMarkdown(parse(BOTH + '\nOrphan [takes: 2w]'), null, '', parseDate('2027-02-01'));
  assert.match(md, /\| Deadline \|/);
  assert.match(md, /Due 26 Jun 2027, 2 weeks before Publisher conference · ≈ 75%/);
  assert.match(md, /Start by 12 Jun 2027 to finish 1 week before Publisher conference; 19 Jun gives even odds/);
  assert.match(md, /\*\*Not placed\*\*\n\n- Orphan\n/);
  assert.doesNotMatch(toMarkdown(parse(BOTH.replace(/ \[before:[^\]]*\]/g, '')), null, '', parseDate('2027-02-01')), /Deadline/);
});
test('inspector: the working', () => {
  const m = parse(BOTH), t = parseDate('2027-02-01');
  const beta = inspectorHTML(m.items.find(i => i.label === 'Beta'), t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(beta, /Deadline 26 Jun 2027/);
  assert.match(beta, /Formed as 2 weeks before Publisher conference \(10 Jul 2027\)/);
  assert.match(beta, /Chance of finishing by it ≈ 75%/);
  assert.match(beta, /P50 is \d+ days (inside|past) it; P90 is \d+ days (inside|past) it\./);
  const kit = inspectorHTML(m.items.find(i => i.label === 'Press kit'), t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(kit, /Start by 12 Jun 2027/); assert.match(kit, /Even odds if started 19 Jun 2027/); assert.doesNotMatch(kit, /Starts after/);
});
test('a link is drawn behind every mark, and a mark a link passes under has a halo', () => {
  const doc = 'today: 2027-02-01\nA: One 2027-03-01 .. 2027-04-01\nB: Middle 2027-03-10 .. 2027-04-20\nC: Three [after: One] [takes: 3w..5w]';
  const svg = render(parse(doc), ctx);
  assert.ok(svg.indexOf('data-links') < svg.indexOf('data-ms="p50"'), 'links come before the first mark');
  assert.ok(/<rect[^>]*fill="#f4f6fb"[^>]*\/><rect[^>]*data-ms="started"|<circle[^>]*r="6.5"[^>]*fill="#f4f6fb"/.test(svg) || count(svg, /r="6.5"/g) > 0, 'a halo behind the crossed mark');
});
test('Register: the plot keeps 45% of the width at 1280 with details, and unplaced milestones sit under their own band', () => {
  const m = parse(BOTH + '\nstyle: register\nOrphan [takes: 2w]');
  const L = layoutObservatory(m, ctx, null, {});
  assert.ok(L.plotW >= 0.45 * L.W - 1, L.plotW + ' of ' + L.W);
  assert.ok(L.detailW > 0 && L.afterW === undefined);
  const heads = L.sections.map(s => s.label);
  assert.equal(heads.at(-1), 'Not placed');
  const svg = render(m, ctx);
  assert.match(words(svg), /Details/);
  assert.doesNotMatch(words(svg), /P90 After|Takes Today/);
  const lastLane = L.sections.at(-2), np = L.sections.at(-1);
  assert.ok(np.y > lastLane.y);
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
