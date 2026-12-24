/* What the cash-flow page says about its results (FM-2, 3, 21, 22, 24, 25, 26, 29, Q3, Q6).
   The random stream is untouched: only quantile bookkeeping and sentences change. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateCashflow} from '../cashflow.js';
import {verdictLines, financeVerdict, cashflowMarkdown} from '../render-cashflow.js';
import {cashflowMethod, linkLine} from '../words.js';
import {linkReading} from '../cashflow.js';
import {renderCashflow} from '../render-cashflow.js';

const R = (lo, hi) => ({lo, hi});
const investSpec = {periods: [R(-250e3, -180e3), R(-40e3, 20e3), R(30e3, 90e3), R(60e3, 140e3)],
  horizon: 5, grain: 'year', rate: R(8, 12)};
const never28 = {periods: [R(93.8, 93.8), R(-3.4, -1.6)], horizon: 40, grain: 'year', rate: R(0, 0)};
const base = {npv: {p10: -38800, p50: 15100, p90: 73200, pPos: 0.64}, irr: {p50: 0.12, undefinedShare: 0},
  period: {kind: 'payback', p10: 3, p50: 4, p90: 5, neverShare: 0}, grain: 'year', framing: 'invest', outlay: true};

test('FM-2: P10 to P90 is the 80% range', () => {
  const v = verdictLines(base);
  assert.match(v.head, /80% range/);
  assert.doesNotMatch(v.head, /90%/);
  const md = cashflowMarkdown(simulateCashflow(investSpec, {seed: 2, n: 500}), investSpec, 'https://example.test/');
  assert.match(md, /80% range/);
  assert.doesNotMatch(md, /\*\*Cashflow — [^*]*90% range/);
});

test('FM-3: cash-out quantiles are over all runs, a never-run counted beyond the horizon', () => {
  const r = simulateCashflow(never28, {seed: 0xCA5F, n: 10000});
  assert.ok(r.period.neverShare > 0.2 && r.period.neverShare < 0.4, 'a real never-share');
  const y = r.period.p50;
  assert.ok(Number.isInteger(Math.round(y)) && y > 0);
  // half of ALL runs have cashed out by the quoted year: rerun with the horizon cut there
  const byYear = h => 1 - simulateCashflow({...never28, horizon: h}, {seed: 0xCA5F, n: 10000}).period.neverShare;
  assert.ok(byYear(Math.ceil(y)) > 0.48, 'at least half cashed out by year ' + y + ': ' + byYear(Math.ceil(y)));
  assert.ok(byYear(Math.ceil(y) - 1) < 0.52, 'not yet half the year before');
  assert.ok(r.period.p10 <= r.period.p50);
});

test('FM-3 / Q6: a quoted quantile that falls among never-runs is "not within the horizon"', () => {
  const r = simulateCashflow(never28, {seed: 0xCA5F, n: 10000});
  assert.equal(r.period.p90, null, 'p90 sits among the 28% that never cash out');
  const runway = {npv: base.npv, irr: base.irr, grain: 'year', framing: 'runway',
    period: {kind: 'cashout', p10: 20, p50: 30, p90: null, neverShare: 0.28}};
  const v = verdictLines(runway);
  assert.match(v.head, /Cash lasts until year 30 \(P50\)/);
  assert.match(v.head, /10% chance that cash runs out before year 20/);
  assert.match(v.sub, /P90 not within the horizon/);
  const mostly = verdictLines({...runway, period: {kind: 'cashout', p10: 30, p50: null, p90: null, neverShare: 0.6}});
  assert.match(mostly.head, /Cash probably lasts the horizon/);
  const pay = verdictLines({...base, period: {kind: 'payback', p10: 5, p50: null, p90: null, neverShare: 0.7}});
  assert.match(pay.sub, /payback P50 not within the horizon/);
});

test('FM-3: with no never-runs the quantiles are the plain ones (Runway sentence unchanged)', () => {
  const runway = {periods: [R(400e3, 400e3), R(-45e3, -25e3)], horizon: 24, grain: 'month', rate: R(0, 0)};
  const r = simulateCashflow(runway, {seed: 0xCA5F, n: 10000});
  assert.equal(r.period.neverShare, 0);
  const v = verdictLines(r);
  assert.match(v.head, /^Cash lasts until month \d+(\.\d+)? \(P50\)\. There is a 10% chance that cash runs out before month \d+/);
});

test('FM-21: shares that are neither 0 nor 1 never print 0% or 100%', () => {
  const v = verdictLines({...base, npv: {...base.npv, pPos: 0.9962},
    irr: {p50: 0.12, undefinedShare: 0.004}, period: {kind: 'payback', p10: 3, p50: 4, p90: 5, neverShare: 0.003}});
  assert.match(v.sub, />99% chance NPV is above zero/);      // counted figures: whole percent, "<1%" and ">99%" in the tails
  assert.match(v.sub, /undefined in <1% of runs/);
  assert.match(v.sub, /never in <1%/);
  assert.doesNotMatch(v.sub, /(^|[^.\d])(100|0)%/);
});

test('FM-22: IRR prints to one decimal in the verdict and in the financing verdict', () => {
  assert.match(verdictLines(base).sub, /IRR P50 12\.0%/);
});

test('FM-24: a cash flow with no negative period has no outlay, so no payback or IRR', () => {
  const r = simulateCashflow({periods: [R(100, 100), R(50, 50)], horizon: 3, grain: 'year', rate: R(10, 10)}, {seed: 1, n: 100});
  assert.equal(r.outlay, false);
  const v = verdictLines(r);
  assert.match(v.sub, /no outlay/i);
  assert.doesNotMatch(v.sub + v.head, /payback P50|IRR P50|never pays back/);
  assert.equal(simulateCashflow(investSpec, {seed: 1, n: 100}).outlay, true);
  assert.equal(simulateCashflow({periods: [R(400e3, 400e3), R(-45e3, -25e3)], horizon: 24, grain: 'month', rate: R(0, 0)}, {seed: 1, n: 100}).outlay, true);
});

test('FM-25 / Q3: the page states the timing convention, the shapes used and independence', () => {
  const m = cashflowMethod(investSpec, 5, 10000);
  assert.match(m, /end of each period/);
  assert.match(m, /t0 is not discounted/);
  assert.match(m, / normal: t1/);
  assert.match(m, /log-normal: t0, t2, t3/);
  assert.match(m, /mirrored for money out/);
  assert.match(m, /periods are sampled independently/);
  assert.doesNotMatch(m, /Log-normal fit per period range/);
  const fixed = cashflowMethod({periods: [R(400e3, 400e3), R(-45e3, -25e3)]}, 24, 10000);
  assert.match(fixed, /fixed: t0/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="cfmethod"/);
  assert.match(html, /end of each period/);
  assert.match(html, /independently/);
  assert.doesNotMatch(html, /Log-normal fit per period range/);
});

test('FM-26: the gearing sentence says what the figure is', () => {
  const spec = {periods: [R(-1000, -1000), R(400, 400)], horizon: 5, grain: 'year', rate: R(10, 10),
    debt: {dscr: 1.25, costOfDebt: 0.08, tenor: undefined, sizingCase: 'central'}};
  const d = simulateCashflow(spec, {seed: 1, n: 50}).debt;
  assert.ok(d.ok && d.capped);
  const fv = financeVerdict(d);
  assert.match(fv.sub, /debt at completion/i);
  assert.match(fv.sub, /interest during construction/i);
  assert.doesNotMatch(fv.sub, /100% of build/);
  const md = cashflowMarkdown(simulateCashflow(spec, {seed: 1, n: 50}), spec, 'https://example.test/');
  assert.match(md, /gearing 100% \(debt at completion/);
});

test('FM-29: the cash-flow Markdown prints the ranges as typed', () => {
  const r = simulateCashflow(investSpec, {seed: 2, n: 500});
  const typed = {periods: [{lo: '-1,234,567', hi: '-1,111,111'}, {lo: '-40k', hi: '20k'}, {lo: '30k', hi: '90k'}, {lo: '60k', hi: '140k'}], rate: {lo: '8', hi: '12'}};
  const md = cashflowMarkdown(r, investSpec, 'https://example.test/', typed);
  assert.match(md, /- t0: -1,234,567 to -1,111,111/);
  assert.match(md, /- t1: -40k to 20k/);
  assert.match(md, /discount rate: 8–12%/);
  assert.doesNotMatch(md, /1\.23M/);
});

test('a counted probability prints whole percent on the cash-flow page: tenths are finer than 40,000 runs support', () => {
  const tail = {...base, npv: {...base.npv, pPos: 0.9996}, irr: {p50: 0.12, undefinedShare: 0.034},
    period: {...base.period, neverShare: 0.012}};
  const text = Object.values(verdictLines(tail)).join(' ');
  assert.match(text, />99% chance NPV is above zero/);
  assert.match(text, /undefined in 3% of runs/);
  assert.match(text, /never in 1%\)/);
  assert.doesNotMatch(text, /\d\.\d%\)| >99\.9%|3\.4%/);
});

test('linked periods are named on every surface, and an independent cashflow says what it always said', () => {
  const colors = new Proxy({}, {get: () => '#000'}), spec = {...investSpec, link: 'partly'}, r = simulateCashflow(spec, {seed: 2, n: 500});
  assert.match(renderCashflow(r, spec, {colors}), /periods partly linked/);
  assert.match(cashflowMethod(spec, 5, 500), /partly linked: money-in periods move together, and so do money-out periods \(correlation 0\.5\)/);
  assert.doesNotMatch(cashflowMethod(spec, 5, 500), /independently/);
  const md = cashflowMarkdown(r, spec, 'https://example.test/', null, 'LINE');
  assert.match(md, /\nLINE\n/); assert.match(md, /periods: partly linked/); assert.doesNotMatch(md, /independently/);
  const plain = simulateCashflow(investSpec, {seed: 2, n: 500});
  assert.doesNotMatch(renderCashflow(plain, investSpec, {colors}), /LINKED/);
  assert.match(cashflowMethod(investSpec, 5, 500), /The periods are sampled independently\./);
});
test('the three-way line: a chance for an investment, months for a runway', () => {
  const at = (key, pPos, p10, p90) => ({key, pPos, period: {p10, p90}});
  const reading = [at('none', .964, 11, 13), at('partly', .761, 10, 14), at('full', .672, 10, null)];
  assert.equal(linkLine(reading, {framing: 'invest'}), 'Chance NPV is above zero: 96% independent, 76% partly linked, 67% fully linked.');
  assert.equal(linkLine(reading, {framing: 'runway', grain: 'month', horizon: 24}), 'Cash runs out, P10 to P90: month 11 to 13 independent, 10 to 14 partly linked, 10 to after 24 fully linked.');
  assert.equal(linkLine(null, {framing: 'invest'}), '');
});
test('the financing note does not call linked years independent', () => {
  const geared = {periods: [R(-7.2e6, -6.8e6), R(880e3, 1.35e6)], horizon: 15, grain: 'year', rate: R(9, 11), debt: {dscr: 1.45, costOfDebt: .065, tenor: 9, sizingCase: 'central'}};
  for(const link of [undefined, 'full']){
    const r = simulateCashflow({...geared, link}, {seed: 2, n: 2000}), md = cashflowMarkdown(r, {...geared, link}, 'https://example.test/');
    assert.equal(/independent/.test(md), !link);
    assert.match(md, /The risk is in the cover/);
  }
});
