/* Random plans, forecast by the tool and by a separate simulation written from CONTEXT.md's definitions.
   It draws every finish directly: no day grid, no curves, nothing imported from the engine. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, parseDate, dayToISO} from '../parse.js';
import {mergeBias, laneFits, laneVsDeadline, jointAt} from '../mergebias.js';

const TODAY = parseDate('2026-06-01'), Z90 = 1.2815515655446, iso = dayToISO;
const read = body => parse('today: 2026-06-01\n' + body, {today: TODAY});
const item = (m, label) => m.items.find(i => i.label === label);

test('work comes after everything it is linked to, even when one of them started early', () => {
  const plan = build => read('Legal 2026-09-22\nBuild [after: Legal] ' + build + '\nLaunch [after: Legal] [after: Build] [takes: 51d..105d]');
  /* Legal is a single date and Build is long done by then, so Launch is Legal plus its own duration */
  const early = plan('[takes: 14d..20d] [started: 2026-05-22]');
  assert.equal(iso(item(early, 'Launch').p50), iso(parseDate('2026-09-22') + 51));
  assert.equal(iso(item(early, 'Launch').p90), iso(parseDate('2026-09-22') + 105));
  assert.equal(item(early, 'Launch').drivers.length, 2);
  const dated = read('Legal 2026-09-22\nBuild 2026-06-20..2026-07-10 [after: Legal]\nLaunch [after: Legal] [after: Build] [takes: 51d..105d]');
  assert.equal(iso(item(dated, 'Launch').p50), iso(parseDate('2026-09-22') + 51));
  /* where Build does wait for Legal, Legal is still implied by it */
  assert.equal(item(plan('[takes: 14d..20d]'), 'Launch').drivers.length, 1);
});

test('work under way before what it comes after is named, once per item', () => {
  const said = body => read(body).warnings.filter(w => /started before/.test(w));
  assert.deepEqual(said('Legal 2026-09-22 .. 2026-10-10\nBuild [after: Legal] [takes: 9d..37d] [started: 2026-05-22]'),
    ['line 3: "Build" started before "Legal" was finished, so its own finish does not wait for it']);
  assert.match(said('A 2026-09-22 .. 2026-10-10\nB 2026-05-25 [done]\nBuild [after: A] [after: B] [takes: 2w] [started: 2026-05-22]')[0], /"A" and "B" were finished, .* wait for them$/);
  assert.deepEqual(said('Legal 2026-05-10 [done]\nBuild [after: Legal] [takes: 9d..37d] [started: 2026-05-22]'), []);
});

test('a finish that can land on one exact day counts that day in full', () => {
  /* The hall is ready on 17 Oct, so Launch lands on 25 Nov whenever Build is done by then: Φ of Build's own range */
  const m = read('Hall 2026-10-17 [fixed]\nBuild 2026-10-04 .. 2026-12-23\nLaunch [after: Hall] [after: Build] [takes: 39d]\nShow 2026-11-25 [fixed]');
  const p = laneVsDeadline(m, TODAY).p;                     // Φ(13 days / (80 / 1.28155)) = Φ(0.208) = 0.582
  assert.ok(Math.abs(p - 0.582) < 0.012, String(p));
  /* a day earlier only the days before the hall would do, and there are none */
  const before = read('Hall 2026-10-17 [fixed]\nBuild 2026-10-04 .. 2026-12-23\nLaunch [after: Hall] [after: Build] [takes: 39d]\nShow 2026-11-24 [fixed]');
  assert.ok(laneVsDeadline(before, TODAY).p < 0.001);
});

