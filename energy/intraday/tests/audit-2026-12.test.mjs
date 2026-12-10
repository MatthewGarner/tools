/* Energy audit 2026-12 (Intraday): I1 prose, I2 preset note, I3 outcome line, I4 export date, I5 Markdown, I6 spread note. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as DAY from '../day.js';
import {DAY_DEFAULTS, PRESETS, runDay} from '../day.js';
import * as RD from '../render-day.js';
import {buildDayVerdict} from '../render-day.js';
import {renderDayStackExport} from '../render-export.js';
import * as MD from '../markdown.js';
import {GB_TODAY} from '../../merit-order/model.js';
import {MERIT_PALETTE} from '../../merit-order/diagram.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const colors = {bg: '#f5f2ed', card: '#ffffff', border: '#d9d5ce', grid: '#e3e7ea', ink: '#1b2733', muted: '#66727e', accent: '#C05621'};
const measure = (s, font) => parseFloat(font) * .55 * s.length;
const snap = (params, hour, date = '5 Dec 2026') => ({result: runDay(params), params, hour, catalogue: GB_TODAY, date, colors, palette: MERIT_PALETTE.light, measure});
const WINTER = {...DAY_DEFAULTS, ...PRESETS.winter.mutate};

test('I1: the page no longer says gas sets the evening peak or that a sunny afternoon clears just above nuclear', () => {
  assert.doesNotMatch(html, /The gas staircase is why the evening peak costs what it does/);
  assert.doesNotMatch(html, /barely clears above nuclear/);
  assert.match(html, /the verdict names the plants that set the day(?:’|&#39;|')s highest and lowest prices/);
  // the premise of the old sentence is false on the opening day: imports set the peak, waste/CHP the floor
  const r = runDay(DAY_DEFAULTS);
  assert.equal(r.raw.hours[r.raw.peakHour].marginal, 'Imports');
  assert.equal(r.raw.hours[r.raw.troughHour].marginal, 'Waste/CHP');
});

test('I2: Gas spike on a day where gas sets no hour says it changes nothing; where gas sets a price it says nothing', () => {
  assert.equal(typeof DAY.presetNote, 'function', 'presetNote is exported from day.js');
  assert.equal(DAY.presetNote(PRESETS.gasSpike.label, PRESETS.gasSpike.mutate),
    "Gas spike changes nothing on this day: gas sets no hour's price.");
  assert.equal(DAY.presetNote(PRESETS.gasSpike.label, PRESETS.gasSpike.mutate, WINTER), '', 'gas sets the winter prices, so the spike moves them');
  assert.equal(DAY.presetNote(PRESETS.winter.label, PRESETS.winter.mutate), '', 'a preset that changes the day says nothing');
  assert.equal(DAY.presetNote(PRESETS.bigFleet.label, PRESETS.bigFleet.mutate), '');
  // truth check: wherever the note appears, no hour's price moved
  const before = runDay(DAY_DEFAULTS), after = runDay({...DAY_DEFAULTS, gas: 250});
  assert.deepEqual(after.raw.prices, before.raw.prices);
});

test('I3: with no fleet the outcome line quotes only the raw spread', () => {
  assert.equal(typeof RD.outcomeLine, 'function');
  const none = runDay(DAY_DEFAULTS);
  assert.equal(RD.outcomeLine(none, DAY_DEFAULTS), 'Illustrative day · raw spread £60/MWh');
  const big = {...DAY_DEFAULTS, fleetGW: 6}, r = runDay(big);
  assert.equal(RD.outcomeLine(r, big), `Illustrative day · raw spread £${Math.round(r.raw.spread)} → with fleet £${Math.round(r.flat.spread)}/MWh`);
});

test('I4: the export never presents today as the day shown, and its title is the page title', () => {
  for(const params of [DAY_DEFAULTS, {...DAY_DEFAULTS, fleetGW: 6}]){
    const svg = renderDayStackExport(snap(params, 18));
    assert.doesNotMatch(svg, /Illustrative day · 5 Dec 2026/);
    assert.doesNotMatch(svg, /Illustrative day · [^<"]*5 Dec 2026/);
    assert.equal((svg.match(/5 Dec 2026/g) || []).length, 1, 'the date appears once');
    assert.match(svg, /Exported 5 Dec 2026/, 'and is labelled as the export date');
    assert.match(svg, />Summer weekday · /, 'the day shown is named, not dated');
    assert.match(svg, />A day through the stack</);
    assert.doesNotMatch(svg, /A battery’s trading day/);
  }
  assert.match(renderDayStackExport(snap(WINTER, 3)), />Custom day · /);
  // the standalone price chart labels a date it is given as the export date
  const price = RD.renderDay(runDay(DAY_DEFAULTS), DAY_DEFAULTS, {width: 900, colors, palette: MERIT_PALETTE.light, measure, today: '5 Dec 2026'}, {forExport: true});
  assert.match(price, />Exported 5 Dec 2026</);
  assert.doesNotMatch(RD.DAY_LIMITATION, /Generated date/);
  assert.match(RD.DAY_LIMITATION, /export date is not the date of the day shown/);
  assert.match(html, /<title>A day through the stack — Matthew Garner<\/title>/);
});

test('I5: Intraday has a Markdown export with the verdict, hourly table, fleet hours and total, assumptions and link', () => {
  assert.equal(typeof MD.toMarkdown, 'function');
  const p = {...DAY_DEFAULTS, fleetGW: 6}, r = runDay(p);
  const md = MD.toMarkdown(r, p, 'https://energy.example/intraday/#abc');
  assert.ok(md.startsWith('**Intraday**: ' + buildDayVerdict(r, p)), 'verdict first');
  assert.match(md, /\| Hour \| Raw price \(£\/MWh\) \| Price with fleet \(£\/MWh\) \| Set by \(with fleet\) \| Fleet \(GW\) \|/);
  assert.equal((md.match(/^\| \d\d:00 \|/gm) || []).length, 24, 'one row per hour');
  assert.match(md, /^\| 18:00 \| 80 \| \d+ \| \w[^|]* \| (?:discharge \d|charge \d|)/m);
  const charge = r.sched.charge.reduce((a, b) => a + b, 0), discharge = r.sched.discharge.reduce((a, b) => a + b, 0);
  assert.ok(md.includes(`charges ${Math.round(charge * 10) / 10} GWh`), md);
  assert.ok(md.includes(`discharges ${Math.round(discharge * 10) / 10} GWh`));
  const chargeHour = r.sched.charge.findIndex(v => v > 0.01), dischargeHour = r.sched.discharge.findIndex(v => v > 0.01);
  assert.ok(md.includes(String(chargeHour).padStart(2, '0') + ':00'));
  assert.ok(md.includes(String(dischargeHour).padStart(2, '0') + ':00'));
  assert.match(md, /Assumptions/);
  assert.match(md, /trough 21 \/ peak 32 GW/);
  assert.match(md, /perfect foresight and one cycle a day/);
  assert.match(md, /flat bids/);
  assert.ok(md.trim().endsWith('[Open this model](https://energy.example/intraday/#abc)'));
  assert.doesNotMatch(md, /undefined|NaN/);
  const none = MD.toMarkdown(runDay(DAY_DEFAULTS), DAY_DEFAULTS, 'x');
  assert.match(none, /\| Hour \| Price \(£\/MWh\) \| Set by \|/);
  assert.doesNotMatch(none, /Fleet \(GW\)|charges/);
  assert.match(none, /No storage fleet/);
});

test('I5: the page has a "Copy as Markdown" button in the Export menu', () => {
  assert.match(html, /<button class="btn" id="copydoc">Copy as Markdown<\/button>/);
});

test('I6: "leaves the spread at" says why the figure does not move, and only when that is true', () => {
  let said = 0;
  for(const fleetGW of [0.5, 1, 2, 10]) for(const fleetH of [1, 2, 4]){
    const p = {...DAY_DEFAULTS, fleetGW, fleetH}, r = runDay(p), v = buildDayVerdict(r, p);
    if(!/leaves the day's spread at/.test(v)) continue;
    const max = a => Math.round(Math.max(...a)), min = a => Math.round(Math.min(...a));
    const extremesStay = max(r.flat.prices) === max(r.raw.prices) && min(r.flat.prices) === min(r.raw.prices);
    const moved = r.flat.hours.some((x, h) => (r.sched.charge[h] > 0.01 || r.sched.discharge[h] > 0.01) && Math.abs(r.flat.prices[h] - r.raw.prices[h]) >= 0.5);
    if(extremesStay && moved){ said++; assert.match(v, /leaves the day's spread at £\d+ \(the highest and lowest hourly prices stay, and the hours that it trades move\)\./, v); }
    else assert.doesNotMatch(v, /do not move; the hours/, v);
  }
  assert.ok(said >= 3, 'the clause is exercised: ' + said);
  const p = {...DAY_DEFAULTS, fleetGW: 10}, r = runDay(p);
  assert.match(RD.buildDayVerdictParts(r, p).fig, /^£\d+ of the £\d+$/, 'the key figure is unchanged');
});

/* Round 2 */
test('R2-F2: one fuel at both ends is one clause; plant names are capitalised as the chart labels them', () => {
  const both = {raw: {spread: 9, prices: [83, 83, 92, 92], troughHour: 0, peakHour: 2,
    hours: [{marginal: 'CCGT 60%'}, {marginal: 'CCGT 60%'}, {marginal: 'OCGT 38%'}, {marginal: 'OCGT 38%'}]}};
  assert.equal(RD.buildDayVerdictParts(both, {fleetGW: 0}).line,
    "The day's spread is £9. Gas sets both ends of the day: the £92 peak from 02:00 and the £83 floor from 00:00.");
  const split = {raw: {spread: 9, prices: [83, 83, 92, 92], troughHour: 0, peakHour: 2,
    hours: [{marginal: 'Imports'}, {marginal: 'Imports'}, {marginal: 'CCGT 60%'}, {marginal: 'CCGT 60%'}]}};
  assert.equal(RD.buildDayVerdictParts(split, {fleetGW: 0}).line,
    "The day's spread is £9. Gas sets the £92 peak from 02:00. Imports sets the £83 floor from 00:00.");
  const same = {...both, raw: {...both.raw, hours: both.raw.hours.map(() => ({marginal: 'Imports'}))}};
  assert.match(RD.buildDayVerdictParts(same, {fleetGW: 0}).line, /Imports sets both ends of the day: the £92 peak from 02:00 and the £83 floor from 00:00\.$/);
  // the Markdown headline is the same function: a real day where gas sets both ends
  const real = runDay({...DAY_DEFAULTS, fleetGW: 0, trough: 36, peak: 37, solarPeak: 0});
  const md = MD.toMarkdown(real, {...DAY_DEFAULTS, fleetGW: 0, trough: 36, peak: 37, solarPeak: 0}, 'x');
  assert.ok(md.startsWith('**Intraday**: ' + RD.buildDayVerdict(real, {...DAY_DEFAULTS, fleetGW: 0, trough: 36, peak: 37, solarPeak: 0})));
  assert.match(md.split('\n')[0], /sets both ends of the day|Gas sets the/);
  assert.doesNotMatch(md.split('\n')[0], /, gas |gas sets/, 'no lower-case gas in the headline');
});

test('R2-F3: the Markdown carries the preset note on its own line after the headline', () => {
  const note = PRESETS.gasSpike.label + " changes nothing on this day: gas sets no hour's price.";
  const r = runDay(DAY_DEFAULTS), md = MD.toMarkdown(r, DAY_DEFAULTS, 'x', note);
  const lines = md.split('\n');
  assert.ok(lines[0].startsWith('**Intraday**: '));
  assert.equal(lines[1], '');
  assert.equal(lines[2], note);
  assert.equal(lines[3], '');
  assert.ok(lines[4].startsWith('| Hour |'));
  assert.equal(MD.toMarkdown(r, DAY_DEFAULTS, 'x'), MD.toMarkdown(r, DAY_DEFAULTS, 'x', ''), 'no note, no extra line');
  assert.ok(!MD.toMarkdown(r, DAY_DEFAULTS, 'x').includes('changes nothing'));
});

test('R2-F1: the preset note has its own live region under the preset chips, and the sticky outcome line no longer repeats it', () => {
  assert.match(html, /id="presets"[\s\S]*?<\/div>\s*<p id="presetnote" class="preset-note" aria-live="polite"><\/p>/);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /presetnote/);
  assert.doesNotMatch(app, /outcomeLine\(result, p, preset/);
});
