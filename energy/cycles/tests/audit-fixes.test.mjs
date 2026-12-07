/* Energy audit 2026-12: the false sentences, refused-but-reasonable input and missing warnings
   found in /cycles (items C1-C11). Each test names the audit item it pins. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse, complete} from '../parse.js';
import {simulate, verdict, thresholdFigure, fmtUnit, fmtPrice, RUN} from '../engine.js';
import * as engine from '../engine.js';
const LEAVES_OUT = engine.LEAVES_OUT || [];
import {render, toMarkdown} from '../render.js';
import {editField} from '../edit-targets.js';

const DOC = `battery: 50MW / 100MWh
spread: 30..110
charge: 50..90
drift: -4..0 %/yr
rte: 85..88%
fade: 0.003..0.006 %/cycle
calendar: 1.0..1.8 %/yr
cycles: 5475 over 15yr`;
const swap = (line, to) => DOC.split('\n').map(l => l.startsWith(line) ? to : l).join('\n');
const without = key => DOC.split('\n').filter(l => !l.startsWith(key)).join('\n');
const N = {seed: 1, n: 400};
const ctx = {colors: {bg: '#fff', card: '#fff', ink: '#111', muted: '#666', border: '#ccc', accent: '#c05621', err: '#b00', ok: '#080'},
  measure: (t) => String(t).length * 6.5, dark: false};
const flat = svg => svg.replace(/<[^>]+>/g, '');   // the pill's numbers and suffix are separate <text> runs
const has = (m, re) => m.warnings.some(w => re.test(w));

/* ---------- C1 ---------- */
test('C1: a zero warranty budget prints no price, says no cycles are allowed, and draws no threshold', () => {
  const m = parse(swap('cycles', 'cycles: 0 over 15yr'));
  const out = simulate(m, N);
  const line = verdict('threshold', out);
  assert.equal(line, 'No cycles are allowed: the warranty budget is 0 over 15 years.');
  assert.equal(thresholdFigure(out), '');
  const svg = render(m, out, ctx);
  for(const bit of ['days a year clear', 'don’t cycle', 'whisker', 'binds in yr 1', '£257'])
    assert.ok(!svg.includes(bit), 'picture still shows: ' + bit);
  assert.ok(svg.includes('No cycles are allowed'), 'the verdict is on the canvas');
  const md = toMarkdown(m, out);
  assert.ok(!/Cycle price in year 1|Days clearing|Binding in year 1/.test(md), md);
  assert.ok(md.includes('No cycles are allowed'));
});

test('C1: one year reads "1 year"', () => {
  const m = parse(swap('cycles', 'cycles: 0 over 1yr'));
  assert.equal(verdict('threshold', simulate(m, N)), 'No cycles are allowed: the warranty budget is 0 over 1 year.');
});

/* ---------- C2 ---------- */
test('C2: "N% over M cycles" is per-cycle fade N/M percent, and prints back as written', () => {
  const m = parse(swap('fade', 'fade: 20% over 6000 cycles'));
  assert.deepEqual(m.warnings, []);
  assert.ok(Math.abs(m.fade.lo - 0.20 / 6000) < 1e-15 && m.fade.hi === m.fade.lo);
  const svg = render(m, simulate(m, N), ctx);
  assert.ok(svg.includes('20% over 6000 cycles'), 'pill prints the line as written');
  const r = parse(swap('fade', 'fade: 18..22% over 6000 cycles'));
  assert.deepEqual(r.warnings, []);
  assert.ok(Math.abs(r.fade.lo - 0.18 / 6000) < 1e-15 && Math.abs(r.fade.hi - 0.22 / 6000) < 1e-15);
  assert.ok(flat(render(r, simulate(r, N), ctx)).includes('18..22% over 6000 cycles'));
});

