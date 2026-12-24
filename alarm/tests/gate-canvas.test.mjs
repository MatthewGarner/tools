import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layoutFlow} from '../gate-canvas.js';
const geom = {w: 800, pitch: 15};
const dots = Array.from({length: 100}, (_, i) => ({real: i < 10, score: i < 55 ? 2 : -1}));

test('single stage: two terminal bins, counts add up', () => {
  const {bins, positions} = layoutFlow(dots, [{split: d => d.score > 0}], geom);
  assert.equal(bins.length, 2);
  assert.equal(bins[0].count + bins[1].count, 100);
  assert.equal(positions.length, 100);
});
test('bins group by class: real dots contiguous within a bin', () => {
  const {positions} = layoutFlow(dots, [{split: d => d.score > 0}], geom);
  const alarm = positions.filter(p => p.pass[0]).sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
  const flags = alarm.map(p => dots[p.i].real);
  const firstBenign = flags.indexOf(false);
  assert.ok(firstBenign === -1 || flags.slice(firstBenign).every(f => !f));  // no real after benign
});
test('two stages: three terminal bins (proves the #105 API)', () => {
  const {bins} = layoutFlow(dots, [{split: d => d.score > 0}, {split: d => d.score > 1}], geom);
  assert.equal(bins.length, 3);
  assert.equal(bins.reduce((s, b) => s + b.count, 0), 100);
});
test('layout is pure and deterministic', () => {
  const a = layoutFlow(dots, [{split: d => d.score > 0}], geom);
  assert.deepEqual(a, layoutFlow(dots, [{split: d => d.score > 0}], geom));
});

test('every dot takes the same room in both groups, inside a height that does not move with the split', () => {
  const at = cut => layoutFlow(dots, [{split: (d, i) => dots.indexOf(d) < cut}], {w: 390, pitch: 10});
  const {positions, h} = at(37), one = positions.filter(p => p.bin === 0), two = positions.filter(p => p.bin === 1);
  const step = group => Math.round((group[1].x1 - group[0].x1) * 100) / 100;
  assert.equal(step([...one].sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1)), step([...two].sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1)));
  for(const cut of [0, 1, 38, 39, 40, 99, 100]){
    const l = at(cut);
    assert.equal(l.h, h);
    assert.ok(Math.max(...l.positions.map(p => p.y1)) <= h && Math.max(...l.positions.map(p => p.x1)) <= 390, 'cut ' + cut);
  }
});
