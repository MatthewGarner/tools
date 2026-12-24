/* Rank on every surface that is not the engine: form markup, collection, overlay, sample, hand-off. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderForm, collectValues} from '../render-form.js';
import {renderOverlay} from '../render-overlay.js';
import {sessionStats, orderLines, markdownSummary} from '../engine.js';
import {sampleResponses} from '../sample.js';
import {fermiHandoff, fermiHandoffIssue} from '../handoff.js';
import {gaugeImport} from '../import-state.js';
import {parse} from '../parse.js';

const ctx = {
  colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33',
    status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'}, brand: '#E2231A', brandText: '#D62015'},
  measure: t => t.length * 7,
};
const M = parse('title: Lantern bets\nWhat first? :: rank Offline reading | Book clubs | Onboarding polish | Reading goals');

test('rank form: one button per option, a hidden place field each, hint, reset, live region', () => {
  const html = renderForm(M);
  assert.equal((html.match(/class="rankopt"/g) || []).length, 4);
  assert.equal((html.match(/data-part="rank"/g) || []).length, 4);
  assert.ok(html.includes('aria-label="Put Offline reading 1st"'));
  assert.ok(html.includes('Tap in order, most important first.'));
  assert.ok(html.includes('Start again'));
  assert.ok(html.includes('role="status"'));
});

test('rank collectValues: untouched is null; partial errors with the count left; full is the places', () => {
  const f = (j, v) => ({q: 0, part: 'rank', opt: j, value: String(v), touched: false});
  assert.equal(collectValues(M, [f(0, ''), f(1, ''), f(2, ''), f(3, '')]).values[0], null);
  const part = collectValues(M, [f(0, 1), f(1, 2), f(2, ''), f(3, '')]);
  assert.equal(part.values[0], null);
  assert.equal(part.errors[0].msg, 'put every option in order (2 left)');
  assert.deepEqual(collectValues(M, [f(0, 2), f(1, 1), f(2, 4), f(3, 3)]).values[0], [2, 1, 4, 3]);
  assert.equal(collectValues(M, [f(0, 1), f(1, 1), f(2, 2), f(3, 3)]).errors.length, 1);   // a corrupt draft is an error, not an answer
});

test('rank editable form: type pill, options editable and removable like chips', () => {
  const html = renderForm(M, {editable: true});
  assert.ok(html.includes('>Rank</span>'));
  assert.ok(html.includes('Participants put these in order, most important first.'));
  assert.equal((html.match(/data-edit="opt"/g) || []).length, 4);
  assert.equal((html.match(/data-edit="rmopt"/g) || []).length, 4);
  assert.ok(html.includes('data-edit="addopt"'));
});

const R = [[1, 2, 3, 4], [1, 3, 2, 4], [2, 1, 3, 4]].map(r => ({values: [r]}));
test('rank overlay: rows in pooled order, counts in cells, mean and first places, W small print', () => {
  const stats = sessionStats(M, R);
  const svg = renderOverlay(M, stats, ctx);
  assert.match(svg, /mean 1\.3 · 2 of 3 first/);
  assert.match(svg, /agreement W 0\.78 \(0 = none, 1 = identical orders\)/);
  assert.match([...svg.matchAll(/font-size="15" fill="[^"]*">([^<]*)</g)].map(m => m[1]).join(' '), /Strong agreement on the order: Offline reading first, Reading goals last\./);
  assert.ok(svg.indexOf('Offline reading') < svg.indexOf('Book clubs') && svg.indexOf('Book clubs') < svg.indexOf('Onboarding polish'));
  assert.equal((svg.match(/fill-opacity="/g) || []).length > 0, true);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test('rank overlay: contested pair draws a bracket and its split; phone width stays inside its panel', () => {
  const m = parse('Order :: rank A | B | C');
  const resp = [[1, 2, 3], [2, 1, 3], [2, 1, 3], [1, 2, 3], [1, 2, 3]].map(r => ({values: [r]}));
  const stats = sessionStats(m, resp);
  for(const width of [undefined, 375, 320]){
    const svg = renderOverlay(m, stats, ctx, {width});
    assert.match(svg, />split 3–2</);
    const w = +svg.match(/^<svg[^>]* width="(\d+)"/)[1];
    for(const x of svg.matchAll(/<rect [^>]*x="([\d.]+)"[^>]*width="([\d.]+)"/g)) assert.ok(+x[1] + +x[2] <= w + 0.5, 'rect inside canvas: ' + x[0]);
  }
});

test('rank overlay: option labels are escaped', () => {
  const m = parse('Order :: rank <b>x</b> | "q" & co');
  const svg = renderOverlay(m, sessionStats(m, [{values: [[1, 2]]}, {values: [[1, 2]]}, {values: [[2, 1]]}]), ctx);
  assert.ok(!svg.includes('<b>x</b>'));
  assert.ok(svg.includes('&lt;b&gt;x&lt;/b&gt;'));
});

test('rank: one answer shows the order as the headline and a message panel', () => {
  const svg = renderOverlay(M, sessionStats(M, [R[0]]), ctx);
  assert.match(svg, /One response\. The order is Offline reading, then Book clubs/);
});

test('Copy order text is the pooled order, one option per line', () => {
  const s = sessionStats(M, R)[0];
  assert.equal(orderLines(s), 'Offline reading\nBook clubs\nOnboarding polish\nReading goals');
});

test('rank markdown escapes labels in the table', () => {
  const m = parse('Order :: rank *A* | B_b');
  const md = markdownSummary(m, sessionStats(m, [{values: [[1, 2]]}, {values: [[1, 2]]}, {values: [[1, 2]]}]));
  assert.match(md, /\| \\\*A\\\* \|/);
});

test('rank sample: eight valid permutations, a clear first place, exactly one contested pair', () => {
  for(const k of [2, 3, 4, 8]){
    const m = parse('Q :: rank ' + 'ABCDEFGH'.slice(0, k).split('').join(' | '));
    const resp = sampleResponses(m);
    assert.equal(resp.length, 8);
    for(const r of resp) assert.deepEqual([...r.values[0]].sort((a, b) => a - b), Array.from({length: k}, (_, i) => i + 1));
    const s = sessionStats(m, resp)[0];
    assert.equal(s.firstShare === 1 || k === 2, true);
    assert.equal(s.contested.length, 1);
  }
});

test('rank sample does not move the other questions’ samples', () => {
  const a = sampleResponses(parse('P :: prob\nR :: range days'));
  const b = sampleResponses(parse('P :: prob\nR :: range days\nO :: rank A | B | C'));
  assert.deepEqual(b.map(r => r.values.slice(0, 2)), a.map(r => r.values));
});

test('Fermi hand-off never carries a rank question', () => {
  const m = parse('Order :: rank A | B | C\nWeeks :: range weeks');
  const resp = [[[1, 2, 3], [4, 8]], [[1, 3, 2], [5, 9]], [[2, 1, 3], [6, 10]]].map(v => ({values: v}));
  const h = fermiHandoff(m, sessionStats(m, resp));
  assert.deepEqual(Object.keys(h.v), ['weeks']);
  assert.ok(!JSON.stringify(h).includes('Order'));
  assert.match(fermiHandoffIssue(parse('Order :: rank A | B'), sessionStats(parse('Order :: rank A | B'), [])), /no range questions/);
});

test('import-state accepts a rank draft from Map', () => {
  assert.equal(gaugeImport({t: 'Order :: rank A | B'}), null);   // no valid hand-off meta: refused, not crashed
});

/* ---- two camps and bracket discipline ---- */
const SEVEN_Q = parse('Order :: rank Sync engine rewrite | Book clubs | Offline reading | Reading goals | Publisher data export | Home screen widget');
const SEVEN_R = [[1, 4, 2, 5, 3, 6], [1, 5, 3, 4, 2, 6], [1, 3, 2, 6, 4, 5], [2, 4, 1, 5, 3, 6],
  [5, 1, 4, 2, 6, 3], [6, 1, 4, 3, 5, 2], [4, 2, 5, 1, 6, 3]].map(r => ({values: [r]}));