test('C2: "N% at M cycles" is capacity RETAINED, per-cycle fade (100-N)/M percent', () => {
  const m = parse(swap('fade', 'fade: 80% at 6000 cycles'));
  assert.deepEqual(m.warnings, []);
  assert.ok(Math.abs(m.fade.lo - 0.20 / 6000) < 1e-15, String(m.fade.lo));
  const r = parse(swap('fade', 'fade: 78..82% at 6000 cycles'));
  assert.ok(Math.abs(r.fade.lo - 0.18 / 6000) < 1e-15 && Math.abs(r.fade.hi - 0.22 / 6000) < 1e-15, JSON.stringify(r.fade));
  assert.ok(flat(render(r, simulate(r, N), ctx)).includes('78..82% at 6000 cycles'));
  const same = parse(swap('fade', 'fade: 20% over 6000 cycles'));
  assert.equal(m.fade.lo, same.fade.lo, 'the two readings agree on the same fade');
});

test('C2: "full cycles" and a singular "cycle" are read too; an on-canvas edit keeps the form', () => {
  assert.ok(Math.abs(parse(swap('fade', 'fade: 20% over 6000 full cycles')).fade.lo - 0.20 / 6000) < 1e-15);
  assert.equal(editField('fade: 18..22% over 6000 cycles', 'fadeHi', '25'), 'fade: 18..25% over 6000 cycles');
  assert.equal(editField('fade: 20% over 6000 cycles', 'fadeLo', '15'), 'fade: 15% over 6000 cycles');
  assert.equal(editField('fade: 78..82% at 6000 cycles', 'fadeLo', '75'), 'fade: 75..82% at 6000 cycles');
});

test('C2: the old per-cycle reading no longer swallows the new wording', () => {
  const m = parse(swap('fade', 'fade: 20% over 6000 cycles'));
  assert.ok(!has(m, /unrecognised unit/));
  assert.ok(m.fade.hi < 1e-4, 'not 20% per cycle');
});

/* ---------- C3 ---------- */
test('C3: an unrecognised unit means the line is not used, the warning says so and names the accepted forms', () => {
  const m = parse(swap('spread', 'spread: 0.03k..0.11k'));
  assert.equal(m.spread, null);
  assert.ok(m.unreadable.includes('spread') && !m.missing.includes('spread'));
  assert.ok(!complete(m));
  const w = m.warnings.find(x => /spread: unrecognised unit/.test(x));
  assert.ok(w, m.warnings.join('|'));
  assert.match(w, /The tool does not use this line/);
  assert.match(w, /£\/MWh/);
  assert.match(w, /£\/kWh/);
});

test('C3: every numeric key refuses an unknown unit; optional keys fall back to their default, required ones go missing', () => {
  const bad = {spread: 'spread: 30..110 k', charge: 'charge: 50..90 k', drift: 'drift: -4..0 per yr',
    rte: 'rte: 85..88 pct', fade: 'fade: 0.003..0.006 per cycle', calendar: 'calendar: 1..1.8 per yr'};
  for(const [key, line] of Object.entries(bad)){
    const m = parse(swap(key, line));
    assert.ok(has(m, new RegExp(key + ': unrecognised unit')), key + ' warned: ' + m.warnings.join('|'));
    assert.ok(has(m, /The tool does not use this line/), key + ' says the line is not used');
    if(key === 'charge') assert.ok(m.chargeDefaulted, 'charge falls back to its 45% default');
    else if(key === 'drift') assert.equal(m.drift, null);
    else assert.ok(m.unreadable.includes(key), key + ' is on a line that cannot be used: unreadable, not missing');
  }
  for(const key of ['second', 'discount']){
    const m = parse(DOC + '\n' + key + ': 40..60 per yr');
    assert.equal(m[key] === null || (key === 'discount' && m.discount.lo === 0.08), true, key + ' not used');
    assert.ok(has(m, new RegExp(key + ': unrecognised unit')));
  }
  const aug = parse(DOC + '\naugment: 120..180 per kWh');
  assert.equal(aug.augment, null);
  assert.ok(has(aug, /augment: unrecognised unit/));
});

