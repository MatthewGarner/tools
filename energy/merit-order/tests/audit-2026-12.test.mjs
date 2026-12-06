/* Energy audit 2026-12 (Merit order): M1 storage offer provenance, M2 negative money, M3 "not dispatched". */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../render.js';
import {buildStack, applyAdv, editAdv} from '../stack.js';
import {dispatch} from '../engine.js';
import {paramsFor, WORLDS, conditionNote} from '../scenarios.js';

const CTX = {colors: {card:'#fff', border:'#ddd', ink:'#222', muted:'#667', accent:'#08c', bg:'#f7f8f6', err:'#b33'},
  palette: R.MERIT_PALETTE.light, measure: t => t.length * 7};
const state = (world, condition, adv = {}, patch = {}) => {
  const params = {...paramsFor(world, condition), ...patch};
  const generators = applyAdv(buildStack(params, WORLDS[world].catalogue), adv);
  return {state: {generators, demand: params.demand, wind: params.wind}, result: dispatch(generators, params.demand), params};
};

test('M1: when BESS is marginal the verdict says its offer is the model\'s charging cost over efficiency', () => {
  for(const world of ['ee', 'he']){
    const {state: s, result} = state(world, null);
    assert.equal(result.marginalName, 'BESS');
    const v = R.buildVerdict(result, s);
    assert.match(v, /clears at £47\/MWh — BESS is the marginal plant and sets the price\./);
    assert.match(v, /Its offer is this model's assumed £40 charging cost ÷ 85% round-trip efficiency\./);
  }
});

test('M1: pumped storage names its own efficiency, and a changed charging cost follows the parameter', () => {
  const {state: s, result} = state('ee', null, {}, {chargePrice: 60});
  const marg = result.sorted.find(g => g.name === result.marginalName);
  assert.ok(marg.storage, 'storage is marginal at £60 charge too (' + result.marginalName + ')');
  const rte = result.marginalName === 'BESS' ? 85 : 75;
  assert.match(R.buildVerdict(result, s), new RegExp(`assumed £60 charging cost ÷ ${rte}% round-trip efficiency`));
});

test('M1: wherever storage is marginal the sentence appears; wherever it is not it does not', () => {
  let storage = 0, other = 0;
  for(const world of Object.keys(WORLDS)) for(const cond of [null, 'windy', 'coldPeak', 'gasSpike', 'negative'])
    for(let demand = 4; demand <= 88; demand += 4){
      const {state: s, result} = state(world, cond, {}, {demand});
      const v = R.buildVerdict(result, s);
      const marg = result.sorted.find(g => g.name === result.marginalName);
      if(marg?.storage && result.unmet < 5e-4){ storage++; assert.match(v, /assumed £\d+ charging cost ÷ \d+% round-trip efficiency/, `${world} ${cond} ${demand}`); }
      else { other++; assert.doesNotMatch(v, /charging cost/, `${world} ${cond} ${demand}`); }
    }
  assert.ok(storage > 5 && other > 50, `both branches exercised (${storage}/${other})`);
});

test('M1: a hand-edited storage bid is not described as the model\'s assumption', () => {
  const {state: s, result} = state('ee', null, editAdv({}, 'BESS', 'cost', 60));
  assert.equal(result.marginalName, 'BESS');
  const v = R.buildVerdict(result, s);
  assert.doesNotMatch(v, /assumed/);
  assert.match(v, /Its offer is the £60\/MWh you edited\./);
  // editing only the capacity leaves the bid following the model
  const cap = state('ee', null, editAdv({}, 'BESS', 'capacity', 20));
  assert.match(R.buildVerdict(cap.result, cap.state), /assumed £40 charging cost ÷ 85%/);
});

test('M2: negative money prints as −£30, never £-30, in the verdict, labels, axis, markdown and receipt', () => {
  const {state: s, result, params} = state('gbToday', 'negative');
  assert.equal(result.clearingPrice, -30);
  const v = R.buildVerdict(result, s);
  assert.match(v, /clears at −£30\/MWh/);
  assert.equal(R.buildVerdictParts(result, s).fig, '−£30/MWh');
  const svg = R.renderStack(s, CTX, {forExport: true});
  assert.ok(svg.includes('−£50'), 'the axis foot is −£50');
  assert.ok(svg.includes('−£30/MWh clears'), 'the clearing label');
  const all = [v, svg, R.toMarkdown(s, result), R.outcomeLine(result, s),
    ...R.receiptLines(s, {worldLabel: 'GB today', gas: params.gas, carbon: params.carbon, importsInstalled: 10.3, adv: {}}),
    R.calloutMath(s.generators[0], result.perPlant[s.generators[0].name], null)];
  for(const text of all) assert.doesNotMatch(text, /£-|£−/, text.slice(0, 120));
  assert.match(R.outcomeLine(result, s), /^Clears −£30\/MWh/);
  assert.match(R.calloutMath(s.generators[0], result.perPlant[s.generators[0].name], null), /at −£30\/MWh/);
});

test('M2: the money formatter rounds like the page did, and a rounded zero has no sign', () => {
  assert.equal(R.fmtMoney(47.06), '£47');
  assert.equal(R.fmtMoney(-0.4), '£0');
  assert.equal(R.fmtMoney(-30), '−£30');
  assert.equal(R.fmtMoney(-12.3, 2), '−£12.3');
  assert.equal(R.fmtMoney(0), '£0');
});

test('M3: the Markdown column and the callout say "not dispatched", not "stranded"', () => {
  const {state: s, result} = state('gbToday', null);
  const md = R.toMarkdown(s, result);
  assert.match(md, /\| Plant \| Cost £\/MWh \| Dispatched GW \| Not dispatched \(GW\) \| Rent \|/);
  assert.doesNotMatch(md, /tranded/);
  const g = s.generators.find(x => x.name === 'CCGT 60%');
  const line = R.calloutMath(g, result.perPlant[g.name], null);
  assert.match(line, /GW not dispatched, /);
  assert.doesNotMatch(line, /tranded/);
});
