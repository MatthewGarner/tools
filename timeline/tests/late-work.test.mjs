/* Two rules, checked against an independent simulation written here from the definitions:
   - work that is still open has not finished by today, so nothing that follows it may count on it being done;
   - a chance is read off the finish the durations give, which is skewed, not off a normal curve through its P50 and P90. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate, dayToISO} from '../parse.js';
import {forecast, chance} from '../forecast/forecast.js';
import {normCdf} from '../mergebias.js';

const Z = 1.2815515655446004, TODAY = parseDate('2026-12-22'), at = n => dayToISO(TODAY + n);
const read = src => parse(src, {today: TODAY, cache: false});
const by = (m, label) => m.items.find(i => i.label === label);
const pp = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol, msg + ': ' + (got * 100).toFixed(1) + '% vs ' + (want * 100).toFixed(1) + '%');

function rng(seed){
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}
/* the engine rounds each finish to its nearest day, so a predecessor open today finishes after today + 1/2; a chance by a day is read at that day */
/* n accepted draws of `draw`, sorted; a draw of null is a run that contradicts what is known today */
function runs(draw, n = 120000){ const out = []; while(out.length < n){ const v = draw(); if(v !== null) out.push(v); } return out.sort((a, b) => a - b); }
const q = (xs, p) => xs[Math.floor(p * xs.length)], share = (xs, day) => xs.filter(x => x <= day).length / xs.length;

test('what follows an overdue predecessor waits for it: the predecessor is not done by today', () => {
  const m = read(`A: Design ${at(-30)} .. ${at(10)}\nA: Build [after: Design] [takes: 2w..4w] [before: Conf]\nConf ${at(30)} [fixed]`), it = by(m, 'Build');
  const g = rng(1), xs = runs(() => { const s = -30 + g() * 40 / Z; return s <= .5 ? null : s + 14 * Math.exp(g() * Math.log(2) / Z); });
  assert.ok(Math.abs(it.p50 - TODAY - q(xs, .5)) <= 1.5, 'P50 ' + at(it.p50 - TODAY) + ' vs day ' + q(xs, .5).toFixed(1));
  assert.ok(Math.abs(it.p90 - TODAY - q(xs, .9)) <= 1.5, 'P90 ' + at(it.p90 - TODAY) + ' vs day ' + q(xs, .9).toFixed(1));
  pp(it.deadline.p, share(xs, 30), .015, 'chance by the deadline');
  /* the written range of the overdue milestone itself is the author's, and stays */
  assert.equal(by(m, 'Design').p50, TODAY - 30);
});

test('the same holds when the predecessor is itself worked out from an actual start', () => {
  const m = read(`A: Design [started: ${at(-70)}] [takes: 6w..12w]\nA: Build [after: Design] [takes: 2w..4w] [before: Conf]\nConf ${at(60)} [fixed]`), it = by(m, 'Build');
  const g = rng(2), xs = runs(() => { const s = -70 + 42 * Math.exp(g() * Math.log(2) / Z); return s <= .5 ? null : s + 14 * Math.exp(g() * Math.log(2) / Z); });
  assert.ok(Math.abs(it.p50 - TODAY - q(xs, .5)) <= 1.5, 'P50 ' + at(it.p50 - TODAY) + ' vs day ' + q(xs, .5).toFixed(1));
  pp(it.deadline.p, share(xs, 60), .015, 'chance by the deadline');
});

test('work past its middle estimate: the chance uses its own skewed duration, given it is not done', () => {
  const m = read(`A: Build [started: ${at(-70)}] [takes: 6w..12w] [before: Conf]\nConf ${at(21)} [fixed]`), it = by(m, 'Build');
  const S = d => 1 - normCdf(Math.log((d + 70) / 42) / (Math.log(2) / Z));
  pp(it.deadline.p, 1 - S(21) / S(0), 1e-9, 'chance by the deadline');
  pp(it.deadline.written, 1 - S(21), 1e-9, 'as written');
});

test('a wide duration read early and late: 4 to 16 weeks, by 2 weeks and by 10', () => {
  for(const [day, want] of [[14, .261], [70, .8016]]){                    // Φ(ln(day / 28) / σ), σ = ln 4 / 1.2816
    const it = by(read(`A: Build [started: ${at(0)}] [takes: 4w..16w] [before: Conf]\nConf ${at(day)} [fixed]`), 'Build');
    pp(it.deadline.p, want, .002, 'by day ' + day);
  }
});

test('the Forecast and the deadline still give one milestone one chance', () => {
  const src = `A: Design ${at(-30)} .. ${at(10)}\nA: Build [after: Design] [takes: 2w..8w] [before: Conf]\nConf ${at(40)} [fixed]`;
  const f = forecast(src, TODAY);
  assert.equal(chance(f, TODAY + 40), by(f.model, 'Build').deadline.p);
});

test('work that is done, or whose range lies wholly ahead, moves nothing', () => {
  const build = pred => { const it = by(read(pred + '\nA: Build [after: Design] [takes: 2w..4w]'), 'Build'); return [it.p50, it.p90]; };
  assert.deepEqual(build(`A: Design ${at(-30)} [done]`), build(`A: Design ${at(-300)} [done]`));
  const [p50] = build(`A: Design ${at(200)} .. ${at(220)}`), g = rng(3);
  const xs = runs(() => 200 + g() * 20 / Z + 14 * Math.exp(g() * Math.log(2) / Z));
  assert.ok(Math.abs(p50 - TODAY - q(xs, .5)) <= 1.5);
});

test('a predecessor many standard deviations late still gives a finite, near finish', () => {
  const it = by(read(`A: Design ${at(-400)} .. ${at(-398)}\nA: Build [after: Design] [takes: 2w..4w] [before: Conf]\nConf ${at(30)} [fixed]`), 'Build');
  assert.ok(it.p50 >= TODAY + 14 && it.p50 <= TODAY + 17, at(it.p50 - TODAY));
  assert.ok(it.deadline.p > 0 && it.deadline.p < 1);
});

test('the chance of finishing by the P50 day is 50% however the work is written', () => {
  const day = 70, chanceOf = line => by(read(line + ' [before: Conf]\nConf ' + at(day) + ' [fixed]'), 'Build').deadline.written;
  for(const [takes, start, p90] of [['14d..16d', 56, 72], ['42d..56d', 28, 84], ['10w..14w', 0, 98]]){
    pp(chanceOf(`A: Build ${at(day)} .. ${at(p90)}`), .5, 1e-9, 'written dates');
    pp(chanceOf(`A: Build [started: ${at(start)}] [takes: ${takes}]`), .5, 1e-9, 'started, takes ' + takes);
  }
  for(const spread of [2, 6, 20]) pp(chanceOf(`A: Design ${at(56)} .. ${at(56 + spread)}\nA: Build [after: Design] [takes: 14d]`), .5, .005, 'after a date with P90 ' + spread + ' days on');
});
