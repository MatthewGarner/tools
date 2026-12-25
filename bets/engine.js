/* Seeded independent baseline plus paired maximum-positive-co-movement stress. */
import {quantile, Z90} from '../assets/series.js';
import {averageStake} from '../assets/averages.js';
import {betKey, comparisonHeadline} from './diff.js';
import {NSIM, mdEscape, pv, evv, meanv, tailv, lossText, rangeText, oddsText, stakeOf, payoffOf, oddsOf, togetherNote, signNote} from './format.js';

const SEED = 0xBE75, BINS = 40;
export {NSIM};
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

export const OUTCOME_SCENARIOS = Object.freeze({
  independent: 'Independent baseline',
  shared: 'Shared-outcome stress',
});

export function scenarioReading(sim, key = 'independent'){
  const scenario = key === 'shared' ? 'shared' : 'independent';
  const portfolio = sim && sim.scenarios ? sim.scenarios[scenario] : sim.portfolio;
  return {key: scenario, label: OUTCOME_SCENARIOS[scenario], portfolio,
    available: !!portfolio, medianOutcome: portfolio ? portfolio.p50 : null};
}

/* Draw order, fixed for every saved link: per run, per SCOREABLE bet in source order,
   one normal draw for odds, one for payoff, one for stake — ALWAYS, a point value
   draws and discards — then one uniform for the win/loss. Unscoreable bets draw
   nothing. The shared scenario reuses the first scoreable bet's uniform. Because the
   count of draws never depends on a value being a point or a range, a hairline edit
   cannot shift every later draw. */
const POINT = 0, NORM = 1, LOGN = 2;
function plan(range, dist){
  const [lo, hi] = range;
  if(lo === hi) return {kind: POINT, a: lo, b: 0};
  if(dist === 'logn' && lo > 0) return {kind: LOGN, a: (Math.log(lo) + Math.log(hi)) / 2, b: (Math.log(hi) - Math.log(lo)) / (2 * Z90)};
  return {kind: NORM, a: (lo + hi) / 2, b: (hi - lo) / (2 * Z90)};
}

// The same mulberry32 stream as assets/series.js. Generate two bets at a
// time so a polar pair can straddle the win draw without a spare closure.
function word(state){
  let t = Math.imul(state ^ state >>> 15, 1 | state);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return (t ^ t >>> 14) >>> 0;
}
function fillDraws(state, draws, count){
  let k = 0;
  while(k < count){
    let u, v, s2;
    do {
      u = word(state = state + 0x6D2B79F5 | 0) / 2147483648 - 1;
      v = word(state = state + 0x6D2B79F5 | 0) / 2147483648 - 1;
      s2 = u * u + v * v;
    } while(s2 >= 1 || s2 === 0);
    const f = Math.sqrt(-2 * Math.log(s2) / s2);
    // Every fourth entry is the uniform win draw. The preceding three
    // normals always belong to odds, payoff and stake, even at a point.
    draws[k++] = u * f;
    if(k % 4 === 3) draws[k++] = word(state = state + 0x6D2B79F5 | 0) / 4294967296;
    if(k === count) break;
    draws[k++] = v * f;
    if(k % 4 === 3) draws[k++] = word(state = state + 0x6D2B79F5 | 0) / 4294967296;
  }
  return state;
}

// With fixed amounts, use integer stake units for realised outcomes only.
// Otherwise 0.3 - 0.1 - 0.2 can count as a loss. A tolerance would also
// erase real losses. Use the parsed numbers (the simulation cache key).
function moneyGrid(live){
  if(live.some(r=>r.pay.kind!==POINT||r.stk.kind!==POINT))return null;
  let places=0;
  const parts=live.flatMap(r=>[r.stk.a,r.pay.a]).map(x=>{
    const [m,e]=x.toExponential().split('e'), digits=m.replace('.','');
    const d=digits.length-1-Number(e);
    places=Math.max(places,d);
    return {digits,d};
  });
  if(!places)return null;
  let cost=0n,total=0n;
  const pay=[];
  parts.forEach(({digits,d},i)=>{
    const units=BigInt(digits)*10n**BigInt(places-d);
    if(i%2){pay.push(units);total+=units;}
    else cost+=units;
  });
  // Running balances lie between -cost and total.
  const scale=10**places;
  if(cost<=Number.MAX_SAFE_INTEGER&&total<=Number.MAX_SAFE_INTEGER&&Number.isFinite(scale))
    return {start:Number(-cost),pay:pay.map(Number),amount:v=>v/scale};
  return {start:-cost,pay,amount:v=>Number(v+'e-'+places)};
}