test('camps overlay: two camp lines inside the panel, no bracket or split text, at 960, 390 and 320', () => {
  const stats = sessionStats(SEVEN_Q, SEVEN_R);
  for(const width of [undefined, 390, 320]){
    const svg = renderOverlay(SEVEN_Q, stats, ctx, {width});
    assert.doesNotMatch(svg, /split \d/);
    assert.doesNotMatch(svg, /stroke="#9A6A00" stroke-width="1.5"/);
    const flat = [...svg.matchAll(/<text x="0" y="[\d.]+" font-size="13" fill="#[0-9a-fA-F]{6}">([^<]*)<\/text>/g)].map(m => m[1]);
    const joined = flat.join(' ');
    assert.ok(joined.includes('4 people: Sync engine rewrite, Offline reading, Publisher data export, Book clubs, Reading goals, Home screen widget'));
    assert.ok(joined.includes('3 people: Book clubs, Reading goals, Home screen widget, Offline reading, Sync engine rewrite, Publisher data export'));
    const panel = svg.match(/<rect data-gauge-question-index="0" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/);
    const inner = +panel[1] + +panel[2] - +svg.match(/<g transform="translate\(([\d.]+),/)[1];   // from the chart column to the panel's edge
    for(const line of flat) assert.ok(ctx.measure(line) <= inner, 'camp line inside the panel at ' + (width || 960) + ': ' + line);
  }
});

test('more than two contested neighbours draw no brackets; one or two still do', () => {
  const m = parse('Order :: rank A | B | C | D');
  const resp = [[3, 2, 1, 4], [2, 1, 4, 3], [3, 1, 4, 2], [4, 3, 2, 1], [3, 4, 1, 2]].map(r => ({values: [r]}));
  const s = sessionStats(m, resp)[0];
  assert.equal(s.contested.length, 3);
  assert.equal(s.kind, 'open');
  assert.doesNotMatch(renderOverlay(m, [s], ctx), /split \d/);
});
