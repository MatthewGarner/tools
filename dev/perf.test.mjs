/* Performance budgets for the heavy engines. Thresholds are ~4× a warm local
   run: they trip on algorithmic regressions, not machine noise. The browser-
   side latency check lives in check.mjs.
   Run these SERIALLY (`node --test --test-concurrency=1 …`): node runs test
   files in parallel by default, and a wall-clock micro-benchmark measured while
   sibling files hammer the same cores reads slow and flakes (cycles, the
   heaviest, sat right on its budget and tipped over once the energy suites ran
   alongside it). PERF_SCALE multiplies every budget for slower/variable
   silicon — CI sets it (GitHub runners are ~2× a warm Mac); local stays 1× so
   the tight calibration still catches real regressions. */
import {test} from 'node:test';
import assert from 'node:assert/strict';

const PERF_SCALE = Number(process.env.PERF_SCALE) || 1;
const timed = async (budgetMs, fn, scale = PERF_SCALE) => {
  const budget = budgetMs * scale;
  const t0 = performance.now();
  await fn();
  const ms = performance.now() - t0;
  assert.ok(ms < budget, ms.toFixed(0) + 'ms > ' + budget + 'ms budget' +
    (scale !== 1 ? ' (' + budgetMs + 'ms × ' + scale + ')' : ''));
};

test('rank: 4,000-run wobble under 500ms', async () => {
  const {simulate} = await import('../rank/engine.js');
  const state = {
    criteria: [{name: 'a', w: 3}, {name: 'b', w: 2}, {name: 'c', w: 1}],
    effort: {name: 'e', w: 1}, k: 3, ww: 50, sw: 1,
    items: Array.from({length: 8}, (_, i) => ({name: 'i' + i, s: [5, 6, 4], e: 5})),
  };
  await timed(500, () => simulate(state));
});

test('fermi: 20k estimate + sensitivity under 900ms', async () => {
  const E = await import('../fermi/engine.js');
  const {quantile} = await import('../assets/series.js');
  const ast = E.parse(E.tokenize('a * b * c * d * e'));
  const varNames = E.collectVars(ast, []);
  const ranges = Object.fromEntries(varNames.map(n => [n, [2, 9]]));
  const dists = Object.fromEntries(varNames.map(n => [n, 'auto']));
  const m = {ast, varNames, ranges, dists};
  await timed(900, () => {
    const {sorted} = E.simulateModel(m, {seed: 1, n: 20000});
    E.computeSensitivity(m, {seed: 1, p10: quantile(sorted, .1), p90: quantile(sorted, .9)});
  });
});

test('fermi: traceDraws 250-grain replay under 100ms', async () => {
  const E = await import('../fermi/engine.js');
  const ast = E.parse(E.tokenize('a * b * c * d * e'));
  const varNames = E.collectVars(ast, []);
  const ranges = Object.fromEntries(varNames.map(n => [n, [2, 9]]));
  const dists = Object.fromEntries(varNames.map(n => [n, 'auto']));
  const m = {ast, varNames, ranges, dists};
  await timed(100, () => E.traceDraws(m, {seed: 1, g: 250, order: varNames}));
});

test('fermi cashflow: 10k runs × 60 periods with IRR under 1200ms', async () => {
  const {simulateCashflow} = await import('../fermi/cashflow.js');
  const periods = [{lo: -500, hi: -300}, {lo: 10, hi: 60}];
  await timed(1200, () => simulateCashflow(
    {periods, horizon: 60, grain: 'month', rate: {lo: 6, hi: 12}}, {seed: 1, n: 10000}));
});

test('flow: sweep + triage under 800ms', async () => {
  const {wipSweep, leverTriage, kneeWip} = await import('../flow/engine.js');
  const p = {demandPerWeek: 6, itemDays: 4, team: 4, wipLimit: 12, cov: 1.0};
  await timed(800, () => {
    const knee = kneeWip(wipSweep(p));
    leverTriage(p, {initialBacklog: 40, knee});
  });
});