export function simulate(model, {seed = SEED, nsim = NSIM, keepRuns = false} = {}){
  const sim = [];
  for(const g of model.groups) for(const b of g.bets){
    const ok = !!(b.stake && b.odds && b.payoff);
    sim.push({bet: b, ok, ev: null,
      odds: ok ? plan(b.odds, 'norm') : null, pay: ok ? plan(b.payoff, 'logn') : null, stk: ok ? plan(b.stake, 'logn') : null});
  }
  const live = sim.filter(record => record.ok), nb = live.length, scoreableCount = nb;
  const oK = new Uint8Array(nb), oA = new Float64Array(nb), oB = new Float64Array(nb),
    pK = new Uint8Array(nb), pA = new Float64Array(nb), pB = new Float64Array(nb),
    sK = new Uint8Array(nb), sA = new Float64Array(nb), sB = new Float64Array(nb);
  live.forEach((r, j) => {
    oK[j] = r.odds.kind; oA[j] = r.odds.a; oB[j] = r.odds.b;
    pK[j] = r.pay.kind; pA[j] = r.pay.a; pB[j] = r.pay.b;
    sK[j] = r.stk.kind; sA[j] = r.stk.a; sB[j] = r.stk.b;
    r.ev = new Float64Array(nsim);
  });
  const evs = live.map(r => r.ev);
  const grid=moneyGrid(live);

  const portfolio = new Float64Array(nsim), sharedPortfolio = new Float64Array(nsim);
  // At most 8 KiB. An even number of bets ends on a complete polar pair,
  // so only the final batch may discard an unused normal.
  const draws = new Float64Array(4 * Math.min(256, nsim * nb));
  let state = seed | 0, k = draws.length, evSum = 0;
  for(let i = 0; i < nsim; i++){
    let outcome = grid ? grid.start : 0, sharedOutcome = outcome, sharedDraw = -1;
    for(let j = 0; j < nb; j++){
      if(k === draws.length){
        state = fillDraws(state, draws, Math.min(draws.length, 4 * ((nsim - i) * nb - j)));
        k = 0;
      }
      const odds = oK[j] === POINT ? oA[j] : oA[j] + oB[j] * draws[k];
      const pay0 = pK[j] === POINT ? pA[j] : pK[j] === LOGN ? Math.exp(pA[j] + pB[j] * draws[k+1]) : pA[j] + pB[j] * draws[k+1];
      const stk0 = sK[j] === POINT ? sA[j] : sK[j] === LOGN ? Math.exp(sA[j] + sB[j] * draws[k+2]) : sA[j] + sB[j] * draws[k+2];
      const p = (odds < 0 ? 0 : odds > 100 ? 100 : odds) / 100, pay = pay0 > 0 ? pay0 : 0, stk = stk0 > 0 ? stk0 : 0;
      evSum += evs[j][i] = p * pay - stk;
      const independentDraw = draws[k+3];
      k += 4;
      if(sharedDraw < 0) sharedDraw = independentDraw;
      if(grid){
        if(independentDraw<p)outcome+=grid.pay[j];
        if(sharedDraw<p)sharedOutcome+=grid.pay[j];
      }else{
        outcome += (independentDraw < p ? pay : 0) - stk;
        sharedOutcome += (sharedDraw < p ? pay : 0) - stk;
      }
    }
    portfolio[i] = grid ? grid.amount(outcome) : outcome;
    sharedPortfolio[i] = grid ? grid.amount(sharedOutcome) : sharedOutcome;
  }

  const bets = new Map();
  for(const s of sim){
    if(!s.ok){ bets.set(s.bet.srcLine, {ev: {p10: 0, p50: 0, p90: 0, step: 1}, audits: auditsFor(s.bet, {p50: 0}), scoreable: false}); continue; }
    const ev = threeQuantiles(s.ev);
    ev.step = evStepFor([ev.p10, ev.p50, ev.p90]);
    bets.set(s.bet.srcLine, {ev, audits: auditsFor(s.bet, ev), scoreable: true});
  }

  /* nothing is left to chance only when every scoreable bet is a point value and
     its odds are exactly 0 or 100: then an all-or-none count is the truth */
  const certain = live.every(({bet: b}) =>
    b.stake[0] === b.stake[1] && b.payoff[0] === b.payoff[1] && b.odds[0] === b.odds[1] && (b.odds[0] === 0 || b.odds[0] === 100));
  const independent = scoreableCount ? portfolioSummary(portfolio, nsim, certain, evSum / nsim) : null;
  const shared = scoreableCount ? portfolioSummary(sharedPortfolio, nsim, certain, evSum / nsim) : null;
  /* every printed portfolio outcome (both scenarios, the split values) shares ONE step. A and B lie
     between P10 and P90, so the step is known before the split is decided. */
  if(independent){
    const step = stepFor([independent.p10, independent.p90, shared.p10, shared.p90], 10);
    independent.step = shared.step = step;
    /* an average is steadier than a percentile, so it keeps a finer step; a tail far out may need a coarser one */
    const meanStep = Math.min(step, evStepFor([independent.p10, independent.p90, shared.p10, shared.p90]));
    for(const pf of [independent, shared]){ pf.meanStep = meanStep; pf.tailStep = Math.max(step, stepFor([pf.tail], 10)); }
    splitFor(independent, step); splitFor(shared, step);
  }
  return {
    bets,
    scoreableCount,
    portfolio: independent,
    scenarios: {declared: 'independent', independent, shared},
    concentration: concentrationOf(live.map(record => record.bet)),
    ...(keepRuns ? {runs: {independent: portfolio, shared: sharedPortfolio}} : {}),
  };
}

