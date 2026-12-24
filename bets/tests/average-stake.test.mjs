/* Stake totals and the 40% flag use the average of the stakes the runs draw, not the middle of each range. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {averageAmount} from '../../assets/averages.js';
import {mulberry32, gaussian, Z90} from '../../assets/series.js';

const board = stakes => parse('Bets\n' + stakes.map((s, i) => '  B' + i + ': stake ' + s + ', odds 40-50%, payoff 400-900\n    kill: x').join('\n'));
const drawn = (lo, hi, n = 400000) => { const g = gaussian(mulberry32(7)); let t = 0; for(let i = 0; i < n; i++) t += lo > 0 ? Math.exp(Math.log(lo * hi) / 2 + Math.log(hi / lo) / (2 * Z90) * g()) : Math.max(0, hi / 2 + hi / (2 * Z90) * g()); return t / n; };

test('the average of a stake range is the average the runs draw', () => {
  for(const [lo, hi] of [[20, 400], [50, 200], [0, 100], [90, 110]]) assert.ok(Math.abs(averageAmount([lo, hi]) / drawn(lo, hi) - 1) < .01, lo + ' to ' + hi);
  assert.equal(averageAmount([60, 60]), 60);
});

test('a wide stake is not flagged for a share it does not have', () => {
  assert.equal(simulate(board(['20-400', '150', '140']), {nsim: 200}).concentration, null);
  const real = simulate(board(['20-400', '300', '100']), {nsim: 200}).concentration;
  assert.equal(real.name, 'B1');
  assert.ok(Math.abs(real.share - 300 / (400 + averageAmount([20, 400]))) < 1e-9);
});