test('timeline: 120-milestone render under 250ms', async () => {
  const {parse} = await import('../timeline/parse.js');
  const {render} = await import('../timeline/render.js');
  const doc = 'title: big\n' + Array.from({length: 120}, (_, i) =>
    'Lane' + (i % 6) + ': Milestone number ' + i + ' 2026-' +
    String(i % 12 + 1).padStart(2, '0') + ' .. 2027-' + String(i % 12 + 1).padStart(2, '0')).join('\n');
  const m = parse(doc);
  const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667',
    accent: '#08c', bg: '#f7f8f6', err: '#b33',
    status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'},
    statusInk: {done: '#1C753C', doing: '#0B709A', risk: '#8E6200', blocked: '#B3403A'}, accentInk: '#0A6C94'},
    measure: t => t.length * 7, today: 20640};
  await timed(250, () => render(m, ctx));
});

/* This is deliberately a cold module/JIT measurement. Local remains 60ms;
   GitHub's shared Node 24 runners have measured up to 563ms (9.4×) without a
   code change, so this one cold-start check gets a 10× CI allowance. Other
   perf checks retain PERF_SCALE=3. */
test('paths: cold six-question plan enumeration under 60ms', async () => {
  const {parse} = await import('../paths/parse.js');
  const {enumeratePlans} = await import('../paths/plans.js');
  const decisions = Array.from({length: 6}, (_, i) => `decision q${i}:
  question: Question ${i}?
  signal: signal ${i}
  owner: owner ${i}
  answer-by: 2026-12-15`).join('\n');
  const items = Array.from({length: 24}, (_, i) =>
    `  Core: Item ${i} [if q${i % 6} and q${(i + 1) % 6}]`).join('\n');
  const model = parse(`${decisions}\nNOW\n${items}`);
  let result;
  await timed(60, () => { result = enumeratePlans(model, '2026-12-22'); },
    PERF_SCALE === 1 ? 1 : Math.max(PERF_SCALE, 10));
  assert.equal(result.worlds.possibleCount, 64, 'all assignments were enumerated');
  assert.equal(result.worlds.plans.reduce((sum, plan) => sum + plan.covers, 0), 64,
    'merged plans cover every assignment');
  assert.ok(result.matrix.length > 0 && result.matrix.some(row => row.states.some(Boolean)),
    'the projected item-state matrix contains real work');
  assert.ok(result.shares && result.shares.denominator > 0, 'the three-part figure was calculated');
  assert.equal(result.shares.shared + result.shares.assumed + result.shares.dependent,
    result.shares.denominator, 'share counts exhaust their denominator');
  assert.equal(result.shares.sharedShare + result.shares.assumedShare + result.shares.dependentShare,
    1, 'share fractions exhaust their denominator');
});

/* The payoff instrument re-solves on every slider step: one contract and a pinned one over a 4,000-point grid.
   Measured well under 5ms (2026-12-18); 40 leaves room for a busy machine and still fails loud on a regression. */
test('risk: a contract and a pinned one over the whole grid, under 40ms', async () => {
  const {runDeal, DEFAULTS} = await import('../energy/risk/deal.js');
  await timed(40, () => runDeal({...DEFAULTS, lo: 30, hi: 250}, {kind: 'toll', T: 95}));
});

/* The life instrument re-solves on every slider step: one life per year to find the best top-up year, each a
   damped fixed point. Measured about 1ms in the browser (2026-12-17); 60 leaves room for a busy machine and
   still fails loud on a real regression. */
test('cycles: a full life with every top-up year tried, under 60ms', async () => {
  const {runLife, DEFAULTS} = await import('../energy/cycles/life.js');
  await timed(60, () => runLife({...DEFAULTS, years: 25, augAt: 12}));
});