/* a bet's EV trio is printed to the smallest power of ten that is at least 0.5% of its largest
   magnitude: the sampling noise of an EV quantile is about a quarter of a percent of it */
export function evStepFor(values){
  const top = Math.max(0, ...values.map(v => Math.abs(v)));
  return top > 0 && Number.isFinite(top) ? Math.pow(10, Math.ceil(Math.log10(0.005 * top) - 1e-12)) : 1;
}

/* A figure is printed to what the runs support: for portfolio outcomes a tenth of the power
   of ten of the largest of them. */
export function stepFor(values, divisor){
  const top = Math.max(0, ...values.map(v => Math.abs(v)));
  return top > 0 && Number.isFinite(top) ? Math.pow(10, Math.floor(Math.log10(top))) / divisor : 1;
}

// Sort only the bins containing the requested ranks. The result matches
// quantile() on a full sort, bit for bit. Keep the original runs in order.
const BINS_RANK = 4096;
function rankIndex(a){
  let mn = Infinity, mx = -Infinity;
  for(let i = 0; i < a.length; i++){ const v = a[i]; if(v < mn) mn = v; if(v > mx) mx = v; }
  const scale = mx > mn ? BINS_RANK / (mx - mn) : 0, start = new Int32Array(BINS_RANK + 1);   // start[b]: runs in bins below b
  for(let i = 0; i < a.length; i++){ const b = scale ? Math.min(BINS_RANK - 1, ((a[i] - mn) * scale) | 0) : 0; start[b + 1]++; }
  for(let b = 0; b < BINS_RANK; b++) start[b + 1] += start[b];
  return {a, mn, scale, start};
}
const binOf = (ix, v) => ix.scale ? Math.min(BINS_RANK - 1, ((v - ix.mn) * ix.scale) | 0) : 0;
function binHolding(ix, rank){                    // the bin whose runs include sorted position `rank`
  let lo = 0, hi = BINS_RANK - 1;
  while(lo < hi){ const mid = (lo + hi) >> 1; if(ix.start[mid + 1] > rank) hi = mid; else lo = mid + 1; }
  return lo;
}
/* The sorted values at several position ranges ([lo, hi] inclusive, any order), found with ONE
   scan of the runs: the bins holding every range are gathered together and sorted. Returns one
   array of values per range. */
