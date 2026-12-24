/* The register is ordered by what a risk costs on average. Expected values come from a simulation written here. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newEntry, exposure, ranked, markdown} from '../register.js';
import {renderRegister} from '../render-register.js';

const Z90 = 1.6448536, N = 400000;
let seed = 99;
const u = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + .5) / 4294967296; };
const g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
function average([a, b], [lo, hi]){
  let sum = 0;
  for(let i = 0; i < N; i++){
    const p = Math.max(0, Math.min(100, (a + b) / 2 + (b - a) / (2 * Z90) * g())) / 100;
    sum += p * (lo ? Math.exp((Math.log(lo) + Math.log(hi)) / 2 + Math.log(hi / lo) / (2 * Z90) * g()) : Math.max(0, hi / 2 + hi / (2 * Z90) * g()));
  }
  return sum / N;
}
test('the average exposure matches a simulation from the definitions', () => {
  for(const [p, impact] of [[[30, 55], [60, 180]], [[2, 15], [100, 4000]], [[0, 10], [0, 50]], [[80, 100], [40, 40]]]){
    const e = newEntry('x', {p, impact}), got = exposure([e]).get(e.id).mean, want = average(p, impact);
    assert.ok(Math.abs(got / want - 1) < .02, `${p} x ${impact}: ${got} against ${want}`);
  }
});
test('a rare, severe risk is listed above a likely, small one that costs less on average', () => {
  const small = newEntry('Small', {p: [50, 70], impact: [40, 80]}), severe = newEntry('Severe', {p: [2, 15], impact: [20, 4000]});
  const doc = {entries: [small, severe]}, x = exposure(doc.entries);
  assert.ok(x.get(severe.id).p50 < x.get(small.id).p50 && x.get(severe.id).mean > x.get(small.id).mean);
  assert.deepEqual(ranked(doc.entries, x).map(e => e.text), ['Severe', 'Small']);
  assert.match(renderRegister(doc, x), /Review first, at <b>[^<]+<\/b> average exposure: Severe\./);
  assert.match(markdown(doc, x), /\| 1 \| Severe .*\n\| 2 \| Small /);
  assert.ok(Math.abs(x.portfolio.mean - x.get(severe.id).mean - x.get(small.id).mean) < 1e-9, 'the portfolio average is the sum of the rows');
});
