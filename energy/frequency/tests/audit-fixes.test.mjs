// energy/frequency/tests/audit-fixes.test.mjs — the 2026-12 energy audit (F1–F5)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../engine.js';
import {simulate, verdict, leverDeltas} from '../engine.js';
import {paramsFromControls, PRESETS} from '../state.js';
import {buildTraceScene} from '../scene.js';
import {paintTraceScene} from '../canvas.js';
import {renderTraceScene, toMarkdown} from '../render.js';

const run = v => { const p = paramsFromControls(v); return {p, r: simulate(p)}; };
const HOLD = {inertia: 90, trip: 1.8, dr: 0, dm: 0, dc: 0, gfm: 0};     // nadir 48.88, no shedding
const SECURED = {...PRESETS.stack};                                      // nadir 49.65
const SHED = {...PRESETS.grid2030};                                      // sheds
const FAST = {inertia: 40, trip: 1.8, dr: 0, dm: 0, dc: 0, gfm: 0};      // 1.13 Hz/s

test('F1: a nadir at or above 49.2 Hz is inside the limit the GB system is secured to', () => {
  const {p, r} = run(SECURED);
  assert.ok(r.nadir.f >= 49.2 && !r.shedOccurred);
  assert.match(verdict(r, p), /to a nadir of 49\.65 Hz\. The nadir is inside the 49\.2 Hz limit that the GB system is secured to\./);
  assert.doesNotMatch(verdict(r, p), /clear of the 48\.8/);
});

test('F1: a nadir between 48.8 and 49.2 Hz is above the shedding line but below the limit', () => {
  const {p, r} = run(HOLD);
  assert.ok(r.nadir.f > 48.8 && r.nadir.f < 49.2 && !r.shedOccurred);
  assert.match(verdict(r, p), /to a nadir of 48\.88 Hz\. The nadir is above the 48\.8 Hz shedding line and below the 49\.2 Hz limit\./);
  assert.doesNotMatch(verdict(r, p), /clear of/);
});

test('F1: a shedding run keeps its sentence and does not mention the 49.2 Hz limit', () => {
  const {p, r} = run(SHED);
  assert.ok(r.shedOccurred);
  assert.match(verdict(r, p), /Load shedding stops the fall/);
  assert.doesNotMatch(verdict(r, p), /49\.2/);
});

test('F1: the markdown export carries the same verdict', () => {
  const {p, r} = run(HOLD);
  assert.ok(toMarkdown(r, p).includes('below the 49.2 Hz limit'));
});

test('F1: the 49.2 Hz limit is a labelled line on the scene, the canvas and the SVG, quieter than the 48.8 Hz line', () => {
  const {p, r} = run(HOLD);
  const scene = buildTraceScene(r, p);
  assert.deepEqual(scene.frequency.limit, {frequency: 49.2, label: '49.2 Hz — FRCR limit', visibility: 'static'});
  const calls = [];
  const g = {globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    clearRect(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, arc(){}, fill(){},
    setLineDash(d){ calls.push(['dash', d.join(',')]); }, fillText(...a){ calls.push(['text', a[0]]); }};
  paintTraceScene(scene, g, 640, 320, Infinity);
  assert.ok(calls.some(c => c[0] === 'text' && c[1] === '49.2 Hz — FRCR limit'), 'canvas labels the limit');
  const svg = renderTraceScene(scene, {});
  assert.ok(svg.includes('49.2 Hz — FRCR limit'), 'SVG labels the limit');
  assert.ok(svg.includes("stroke-dasharray='5 4'"), 'the 48.8 Hz line keeps its dash');
  assert.ok(svg.includes("stroke-dasharray='2 4'"), 'the limit is a quieter, dotted line');
});

test('F2: the page names the inertia floor as 120 GVA·s with Ofgem approving 102', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /minimum inertia requirement is 120 GVA·s\. In May 2026 Ofgem approved a reduction to 102 GVA·s/);
  assert.match(html, /Ofgem/);
  assert.doesNotMatch(html, /fell to 120 GVA·s in 2024/);
});

test('F3: a RoCoF above 1 Hz/s is flagged in the verdict, with the trips not modelled', () => {
  const {p, r} = run(FAST);
  assert.ok(r.rocof > 1);
  assert.match(verdict(r, p), /The RoCoF is above the 1 Hz\/s loss-of-mains setting\. The model does not include the trips that this causes\./);
});

test('F3: no flag at or below 1 Hz/s', () => {
  for(const v of [HOLD, SECURED, SHED, {...FAST, inertia: 45}]){
    const {p, r} = run(v);
    assert.ok(r.rocof <= 1 + 1e-9);
    assert.doesNotMatch(verdict(r, p), /loss-of-mains/);
  }
});

