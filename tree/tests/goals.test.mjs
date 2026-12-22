import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, isConfigLine} from '../parse.js';
import {evaluate, evalDet} from '../engine.js';
import {createEvalMemo} from '../eval-memo.js';
import {runEvaluation, decodeResults} from '../eval-wire.js';
import {render, treeVerdictParts} from '../render.js';
import {closeCall} from '../comparison.js';
import {amountIn, spanIn, pricedCopy} from '../format.js';
import {trialTree, assumptions, midpoints} from '../scenario.js';
import {fixedChoice, valueOfInformation} from '../information.js';

const commute = (goal, bus = '15') => `title: Cycle or catch the bus?
${goal}
Choose
  Bus
    Roads
      Clear (p=55%): ${bus}
      Traffic (p=rest): 45
  Cycle: 27`;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);

test('a goal sets the unit and which end wins, with ranges and at every choice', () => {
  for(const [goal, unit, min, wins] of [['min: minutes', 'minutes', true, 'Cycle'], ['max: minutes', 'minutes', undefined, 'Bus'],
    ['min: £', '£', true, 'Cycle'], ['max: €', '€', undefined, 'Bus'], ['currency: $', '$', undefined, 'Bus']]){
    const model = parse(commute(goal));
    assert.deepEqual([model.currency, model.min, model.warnings], [unit, min, []], goal);
    assert.equal(evaluate(model).policy.get(model.root).label, wins, goal);
    assert.equal(evalDet(model).rec.label, wins, goal);
  }
  const ranged = parse(commute('min: minutes', '8 to 14'));
  const results = evaluate(ranged);
  assert.equal(results.policy.get(ranged.root).label, 'Bus');
  // Cycle or a later bus: the later choice also takes the lower time.
  const nested = parse('min: hours\nChoose\n  Wait\n    Early: 4\n    Late: 9\n  Go: 5');
  assert.equal(evaluate(nested).stats.get(nested.root).mean, 4);
});

test('a goal that cannot be read is skipped and said, and an option called Max or Min stays an option', () => {
  for(const bad of ['min: kilowatt hours', 'max: 3x'.replace('3x', 'a|b'), 'min:']){
    const model = parse(bad + '\nChoose\n  A: 1\n  B: 2');
    assert.equal(model.root.label, 'Choose', bad);
    assert.match(model.warnings[0], /^line 1: give the goal one unit, such as min: hours or max: £/, bad);
  }
  const both = parse('min: hours\ncurrency: £\nChoose\n  A: 1\n  B: 2');
  assert.deepEqual([both.currency, both.warnings], ['hours', ['line 2: the goal already sets the unit. The tool kept hours.']]);
  const twice = parse('min: hours\nmax: people\nChoose\n  A: 1\n  B: 2');
  assert.deepEqual([twice.currency, twice.min, twice.warnings.length], ['hours', true, 1]);
  assert.equal(parse('Choose\n  Max: 500\n  Min: 200').root.children[0].label, 'Max');
  assert.equal(parse('max: 500\nmin: 200').root.children.length, 2);
  for(const [line, is] of [['min: hours', true], ['max: £', true], ['max: £500', false], ['Max: 500', false], ['title: x', true], ['Bus: 4', false]])
    assert.equal(isConfigLine(line), is, line);
});

test('the same tree with the opposite goal is a different evaluation, here and in the worker', () => {
  const memo = createEvalMemo(), max = parse(commute('max: minutes')), min = parse(commute('min: minutes'));
  const winner = model => { const r = memo.get(model); return r.policy.get(model.root).label; };
  assert.deepEqual([winner(max), winner(min), winner(parse(commute('max: minutes')))], ['Bus', 'Cycle', 'Bus']);
  const wire = decodeResults(min.root, runEvaluation({root: min.root, min: true}));
  assert.equal(wire.policy.get(min.root).label, 'Cycle');
});

test('amounts read in their own unit', () => {
  const size = v => String(v);
  assert.deepEqual([amountIn('£', size)(-4), amountIn('hours', size)(-4), amountIn('people', size)(12)], ['−£4', '−4 hours', '12 people']);
  assert.deepEqual([spanIn('£', size)(1, 2, ' … '), spanIn('hours', size)(1, 2, ' … ')], ['£1 … £2', '1 … 2 hours']);
  const model = parse(commute('min: minutes', '8 to 14')), results = evaluate(model);
  assert.match(treeVerdictParts(model, results).line, /^Choose Bus: expected value [\d.]+ minutes$/);
  for(const intent of ['native', 'live-narrow', 'presentation']){
    const svg = render(model, results, {measure: (t, f) => t.length * 7, intent, width: 375, today: '2026-12-22'});
    assert.doesNotMatch(svg, /minutes\d|£|minutes … \d+ minutes/, intent);
  }
  assert.match(render(model, results, {measure: t => t.length * 7, intent: 'native', today: '2026-12-22'}), /lower expected value than Cycle/);
  const said = pricedCopy({winnerLabel: 'Bus', kind: 'value', label: 'Traffic', currency: 'minutes', x: 45, boundary: 50, trackLo: 0, trackHi: 90});
  assert.equal(said, 'Bus stays the best option until the payoff of Traffic rises above 50 minutes. That is 5 minutes from the current value.');
});

test('too close to call finds the nearest rival when the lowest wins', () => {
  const model = parse('min: hours\nChoose\n  A: 9 to 11\n  B: 9 to 11\n  C: 40 to 50');
  assert.notEqual(closeCall(model, evaluate(model))?.rival.label, 'C');
  assert.ok(closeCall(model, evaluate(model)));
});

test('a trial and the value of a test keep the goal', () => {
  const model = parse(commute('min: minutes')), field = assumptions(model).find(f => f.prob);
  const trial = trialTree(model, new Map([[field, .8]]));
  assert.equal(trial.min, true);
  assert.equal(evalDet(trial).rec.label, 'Bus');
  near(midpoints(trial)[0], 21);
  // 28.5 by bus, 27 by bike. A perfect report saves 12 minutes on 55% of days.
  const value = valueOfInformation(fixedChoice(model), {accuracy: 1, cost: 1});
  assert.equal(value.now.action, 'Cycle');
  near(value.now.best, 27); near(value.evpi, 6.6); near(value.evsi, 6.6); near(value.net, 5.6); near(value.afterFee, 21.4);
  assert.deepEqual(value.signals.map(s => s.action), ['Bus', 'Cycle']);
  near(value.signals[0].best, 15); near(value.signals[1].best, 27);
});