function sortedRanges(ix, ranges){
  const a = ix.a, spans = ranges.map(([lo, hi], r) => ({r, lo, hi, b0: binHolding(ix, lo), b1: binHolding(ix, hi)}))
    .sort((x, y) => x.b0 - y.b0);
  const groups = [];
  for(const sp of spans){
    const g = groups[groups.length - 1];
    if(g && sp.b0 <= g.b1){ g.b1 = Math.max(g.b1, sp.b1); g.members.push(sp); }
    else groups.push({b0: sp.b0, b1: sp.b1, members: [sp]});
  }
  const owner = new Int16Array(BINS_RANK).fill(-1);
  groups.forEach((g, gi) => {
    for(let b = g.b0; b <= g.b1; b++) owner[b] = gi;
    g.values = new Float64Array(ix.start[g.b1 + 1] - ix.start[g.b0]); g.k = 0;
  });
  for(let i = 0; i < a.length; i++){ const gi = owner[binOf(ix, a[i])]; if(gi >= 0){ const g = groups[gi]; g.values[g.k++] = a[i]; } }
  const out = new Array(ranges.length);
  for(const g of groups){
    g.values.sort();
    for(const sp of g.members){ const off = sp.lo - ix.start[g.b0]; out[sp.r] = g.values.subarray(off, off + sp.hi - sp.lo + 1); }
  }
  return out;
}
/* quantile() of the sorted runs restricted to positions first..first+count-1, for several (q, first, count) at once */
function rankQuantiles(ix, asks){
  const want = asks.map(([q, first, count]) => { const idx = q * (count - 1), f = Math.floor(idx); return {f, idx, c: Math.ceil(idx), first}; });
  const vals = sortedRanges(ix, want.map(w => [w.first + w.f, w.first + w.c]));
  return want.map((w, i) => vals[i][0] + (vals[i][w.c - w.f] - vals[i][0]) * (w.idx - w.f));
}
const rankQuantile = (ix, q, first, count) => rankQuantiles(ix, [[q, first, count]])[0];
function sortedRange(ix, lo, hi){ return sortedRanges(ix, [[lo, hi]])[0]; }
function threeQuantiles(a){
  const ix = rankIndex(a), n = a.length, [p10, p50, p90] = rankQuantiles(ix, [[0.1, 0, n], [0.5, 0, n], [0.9, 0, n]]);
  return {p10, p50, p90};
}

// splitFor needs the display step shared by both scenarios, so retain the
// rank index locally without sending it through the worker.
// mean is the sum of every bet's average return. Linking the wins and losses
// does not change it, so both scenarios carry the same one. tail is the average
// of the worst 5% of runs.
const TAIL = 0.05;
function portfolioSummary(outcomes, nsim, certain, mean){
  let lossRuns = 0;
  for(let i = 0; i < nsim; i++) if(outcomes[i] < 0) lossRuns++;
  const pLoss = lossRuns / nsim;
  const picture = histogram(outcomes.slice(0, Math.min(nsim, HIST_RUNS)));   // a picture: the first runs are plenty
  const ix = rankIndex(outcomes);
  const [p10, p50, p90] = rankQuantiles(ix, [[0.1, 0, nsim], [0.5, 0, nsim], [0.9, 0, nsim]]);
  const worst = sortedRange(ix, 0, Math.max(1, Math.round(TAIL * nsim)) - 1);
  const tail = worst.reduce((t, v) => t + v, 0) / worst.length;
  const pf = {p10, p50, p90, mean, tail, pLoss, lossRuns, runs: nsim, certain, split: null, splitSpan: 0, histogram: picture};
  Object.defineProperty(pf, 'ix', {value: ix, enumerable: false});
  return pf;
}

