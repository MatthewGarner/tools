import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {resolve} from '../zones.js';
import {readout} from '../readout.js';
import {render} from '../render.js';
import {mapDiff, mapDiffView} from '../diff.js';

const ctx = {
  colors: {card:'#fff', border:'#d6d4cf', ink:'#171717', muted:'#73716d', accent:'#2457d6', accentInk:'#1c45aa', bg:'#f8f7f4',
    err:'#bf3029', brandText:'#d62015', status:{done:'#1D7A3E', doing:'#0C7FAE', risk:'#9A6A00', blocked:'#B3403A'}},
  measure: text => String(text).length * 7,
};
const source = `preset: assumptions
title: Lantern — launch assumptions

Readers finish the first book they start @ 30,90 :: test: watch 5 onboarding sessions
Push reminders feel caring, not naggy @ 35,75
Curated shelves save setup time @ 80,45
Legal sign-off on publisher licensing`;
const model = parse(source), resolved = resolve(model), ro = readout(model, resolved);

test('Zone map has one quiet coordinate field and a factual decision margin', () => {
  const svg = render(model, resolved, ro, ctx);
  assert.match(svg, /data-map-layout="zone-map"/);
  assert.match(svg, /data-map-field="coordinates"/);
  assert.match(svg, /NEXT ACTION/);
  assert.match(svg, /UNPLACED · 1/);
  assert.match(svg, /TEST FIRST/);
  assert.ok(!svg.includes('data-map-key'), 'the field does not relapse to a separate key-card dashboard');
  assert.ok(!/fill="#[0-9a-f]{3,6}"[^>]*opacity="0\.0[7-9]"/i.test(svg),
    'zones are named geometry, not tinted quadrants');
});

test('Zone map phone is a source-order audit ledger, not a shrunken plane', () => {
  const svg = render(model, resolved, ro, {...ctx, width:390, edit:true});
  assert.match(svg, /data-map-layout="zone-map-phone"/);
  assert.match(svg, /SOURCE ORDER · POSITIONS/);
  assert.match(svg, /X · EVIDENCE — NONE TO STRONG/);
  assert.match(svg, /Y · IMPORTANCE — LOW TO HIGH/);
  assert.match(svg, /data-title-hit/);
  assert.match(svg, /data-position-hit/);
  assert.match(svg, /data-field-raw="watch 5 onboarding sessions"[^>]*data-key="test"/,
    'the phone ledger preserves the same quiet field-menu route');
  assert.ok(!svg.includes('data-map-field="coordinates"'));
});

test('Zone map phone keeps the full authored item label in its source-order receipt', () => {
  const label = Array.from({length: 40}, (_, index) => 'word' + (index + 1)).join(' ');
  const m = parse(label + ' @ 30,70'), r = resolve(m);
  const phone = render(m, r, readout(m, r), {...ctx, width:390});
  assert.match(phone, /word1/);
  assert.match(phone, /word40/, 'a source-order receipt cannot silently truncate its authored item');
});

