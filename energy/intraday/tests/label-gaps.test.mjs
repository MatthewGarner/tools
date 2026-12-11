/* Layout pins for three label faults on Intraday: the stack's fuel names touching each other, a changeover
   label crossed by another changeover's tick, and the SOLAR WINDOW caption butting against the scrub cursor.
   Boxes come from the SVG text and the same measure the renderer was given, so a pass is a geometry fact. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runDay, DAY_DEFAULTS, PRESETS, hourStack, demandAt} from '../day.js';
import {renderDay} from '../render-day.js';
import {renderStack, MERIT_PALETTE} from '../../merit-order/diagram.js';
import {svgTexts} from '../../../dev/svg-geometry.mjs';

const colors = {bg: '#fff', card: '#fff', border: '#ccc', ink: '#111', muted: '#777', accent: '#c05621', err: '#b00', grid: '#e3e7ea'};
const measure = (t, f) => t.length * +f.match(/([\d.]+)px/)[1] * 0.58;   // a plain-sans stand-in; the real face runs 0.55 to 0.6em
const palette = MERIT_PALETTE.light;
const days = Object.values(PRESETS).map(pr => ({...DAY_DEFAULTS, ...pr.mutate}));
const wMeasure = (t, size) => measure(t, size + 'px');

test('stack axis: fuel names keep 6px between them at every hour of every preset', () => {
  const bad = [];
  for(const p of days) for(const width of [560, 760, 900, 1100]) for(let h = 0; h < 24; h++){
    const svg = renderStack({generators: hourStack(p, h), demand: demandAt(h, p)}, {width, colors, measure, palette}, {labelCollide: 'drop', legendStorageNote: false});
    const labels = svgTexts(svg, wMeasure).filter(t => t.size === 12 && !/demand|MARGINAL|clears|LAST/.test(t.text) && !/^[£−-]/.test(t.text));
    labels.sort((a, b) => a.x0 - b.x0);
    for(let i = 1; i < labels.length; i++){
      const gap = labels[i].x0 - labels[i - 1].x1;
      if(gap < 6) bad.push(`${width}px hour ${h}: "${labels[i - 1].text}" and "${labels[i].text}" ${gap.toFixed(1)}px apart`);
    }
  }
  assert.equal(bad.length, 0, bad.length + ' collisions, first: ' + bad.slice(0, 3).join(' | '));
});

const dayCtx = width => ({width, height: 420, colors, palette, measure});
const tickXs = svg => [...svg.matchAll(/<line x1='([\d.]+)' y1='[\d.]+' x2='\1' y2='[\d.]+' stroke='#c05621' stroke-width='1.5' opacity='0.7'/g)].map(m => +m[1]);

test('price chart, phone width: no changeover label is crossed by another changeover tick', () => {
  const bad = [];
  for(const p of days) for(const width of [320, 340, 390, 440, 500]){
    const svg = renderDay(runDay(p), p, dayCtx(width), {cursor: 12});
    const ticks = tickXs(svg);
    const labels = svgTexts(svg, wMeasure).filter(t => t.size === 10 && t.y0 < 40 && /^[A-Z]/.test(t.text) && !/^(NIGHT|SOLAR)/.test(t.text));
    for(const l of labels) for(const x of ticks)
      if(x > l.x0 + 0.01 && x < l.x1 - 0.01) bad.push(`${p.trough}/${p.sunrise} ${width}px: "${l.text}" ${l.x0.toFixed(0)}..${l.x1.toFixed(0)} is crossed by a tick at ${x}`);
  }
  assert.equal(bad.length, 0, bad.length + ' crossings, first: ' + bad.slice(0, 3).join(' | '));
});

test('price chart: the SOLAR caption keeps 6px from the scrub cursor at every hour', () => {
  const bad = [];
  for(const p of days) for(const width of [390, 768, 900, 1100]) for(let h = 0; h < 24; h++){
    const svg = renderDay(runDay(p), p, dayCtx(width), {cursor: h});
    const cap = svgTexts(svg, wMeasure).find(t => /^SOLAR/.test(t.text));
    if(!cap) continue;
    const cx = +svg.match(/data-cursor='\d+' x1='([\d.]+)'/)[1];
    if(cx > cap.x0 - 6 && cx < cap.x1 + 6) bad.push(`${width}px hour ${h}: cursor ${cx} against caption ${cap.x0.toFixed(0)}..${cap.x1.toFixed(0)}`);
  }
  assert.equal(bad.length, 0, bad.length + ' collisions, first: ' + bad.slice(0, 3).join(' | '));
});

test('price chart, phone width: a changeover label stays on the first row beside its own tick, inside the drawing with 4px to spare', () => {
  const bad = [];
  for(const p of days) for(const width of [320, 360, 390, 440, 500]){
    const svg = renderDay(runDay(p), p, dayCtx(width), {cursor: 12});
    const ticks = tickXs(svg);
    const labels = svgTexts(svg, wMeasure).filter(t => t.size === 10 && t.y0 < 40 && /^[A-Z]/.test(t.text) && !/^(NIGHT|SOLAR)/.test(t.text));
    for(const l of labels){
      if(l.x0 < 4 - 0.01 || l.x1 > width - 4 + 0.01) bad.push(`${width}px "${l.text}" ${l.x0.toFixed(0)}..${l.x1.toFixed(0)} is not 4px inside`);
      const own = ticks.filter(x => Math.abs(x - l.x0) <= 3.5 || Math.abs(x - l.x1) <= 3.5);
      if(!own.length) bad.push(`${width}px "${l.text}" is not beside a tick`);
    }
  }
  assert.equal(bad.length, 0, bad.length + ' faults, first: ' + bad.slice(0, 3).join(' | '));
});

test('price chart, phone width: a label that a tick crosses on its right goes to the left of its tick, on the first row', () => {
  const p = {...DAY_DEFAULTS, ...PRESETS.gasSpike.mutate}, r = runDay(p);
  const m = (t, f) => t.length * +f.match(/([\d.]+)px/)[1] * 0.52;
  const svg = renderDay(r, p, {width: 366, height: 420, colors, palette, measure: m}, {cursor: 12});
  const labels = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"([^>]*)fill="#c05621"[^>]*>([^<]*)</gi)].map(x => ({x: +x[1], y: +x[2], end: /anchor="end"/.test(x[3]), text: x[4]}));
  const biomass = labels.find(l => l.text === 'Biomass' && l.end && l.x < 300);
  assert.ok(biomass, 'the hour-17 Biomass label stands left of its tick');
  assert.equal(biomass.y, Math.min(...labels.map(l => l.y)), 'on the first row');
  assert.ok(!labels.some(l => l.y > biomass.y), 'no label drops to a second row');
});