test('tree: a 3,000-line document with 333 options, 10k-sim rollback + flip search + head-to-head, under 12s', async () => {
  const {parse} = await import('../tree/parse.js');
  const {evaluate} = await import('../tree/engine.js');
  const lines = [];
  for(let i = 0; lines.length < 3000; i++) lines.push('Option ' + i + ': -' + (50 + i % 40) + 'k', '  Reception ' + i, '    Strong uptake ' + i + ' (p=0.3-0.5): ' + (200 + i % 90) + 'k to ' + (400 + i % 90) + 'k',
    '    Modest uptake ' + i + ' (p=0.3-0.4): 50k to ' + (100 + i % 30) + 'k', '    Flop ' + i + ' (p=rest): -20k to 0', '  Fallback ' + i + ': ' + (i % 25) + 'k',
    '  Review ' + i + ': 1k to 2k', '  Notes ' + i + ': 0', '  Wait ' + i + ': 0');
  const m = parse(lines.join('\n'));
  assert.ok(m.root.children.length > 300, m.root.children.length + ' options');
  await timed(12000, () => evaluate(m));
}, {timeout: 120000});

test('tree: 10k-sim rollback + flip search on a 5-option nested tree under 100ms', async () => {
  const {parse} = await import('../tree/parse.js');
  const {evaluate} = await import('../tree/engine.js');
  const m = parse(`title: Portfolio bet
currency: £

Choose a play
  Enter market A: -200k to -350k
    Reception
      Strong uptake (p=0.35-0.5): 600k to 1.1M
        Scale
          Scale fast: 900k to 1.6M
          Scale slow: 500k to 800k
      Modest uptake (p=0.3-0.4): 150k to 400k
      Flop (p=rest): -50k to 0
  Enter market B: -150k to -250k
    Reception
      Strong uptake (p=0.3-0.45): 500k to 900k
      Modest uptake (p=0.3-0.4): 100k to 300k
      Flop (p=rest): -80k to -10k
  Partner with incumbent: -80k
    Deal quality
      Good terms (p=0.5-0.65): 300k to 500k
      Poor terms (p=rest): 20k to 80k
  License technology: -40k to -60k
    Uptake
      Licensees sign (p=0.4-0.55): 200k to 350k
      No uptake (p=rest): -20k to 0
  Do nothing: 0`);
  await timed(100, () => evaluate(m, {sims: 10000}));
});

test('alarm: classify + gate-layout of 1000 dots under 60ms', async () => {
  const {population, classify} = await import('../alarm/engine.js');
  const {layoutFlow} = await import('../alarm/gate-canvas.js');
  const pop = population();
  await timed(60, () => {
    const {dots} = classify(pop, {baseRate: 0.02, dprime: 2, t: 1.2});
    layoutFlow(dots, [{split: d => d.alarm, fail: 'Quiet'}], {w: 900, h: 360, dotR: 3}, {passLabel: 'ALARM'});
  });
});

test('bets: parse + 40,000-run simulate of the example portfolio under 50ms', async () => {
  const {parse} = await import('../bets/parse.js');
  const {simulate} = await import('../bets/engine.js');
  const doc = `title: Lantern — Q3 bet portfolio
unit: £k

Growth bets
  Referral flow v2: stake 80, odds 40-60%, payoff 300-500
    kill: Signups per referral stay under 0.3 by 2026-09-15
  Paid acquisition push: stake 220, odds 15-25%, payoff 150-300
    kill: CAC exceeds £40 for two consecutive months

Platform bets
  Sync engine rewrite: stake 150, odds 90-98%, payoff 180-260
  Publisher storefront pilot: stake 60, odds 15-25%, payoff 250-450
    kill: Fewer than 20 publishers onboarded by 2026-10-01
  E-reader sync: stake 60, odds 30-40%, payoff 150-280
    kill: No retail partner signed by 2026-11-01`;
  await timed(50, () => simulate(parse(doc)));
});

/* Timeline: dependencies and durations. parse() runs on every keystroke, so a long chain must not cost a frame:
   derived distributions are memoised between parses, keyed on today, a node's own duration and start, and its
   predecessors' keys. Best of three, because the first run in a process pays for compiling the code. */
