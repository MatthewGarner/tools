/* What the plan tells its author: the page's own line first, then what an open bet's answer would break. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, roadmapVerdict} from '../parse.js';
import {breakingAnswers, roadmapFindings} from '../findings.js';

const lines = src => breakingAnswers(parse(src)).map(b => b.line);
const PLAN = 'NOW\nCore: Trial [doing] [bet: trial]\nNEXT\nCore: Rollout [if trial]\nCore: Fallback [unless trial]\nLATER\n';

test('an open bet that would drop a need names the answer, the item and the need', () => {
  assert.deepEqual(lines(PLAN + 'Core: Launch [needs: Rollout]'), ['If the trial bet does not pay off, Launch loses Rollout, which it needs.']);
  assert.deepEqual(lines(PLAN + 'Core: Launch [needs: Fallback]'), ['If the trial bet pays off, Launch loses Fallback, which it needs.']);
});
test('conditional work with a fixed date is named when the answer drops it', () => {
  const [line, ...rest] = lines(PLAN + 'Core: Report [if trial] [fixed: 2027-06-30]');
  assert.match(line, /^If the trial bet does not pay off, Report falls away\. It has a fixed date, /);
  assert.deepEqual(rest, []);
});
test('no look-ahead when both sides stand or fall together, the work is done, or the bet is settled', () => {
  assert.deepEqual(lines(PLAN + 'Core: Launch'), []);
  assert.deepEqual(lines(PLAN + 'Core: Launch [if trial] [needs: Rollout]'), []);
  assert.deepEqual(lines(PLAN + 'Core: Launch [done] [needs: Rollout]'), []);
  assert.deepEqual(lines(PLAN.replace('[bet: trial]', '[bet: trial won]') + 'Core: Launch [needs: Rollout]'), []);
});
test('the first finding is the line the page shows', () => {
  const model = parse(PLAN + 'Core: Launch [needs: Rollout]');
  const found = roadmapFindings(model);
  assert.deepEqual(found[0], {code: 'verdict', message: roadmapVerdict(model).line});
  assert.equal(found[1].line, 7);
  assert.deepEqual(roadmapFindings(parse('')), []);
});