test('F4: lever lifts are labelled as measured one at a time and overlapping', () => {
  assert.equal(typeof engine.deltaText, 'function', 'deltaText is exported from the engine');
  const {p} = run(SECURED);
  const text = engine.deltaText(p, leverDeltas(p));
  assert.match(text, /^Each service on its own: Dynamic Containment raises the nadir by \d\.\d\d Hz · Dynamic Moderation \d\.\d\d Hz · Dynamic Regulation \d\.\d\d Hz \(slow: most of its effect comes after the nadir\)\./);
  assert.match(text, /They overlap, so they do not add up\./);
  assert.match(text, /Grid-forming reduces the RoCoF by \d\.\d\d Hz\/s\./);
  const one = engine.deltaText(...(() => { const q = paramsFromControls({...HOLD, dc: 1.5}); return [q, leverDeltas(q)]; })());
  assert.match(one, /^On its own: Dynamic Containment raises the nadir by/);
  assert.doesNotMatch(one, /overlap/);
  assert.equal(engine.deltaText(...(() => { const q = paramsFromControls(HOLD); return [q, leverDeltas(q)]; })()), '');
});

test('F4: each lift is the lever on its own against no response at all (the figures overlap)', () => {
  const {p, r} = run(SECURED);
  const d = leverDeltas(p);
  const base = simulate({...p, drMw: 0, dmMw: 0, dcMw: 0, eGfm: 0});
  const solo = simulate({...p, drMw: 0, dmMw: 0, eGfm: 0});
  assert.equal(d.dc.nadir, solo.nadir.f - base.nadir.f);
  assert.ok(d.dc.nadir + d.dm.nadir + d.dr.nadir > r.nadir.f - base.nadir.f, 'the solo lifts sum to more than the real lift');
});

test('F5: a or an follows the spoken number', () => {
  assert.equal(typeof engine.aOrAn, 'function');
  for(const [n, w] of [[80, 'an'], [85, 'an'], [8, 'an'], [18, 'an'], [11, 'an'], [90, 'a'], [100, 'a'], [180, 'a'], [110, 'a'], [40, 'a'], [300, 'a'], [800, 'an'], [1.8, 'a'], [8.5, 'an'], [0.8, 'a']])
    assert.equal(engine.aOrAn(n), w, String(n));
});

test('F5: the verdict says "an 80 GVA·s grid" and "an 85 GVA·s grid"; the leading article follows the trip', () => {
  for(const [inertia, w] of [[80, 'an'], [85, 'an'], [90, 'a']]){
    const {p, r} = run({...HOLD, inertia});
    assert.ok(verdict(r, p).includes(` on ${w} ${inertia} GVA·s grid`), verdict(r, p));
  }
  const r = simulate({trip: 8, eSync: 90, load: 30});
  assert.ok(verdict(r, {trip: 8, eSync: 90, load: 30}).startsWith('An 8 GW loss'));
});

import {readFileSync} from 'node:fs';

test('F1/F3: a long verdict wraps inside the exported trace instead of running off the right edge', () => {
  const {p, r} = run({...SECURED, inertia: 40});
  const copy = verdict(r, p);
  const measure = s => s.length * 7;
  const svg = renderTraceScene(buildTraceScene(r, p), {measure}, {ariaLabel: copy, footer: copy});
  const rows = [...svg.matchAll(/<text x="64" y="([\d.]+)" font-size="14"[^>]*>([^<]*)<\/text>/g)];
  assert.ok(rows.length >= 2, 'the verdict wraps onto more than one line');
  for(const [, , row] of rows) assert.ok(measure(row) <= 1176 - 64, 'every line fits the trace width: ' + row);
  assert.equal(rows.map(m => m[2]).join(' ').replace(/&#39;|&amp;/g, ''), copy.replace(/'|&/g, ''), 'no words lost');
  const height = +svg.match(/<svg[^>]* height="(\d+)"/)[1];
  assert.ok(height > 520 && +rows.at(-1)[1] < height, 'the canvas grows to hold the extra lines');
  const short = renderTraceScene(buildTraceScene(r, p), {measure}, {footer: 'Short.'});
  assert.match(short, / height="520"/);
});

/* energy faults 2026-12: the limit line names its source, the Frequency Risk and Control Report 2025 policy (Ofgem approved it; it is not Ofgem's report), and the label still fits a phone */
test('F1: the limit label names its source, and fits the plot at 375 wide', () => {
  const {p, r} = run(HOLD);
  const scene = buildTraceScene(r, p);
  assert.ok(/FRCR/.test(scene.frequency.limit.label) && !/Ofgem/.test(scene.frequency.limit.label), scene.frequency.limit.label);
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('The 49.2 Hz line is the lower bound in the Frequency Risk and Control Report 2025 policy, which Ofgem approved on 28 May 2026.'));
  const texts = [];
  const g = {globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    clearRect(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, arc(){}, fill(){}, setLineDash(){},
    fillText(...a){ texts.push({s: a[0], x: a[1], align: g.textAlign}); }};
  const W = 375 - 32;   // the canvas inside the page's phone gutters
  paintTraceScene(scene, g, W, 260, Infinity);
  const lab = texts.find(t => t.s === scene.frequency.limit.label);
  const width = lab.s.length * 6.5;   // generous 11px sans estimate
  assert.equal(lab.align, 'right');
  assert.ok(lab.x - width >= 48, 'label starts at ' + (lab.x - width) + ', inside the plot (x0 = 48)');
});