test('Zone map phone gives rename and item-menu actions separate 44px routes', () => {
  const svg = render(model, resolved, ro, {...ctx, width:390, edit:true});
  const row = svg.match(/<g data-line="\d+"[^>]*data-edit="cardmenu"[\s\S]*?<rect data-title-hit=""[^>]*\/>/);
  assert.ok(row, 'expected one editable source row');
  const menu = row[0].match(/<rect data-hit="" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  const rename = row[0].match(/<rect data-title-hit="" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  assert.ok(menu && rename);
  assert.ok(+menu[3] >= 44 && +menu[4] >= 44 && +rename[3] >= 44 && +rename[4] >= 44);
  const overlap = Math.min(+menu[1] + +menu[3], +rename[1] + +rename[3]) > Math.max(+menu[1], +rename[1]) &&
    Math.min(+menu[2] + +menu[4], +rename[2] + +rename[4]) > Math.max(+menu[2], +rename[2]);
  assert.equal(overlap, false, 'the visible rename and menu actions cannot compete for the same touch area');
});

test('Zone map keeps an authored field reachable through the quiet item menu', () => {
  const svg = render(model, resolved, ro, {...ctx, edit:true});
  assert.match(svg, /data-edit="cardmenu"[^>]*data-field-raw="watch 5 onboarding sessions"[^>]*data-key="test"/);
  assert.ok(!svg.includes('data-edit="field"'), 'the map does not add a second visual field just to preserve editability');
});

test('a comparison states every change inside the map', () => {
  const before = parse('preset: assumptions\nA @ 20,80\nGone @ 70,20');
  const after = parse('preset: assumptions\nA @ 40,70\nNew evidence about monthly renewals @ 70,20');
  const rr = resolve(after), svg = render(after, rr, readout(after, rr), ctx, mapDiffView(mapDiff(before, after), 'the prior quarterly review'));
  const since = [...svg.matchAll(/<text x="([\d.]+)"[^>]*font-size="12"[^>]*>([^<]*)<\/text>/g)].filter(m => +m[1] === 920);
  assert.match(since.map(m => m[2]).join(' '), /Since the prior quarterly review: 1 moved · 1 new \(New evidence about monthly renewals\) · 1 dropped\./);
  for(const [, x, line] of since) assert.ok(+x + line.length * 7 <= 1234, line + ' stays on the page');
  assert.match(svg, /stroke-dasharray/);
});

test('Zone map dark mode stays a quiet field with red reserved for the warning', () => {
  const dark = render(model, resolved, ro, {...ctx, dark:true, colors:{...ctx.colors,
    bg:'#121212', card:'#1a1a19', border:'#2e2e2c', ink:'#f4f4f1', muted:'#a7a7a3', accent:'#7c97ff', err:'#ff6b62'}});
  assert.match(dark, /data-map-layout="zone-map"/);
  assert.match(dark, /fill="#ff6e65">TEST FIRST</);
  assert.ok(!dark.includes('fill="#7c97ff"'), 'the inherited accent never becomes decorative map chrome');
});

test('Zone map keeps one shared key figure in its verdict, not a colour system', () => {
  const svg = render(model, resolved, ro, ctx);
  assert.match(svg, /<tspan class="vfig" fill="#594278"[^>]*>2 of 3<\/tspan>/);
});

test('Zone map treats named-zone labels as placement obstacles', () => {
  const m = parse('zones: grid 2x2\nzone 1,1: One very long deliberate scenario name\nSignal @ 25,25');
  const r = resolve(m), svg = render(m, r, readout(m, r), {...ctx, edit:true});
  const zone = svg.match(/<text x="[\d.]+" y="([\d.]+)" text-anchor="middle"[^>]*>ONE VERY LONG DELIBERATE SCENARIO NAME<\/text>/);
  const signal = svg.match(/<text data-edit="label"[^>]*data-raw="Signal" x="[\d.]+" y="([\d.]+)"[^>]*>Signal<\/text>/);
  assert.ok(zone && signal);
  assert.ok(Math.abs(+zone[1] - +signal[1]) >= 15,
    'the item label must not print on the named-zone baseline');
});

test('a very long title is cut at four lines with an ellipsis, on the plane and on the phone', () => {
  const long = parse('preset: assumptions\ntitle: ' + 'Long title words '.repeat(400) + '\nA claim @ 30,90');
  const word = parse('preset: assumptions\ntitle: ' + 'W'.repeat(20000) + '\nA claim @ 30,90');
  for(const m of [long, word]) for(const c of [ctx, {...ctx, width: 390}]){
    const svg = render(m, resolve(m), readout(m, resolve(m)), c);
    const lines = [...svg.matchAll(/<text data-title-line="(\d+)"[^>]*>([^<]*)</g)];
    assert.equal(lines.length, 4, 'four title lines, not ' + lines.length);
    assert.match(lines[3][2], /…$/);
  }
});
