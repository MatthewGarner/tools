import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readLinkState} from '../engine.js';
const ok = {q: 'Which first?', items: ['a', 'b', 'c'], duels: [{a: 0, b: 1, w: 0}, {a: 1, b: 2, w: 2, sup: true, tag: 'cost'}], finished: true};

test('a link made by the page itself is read whole', () => {
  assert.deepEqual(readLinkState(ok), ok);
});
test('a link whose shape is wrong is refused, not repaired', () => {
  for(const bad of [
    null, 5, 'x', [], {},
    {...ok, q: 5},                                  // s.replace is not a function in the renderer
    {...ok, items: ['a', 'b']},                     // fewer than three contenders
    {...ok, items: ['a', {x: 1}, 'c']},             // "[object Object]"
    {...ok, items: Array.from({length: 21}, (_, i) => 'i' + i)},   // the page keeps 20
    {...ok, duels: [null]},                         // reading 'sup' of null
    {...ok, duels: [{a: 0, b: 9, w: 0}]},           // a contender that is not there
    {...ok, duels: [{a: 0, b: 1, w: 2}]},           // a winner who was not in the duel
    {...ok, duels: [{a: 1, b: 1, w: 1}]},
    {...ok, duels: 'x'},
  ]) assert.equal(readLinkState(bad), null, JSON.stringify(bad));
});
