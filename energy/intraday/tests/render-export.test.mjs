import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAY_DEFAULTS, runDay} from '../day.js';
import {buildDayVerdictParts} from '../render-day.js';
import {renderDayStackExport, exportLayout} from '../render-export.js';
import {GB_TODAY} from '../../merit-order/model.js';
import {MERIT_PALETTE} from '../../merit-order/diagram.js';

const colors = {bg: '#f5f2ed', card: '#ffffff', border: '#d9d5ce', grid: '#e3e7ea',
  ink: '#1b2733', muted: '#66727e', accent: '#C05621'};
const measure = (s, font) => parseFloat(font) * .55 * s.length;
const snap = (params, hour) => ({result: runDay(params), params, hour,
  catalogue: GB_TODAY, date: '20 Aug 2026', colors, palette: MERIT_PALETTE.light, measure});

test('composite export is deterministic and carries both complete day and selected stack', () => {
  const s = snap({...DAY_DEFAULTS, fleetGW: 6}, 18);
  const a = renderDayStackExport(s), b = renderDayStackExport(s);
  assert.equal(a, b);
  assert.match(a, /^<svg[^>]+data-tool="intraday-day-stack"/);
  assert.match(a, /SELECTED HOUR · 18:00/);
  assert.match(a, /Exported 20 Aug 2026/);
  assert.match(a, /aria-label="Intraday day and merit-order stack at 18:00\. Summer weekday · 6 GW fleet · illustrative\./);
  assert.match(a, /data-cursor='18'/);
  assert.match(a, /class=.marginal-label.>[^]*? sets the price</);
  assert.match(a, /E5 · INTRADAY/);
  assert.doesNotMatch(a, />RESULT</, 'the result sentence stays with its chart; there is no second RESULT row');
  assert.match(a, /flattens the day(?:&#39;|’)s spread|leaves the day(?:&#39;|’)s spread/);
  assert.equal((a.match(/<svg(?:\s|>)/g) || []).length, 3, 'composite has root plus two panel roots');
  assert.doesNotMatch(a, /undefined|null/);
});

test('raw and fleet snapshots preserve each selected hour across day and stack', () => {
  for(const [params, kind] of [
    [DAY_DEFAULTS, 'raw'],
    [{...DAY_DEFAULTS, fleetGW: 6}, 'fleet'],
  ]) for(const hour of [0, 12, 23]){
    const svg = renderDayStackExport(snap(params, hour));
    const hourLabel = String(hour).padStart(2, '0') + ':00';
    assert.match(svg, new RegExp(`SELECTED HOUR · ${hourLabel}`), `${kind} h${hour} header`);
    assert.match(svg, new RegExp(`data-cursor='${hour}'`), `${kind} h${hour} day cursor`);
    assert.match(svg, /class=.marginal-label.>[^]*?<\/g>/, `${kind} h${hour} selected stack`);
    assert.match(svg, kind === 'raw' ? /no storage fleet/ : /6 GW fleet/, `${kind} h${hour} scenario`);
  }
});

test('composite layout grows from child content, stays inside its artboard and remains raster-safe', () => {
  const params = {...DAY_DEFAULTS, fleetGW: 0};
  const svg = renderDayStackExport(snap(params, 0));
  const root = svg.match(/^<svg[^>]*width="(\d+)" height="(\d+)"/);
  assert.ok(root);
  const width = Number(root[1]), height = Number(root[2]);
  assert.equal(width, 1200);
  assert.ok(height > 900 && height < 2500, `content-driven height ${height}`);
  assert.ok(width * height <= 3_000_000, 'artboard stays inside the shared PNG-raster budget');
  assert.equal(width * 2, 2400, 'the shared 2× raster remains below the side limit');
  assert.ok(height * 2 < 4096, 'the shared 2× raster remains below the side limit');
  const panels = [...svg.matchAll(/<svg x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)" preserveAspectRatio="xMinYMin meet">/g)]
    .map(m => ({x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]), viewWidth: Number(m[5]), viewHeight: Number(m[6])}));
  assert.equal(panels.length, 2, 'one nested root for the day and one for the selected stack');
  assert.ok(panels[0].y < panels[1].y, 'day panel appears before selected-hour stack');
  for(const panel of panels){
    assert.ok(panel.x >= 0 && panel.y >= 0, 'nested panel starts inside root');
    assert.ok(panel.x + panel.width <= width && panel.y + panel.height <= height, 'nested panel stays inside root');
    assert.equal(panel.width, panel.viewWidth);
    assert.equal(panel.height, panel.viewHeight);
  }
  assert.equal(exportLayout({width: 1120, height: 500}, {width: 1120, height: 600}).height, 1326);
});

test('custom catalogue labels remain in the selected-hour stack', () => {
  const catalogue = GB_TODAY.map(t => t.key === 'imports' ? {...t, label: 'Imports <deck>'} : t);
  const s = {...snap({...DAY_DEFAULTS, fleetGW: 2}, 3), catalogue};
  const svg = renderDayStackExport(s);
  assert.match(svg, /Imports &lt;deck&gt;/);
  assert.doesNotMatch(svg, /Imports <deck>/);
});

test('composite export refuses an incomplete snapshot before rendering a mixed artefact', () => {
  const good = snap(DAY_DEFAULTS, 3);
  assert.throws(() => renderDayStackExport({...good, hour: 24}), /complete day snapshot/);
  assert.throws(() => renderDayStackExport({...good, measure: null}), /complete day snapshot/);
});

test('the result sentence prints once, two surfaces only (page, the day plot) and the panel ends a normal padding under its last line', () => {
  for(const params of [DAY_DEFAULTS, {...DAY_DEFAULTS, fleetGW: 6}]) for(const hour of [0, 14, 18]){
    const svg = renderDayStackExport(snap(params, hour));
    const sentence = buildDayVerdictParts(runDay(params), params).line.replace(/'/g, '&#39;');
    assert.equal(svg.split('>' + sentence.slice(0, 30)).length - 1, 1, 'the sentence appears once');
    assert.doesNotMatch(svg, />RESULT</);
    /* surfaces: every rect filled with the card colour, in root coordinates (nested roots are offset by their x/y) */
    const surfaces = [];
    for(const m of svg.matchAll(/<svg x="(\d+)" y="(\d+)"[^>]*>([\s\S]*?)<\/svg>/g))
      for(const r of m[3].matchAll(/<rect x='([\d.-]+)' y='([\d.-]+)' width='([\d.]+)' height='([\d.]+)'[^>]*fill='#ffffff'/g))
        surfaces.push({x: +m[1] + +r[1], y: +m[2] + +r[2], w: +r[3], h: +r[4]});
    for(const r of svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" fill="#ffffff"/g)) surfaces.push({x: +r[1], y: +r[2], w: +r[3], h: +r[4]});
    assert.equal(surfaces.length, 1, "the day's plot area is the only card: the stack draws on the page, no frame around either");
    for(const a of surfaces) for(const b of surfaces) if(a !== b)
      assert.ok(!(a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h), 'a surface nests inside another');
    /* the last line of the stack panel (its TRADE note) is a normal padding above the artboard's foot */
    const H = +/<svg[^>]* height="(\d+)"/.exec(svg)[1];
    const stack = /<svg x="40" y="([\d.]+)" width="1120" height="([\d.]+)"[^>]*>([\s\S]*?)<\/svg>/g;
    const panels = [...svg.matchAll(stack)];
    const last = panels[panels.length - 1], ys = [...last[3].matchAll(/<text [^>]*y="([\d.]+)"/g)].map(m => +m[1]);
    const gap = H - (+last[1] + Math.max(...ys));
    assert.ok(gap >= 16 && gap <= 36, 'last text baseline sits ' + gap + 'px above the foot');
  }
});
