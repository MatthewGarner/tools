/* The verdict names the worst [before:] deadline: the author's written commitment outranks merge risk
   whenever it is below 90%, already gone, or there is no merge to report. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate} from '../parse.js';
import {observatoryPages} from '../observatory.js';
import {render, timelineVerdict, toMarkdown} from '../render.js';
import {deadlineSummary} from '../deadline.js';
import {markFigure} from '../../assets/verdict-core.js';

const T = parseDate('2027-02-01');
const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33',
  status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'}, brand: '#E2231A', brandText: '#D62015'},
  measure: t => t.length * 7, today: T, intent: 'native'};
const visible = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' | ');

const CHAIN = `today: 2027-02-01
Engineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]
Engineering: Offline reading [after: Sync engine] [takes: 6w..8w]
Engineering: QA [after: Offline reading] [takes: 3w]
App: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference] // took three weeks last time
App: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Publisher conference 2027-07-10 [fixed] [lead: 2w]`;
const START_BY = `today: 2027-02-01
App: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Publisher conference 2027-07-10 [fixed]
Build: Alpha 2027-03 .. 2027-04
Design: Beta 2027-03 .. 2027-05`;
/* every deadline comfortably met, and two ranged lanes so there is a merge to report */
const HEALTHY = `today: 2027-02-01
Build: Alpha 2027-03 .. 2027-04
Design: Beta 2027-03 .. 2027-05
Design: Polish [after: Beta] [takes: 1w..2w] [before: Launch]
Launch 2028-01-01 [fixed]`;

test('worst deadline leads, in the Deadlines list words, with its figure found first', () => {
  const v = timelineVerdict(parse(CHAIN), T);
  assert.equal(v.line, 'Store review: ≈ 85% to finish by 10 Jul 2027 (the day of Publisher conference).');
  assert.equal(v.fig, '85%');
  assert.equal(markFigure(v.line, v.fig)[1].t, '85%');
  assert.equal(v.line.indexOf(v.fig), v.line.indexOf('85%'));
  assert.match(v.rest, /Decision clock/);                    // the decision clock is demoted, not erased
});
test('a start-by date that has already passed leads; one still ahead does not outrank a merge', () => {
  const gone = timelineVerdict(parse('today: 2027-06-20\nPress kit [takes: 2w..3w] [before: Publisher conference by 1w]\nPublisher conference 2027-07-10 [fixed]'), parseDate('2027-06-20'));
  assert.equal(gone.line, 'Press kit: start by 12 Jun 2027 has passed (to finish 1 week before Publisher conference; the even-odds date, 19 Jun, has passed too).');
  assert.equal(gone.fig, '12 Jun 2027');
  const ahead = timelineVerdict(parse(START_BY), T);
  assert.match(ahead.line, /^Fixed: Publisher conference|^Merge risk/);
  assert.match(ahead.rest, /^1 deadline, start by 12 Jun 2027/);
});
test('a deadline already passed ranks worst of all', () => {
  const m = parse('today: 2027-02-01\nOps: A 2027-01-01 .. 2027-01-20 [before: Gate]\nOps: B 2027-03 .. 2027-04 [before: Gate]\nGate 2027-01-10 [fixed]\nDev: C 2027-03 .. 2027-05');
  const v = timelineVerdict(m, T);
  assert.match(v.line, /^A: deadline 10 Jan 2027 has passed \(the day of Gate\)\.$/);
  assert.equal(v.fig, '10 Jan 2027');
});
test('every deadline at 90% or above with a merge: merge leads, support says how many and the tightest', () => {
  const m = parse(HEALTHY), v = timelineVerdict(m, T);
  assert.ok(m.items.find(i => i.label === 'Polish').deadline.p >= 0.9);
  assert.match(v.line, /^(Merge risk: all|Fixed: Launch .*\. 2 ranged lanes)/);
  assert.match(v.rest, /^1 deadline, tightest (≈ |>)\d+%/);
});
test('no deadlines: the verdict is exactly what it was', () => {
  const v = timelineVerdict(parse('today: 2027-02-01\nBuild: Alpha 2027-03 .. 2027-04\nDesign: Beta 2027-03 .. 2027-05'), T);
  assert.match(v.line, /^Merge risk: all 2 ranged lanes/);
  assert.doesNotMatch(v.rest, /deadline/);
});
test('an authored verdict keeps its precedence and its clock receipt', () => {
  const v = timelineVerdict(parse('verdict: We are ready\n' + CHAIN), T);
  assert.equal(v.line, 'We are ready');
  assert.match(v.rest, /Decision clock/);
  assert.doesNotMatch(v.line + v.rest, /deadline|Store review: ≈/i);   // the merge-risk figure may now equal the deadline's: one chance
  assert.equal(timelineVerdict(parse('verdict: off\n' + CHAIN), T).line, '');
});
test('Markdown and Copy verdict (the same function) carry the deadline lead', () => {
  const m = parse(CHAIN), line = timelineVerdict(m, T).line;
  assert.equal(toMarkdown(m, null, '', T).split('\n')[2], '**' + line + '**');
  assert.match(toMarkdown(m, null, '', T), /Store review: ≈ 85% to finish by 10 Jul 2027/);
});
test('the board, narrow relayout and deck draw only an authored verdict, never the generated line', () => {
  const m = parse(CHAIN);
  for(const intent of ['live-wide', 'live-narrow', 'native'])
    assert.doesNotMatch(visible(render(m, {...ctx, intent, width: intent === 'live-narrow' ? 390 : undefined}, null, {intent})), /Merge risk|Store review: ≈|Decision clock/, intent);
  const a = parse('verdict: We are ready\n' + CHAIN);
  for(const intent of ['live-wide', 'live-narrow'])
    assert.match(visible(render(a, {...ctx, intent, width: intent === 'live-narrow' ? 390 : undefined}, null, {intent})), /We are ready/, intent);
  for(const p of observatoryPages(a, ctx).pages) assert.match(visible(p.svg), /We are ready/);
  for(const p of observatoryPages(m, ctx).pages) assert.doesNotMatch(visible(p.svg), /Merge risk|Store review: ≈|Decision clock/);
});
test('the Forecast analysis summary carries the count and the tightest figure', () => {
  assert.equal(deadlineSummary(parse(CHAIN), T), 'Forecast analysis: 2 deadlines, tightest 85%');
  assert.equal(deadlineSummary(parse('A: a 2027-03 .. 2027-04'), T), 'Forecast analysis');
  assert.equal(deadlineSummary(parse(START_BY), T), 'Forecast analysis: 1 deadline, start by 12 Jun 2027');
});