test('lanes that wait on the same work are read together however skewed a duration is', () => {
  /* 3d..61d has a P90 twenty times its P50. A direct simulation of 400,000 runs gives both lanes a 46% chance by
     15 September; multiplying the two, as if they shared nothing, gives 40%. */
  const m = read('L0: M0 2026-05-26..2026-08-17\nL1: M1 [after: M0] [takes: 3d..61d]\nL2: M2 2026-05-20..2026-08-17\nL3: M3 [after: M2] [after: M0] [takes: 38d..51d]');
  const p = jointAt(laneFits(m, TODAY).lanes, parseDate('2026-09-15'), TODAY);
  assert.ok(Math.abs(p - 0.459) < 0.012, String(p));
});

test('random plans agree with a separate simulation', () => {
  let seed = 20261224;
  const u = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (a, b) => a + Math.floor(u() * (b - a + 1)), normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  let compared = 0, linked = 0, early = 0;
  for(let tries = 0; compared < 45 && tries < 200; tries++){
    const work = Array.from({length: pick(3, 7)}, (_, i) => {
      const kind = u(), at = TODAY + pick(-20, 150);
      if(i === 0 || kind < 0.35) return {kind: 'dated', a: at, b: at + (u() < 0.15 ? 0 : pick(3, 90))};
      if(kind < 0.42) return {kind: 'done', a: TODAY - pick(1, 60)};
      if(kind < 0.48) return {kind: 'fixed', a: TODAY + pick(10, 120)};
      const a = pick(3, 60);
      return {kind: 'takes', after: [...new Set([pick(0, i - 1), pick(0, i - 1)])], a, b: u() < 0.2 ? a : a + pick(1, 60), started: u() < 0.25 ? TODAY - pick(1, 50) : null};
    });
    const source = work.map((w, i) => 'L' + i + ': M' + i + ' ' + (w.kind === 'takes'
      ? w.after.map(j => '[after: M' + j + '] ').join('') + '[takes: ' + (w.a === w.b ? w.a + 'd' : w.a + 'd..' + w.b + 'd') + ']' + (w.started ? ' [started: ' + iso(w.started) + ']' : '')
      : iso(w.a) + (w.b > w.a ? ' .. ' + iso(w.b) : '') + (w.kind === 'dated' ? '' : ' [' + w.kind + ']'))).join('\n');
    const m = read(source), merge = mergeBias(m, TODAY);
    if(!merge || merge.sharedWork) continue;               // sharedWork: the page calls that figure a floor
    const lanes = laneFits(m, TODAY).lanes, at = lanes.map(l => +l.name.slice(1)), days = [merge.byDate, merge.d80, merge.d80 + 20], hits = [0, 0, 0], RUNS = 12000;
    const open = draw => { let v, n = 0; do v = draw(); while(v <= TODAY && ++n < 4000); return v; };
    for(let r = 0; r < RUNS; r++){
      const done = [];
      for(const w of work){
        const sigma = w.kind === 'takes' ? Math.log(w.b / w.a) / Z90 : (w.b - w.a) / Z90, long = () => w.a * Math.exp(sigma * normal());
        done.push(w.kind !== 'takes' ? w.b > w.a ? open(() => w.a + sigma * normal()) : w.a
          : w.started ? w.b > w.a ? open(() => w.started + long()) : w.started + w.a
          : Math.max(TODAY, ...w.after.map(j => done[j])) + (w.b > w.a ? long() : w.a));
      }
      const last = Math.max(...at.map(i => done[i]));
      days.forEach((d, i) => { if(last <= d) hits[i]++; });
    }
    /* four standard errors at 12,000 runs is 1.8 points; the day grid itself is worth up to about one more */
    days.forEach((d, i) => assert.ok(Math.abs(jointAt(lanes, d, TODAY) - hits[i] / RUNS) < 0.03,
      iso(d) + ': tool ' + jointAt(lanes, d, TODAY).toFixed(3) + ', simulation ' + (hits[i] / RUNS).toFixed(3) + '\n' + source));
    compared++; linked += !!merge.linked; early += m.warnings.some(w => /started before/.test(w));
  }
  assert.ok(compared === 45 && linked >= 5 && early >= 5, [compared, linked, early].join());   // the hard cases are really in the sample
});
