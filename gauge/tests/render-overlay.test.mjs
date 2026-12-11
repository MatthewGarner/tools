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
  assert.ok(s.includes('DISCUSS'));
  assert.ok(s.includes('median'));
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
  assert.ok(s.includes('overlap'));
  assert.ok(s.includes('ALIGNED'));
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
  assert.ok(one.includes('1 response ·'));       // singular, not "1 responses"
  assert.ok(!one.includes('1 responses'));
  const two = renderOverlay(m, sessionStats(m, [{values: [50]}, {values: [60]}]), ctx);
  assert.ok(two.includes('2 responses ·'));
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
test('chips panel: bar + share per option, both winner pills, XML-decodable', () => {
  const model = parse('Pick :: chips Acme | BuildCo');
  const stats = sessionStats(model, [{values: [[60, 40]]}, {values: [[55, 45]]}, {values: [[0, 100]]}]);
  const svg = renderOverlay(model, stats, ctx);
  ook(svg.includes('Acme') && svg.includes('BuildCo'));
  ook(/FIRST CHOICES/.test(svg));                    // stated pill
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

/* the verdict block is the only text at 24px wide / 17px narrow in this overlay —
   every other label here is 15px or smaller, so the size alone identifies it */
const countVerdictLines = (s, size) => (s.match(new RegExp('font-size="' + size + '"', 'g')) || []).length;
test('narrow: the verdict wraps to multiple lines instead of truncating', () => {
  assert.equal(countVerdictLines(svg(), 24), 1);
  ook(countVerdictLines(narrowSvg(), 17) >= 2, 'verdict wraps at 360');
  assert.equal(countVerdictLines(narrowSvg(), 24), 0, 'narrow drops to the 17px size');
});

test('the in-SVG verdict is the Swiss 6b block: ink line with no label above it, ONE brand figure', () => {
  const s = svg();
  ook(!s.includes('VERDICT'), 'no label above the verdict');
  ook(s.includes("letter-spacing=\"-0.36\""), 'absolute -0.36px tracking on the 24px line');
  // exactly one run in brandText, and it is the key figure — never the whole line
  const figs = s.match(/<tspan class="vfig" fill=\"#D62015\">([^<]*)<\/tspan>/g) || [];
  assert.equal(figs.length, 1);
  assert.equal(figs[0], "<tspan class=\"vfig\" fill=\"#D62015\">" + verdictOf(sessionStats(M, RESP)).fig + '</tspan>');
  ook(s.includes("font-size=\"24\" font-weight=\"700\" letter-spacing=\"-0.36\" fill=\"#222\""),
    'the verdict line itself is INK, not accent — red discipline');
  ook(!s.includes("font-size=\"24\" font-weight=\"700\" letter-spacing=\"-0.36\" fill=\"#08c\""),
    'the old wholly-accent verdict is gone');
});

test('verdict brandText falls back to ink when a ctx predates the token', () => {
  const bare = {colors: {...ctx.colors}, measure: ctx.measure};
  delete bare.colors.brandText;   // a ctx from before the token existed
  const s = renderOverlay(M, sessionStats(M, RESP), bare);
  ook(!s.includes('undefined'), 'no undefined fill leaks into the export');
  ook(s.includes("<tspan class=\"vfig\" fill=\"#222\">"), 'the figure falls back to ink');
});

test('narrow: panel headlines wrap to multiple 13px lines', () => {
  const count13 = s => (s.match(/font-size="13"/g) || []).length;
  ook(count13(narrowSvg()) > count13(svg()), 'headlines gained wrap lines');
});

test('narrow: question titles use the full width (more chars per line than the pill-reserved wide head would allow at 360)', () => {
  // a long question at 360: wide reserve (cw-110) would leave 122px; narrow wraps at full cw (304)
  const m = parse('A question title that runs long enough to need the whole panel width on a phone :: prob');
  const s = renderOverlay(m, sessionStats(m, [{values: [40]}, {values: [60]}]), ctx, {width: 360});
  const lines = [...s.matchAll(/font-size="15"[^>]*>([^<]+)</g)].map(x => x[1]);
  ook(lines.length >= 2, 'title wrapped');
  ook(lines.every(t => t.length * 7 <= 304 + 7), 'every line fits the narrow content width');
});

test('narrow: no anchor x beyond the narrow width, none negative', () => {
  const s = narrowSvg();
  const xs = [...s.matchAll(/\s(?:x|x1|x2|cx)="(-?[\d.]+)"/g)].map(m => +m[1]);
  ook(xs.length > 20, 'found coordinates');
  ook(Math.max(...xs) <= 360, 'max x ' + Math.max(...xs));
  ook(Math.min(...xs) >= 0, 'min x ' + Math.min(...xs));
  wellFormed(s);
});

test('narrow chips: label line carries share + first choices; FIRST CHOICES on its own row', () => {
  const model = parse('Pick :: chips Acme | BuildCo');
  const stats = sessionStats(model, [{values: [[60, 40]]}, {values: [[55, 45]]}, {values: [[0, 100]]}]);
  const s = renderOverlay(model, stats, ctx, {width: 360});
  ook(/FIRST CHOICES/.test(s));
  ook(s.includes('% · '), 'share and votes merged into the label line');
  ook(s.includes('first choice'));
  wellFormed(s);
});

test('narrow delphi: pill gets its own header row, count line wraps, well-formed', async () => {
  const {mergeFinal, delphiStats} = await import('../engine.js');
  const r1 = [{who: 'a', values: [80, [4, 8]]}, {who: 'b', values: [30, [6, 12]]}, {who: 'c', values: [55, [5, 9]]}];
  const r2 = [{who: 'a', values: [60, [5, 8]]}, {who: 'b', values: [45, [6, 10]]}];
  const opts = {delphi: delphiStats(M, r1, r2), round1: sessionStats(M, r1)};
  const stats = sessionStats(M, mergeFinal(r1, r2));
  const wide = renderOverlay(M, stats, ctx, opts);
  const narrow = renderOverlay(M, stats, ctx, {...opts, width: 360});
  for(const s of [wide, narrow]){ ook(s.includes('DELPHI ROUND 2')); wellFormed(s); }
  const count12 = s => (s.match(/font-size="12"/g) || []).length;
  ook(count12(narrow) > count12(wide), 'delphi count line wraps on narrow');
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
  const band = 'letter-spacing="-0.36"';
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
    const lines = [...s.matchAll(/<text x="\d+" y="[\d.]+" font-family="[^"]*" font-size="22" font-weight="700"[^>]*>([^<]*)</g)].map(x => x[1]);
    assert.equal(lines.length, 4, 'four title lines, not ' + lines.length);
    assert.match(lines[3], /…$/);
  }
});

test('palette: and accent: set the chart colours; without them the chart keeps the page colours', () => {
  const SRC = 'names: on\nShip by Q3 :: prob\nWeeks to migrate :: range weeks';
  const draw = (head, c = ctx) => { const m = parse(head + SRC); return renderOverlay(m, sessionStats(m, RESP), c); };
  assert.ok(draw('').includes('#08c') && draw('').includes('fill="#f7f8f6"'), 'no palette: the page accent on the page paper');
  const ocean = draw('palette: ocean\n');
  assert.ok(ocean.includes('#1F4FD8') && !ocean.includes('#08c'), 'palette: ocean replaces the page accent');
  assert.ok(!ocean.includes('fill="#f7f8f6"'), 'the paper takes the palette wash');
  assert.ok(draw('palette: ocean\n', {...ctx, dark: true}).includes('#7C97FF'), 'dark theme takes the dark hue');
  const hex = draw('accent: #2F7D4F\n');
  assert.ok(hex.includes('#2F7D4F') && !hex.includes('#08c'), 'accent: replaces the page accent');
});