/* A median is split when the runs do not pin it down to the step it is printed at. With n
   sorted runs x[0..n-1] and d = 1.5 / sqrt(n) (three standard errors of the median's level),
   lo and hi are the outcomes at levels 0.5 - d and 0.5 + d. If hi - lo is more than three
   steps, the median is not a stable figure: which side of a gap it lands on is an accident of
   the seed. The split point is the middle of the widest gap between neighbouring runs lying
   between lo and hi; A and B are the medians of the runs below and above it. Detection only:
   no extra draw. */
const SPLIT_D = 1.5, SPLIT_STEPS = 3;
const splitIndices = n => { const d = SPLIT_D / Math.sqrt(n); return {d, ilo: Math.round((0.5 - d) * (n - 1)), ihi: Math.round((0.5 + d) * (n - 1))}; };
function widestCentralGap(x, ilo, ihi){            // x(r): sorted value at position r
  let at = ilo, widest = -1;
  for(let r = ilo; r < ihi; r++){ const gap = x(r + 1) - x(r); if(gap > widest){ widest = gap; at = r; } }
  return at;
}
/* on an already-sorted array: the definition, used by tests and the harness */
export function medianSplitTest(sorted, step){
  const n = sorted.length, {d, ilo, ihi} = splitIndices(n);
  const lo = sorted[ilo], hi = sorted[ihi], span = (hi - lo) / step;
  if(!(hi - lo > SPLIT_STEPS * step)) return {d, lo, hi, span, split: null, point: null};
  const at = widestCentralGap(r => sorted[r], ilo, ihi);
  return {d, lo, hi, span, point: (sorted[at] + sorted[at + 1]) / 2,
    split: {lo: quantile(sorted.slice(0, at + 1), 0.5), hi: quantile(sorted.slice(at + 1), 0.5)}};
}
/* the same answer from unsorted runs, sorting only the central window */
function splitFor(pf, step){
  const n = pf.runs, ix = pf.ix, {ilo, ihi} = splitIndices(n);
  const win = sortedRange(ix, ilo, ihi), lo = win[0], hi = win[ihi - ilo];
  pf.splitSpan = (hi - lo) / step;
  if(!(hi - lo > SPLIT_STEPS * step)) return;
  const at = widestCentralGap(r => win[r - ilo], ilo, ihi);
  const [a, b] = rankQuantiles(ix, [[0.5, 0, at + 1], [0.5, at + 1, n - at - 1]]);
  pf.split = {lo: a, hi: b};
}

function auditsFor(bet, ev){
  const a = [];
  if(!bet.kill) a.push('NO KILL CRITERION');
  if(bet.odds && (bet.odds[0] >= 90 || bet.odds[1] <= 10)) a.push('ODDS IMPLY CERTAINTY');
  if(ev.p50 < 0) a.push('LOSES AT P50');
  return a;
}

// Report every bet at or above 40% of the average total stake, largest first. A lone bet does not count.
function concentrationOf(flat){
  if(flat.length < 2) return null;
  const stakes = flat.map(averageStake);
  const total = stakes.reduce((t, v) => t + v, 0);
  if(total <= 0) return null;
  const all = flat.map((b, i) => ({name: b.name, srcLine: b.srcLine, share: stakes[i] / total}))
    .filter(item => item.share >= 0.40)
    .sort((a, b) => b.share - a.share || a.srcLine - b.srcLine);
  return all.length ? {...all[0], all} : null;
}