/* ---- a start-by date that has passed is said once, in the same words, on every surface ---- */
import {inspectorHTML} from '../inspector.js';
import {dueLines, deadlineSentences} from '../deadline.js';
import {timelineDeadlines} from '../render.js';

const KIT = (today, extra = '') => `today: ${today}\nApp: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]\nPublisher conference 2027-07-10 [fixed]${extra}`;
/* start by 12 Jun 2027, even odds 19 Jun 2027 */
const EVEN_AHEAD = KIT('2027-06-15'), BOTH_GONE = KIT('2027-06-25'), AHEAD = KIT('2027-02-01');
const day = s => parseDate(s);
const kit = src => { const m = parse(src); return {m, it: m.items.find(i => i.label === 'Press kit'), today: m.today}; };
const flat = svg => visible(svg).replace(/\s+\|\s+/g, ' ');   // a long line may wrap on a narrow page
const SAID = 'Start by 12 Jun 2027 has passed';

test('dueLines: a start-by already behind us says so; the even-odds date shows only if it is still ahead', () => {
  let k = kit(EVEN_AHEAD);
  assert.deepEqual(dueLines(k.it, k.today), [SAID, 'to finish 1 week before Publisher conference', '19 Jun still gives even odds']);
  k = kit(BOTH_GONE);
  assert.deepEqual(dueLines(k.it, k.today), [SAID, 'to finish 1 week before Publisher conference', 'even-odds date 19 Jun has passed too']);
  k = kit(AHEAD);
  assert.deepEqual(dueLines(k.it, k.today), ['Start by 12 Jun 2027', 'to finish 1 week before Publisher conference', '19 Jun gives even odds']);
});
test('Deadlines list and verdict use the same sentence', () => {
  const k = kit(BOTH_GONE);
  const s = 'Press kit: start by 12 Jun 2027 has passed (to finish 1 week before Publisher conference; the even-odds date, 19 Jun, has passed too).';
  assert.deepEqual(timelineDeadlines(k.m, k.today), [s]);
  assert.equal(timelineVerdict(k.m, k.today).line, s);
  assert.equal(deadlineSentences(kit(EVEN_AHEAD).m, day('2027-06-15'))[0], 'Press kit: start by 12 Jun 2027 has passed (to finish 1 week before Publisher conference; 19 Jun still gives even odds).');
});
test('inspector says it passed', () => {
  const k = kit(BOTH_GONE), t = inspectorHTML(k.it, k.today).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(t, /Start by 12 Jun 2027 has passed/);
  assert.match(t, /Even odds if started 19 Jun 2027 has passed too/);
  assert.doesNotMatch(inspectorHTML(kit(AHEAD).it, day('2027-02-01')), /has passed/);
});
test('wide board, narrow relayout, Register, Copy PNG and deck say it in the same words', () => {
  for(const src of [BOTH_GONE + '\nstyle: field', BOTH_GONE + '\nstyle: register']){
    const m = parse(src);
    for(const intent of ['live-wide', 'live-narrow', 'native'])
      assert.match(flat(render(m, {...ctx, intent, today: m.today, width: intent === 'live-narrow' ? 390 : undefined}, null, {intent})), /Start by 12 Jun 2027 has passed to finish 1 week before Publisher conference even-odds date 19 Jun has passed too/, intent + ' ' + src.slice(-8));
    const pages = observatoryPages(m, {...ctx, today: m.today}).pages;
    assert.ok(pages.length);
    for(const p of pages) assert.match(flat(p.svg), /Start by 12 Jun 2027 has passed/, 'deck page');
  }
  const ahead = parse(AHEAD);
  assert.match(flat(render(ahead, {...ctx, today: ahead.today}, null, {intent: 'live-wide'})), /Start by 12 Jun 2027 to finish/);
});
test('Markdown says it too', () => {
  const k = kit(BOTH_GONE);
  assert.match(toMarkdown(k.m, null, '', k.today), /Start by 12 Jun 2027 has passed; to finish 1 week before Publisher conference; even-odds date 19 Jun has passed too/);
});

/* ---- the Deadlines list is worst first by the verdict's own ranking: gone, then lowest chance, then start-bys ahead ---- */
test('Deadlines list: a passed deadline or start-by leads, whether or not the milestone has a duration', () => {
  const m = parse(`today: 2027-06-25
Engineering: QA 2027-05-18 .. 2027-07-05 [before: Publisher conference by 2w]
Marketing: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]
Marketing: Landing page [takes: 1w..2w] [before: Publisher conference by 3w]
Marketing: Trailer [takes: 1w] [before: Publisher conference]
Publisher conference 2027-07-10 [fixed]`);
  const names = timelineDeadlines(m, m.today).map(s => s.split(':')[0]);
  assert.deepEqual(names, ['Press kit', 'Landing page', 'QA', 'Trailer']);
});
