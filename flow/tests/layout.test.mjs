import {test} from 'node:test';
import assert from 'node:assert/strict';
import {batchEconomics} from '../economics.js';
import {simulate, wipSweep, kneeWip, leverTriage} from '../engine.js';
import {renderBatch, renderReadout, renderTriage} from '../render.js';
import {svgTexts, svgSegments, segNearBox, boxesNear} from '../../dev/svg-geometry.mjs';

const colors = {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33', track: '#edf0ee', brandText: '#D62015'};
const px = f => +f.match(/([\d.]+)px/)[1];
/* 0.47em a character: wider than the house face measures (about 0.44em), so a pass here is not a measure-shaped pass */
const ctx = {colors, measure: (t, font) => t.length * px(font) * 0.47};
const textW = (t, size) => t.length * size * 0.47;
const GAP = 4;

/* every reachable slider combination of the batch lens that moves the optimum around the plot */
function* batchCases(){
  for(const demandPerWeek of [0.5, 1, 2, 4.5, 10]) for(const transactionCost of [100, 500, 1000, 5000, 10000])
    for(const holdCostPerItemWeek of [50, 500, 2500, 5000]) for(const currentBatch of [1, 4, 8, 15, 30])
      yield {demandPerWeek, transactionCost, holdCostPerItemWeek, currentBatch, maxBatch: 30};
}

test('batch lens: the "economic batch" label keeps clear of the curves, the marker, the yours line and the plot frame', () => {
  const bad = [];
  for(const p of batchCases()){
    const svg = renderBatch(batchEconomics(p), p, ctx);
    const texts = svgTexts(svg, (t, size) => textW(t, size));
    const label = texts.find(t => t.text.startsWith('economic batch'));
    const [fx, fy, fw, fh] = svg.match(/data-plot="([^"]+)"/)[1].split(' ').map(Number), frame = {x: fx, y: fy, w: fw, h: fh};
    const why = [];
    for(const {seg} of svgSegments(svg)) if(segNearBox(seg, label, GAP)) why.push('a line at ' + seg.map(q => q.map(Math.round)).join('-'));
    for(const t of texts) if(t !== label && boxesNear(label, t, GAP)) why.push('text "' + t.text + '"');
    const marker = svg.match(/<circle cx="([\d.]+)" cy="([\d.]+)"/);
    if(boxesNear(label, {x0: +marker[1] - 4.5, x1: +marker[1] + 4.5, y0: +marker[2] - 4.5, y1: +marker[2] + 4.5}, GAP)) why.push('the marker');
    if(label.x0 < frame.x + GAP || label.x1 > frame.x + frame.w - GAP || label.y0 < frame.y + GAP || label.y1 > frame.y + frame.h - GAP) why.push('the frame');
    if(why.length) bad.push(JSON.stringify(p) + ' -> ' + why.join(', '));
  }
  assert.equal(bad.length, 0, bad.length + ' of the reachable batch charts have a collision, first: ' + bad.slice(0, 3).join(' | '));
});

test('readout: the WIP knee label sits inside the throughput plot with a gap to its frame', () => {
  for(const p of [{demandPerWeek: 4.5, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5}, {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5}, {demandPerWeek: 6, itemDays: 8, team: 6, wipLimit: 12, cov: 1}]){
    const result = simulate(p), sweep = wipSweep(p), knee = kneeWip(sweep);
    const svg = renderReadout(result, sweep, knee, p, {...ctx, width: 860});
    const texts = svgTexts(svg, (t, size) => textW(t, size));
    const label = texts.find(t => t.text === 'WIP ' + knee && t.size >= 12 && t.y0 > 300);
    const [fx, fy, fw, fh] = svg.match(/data-plot="([^"]+)"/)[1].split(' ').map(Number), frame = {x: fx, y: fy, w: fw, h: fh};
    assert.ok(label, 'label found');
    assert.ok(label.y0 >= frame.y + GAP && label.y1 <= frame.y + frame.h - GAP, 'WIP ' + knee + ' label box ' + label.y0.toFixed(1) + '..' + label.y1.toFixed(1) + ' inside frame ' + frame.y + '..' + (frame.y + frame.h));
    for(const {seg} of svgSegments(svg)) assert.ok(!segNearBox(seg, label, GAP), 'WIP ' + knee + ' label is clear of the plotted line');
  }
});

const healthyP = {demandPerWeek: 3, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};
const busyP = {demandPerWeek: 4.5, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};
const overP = {demandPerWeek: 6, itemDays: 4, team: 4, wipLimit: 4, cov: 0.5};
const triageCases = [[healthyP, 0], [busyP, 0], [overP, 20], [healthyP, 30], [{...overP, team: 8, itemDays: 12}, 60]];

/* the text boxes of a triage chart at each width, none touching another text box, the dashed "today" line or the edge */
for(const [label, width] of [['wide, 860', undefined], ['phone, 366', 366], ['phone, 320', 320]]){
  test('triage lens (' + label + '): text keeps 4px from other text and from the today line, and stays inside the chart', () => {
    const bad = [];
    for(const [p, backlog] of triageCases){
      const tri = leverTriage(p, {initialBacklog: backlog});
      const svg = renderTriage(tri, p, backlog, {...ctx, width});
      const W = +svg.match(/<svg[^>]* width="(\d+)"/)[1];
      const texts = svgTexts(svg, (t, size, wt) => textW(t, size) * (wt >= 600 ? 1.05 : 1));
      const today = texts.find(t => t.text === 'today');
      const id = 'backlog ' + backlog + ' ' + tri.mode;
      for(const t of texts){
        if(t.x0 < 0 || t.x1 > W) bad.push(id + ': "' + t.text + '" runs outside the chart ' + t.x0.toFixed(0) + '..' + t.x1.toFixed(0) + ' of ' + W);
        for(const u of texts) if(u !== t && texts.indexOf(u) > texts.indexOf(t) && boxesNear(t, u, GAP)) bad.push(id + ': "' + t.text + '" touches "' + u.text + '"');
        for(const {seg, a, at} of svgSegments(svg)) if(/stroke-dasharray="3 3"/.test(a) && segNearBox(seg, t, 2) && !(t.halo && at < t.at)) bad.push(id + ': the today line crosses "' + t.text + '"');
      }
      assert.equal(!!today, (tri.mode === 'drain' ? tri.base.drainDays : tri.base.leadP85) != null, id + ': a today label exactly when there is a baseline');
    }
    assert.equal(bad.length, 0, bad.slice(0, 4).join(' | '));
  });
}

test('triage lens: the phone chart is drawn at the width given, so it never pans', () => {
  const tri = leverTriage(busyP, {initialBacklog: 0});
  const svg = renderTriage(tri, busyP, 0, {...ctx, width: 366});
  assert.match(svg, /<svg[^>]* width="366"/);
});