const HIST_RUNS = 4000;
function histogram(runs){
  runs.sort();
  const lo = quantile(runs, 0.01), hi = quantile(runs, 0.99);
  const w = (hi - lo) / BINS;
  const bins = Array.from({length: BINS}, (_, i) => [lo + i * w, lo + (i + 1) * w, 0]);
  for(const v of runs){
    const idx = w > 0 ? clamp(Math.floor((v - lo) / w), 0, BINS - 1) : 0;
    bins[idx][2]++;
  }
  return bins;
}

export function verdictParts(portfolio, counts){
  const pct = Math.round(portfolio.pLoss * 100);
  const fig = pct + '%';
  const nk = counts.kill || 0;
  const lead = Number(pv(portfolio, portfolio.p50).slice(1) || 0) === 0   // the sign off: what is printed is zero
    ? 'The portfolio breaks even at P50 but loses money ' + fig + ' of the time'
    : portfolio.p50 > 0
    ? 'The portfolio has a positive P50 but loses money ' + fig + ' of the time'
    : 'The portfolio loses money at P50. It loses money ' + fig + ' of the time overall';
  const tail = nk ? '. ' + nk + ' bet' + (nk === 1 ? ' has' : 's have') + ' no kill criterion.' : '.';
  return {line: lead + tail, fig};
}

export function verdictCopy(portfolio, counts){
  return verdictParts(portfolio, counts).line;
}

export function markdown(model, sim, href, {comparison = null, sourceLabel = '', conditionNames = null} = {}){
  const u = model.unit ? ' ' + mdInline(model.unit) : '', tu = model.unit ? ' ' + mdCell(model.unit) : '';
  const out = ['# ' + mdInline(model.title || 'Bets board'), ''];
  out.push('| Group | Bet | Stake' + tu + ' | Odds | Payoff' + tu + ' | EV P10–P90 (P50) | Kill criterion | Flags |');
  out.push('|-------|-----|------|------|--------|-------------------|----------------|-------|');
  for(const g of model.groups){
    for(const b of g.bets){
      const r = sim.bets.get(b.srcLine);
      const kill = b.kill ? b.kill.text + (b.kill.by ? ' by ' + b.kill.by : '') : '—';
      out.push('| ' + [g.name, b.name, stakeOf(b), oddsOf(b), payoffOf(b),
        r.scoreable ? evv(r.ev, r.ev.p10) + ' to ' + evv(r.ev, r.ev.p90) + ' (' + evv(r.ev, r.ev.p50) + ')' : 'NOT SCORED', kill,
        r.scoreable ? (r.audits.join('; ') || '—') : 'NOT SCORED. Correct invalid or missing terms']
        .map(mdCell).join(' | ') + ' |');
    }
  }
  const baseline = scenarioReading(sim, 'independent');
  const shared = scenarioReading(sim, 'shared');
  for(const reading of [baseline, shared]) reading.label = conditionNames?.[reading.key]?.label ?? reading.label;
  const line = reading => {
    if(!reading.available) return reading.label + ': **Not available. No scoreable bets.**';
    const pf = reading.portfolio, range = ' [' + pv(pf, pf.p10) + ' to ' + pv(pf, pf.p90) + ']';
    return reading.label + ': ' + (pf.split
      ? 'Median outcome split: about even odds of **' + pv(pf, pf.split.lo) + ' or ' + pv(pf, pf.split.hi) + u + '**'
      : 'Median outcome **' + pv(pf, pf.p50) + u + '**') + range + ' · P(loses money) **' + lossText(pf) + '**.' +
      ' Average **' + meanv(pf) + u + '** · Worst 5% of runs average **' + tailv(pf) + u + '**.';
  };
  out.push('', line(baseline), '', line(shared) +
    ' Only realised win and loss outcomes share one common draw. Stake, odds and payoff ranges are sampled independently. This is a stress test. It is not a forecast.');
  const signs = signNote(baseline.portfolio);
  if(signs) out.push('', signs);
  const together = togetherNote(baseline.portfolio, shared.portfolio);
  if(together) out.push('', together);
  if(sim.concentration){
    const all = sim.concentration.all || [sim.concentration], pc = s => Math.round(s.share * 100) + '%';
    out.push('', '**Concentration:** ' + (all.length === 1
      ? mdCell(all[0].name) + ' carries ' + pc(all[0]) + ' of total scored stake.'
      : all.map(s => mdCell(s.name) + ' (' + pc(s) + ')').join(', ') + ' each carry 40% or more of total scored stake.'));
  }
  out.push(...comparisonMarkdown(model, comparison, baseline.label));
  if(href) out.push('', '[Open in bets](' + mdHref(href) + ')');
  else if(sourceLabel) out.push('', '_' + mdInline(sourceLabel) + '_');
  return out.join('\n') + '\n';
}
const mdInline = mdEscape, mdCell = mdEscape;
const mdHref = value => String(value).replace(/\\/g, '%5C').replace(/</g, '%3C').replace(/>/g, '%3E')
  .replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/[\r\n ]/g, '%20');