test('C3: units that were already accepted still are, with no change of meaning', () => {
  assert.deepEqual(parse(swap('spread', 'spread: 0.03..0.11 £/kWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('spread', 'spread: 30..110 £/MWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('spread', 'spread: 30..110 GBP/MWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('spread', 'spread: 30..110 /MWh')).spread, {lo: 30, hi: 110});
  /* calendar '%/cycle' was accepted only because every percent key shared one unit list; it now warns (energy faults 2026-12) */
  for(const u of ['%', '%/yr', '% / year'])
    assert.deepEqual(parse(swap('calendar', 'calendar: 1..1.8 ' + u)).warnings.filter(w => /unit/.test(w)), [], u);
  assert.deepEqual(parse(swap('rte', 'rte: 85..88')).rte, {lo: 0.85, hi: 0.88});
});

/* ---------- C4 ---------- */
test('C4: £ on the numbers, years spelled out, GW and GWh', () => {
  assert.deepEqual(parse(swap('spread', 'spread: £30..£110')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('charge', 'charge: £50..£90')).charge, {lo: 50, hi: 90});
  assert.deepEqual(parse(swap('spread', 'spread: £30..£110/MWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('spread', 'spread: £0.03..£0.11 £/kWh')).spread, {lo: 30, hi: 110});
  for(const u of ['15 years', '15yrs', '15 year', '15yr', '15 Years'])
    assert.deepEqual(parse(swap('cycles', 'cycles: 6000 over ' + u)).cycles, {budget: 6000, years: 15}, u);
  const g = parse(swap('battery', 'battery: 0.05GW / 0.1GWh'));
  assert.deepEqual(g.battery, {mw: 50, mwh: 100});
  assert.deepEqual(g.warnings, []);
  assert.deepEqual(parse(swap('battery', 'battery: 0.05 GW / 100 MWh')).battery, {mw: 50, mwh: 100});
  assert.equal(parse(swap('battery', 'battery: 1.5/day')).battery, null);
  assert.ok(has(parse(swap('cycles', 'cycles: 1.5 sometimes')), /cycles must be like "6000 over 15yr"/), 'a line that is not a warranty still gets the old message');
});

test('C4: an on-canvas edit of a GW line converts the typed MW back to the unit written', () => {
  assert.equal(editField('battery: 0.05GW / 0.1GWh', 'mw', '60'), 'battery: 0.06GW / 0.1GWh');
  assert.equal(editField('battery: 0.05GW / 0.1GWh', 'mwh', '120'), 'battery: 0.05GW / 0.12GWh');
  assert.equal(editField('battery: 50MW / 100MWh', 'mw', '60'), 'battery: 60MW / 100MWh');
});

/* ---------- C5 ---------- */
test('C5: a spread below 0 is refused with a warning that says why; no efficiency-penalty warning', () => {
  const m = parse(swap('spread', 'spread: -20..60'));
  assert.equal(m.spread, null);
  assert.ok(m.unreadable.includes('spread'));
  const w = m.warnings.find(x => /spread/.test(x));
  assert.match(w, /below 0/);
  assert.match(w, /gap between its (high|highest) and (low|lowest) price/);
  assert.ok(!has(m, /efficiency penalty/));
});

/* ---------- C6 ---------- */
test('C6: spread 0..0 says there is no spread to earn, and makes no claim about wear', () => {
  const m = parse(swap('spread', 'spread: 0..0'));
  const line = verdict('threshold', simulate(m, N));
  assert.equal(line, 'There is no spread to earn. A cycle has no value.');
  assert.ok(!/wear/.test(line));
  assert.equal(thresholdFigure(simulate(m, N)), '');
});

test('C6: when no day clears the efficiency loss the verdict says that instead of "wear costs nothing"', () => {
  const m = parse(swap('spread', 'spread: 3..5'));
  const line = verdict('threshold', simulate(m, N));
  assert.match(line, /^No day’s spread clears the efficiency loss of about £[\d.]+\/MWh\. A cycle has no value\.$/);
});

/* ---------- C7 ---------- */
test('C7: power does not change the result (the engine only reads MWh)', () => {
  const a = simulate(parse(DOC), N), b = simulate(parse(swap('battery', 'battery: 1MW / 100MWh')), N);
  assert.deepEqual(a.threshold, b.threshold);
  assert.deepEqual(a.fan, b.fan);
});

test('C7: an unusual duration warns and repeats the point; usual durations stay quiet', () => {
  for(const bat of ['battery: 1MW / 100MWh', 'battery: 100MW / 40MWh']){
    const m = parse(swap('battery', bat));
    const w = m.warnings.find(x => /duration/.test(x));
    assert.ok(w, bat + ': ' + m.warnings.join('|'));
    assert.match(w, /unusual/);
    assert.match(w, /power \(MW\) does not change the result/i);
  }
  for(const bat of ['battery: 50MW / 100MWh', 'battery: 100MW / 400MWh', 'battery: 100MW / 800MWh', 'battery: 100MW / 50MWh'])
    assert.ok(!has(parse(swap('battery', bat)), /duration/), bat);
});

test('C7: power is named among the page’s simplifications', () => {
  assert.ok(LEAVES_OUT.some(s => /^Power \(MW\) is shown but does not change the result/.test(s)), LEAVES_OUT.join('|'));
});

/* ---------- C8 ---------- */
const C8 = `battery: 50MW / 100MWh
spread: 15..45
charge: 55..85
drift: -4..0 %/yr
rte: 85..88%
fade: 0.003..0.006 %/cycle
calendar: 1.0..1.8 %/yr
cycles: 5475 over 15yr`;

test('C8: the threshold verdict names the cycle value AND the spread a day must clear, and they are different figures', () => {
  const out = simulate(parse(C8), RUN);
  const t = out.threshold;
  assert.ok(t.need.p50 > t.p50 + 5, 'the spread needed is the cycle value plus the efficiency cost');
  const line = verdict('threshold', out);
  assert.ok(line.startsWith('A cycle is worth ' + fmtPrice(t.p50) + ' after efficiency losses (P10 ' + fmtPrice(t.p10) + ' to P90 ' + fmtPrice(t.p90) + '). Dispatch only when the day’s spread clears about ' + fmtPrice(t.need.p50) + '. '), line);
  assert.match(line, /\. \d+ days a year clear this\. /);
  assert.ok(!/only dispatch above that/.test(line));
  assert.equal(thresholdFigure(out), fmtPrice(t.p50));
  assert.equal(line.indexOf(thresholdFigure(out)), line.indexOf('£'), 'the key figure is still the first £');
});

test('C8: days clearing is the number of days whose spread exceeds the NEED, not the cycle value', () => {
  const out = simulate(parse(C8), RUN);
  assert.ok(out.threshold.clearingDays < 365, 'at 12.5 needed on a 15..45 spread some days do not clear');
  assert.ok(out.threshold.need.p50 >= 12 && out.threshold.need.p50 <= 13.5, String(out.threshold.need.p50));
});

test('C8: the nothing-binds verdict names the efficiency loss as the bar', () => {
  const m = parse('battery: 100MW / 200MWh\nrte: 90\ncalendar: 0\nspread: 35..85\ncharge: 15..45\nfade: 0\ncycles: 6000 over 15yr');
  const line = verdict('threshold', simulate(m, N));
  assert.match(line, /^A cycle is worth £0\/MWh after efficiency losses\. Nothing binds: the warranty has room and wear costs nothing\. Dispatch whenever the day’s spread clears about £[\d.]+\/MWh\. \d+ days a year clear this\.$/);
});

test('C8: markdown says the same, and carries the spread needed as a fact', () => {
  const m = parse(C8), out = simulate(m, RUN);
  const md = toMarkdown(m, out);
  assert.ok(md.includes(verdict('threshold', out)));
  assert.match(md, /\| Spread a day must clear in year 1 \| £[\d.]+\/MWh \/ £[\d.]+\/MWh \/ £[\d.]+\/MWh \(P10\/P50\/P90\) \|/);
});

/* ---------- C9 ---------- */
test('C9: fade x budget over 100% warns; below it does not', () => {
  const m = parse(swap('fade', 'fade: 0.02..0.03 %/cycle'));
  const w = m.warnings.find(x => /fade/.test(x) && /100%/.test(x));
  assert.ok(w, m.warnings.join('|'));
  assert.match(w, /^line \d+: /);
  assert.ok(!has(parse(DOC), /100%/));
  assert.ok(has(parse(swap('fade', 'fade: 120% over 6000 cycles')), /100%|below 0/));
});

test('C9: drift that compounds the spread past 10x or below a tenth over the horizon warns', () => {
  assert.ok(has(parse(swap('drift', 'drift: -16..-15 %/yr')), /drift/), 'below a tenth');
  assert.ok(has(parse(swap('drift', 'drift: 15..20 %/yr')), /drift/), 'past 10x');
  assert.ok(!has(parse(DOC), /compounds/));
  assert.ok(!has(parse(swap('drift', 'drift: -8..5 %/yr')), /compounds/));
  const w = parse(swap('drift', 'drift: -16..-15 %/yr')).warnings.find(x => /compounds/.test(x));
  assert.match(w, /^line \d+: /);
});

test('C9: warnings only, results unchanged', () => {
  const a = simulate(parse(swap('fade', 'fade: 0.02..0.03 %/cycle')), N);
  assert.ok(a && a.threshold.p50 > 0);
});

/* ---------- C10 ---------- */
test('C10: 10 in 10 reads "in every run", 0 in 10 "in no run", mid cases keep "N runs in 10"', () => {
  const all = {threshold: {p10: 1, p50: 5, p90: 9, need: {p10: 10, p50: 14, p90: 18}, bindingShare: 1, clearingDays: 200, budget: 6000}, H: 15};
  assert.match(verdict('threshold', all), /not the wear, in every run\.$/);
  const none = {threshold: {...all.threshold, bindingShare: 0}, H: 15};
  assert.match(verdict('threshold', none), /not the warranty, in every run\.$/);
  const mid = {threshold: {...all.threshold, bindingShare: 0.7}, H: 15};
  assert.match(verdict('threshold', mid), /not the wear, in 7 runs in 10\.$/);
  const one = {threshold: {...all.threshold, bindingShare: 0.1}, H: 15};
  assert.match(verdict('threshold', one), /not the warranty, in 9 runs in 10\.$/);
  const aug = (p) => verdict('augment', {augment: {window: [2, 3], pNever: p, forgoneP50: 1}});
  assert.match(aug(1), /never pays at these numbers in every run\./);
  assert.match(aug(0.7), /in 7 runs in 10\./);
});

test('C10: the page source hides the empty assumption select and wraps long warnings', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /#warns li\s*\{[^}]*overflow-wrap:\s*anywhere/);
  const shared = readFileSync(new URL('../../../assets/energy-interaction.js', import.meta.url), 'utf8');
  assert.match(shared, /select\.hidden\s*=\s*!targets\.length/);
  const sharedCss = readFileSync(new URL('../../../assets/energy-interaction.css', import.meta.url), 'utf8');
  assert.match(sharedCss, /select\[hidden\]\s*\{\s*display:\s*none/);
});

/* ---------- C11 ---------- */
test('C11: markdown has a "Limits" section from the page’s own strings', () => {
  const m = parse(DOC), out = simulate(m, N);
  const md = toMarkdown(m, out);
  const at = md.indexOf('### Limits');
  assert.ok(at > 0, md);
  for(const s of LEAVES_OUT) assert.ok(md.slice(at).includes('- ' + s), s);
});

test('C11: index.html carries exactly these strings (one source, bound by test)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const text = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  for(const s of LEAVES_OUT) assert.ok(text.includes(s), 'not on the page: ' + s);
});

/* ---------- money formatting (common rule) ---------- */
test('money: a negative amount prints −£30, never £−30', () => {
  assert.equal(fmtUnit(-30, '£/yr'), '−£30/yr');
  assert.equal(fmtUnit(-1500, '£'), '−£1.5k');
  assert.equal(fmtUnit(30, '£/yr'), '£30/yr');
  assert.equal(fmtUnit(-1e-12, '£/yr'), '£0/yr');
  assert.equal(fmtPrice(-2.34), '−£2.3/MWh');
});

test('C5: a spread that starts at 0 with a real high end is read (the engine fits a normal) and does not warn that the penalty beats it', () => {
  const m = parse(swap('spread', 'spread: 0..45').replace('charge: 50..90', 'charge: 10'));
  assert.ok(m.spread && complete(m));
  assert.ok(!has(m, /efficiency penalty/), m.warnings.join('|'));
});

/* ================= round 2 (live review of the branch) ================= */
const SHEET = `title: Harrow Fields 2-hour battery
battery: 50 MW / 100 MWh
spread: £30..£110 /MWh
charge: £20..£50/MWh
rte: 85..88%
fade: 80% at 7300 cycles
calendar: 1..1.5 %/yr
cycles: 7300 over 20 years
drift: -3..1 %/yr
second: 35..55%`;
const sheet = over => SHEET.split('\n').map(l => { const k = l.split(':')[0]; return over[k] !== undefined ? k + ': ' + over[k] : l; }).join('\n');
/* every drawn text run, with the pill rows it sits in: runs in one row must not overlap, and each run must end
   inside the pill rectangle it belongs to */
function pillOverlaps(svg, measure){
  const rects = [...svg.matchAll(/<rect x='([\d.]+)' y='([\d.]+)' width='([\d.]+)' height='22'/g)].map(m => ({x: +m[1], y: +m[2], w: +m[3]}));
  const texts = [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>([^<]*)<\/text>/g)]
    .map(m => ({x: +m[1], y: +m[2], t: m[3].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')}));
  const bad = [];
  for(const y of new Set(rects.map(r => r.y))){
    const row = texts.filter(t => t.y === y + 15).sort((a, b) => a.x - b.x);
    const boxes = rects.filter(r => r.y === y).sort((a, b) => a.x - b.x);
    row.forEach((t, i) => {
      const end = t.x + measure(t.t, '600 12px -apple-system,sans-serif');
      if(i + 1 < row.length && end > row[i + 1].x + 0.5) bad.push('text "' + t.t + '" runs into "' + row[i + 1].t + '"');
      const box = boxes.find(b => t.x >= b.x && t.x < b.x + b.w);
      if(box && end > box.x + box.w + 0.5) bad.push('text "' + t.t + '" ends outside its pill');
    });
    for(let i = 0; i + 1 < boxes.length; i++) if(boxes[i].x + boxes[i].w > boxes[i + 1].x + 0.5) bad.push('pill rectangles overlap at y=' + y);
  }
  return bad;
}
const pillCtx = {...ctx, measure: t => String(t).length * 7};

test('E-R1: the fade pill in the new forms is measured with its suffix, so no pill overlaps another (wide, narrow, slide)', () => {
  for(const fade of ['80% at 7300 cycles', '20% over 6000 cycles', '78..82% at 6000 cycles', '18..22% over 6000 cycles', '0.003..0.006 %/cycle', '0.01']){
    const m = parse(sheet({fade})), out = simulate(m, N);
    for(const c of [pillCtx, {...pillCtx, slide: true}, {...pillCtx, width: 360}, {...pillCtx, width: 375}, {...pillCtx, width: 480}]){
      assert.deepEqual(pillOverlaps(render(m, out, c), c.measure), [], fade + ' @' + (c.width || (c.slide ? 'slide' : 'wide')));
      assert.deepEqual(pillOverlaps(render(m, out, c, {edit: true}), c.measure), [], fade + ' edit @' + (c.width || 'wide'));
    }
  }
});

test('E-R1: a golden pins the new fade forms, wide and narrow', () => {
  const g = readFileSync(new URL('../../../dev/golden.mjs', import.meta.url), 'utf8');
  assert.match(g, /variants\['cycles-fade-form'\]/);
  assert.match(g, /variants\['cycles-fade-form-narrow'\]/);
});

/* ---------- E-R2 ---------- */
test('E-R2: every numeric range reads lo..hi, lo-hi, lo–hi, lo—hi and lo to hi, spaced or not', () => {
  for(const sep of ['..', '-', '–', '—', ' to ', ' - ', ' – ', '  to  ', 'to']){
    const m = parse(swap('spread', 'spread: 30' + sep + '110'));
    assert.deepEqual(m.spread, {lo: 30, hi: 110}, JSON.stringify(sep));
    assert.deepEqual(m.warnings.filter(w => /unit/.test(w)), [], JSON.stringify(sep));
  }
  assert.deepEqual(parse(swap('spread', 'spread: £30-£110 /MWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('spread', 'spread: 0.03-0.11 £/kWh')).spread, {lo: 30, hi: 110});
  assert.deepEqual(parse(swap('charge', 'charge: 50 – 90')).charge, {lo: 50, hi: 90});
  assert.deepEqual(parse(swap('rte', 'rte: 85-88%')).rte, {lo: 0.85, hi: 0.88});
  assert.ok(Math.abs(parse(swap('calendar', 'calendar: 1.0 to 1.8 %/yr')).calendar.hi - 0.018) < 1e-12);
  assert.ok(Math.abs(parse(swap('fade', 'fade: 78-82% at 6000 cycles')).fade.lo - 0.18 / 6000) < 1e-15);
});

test('E-R2: a leading minus stays a minus; "-4-0" is -4 to 0; "-4--1" is -4 to -1', () => {
  for(const [src, lo, hi] of [['-4..0', -0.04, 0], ['-4 to 0', -0.04, 0], ['-4-0', -0.04, 0], ['-4 - 0', -0.04, 0], ['-4--1', -0.04, -0.01], ['-4 to -1', -0.04, -0.01], ['-4..-1', -0.04, -0.01]]){
    const m = parse(swap('drift', 'drift: ' + src + ' %/yr'));
    assert.ok(m.drift && Math.abs(m.drift.lo - lo) < 1e-12 && Math.abs(m.drift.hi - hi) < 1e-12, src + ' → ' + JSON.stringify(m.drift) + m.warnings);
  }
  assert.deepEqual(parse(swap('drift', 'drift: -4 %/yr')).drift && parse(swap('drift', 'drift: -4 %/yr')).drift.lo, -0.04);
});

test('E-R2: on-canvas edits find the right number whatever the separator', () => {
  assert.equal(editField('spread: 30-110', 'spreadHi', '120'), 'spread: 30-120');
  assert.equal(editField('spread: 30–110 /MWh', 'spreadLo', '25'), 'spread: 25–110 /MWh');
  assert.equal(editField('spread: £30 to £110', 'spreadHi', '120'), 'spread: £30 to £120');
  assert.equal(editField('drift: -4--1 %/yr', 'driftHi', '-2'), 'drift: -4--2 %/yr');
  assert.equal(editField('drift: -4-0 %/yr', 'driftLo', '-5'), 'drift: -5-0 %/yr');
  assert.equal(editField('spread: 30..110', 'spreadHi', '120'), 'spread: 30..120');
});

/* ---------- E-R3 ---------- */
test('E-R3: "charge: N% of spread" is that fraction of the median spread, the way the default is, and prints back as written', () => {
  const m = parse(swap('charge', 'charge: 45% of spread'));
  const p50 = Math.sqrt(30 * 110);
  assert.ok(!has(m, /unrecognised unit/), m.warnings.join('|'));
  assert.ok(Math.abs(m.charge.lo - 0.45 * p50) < 1e-9 && m.charge.hi === m.charge.lo);
  assert.equal(m.chargeDefaulted, false);
  const dflt = parse(without('charge'));
  assert.ok(Math.abs(dflt.charge.lo - 0.45 * p50) < 1e-9, 'same number the default uses');
  const r = parse(swap('charge', 'charge: 40..50% of the spread'));
  assert.ok(Math.abs(r.charge.lo - 0.40 * p50) < 1e-9 && Math.abs(r.charge.hi - 0.50 * p50) < 1e-9);
  assert.ok(flat(render(r, simulate(r, N), ctx)).includes('40..50% of spread'));
  assert.ok(flat(render(m, simulate(m, N), ctx)).includes('45% of spread'));
  assert.equal(editField('charge: 40..50% of spread', 'chargeHi', '55'), 'charge: 40..55% of spread');
});

test('E-R3: the "no charge" warning says what the default really is (a constant: 45% of the median spread)', () => {
  const w = parse(without('charge')).warnings.find(x => /no charge/.test(x));
  assert.match(w, /45% of the median spread \(about £[\d.]+\/MWh\)/);
  assert.match(w, /held constant|the same every day/);
});

test('E-R3: a percent after charge: without "of spread" is refused and the message offers the form', () => {
  const m = parse(swap('charge', 'charge: 45%'));
  assert.ok(m.chargeDefaulted);
  assert.ok(m.warnings.some(w => /charge: unrecognised unit "%"/.test(w) && /45% of spread/.test(w)), m.warnings.join('|'));
});

test('E-R3: a charge written as a share of spread is simulated like the number it comes to', () => {
  const a = simulate(parse(swap('charge', 'charge: 45% of spread')), N);
  const b = simulate(parse(swap('charge', 'charge: ' + 0.45 * Math.sqrt(30 * 110))), N);
  assert.deepEqual(a.threshold, b.threshold);
});

/* ---------- E-R4 ---------- */
test('E-R4: cycles per day over a term are read as rate x 365 x years, rounded, and print back as written', () => {
  for(const [src, budget] of [['1.5/day over 20 years', 10950], ['1.5 per day over 20 years', 10950], ['1.5 a day over 20yr', 10950],
    ['1.5 cycles/day over 20 years', 10950], ['1.5 cycles per day over 20yrs', 10950], ['1.5 cycles a day over 20 year', 10950], ['0.9/day over 15 years', 4928]]){
    const m = parse(swap('cycles', 'cycles: ' + src));
    assert.ok(m.cycles, src + ' ' + m.warnings.join('|'));
    assert.equal(m.cycles.budget, budget, src);
    assert.equal(m.cycles.years, parseFloat(src.match(/over (\d+)/)[1]));
    assert.deepEqual(m.warnings.filter(w => /cycles/.test(w)), [], src);
  }
  const m = parse(swap('cycles', 'cycles: 1.5/day over 20 years'));
  assert.ok(flat(render(m, simulate(m, N), ctx)).includes('budget 10,950 (1.5/day)'));
});

test('E-R4: a bare per-day rate is refused with what is missing and what it would come to', () => {
  const m = parse(swap('cycles', 'cycles: 1.5/day'));
  assert.equal(m.cycles, null);
  assert.ok(m.unreadable.includes('cycles'));
  assert.ok(m.warnings.includes('line 8: cycles: 1.5/day needs a term, for example "1.5/day over 15 years" (8,213 cycles), or a separate line such as "warranty: 15 years"'), m.warnings.join('|'));   // extended by energy faults 2026-12
});

test('E-R4: an on-canvas edit of the budget on a per-day line rewrites it as "N over Yyr"; the term still edits in place', () => {
  assert.equal(editField('cycles: 1.5/day over 20 years', 'budget', '11000'), 'cycles: 11000 over 20yr');
  assert.equal(editField('cycles: 1.5/day over 20 years   // warranty', 'budget', '11000'), 'cycles: 11000 over 20yr   // warranty');
  assert.equal(editField('cycles: 1.5/day over 20 years', 'years', '25'), 'cycles: 1.5/day over 25 years');
  assert.equal(editField('cycles: 6000 over 15yr', 'budget', '7000'), 'cycles: 7000 over 15yr');
});
