// A merchant range with no width (lo = hi) must give one consistent statement: the warnings make no
// claim about when a floor binds, a toll beats merchant or cover pays, and the verdict is the
// engine's own arithmetic against that single figure.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {riskVerdict} from '../render.js';

const CLAIM = /binds|beats merchant|P5|P95|median year/;
for(const [merchant, tail] of [['0..0', 'floor: 0\ntoll: 0\ninsure: premium 1 attach 0'], ['100..100', 'floor: 90\nfloor: 110\ntoll: 95\ninsure: premium 2 attach 50']]){
  test(`risk: merchant ${merchant} says the range has no width and makes no claim about binding`, () => {
    const m = parse('merchant: ' + merchant + '\n' + tail);
    const claims = m.warnings.filter(w => CLAIM.test(w));
    assert.deepEqual(claims, [], 'no binding claim from a range with no width: ' + claims.join(' | '));
    assert.equal(m.warnings.filter(w => /no width|zero-width/.test(w)).length, 1, m.warnings.join(' | '));
  });
}
test('risk: merchant 0..0 with floor 0 reads one way end to end', () => {
  const m = parse('merchant: 0..0\nfloor: 0');
  const v = riskVerdict(simulate(m), m);
  assert.match(v, /never binds/);
  assert.ok(!m.warnings.some(w => /binds/.test(w)), m.warnings.join(' | '));
});
