/* A likelihood range is read evenly around its middle, as Tree and Bets read a chance. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newEntry, exposure} from '../register.js';

test('a likelihood of 20 to 60% is centred on 40%, and mirrors 40 to 80%', () => {
  const low = newEntry('low', {p: [20, 60], impact: [100, 100]}), high = newEntry('high', {p: [40, 80], impact: [100, 100]});
  const x = exposure([low, high], {nsim: 40000}), a = x.get(low.id), b = x.get(high.id);
  assert.ok(Math.abs(a.p50 - 40) < .5, 'middle ' + a.p50);
  assert.ok(Math.abs((a.p10 + a.p90) / 2 - 40) < .5, 'even either side ' + a.p10 + ' to ' + a.p90);
  assert.ok(Math.abs(a.p10 + b.p90 - 100) < 1 && Math.abs(a.p90 + b.p10 - 100) < 1, 'the mirror');
});
