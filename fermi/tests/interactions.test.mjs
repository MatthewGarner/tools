import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {effectiveHorizon, cashflowHashState, cashflowTailNote, parseCashflowInputs, periodsFromLink} from '../interactions.js';

test('cashflow horizon never claims fewer periods than the entered schedule uses', () => {
  assert.equal(effectiveHorizon(1, 4), 3);
  assert.equal(effectiveHorizon('12', 4), 12);
  assert.equal(effectiveHorizon('bad', 4), 3);
  assert.equal(effectiveHorizon(100, 4), 60);
});

test('cashflow URL state carries the threshold and the effective horizon', () => {
  const state = cashflowHashState({grain: 'year', horizon: 1, rlo: '8', rhi: '12',
    periods: [{lo: '-10', hi: '-8'}, {lo: '2', hi: '4'}, {lo: '3', hi: '5'}],
    debtOn: false}, '250');
  assert.equal(state.h, 2);
  assert.equal(state.ct, '250');
});

test('blank cashflow threshold stays out of compact URL state', () => {
  const state = cashflowHashState({grain: 'month', horizon: 4, rlo: '0', rhi: '0',
    periods: [{lo: '1', hi: '1'}, {lo: '2', hi: '2'}], debtOn: true,
    dscr: '1.3', rd: '6.5', sizingCase: 'central', tenor: '3'}, '');
  assert.equal('ct' in state, false);
  assert.equal(state.ten, '3');
});

test('cashflow tail copy never presents an inverted period range', () => {
  assert.equal(cashflowTailNote(3, 4), 'Entered periods cover the full horizon');
  assert.equal(cashflowTailNote(5, 4), 't4…t5 repeat the t3 range');
});

test('cashflow scalar fields read numbers as the range boxes do: suffixes count, junk is refused (FM-28)', () => {
  const parsed = parseCashflowInputs({
    periods: [{lo: '-80k', hi: '-120k'}, {lo: '90k', hi: '40k'}],
    horizon: 4, grain: 'year', rateLower: '12', rateUpper: '8k',
    debtEnabled: true, dscr: '1.4k', costOfDebt: '6.5', tenor: '3', sizingCase: 'central',
  });
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.rate, {lo: 12, hi: 8000});
  assert.deepEqual(parsed.periods, [{lo: -120_000, hi: -80_000}, {lo: 40_000, hi: 90_000}]);
  assert.equal(parsed.debt.dscr, 1400);
  assert.equal(parsed.debt.costOfDebt, 0.065);
  const junk = parseCashflowInputs({
    periods: [{lo: '-8', hi: '-6'}, {lo: '4', hi: '9'}], horizon: 2, grain: 'year',
    rateLower: '12abc', rateUpper: '9', debtEnabled: true, dscr: '1.3x', costOfDebt: '6.5 to 8', tenor: '', sizingCase: 'central',
  });
  assert.equal(junk.rate, null);
  assert.equal(junk.debtErrors.length, 2);
});

test('a link period list skips entries that are not pairs instead of crashing (FM-28)', () => {
  assert.deepEqual(periodsFromLink([null, ['-5', '-3'], 'x', 7, ['1'], ['2', '4']]),
    [{lo: '-5', hi: '-3'}, {lo: '1', hi: ''}, {lo: '2', hi: '4'}]);
  assert.deepEqual(periodsFromLink([null]), []);
  assert.deepEqual(periodsFromLink({}), []);
});

test('cashflow source grammar refuses a fractional or out-of-range tenor', () => {
  for (const tenor of ['2.5', '61']) {
    const parsed = parseCashflowInputs({
      periods: [{lo: '-10', hi: '-8'}, {lo: '2', hi: '4'}],
      horizon: 2, grain: 'year', rateLower: '8', rateUpper: '12',
      debtEnabled: true, dscr: '1.3', costOfDebt: '6.5', tenor, sizingCase: 'central',
    });
    assert.ok(parsed.spec, 'the valid cashflow remains available');
    assert.equal(parsed.spec.debt, undefined);
    assert.match(parsed.spec.debtError, /Tenor/);
    assert.match(parsed.errors.join(' '), /Tenor/);
  }
});

test('invalid debt fields pause only debt sizing, not a valid base cashflow', () => {
  const parsed = parseCashflowInputs({
    periods: [{lo: '-10', hi: '-8'}, {lo: '2', hi: '4'}],
    horizon: 2, grain: 'year', rateLower: '8', rateUpper: '12',
    debtEnabled: true, dscr: 'zero', costOfDebt: '-101', tenor: '2.5', sizingCase: 'central',
  });
  assert.ok(parsed.spec);
  assert.equal(parsed.spec.debt, undefined);
  assert.match(parsed.spec.debtError, /DSCR/);
  assert.match(parsed.spec.debtError, /Cost of debt/);
  assert.match(parsed.spec.debtError, /Tenor/);
});

test('the web cashflow form delegates its scalar boundary to the shared source parser', () => {
  const shell = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(shell, /parseCashflowInputs/);
  assert.ok(shell.includes('function cfParse(){\n  return parseCashflowInputs('));
});

test('the link between periods is saved only when set, and only as a known choice', () => {
  const base = {grain: 'year', horizon: 1, rlo: '8', rhi: '12', periods: [{lo: '-10', hi: '-8'}, {lo: '2', hi: '4'}], debtOn: false};
  assert.equal(cashflowHashState({...base, link: 'partly'}).k, 'partly');
  for(const link of [undefined, 'none', 'junk', 'constructor']) assert.equal('k' in cashflowHashState({...base, link}), false, String(link));
  const parse = link => parseCashflowInputs({...base, rateLower: '8', rateUpper: '12', link}).spec;
  assert.equal(parse('full').link, 'full');
  assert.equal('link' in parse('none'), false);
});
