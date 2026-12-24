import {chartColors} from '../../assets/accent.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderOverlay} from '../render-overlay.js';
import {sessionStats, verdictOf, markdownSummary} from '../engine.js';
import {parse} from '../parse.js';

const ctx = {
  colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c',
    bg: '#f7f8f6', err: '#b33',
    status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'},
    brand: '#E2231A', brandText: '#D62015'},
  measure: t => t.length * 7,
};
const M = parse('title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
const RESP = [
  {values: [80, [4, 8]], name: 'Ana'},
  {values: [75, [6, 12]], name: 'Ben'},
  {values: [20, [5, 9]], name: 'Cy'},
  {values: [15, [30, 50]], name: 'Di'},
];
const svg = () => renderOverlay(M, sessionStats(M, RESP), ctx);

test('valid SVG with integer dimensions', () => {
  const s = svg();
  assert.match(s, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="960" height="\d+"/);
  assert.ok(s.endsWith('</svg>'));
});

test('header carries title, verdict, response count', () => {
  const s = svg();
  assert.ok(s.includes('Q3 review'));
  assert.ok(/discuss/i.test(s));            // verdict names discussion items
  assert.ok(s.includes('4 responses'));
});

test('headlines and pills present per question', () => {
  const s = svg();
  assert.ok(s.includes('The group splits:'));
  assert.ok(s.includes('>Discuss<'));
  assert.ok(s.includes('Median'));
});

test('named rows are labelled; anonymous are not', () => {
  assert.ok(svg().includes('Ana'));
  const anon = parse('Weeks :: range weeks');
  const s = renderOverlay(anon, sessionStats(anon, RESP.map(r => ({values: [r.values[1]]}))), ctx);
  assert.ok(!s.includes('Ana'));
});

test('overlap band labelled when a common zone exists', () => {
  const m = parse('Weeks :: range weeks');
  const agree = [{values: [[4, 8]]}, {values: [[5, 9]]}, {values: [[3, 7]]}];
  const s = renderOverlay(m, sessionStats(m, agree), ctx);
  assert.ok(s.includes('Everyone includes'));
  assert.ok(s.includes('>Aligned<'));
});

test('empty and single-response panels degrade to a message', () => {
  const m = parse('A :: prob');
  const s0 = renderOverlay(m, sessionStats(m, []), ctx);
  assert.ok(s0.includes('No responses yet.'));
  const s1 = renderOverlay(m, sessionStats(m, [{values: [50]}]), ctx);
  assert.ok(s1.includes('One response'));
});

test('question text and names are escaped', () => {
  const m = parse('a <b> :: prob');
  const s = renderOverlay(m, sessionStats(m, [{values: [50]}]), ctx);
  assert.ok(!s.includes('<b>'));
});

test('header pluralizes the response count', () => {
  const m = parse('A :: prob');
  const one = renderOverlay(m, sessionStats(m, [{values: [50]}]), ctx);
  assert.ok(one.includes('1 response to 1 question.'));       // singular, not "1 responses"
  assert.ok(!one.includes('1 responses'));
  const two = renderOverlay(m, sessionStats(m, [{values: [50]}, {values: [60]}]), ctx);
  assert.ok(two.includes('2 responses to 1 question.'));
});

test('deterministic: same inputs, identical string', () => {
  assert.equal(svg(), svg());
});

/* ---- chips reveal panel ---- */
const ook = assert.ok;
function wellFormed(svg){
  ook(svg.startsWith('<svg') && svg.trimEnd().endsWith('</svg>'), 'svg envelope');
  ook((svg.match(/"/g) || []).length % 2 === 0, 'balanced attribute quotes');
  ook(!/\bNaN\b|\bundefined\b/.test(svg), 'no NaN/undefined');
}
test('chips panel: bar + share per option, both winners named, XML-decodable', () => {
  const model = parse('Pick :: chips Acme | BuildCo');
  const stats = sessionStats(model, [{values: [[60, 40]]}, {values: [[55, 45]]}, {values: [[0, 100]]}]);
  const svg = renderOverlay(model, stats, ctx);
  ook(svg.includes('Acme') && svg.includes('BuildCo'));
  ook(svg.includes('first choices, the most'));       // stated winner
  ook((svg.match(/first choice/g) || []).length >= 1);
  ook(!svg.includes('NaN'));
  wellFormed(svg);
});

test('chips panel escapes hostile option labels', () => {
  const model = parse('Pick :: chips <img src=x> | B');
  const svg = renderOverlay(model, sessionStats(model, [{values: [[60, 40]]}, {values: [[50, 50]]}]), ctx);
  ook(!svg.includes('<img'));
});

/* ---- narrow (phone) relayout — opts.width < 520 ---- */
const narrowSvg = (w = 360) => renderOverlay(M, sessionStats(M, RESP), ctx, {width: w});

test('narrow: svg takes the given width; floor-clamped; opts without width stays wide', () => {
  assert.match(narrowSvg(), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="360" height="\d+" viewBox="0 0 360 /);
  assert.match(narrowSvg(120), /^<svg [^>]*width="300"/);       // MIN_W floor
  assert.equal(renderOverlay(M, sessionStats(M, RESP), ctx, {}), svg());
});

/* the verdict is the only text at 42px wide / 28px narrow, so the size alone identifies it */
const countVerdictLines = (s, size) => (s.match(new RegExp('font-size="' + size + '"', 'g')) || []).length;
test('narrow: the verdict wraps to multiple lines instead of truncating', () => {
  assert.equal(countVerdictLines(svg(), 42), 1);
  ook(countVerdictLines(narrowSvg(), 28) >= 2, 'verdict wraps at 360');
  assert.equal(countVerdictLines(narrowSvg(), 42), 0, 'narrow drops to the 28px size');
});

test('the verdict is a single house display line with only the key quantity accented', () => {
  const s = svg(), colors = chartColors({}, ctx);
  assert.doesNotMatch(s, /VERDICT/);
  const figs = [...s.matchAll(/<tspan class="vfig" fill="([^"]+)"[^>]*>([^<]*)<\/tspan>/g)];
  assert.equal(figs.length, 1);
  assert.equal(figs[0][1], colors.brandText);
  assert.equal(figs[0][2], verdictOf(sessionStats(M, RESP)).fig);
  assert.ok(s.includes(`font-size="42" font-weight="400" letter-spacing="-0.63" fill="${colors.ink}"`));
});

test('the house accent stays readable when a host supplies no brand colour', () => {
  const bare = {colors: {...ctx.colors}, measure: ctx.measure};
  delete bare.colors.brandText;
  const s = renderOverlay(M, sessionStats(M, RESP), bare);
  assert.doesNotMatch(s, /undefined/);
  assert.ok(s.includes(`<tspan class="vfig" fill="${chartColors({}, bare).brandText}"`));
});

test('narrow: the question, its status and its headline stack above the chart', () => {
  const at = (s, text) => +s.match(new RegExp('y="([\\d.]+)"[^>]*>' + text))[1];
  const plot = s => +s.match(/<g transform="translate\([\d.]+,([\d.]+)\)"/)[1];
  ook(plot(narrowSvg()) > at(narrowSvg(), 'The group splits'), 'the chart starts below the headline on a phone');
  ook(plot(svg()) < at(svg(), 'The group splits'), 'the chart sits beside the headline when there is room');
});

test('narrow: a long question wraps inside the phone width', () => {
  const m = parse('A question title that runs long enough to need the whole panel width on a phone :: prob');
  const s = renderOverlay(m, sessionStats(m, [{values: [40]}, {values: [60]}]), ctx, {width: 360});
  const lines = [...s.matchAll(/font-size="24"[^>]*>([^<]+)</g)].map(x => x[1]);
  ook(lines.length >= 2, 'title wrapped');
  ook(lines.every(t => ctx.measure(t, '400 24px serif') <= 328), 'every line fits the narrow content width');
});

test('narrow: no anchor x beyond the narrow width, none negative', () => {
  const s = narrowSvg();
  const xs = [...s.matchAll(/\s(?:x|x1|x2|cx)="(-?[\d.]+)"/g)].map(m => +m[1]);
  ook(xs.length > 20, 'found coordinates');
  ook(Math.max(...xs) <= 360, 'max x ' + Math.max(...xs));
  ook(Math.min(...xs) >= 0, 'min x ' + Math.min(...xs));
  wellFormed(s);
});

test('narrow chips: label line carries share + first choices; the most first choices named in words', () => {
  const model = parse('Pick :: chips Acme | BuildCo');
  const stats = sessionStats(model, [{values: [[60, 40]]}, {values: [[55, 45]]}, {values: [[0, 100]]}]);
  const s = renderOverlay(model, stats, ctx, {width: 360});
  ook(s.includes('first choices, the most'));
  ook(s.includes('% · '), 'share and votes merged into the label line');
  ook(s.includes('first choice'));
  wellFormed(s);
});

test('narrow delphi: the round is named, count line wraps, well-formed', async () => {
  const {mergeFinal, delphiStats} = await import('../engine.js');
  const r1 = [{who: 'a', values: [80, [4, 8]]}, {who: 'b', values: [30, [6, 12]]}, {who: 'c', values: [55, [5, 9]]}];
  const r2 = [{who: 'a', values: [60, [5, 8]]}, {who: 'b', values: [45, [6, 10]]}];
  const opts = {delphi: delphiStats(M, r1, r2), round1: sessionStats(M, r1)};
  const stats = sessionStats(M, mergeFinal(r1, r2));
  const wide = renderOverlay(M, stats, ctx, opts);
  const narrow = renderOverlay(M, stats, ctx, {...opts, width: 360});
  for(const s of [wide, narrow]){ ook(s.includes('Delphi round 2.')); wellFormed(s); }
  const count14 = s => (s.match(/font-size="14"/g) || []).length;
  ook(count14(narrow) > count14(wide), 'delphi count line wraps on narrow');
});

test('narrow: deterministic', () => {
  assert.equal(narrowSvg(), narrowSvg());
});

/* ---------- `verdict:` (2026-07-31) ----------
   gauge carries FOUR verdict mirrors — the SVG band, the facilitator console
   headline, the composer's on-screen headline, and markdownSummary (itself wired
   to three separate copy buttons). Review found two of them bypassing the key, so
   all of them are pinned here. */
test('verdict: off drops the band from the exported overlay', () => {
  const off = parse('verdict: off\n' + 'title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
  const band = 'letter-spacing="-0.63"';
  assert.ok(!renderOverlay(off, sessionStats(off, RESP), ctx).includes(band));
  const on = parse('title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
  assert.ok(renderOverlay(on, sessionStats(on, RESP), ctx).includes(band), 'the same document with no verdict key draws the band');
});

test('verdict: <text> replaces the band line, keeping the anatomy', () => {
  const auth = parse('verdict: The room is split on shipping\n' + 'title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
  const svg = renderOverlay(auth, sessionStats(auth, RESP), ctx);
  assert.ok(!svg.includes('VERDICT'));
  assert.ok(svg.includes('The room is split on shipping'));
});

test('verdict: reaches markdownSummary — one summary feeds THREE copy buttons', () => {
  const off = parse('verdict: off\n' + 'title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
  const mdOff = markdownSummary(off, sessionStats(off, RESP));
  assert.ok(!/\*\*(Broad|No consensus|Divergent)/.test(mdOff), mdOff.split('\n').slice(0, 3).join(' | '));
  const auth = parse('verdict: The room is split\n' + 'title: Q3 review\nnames: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks');
  assert.ok(markdownSummary(auth, sessionStats(auth, RESP)).includes('**The room is split**'));
});

test('a very long title is cut at four lines with an ellipsis', () => {
  for(const title of ['Long title words '.repeat(400), 'W'.repeat(20000)]){
    const m = parse('title: ' + title + '\nShip by Q3 :: prob');
    const s = renderOverlay(m, sessionStats(m, RESP), ctx);
    const lines = [...s.matchAll(/<text data-title-line="" x="\d+" y="[\d.]+" font-family="[^"]*" font-size="26" font-weight="400"[^>]*>([^<]*)</g)].map(x => x[1]);
    assert.equal(lines.length, 4, 'four title lines, not ' + lines.length);
    assert.match(lines[3], /…$/);
  }
});

test('a palette or accent replaces House, regardless of host colours', () => {
  const SRC = 'names: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks';
  const draw = (head, c = ctx) => { const m = parse(head + SRC); return renderOverlay(m, sessionStats(m, RESP), c); };
  assert.equal(draw(''), draw('palette: house\n'));
  assert.equal(draw(''), draw('', {...ctx, colors: {...ctx.colors, bg:'#ff0000', accent:'#ff0000'}}));
  const ocean = draw('palette: ocean\n');
  assert.ok(ocean.includes('#1F4FD8') && !ocean.includes('#08c'), 'palette: ocean replaces the page accent');
  assert.ok(!ocean.includes('fill="#f7f8f6"'), 'the paper takes the palette wash');
  assert.ok(draw('palette: ocean\n', {...ctx, dark: true}).includes('#7C97FF'), 'dark theme takes the dark hue');
  const hex = draw('accent: #2F7D4F\n');
  assert.ok(hex.includes('#2F7D4F') && !hex.includes('#08c'), 'accent: replaces the page accent');
});
