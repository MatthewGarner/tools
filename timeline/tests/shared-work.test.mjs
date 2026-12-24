/* Finishes that wait on the same open work are read together. Expected values come from simulations written here
   from the definitions: a written range is normal, a duration log-normal, a start is the latest predecessor. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate} from '../parse.js';
import {forecast, chance, laneChances, limitations, assumption} from '../forecast/forecast.js';
import {timelineReadout} from '../render.js';

const Z = 1.2815515655446, N = 200000, T = parseDate('2027-01-01'), HEAD = 'today: 2027-01-01\nCore: Core 2027-02-01 .. 2027-03-15\n';
let seed = 7;
const u = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + .5) / 4294967296; };
const g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
const dated = (a, b) => { const p = parseDate(a), s = (parseDate(b) - p) / Z; return () => { for(;;){ const x = p + s * g(); if(x > T) return x; } }; };
const takes = (a, b) => () => a * Math.exp(Math.log(b / a) / Z * g());
const core = dated('2027-02-01', '2027-03-15');
const by = (run, day) => { let n = 0; for(let i = 0; i < N; i++) n += run() <= day; return n / N; };
const DAYS = ['2027-03-10', '2027-04-01', '2027-04-25'].map(parseDate);

test('four workstreams waiting on one job keep the chance a simulation gives, not their product', () => {
  const f = forecast(HEAD + ['W', 'X', 'Y', 'Z'].map(l => `${l}: ${l}1 [after: Core] [takes: 2w..3w]`).join('\n'), T), d = takes(14, 21);
  for(const day of DAYS){
    const want = by(() => core() + Math.max(d(), d(), d(), d()), day), got = chance(f, day);
    assert.ok(Math.abs(got - want) < .01, `${got} against ${want}`);
    const lanes = laneChances(f, day).map(l => l.p);
    assert.ok(got > lanes.reduce((a, b) => a * b) + .05 && got <= Math.min(...lanes), 'between the product and the least likely lane');
  }
  assert.equal(f.stats.sharedWork, false); assert.equal(assumption(f), 'Includes shared dependencies');
  assert.doesNotMatch(limitations(f).join(' ') + timelineReadout(f.model, T), /lower bound/);
});
test('shared work joined with private work, and an unrelated workstream, still match', () => {
  const f = forecast(HEAD + 'Legal: Legal 2027-02-20 .. 2027-03-05\nX: One [after: Core] [after: Legal] [takes: 2w..4w]\nY: Two [after: Core] [takes: 1w..4w]\nQ: Review 2027-03-01 .. 2027-04-10', T);
  const legal = dated('2027-02-20', '2027-03-05'), a = takes(14, 28), b = takes(7, 28), q = dated('2027-03-01', '2027-04-10');
  for(const day of DAYS){
    const want = by(() => { const c = core(); return Math.max(Math.max(c, legal()) + a(), c + b(), q()); }, day);
    assert.ok(Math.abs(chance(f, day) - want) < .01, `${chance(f, day)} against ${want}`);
  }
});
test('a launch after two streams on one job is dated from both together', () => {
  const m = parse(HEAD + 'X: One [after: Core] [takes: 2w..4w]\nY: Two [after: Core] [takes: 1w..4w]\nL: Launch [after: One] [after: Two] [takes: 7d..10d]', {today: T}), it = m.items.find(i => i.label === 'Launch');
  const a = takes(14, 28), b = takes(7, 28), c = takes(7, 10), v = Float64Array.from({length: N}, () => core() + Math.max(a(), b()) + c()).sort();
  assert.ok(Math.abs(it.p50 - v[N / 2]) <= 1.2, `P50 ${it.p50 - T} against ${v[N / 2] - T}`);
  assert.ok(Math.abs(it.p90 - v[N * .9]) <= 1.5, `P90 ${it.p90 - T} against ${v[N * .9] - T}`);
});
test('the answer does not depend on what was worked out before, or on unrelated lines', () => {
  /* two plans whose streams look alike one by one: in the first they share a job, in the second each has its own */
  const tail = 'X: One [after: Core] [takes: 2w..4w]\nY: Two [after: OTHER] [takes: 2w..4w]\nL: Launch [after: One] [after: Two] [takes: 7d..10d]';
  const p50 = src => parse(src, {today: T}).items.find(i => i.label === 'Launch').p50;
  const shared = HEAD + tail.replace('OTHER', 'Core'), apart = HEAD + 'Copy: Twin 2027-02-01 .. 2027-03-15\n' + tail.replace('OTHER', 'Twin');
  const a = p50(shared), b = p50(apart);
  assert.ok(a < b, 'waiting on one job is earlier than waiting on the later of two');
  assert.equal(p50(shared), a);
  assert.equal(p50(shared.replace('Core: Core', 'Z: Unrelated 2027-02-02 .. 2027-02-20\nCore: Core')), a);
});
test('a finish written as dates does not follow the shared work, so the chance stays a lower bound', () => {
  const f = forecast(HEAD + 'X: One [after: Core] [takes: 2w..4w]\nY: Two 2027-03-01 .. 2027-04-01 [after: Core]', T);
  assert.equal(f.stats.sharedWork, true);
  assert.match(limitations(f).join(' '), /written dates.*lower bound/);
  assert.match(timelineReadout(f.model, T), /wait on the same open work.*lower bound/);
  const p = laneChances(f, DAYS[1]).map(l => l.p); assert.equal(chance(f, DAYS[1]), p[0] * p[1]);
});
test('the finish curve is smooth: no day-to-day noise from how it is worked out', () => {
  const f = forecast(HEAD + ['W', 'X', 'Y', 'Z'].map(l => `${l}: ${l}1 [after: Core] [takes: 2w..3w]`).join('\n'), T);
  const p = Array.from({length: 180}, (_, d) => chance(f, T + d)), day = p.slice(1).map((x, i) => x - p[i]), peak = Math.max(...day);
  const turns = day.filter((x, i) => i > 1 && (x - day[i - 1]) * (day[i - 1] - day[i - 2]) < 0 && Math.abs(x - day[i - 1]) > peak * .02);
  assert.equal(turns.length, 0);
});
test('the combined chance never falls as the date moves later', () => {
  const f = forecast(HEAD + 'X: One [after: Core] [takes: 2w..4w]\nY: Two [after: Core] [takes: 1w..4w]\nY: Three [started: 2026-12-01] [takes: 8w..20w]', T);
  let last = 0; for(let d = T; d < T + 250; d++){ const p = chance(f, d); assert.ok(p >= last - 1e-12, 'day ' + (d - T)); last = p; }
  assert.ok(last > .98);
});