function comparisonMarkdown(model, comparison, baselineName){
  if(!comparison) return [];
  const out = ['', '## Selected comparison', '', mdInline(comparisonHeadline(comparison, model)), '',
    '**Scope:** Current allocations versus the selected baseline; prior portfolio values use its ' + baselineName + '.'];
  const bets = model.groups.flatMap(g => g.bets.map(b => ({...b, group:g.name})));
  const additions = bets.filter(bet => comparison.newKeys.has(betKey(bet)));
  const name = b => mdInline(b.group) + ': ' + mdInline(b.name);
  if(additions.length) out.push('', '**New:** ' + additions.map(name).join('; '));
  const changes = bets.filter(b => comparison.movedFields.has(betKey(b))).map(b => {
    const old = comparison.movedFields.get(betKey(b)), facts = [];
    if(old.stake) facts.push('stake ' + rangeText(old.stake) + ' → ' + stakeOf(b));
    if(old.odds) facts.push('odds ' + oddsText(old.odds) + ' → ' + oddsOf(b));
    if(old.payoff) facts.push('payoff ' + rangeText(old.payoff) + ' → ' + payoffOf(b));
    return name(b) + (facts.length ? ' (' + facts.join(', ') + ')' : ' (kill criterion changed)');
  });
  if(changes.length) out.push('', '**Changed:** ' + changes.join('; '));
  const prior = comparison.prevSim && scenarioReading(comparison.prevSim, 'independent'), pu = comparison.previousUnit;
  if(prior?.available){
    const n = value => pv(prior.portfolio, value) + (pu ? ' ' + mdInline(pu) : '');
    const unit = pu ? ' ' + mdInline(pu) : '';
    out.push('', '**Prior ' + baselineName + ':** P10 **' + n(prior.portfolio.p10) + '** · P50 **' +
      (prior.portfolio.split ? pv(prior.portfolio, prior.portfolio.split.lo) + ' or ' + pv(prior.portfolio, prior.portfolio.split.hi) + unit : n(prior.portfolio.p50)) +
      '** · P90 **' + n(prior.portfolio.p90) + '**.');
  }
  if(comparison.killed.length) out.push('', '**Removed allocations:**', ...comparison.killed.map(b => {
    const bu = pu ? ' ' + mdInline(pu) : '', kill = b.kill ? b.kill.text + (b.kill.by ? ' by ' + b.kill.by : '') : '—';
    return '- ' + name(b) + ': stake ' + stakeOf(b) + bu + '; odds ' + oddsOf(b) +
      '; payoff ' + payoffOf(b) + bu + '; kill ' + mdInline(kill) + '.';
  }));
  return out;
}


// Concentration is the sole named finding. Rebuild it after a rename.
export function withNames(sim, model){
  const live = [];
  for(const g of model.groups) for(const b of g.bets) if(b.stake && b.odds && b.payoff) live.push(b);
  return {...sim, concentration: concentrationOf(live)};
}