test('timeline: a 40-milestone derived chain parses cold under 30ms, and re-parses after a note change under 5ms', async () => {
  const {parse} = await import('../timeline/parse.js');
  const {clearDeriveCache} = await import('../timeline/derive.js');
  const chain = note => ['today: 2027-02-01', 'Base 2027-03-01 .. 2027-04-01',
    ...Array.from({length: 39}, (_, i) => `Lane ${i % 3}: Step ${i + 1} [after: ${i ? 'Step ' + i : 'Base'}] [takes: 2w..4w]` + (i === 38 && note ? ' // ' + note : ''))].join('\n');
  /* the fastest of up to 15 runs, stopping at the first that is inside its limit: a loaded machine only ever makes a run
     slower, so the minimum is the honest figure, and a quiet slice of time needs a few more tries to turn up */
  const best = (fn, limit = Infinity) => { let m = Infinity; for(let i = 0; i < 15 && m >= limit; i++){ const t0 = performance.now(); fn(); m = Math.min(m, performance.now() - t0); } return m; };
  const cold = best(() => { clearDeriveCache(); parse(chain('')); }, 30 * PERF_SCALE);
  clearDeriveCache(); parse(chain(''));
  let n = 0;
  const warm = best(() => parse(chain('note ' + n++)), 5 * PERF_SCALE);
  assert.ok(cold < 30 * PERF_SCALE, 'cold parse ' + cold.toFixed(1) + 'ms > 30ms budget');
  assert.ok(warm < 5 * PERF_SCALE, 're-parse ' + warm.toFixed(1) + 'ms > 5ms budget');
  const strip = m => JSON.stringify(m.items.map(i => [i.label, i.p50, i.p90, i.startP50]));
  clearDeriveCache();
  assert.equal(strip(parse(chain(''))), strip(parse(chain(''), {cache: false})), 'cached and uncached agree');
  assert.equal(strip(parse(chain('again'))), strip(parse(chain(''), {cache: false})), 'a warm cache agrees too');
});

test('timeline: the same chain with a [before:] deadline on every milestone keeps both budgets', async () => {
  const {parse} = await import('../timeline/parse.js');
  const {clearDeriveCache} = await import('../timeline/derive.js');
  const chain = note => ['today: 2027-02-01', 'Base 2027-03-01 .. 2027-04-01',
    'Handover 2028-01-01 [fixed]', ...Array.from({length: 39}, (_, i) => `Lane ${i % 3}: Step ${i + 1} [after: ${i ? 'Step ' + i : 'Base'}] [takes: 2w..4w] [before: Handover by 1w]` + (i === 38 && note ? ' // ' + note : ''))].join('\n');
  /* the fastest of up to 15 runs, stopping at the first that is inside its limit: a loaded machine only ever makes a run
     slower, so the minimum is the honest figure, and a quiet slice of time needs a few more tries to turn up */
  const best = (fn, limit = Infinity) => { let m = Infinity; for(let i = 0; i < 15 && m >= limit; i++){ const t0 = performance.now(); fn(); m = Math.min(m, performance.now() - t0); } return m; };
  const cold = best(() => { clearDeriveCache(); parse(chain('')); }, 30 * PERF_SCALE);
  clearDeriveCache(); parse(chain(''));
  let n = 0;
  const warm = best(() => parse(chain('note ' + n++)), 5 * PERF_SCALE);
  assert.equal(parse(chain('')).items.filter(i => i.deadline && i.deadline.p >= 0).length, 39);
  assert.ok(cold < 30 * PERF_SCALE, 'cold parse ' + cold.toFixed(1) + 'ms > 30ms budget');
  assert.ok(warm < 5 * PERF_SCALE, 're-parse ' + warm.toFixed(1) + 'ms > 5ms budget');
  const strip = m => JSON.stringify(m.items.map(i => [i.label, i.p50, i.p90, i.startP50]));
  clearDeriveCache();
  assert.equal(strip(parse(chain(''))), strip(parse(chain(''), {cache: false})), 'cached and uncached agree');
  assert.equal(strip(parse(chain('again'))), strip(parse(chain(''), {cache: false})), 'a warm cache agrees too');
});
