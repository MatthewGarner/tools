/* The drawing carries the finding: a branch is as thick as it is likely, and every value sits on one scale. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate} from '../engine.js';
import {render} from '../render.js';

const measure = (text, font) => String(text).length * (parseFloat(/([\d.]+)px/.exec(font)?.[1]) || 12) * .55;
const draw = source => { const model = parse(source); return render(model, evaluate(model, {sims: 2000}), {measure, width: 1200, today: '2026-12-24'}); };
const widths = svg => [...svg.matchAll(/data-tree-edge="" d="[^"]*" fill="none" stroke="[^"]*" stroke-width="([\d.]+)"/g)].map(m => Number(m[1]));

test('branches of a chance add up to the line that came in, in proportion to their odds', () => {
  const w = widths(draw('Bid\n  Submit: -10\n    Outcome\n      Win (p=0.25): 100\n      Lose (p=rest): 0\n  Wait: 0')).sort((a, b) => a - b);
  assert.deepEqual(w, [3.5, 10.5, 14, 14, 14]);   // 14 wide when certain: a quarter, three quarters, then the sure steps
});

test('odds that do not reach one are shared out as the engine shares them', () => {
  const w = widths(draw('Bid\n  Submit\n    Outcome\n      A (p=0.2): 1\n      B (p=0.2): 2\n  Wait: 0')).sort((a, b) => a - b);
  assert.deepEqual(w.slice(0, 2), [7, 7]);
});

test('the value scale holds zero, so a loss lies to its left and a gain to its right', () => {
  const svg = draw('Bid\n  Good: 100\n  Bad: -50');
  const strips = [...svg.matchAll(/data-value-strip=""[^]*?<\/g>/g)].map(m => m[0]);
  const at = s => ({zero: Number(/<line x1="([\d.]+)" y1="[\d.]+" x2="\1"/.exec(s)[1]), dot: Number(/<circle cx="([\d.]+)"/.exec(s)[1])});
  assert.equal(strips.length, 3);
  const sides = strips.map(at).map(p => Math.sign(p.dot - p.zero));
  assert.ok(sides.includes(-1) && sides.includes(1), sides.join());
});
