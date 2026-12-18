/* /risk (E2): what a contract does to a battery's uncertain year. Pure.
   One year's merchant revenue (£k per MW) is uncertain: lo..hi is its 90% range (P5..P95) on a
   lognormal, a normal when lo is 0, read on a quantile grid. A contract is a payoff of that same
   year: a floor pays at least its level and a share of the market above it; a toll pays a fixed
   sum; insurance leaves you merchant and pays the shortfall below a level, up to a limit. Fees and
   premiums come off every year. Averages are exact over the grid, not random draws: on the same
   inputs they agree with the earlier Monte Carlo engine to within 0.03% (checked when this tool
   replaced it). */
import {rangeQuantile, Z90} from '../../assets/quantile-grid.js';

/* Inputs. lo..hi: merchant revenue on 90% of years, £k/MW/yr. debt: debt service a year (0: none).
   kind: floor, toll or insure. F: floor level; keep: % of the market above the floor you keep;
   ffee: the floor's fee. T: the toll's fixed payment; tfee: its fee. A: insurance pays below this;
   L: at most this; prem: its premium. */
export const DEFAULTS = Object.freeze({lo: 60, hi: 180, debt: 70, kind: 'floor', F: 80, keep: 80, ffee: 0, T: 95, tfee: 0, A: 75, L: 30, prem: 3});
export const KINDS = Object.freeze({floor: 'Floor', toll: 'Toll', insure: 'Insurance'});
/* the contract's own inputs: what a pinned contract keeps */
export const CONTRACT = Object.freeze(['kind', 'F', 'keep', 'ffee', 'T', 'tfee', 'A', 'L', 'prem']);
/* [min, max, step] for each number: the sliders' own ranges, and what a link may carry. */
export const RANGES = Object.freeze({lo: [0, 300, 5], hi: [0, 300, 5], debt: [0, 200, 5], F: [0, 200, 5], keep: [0, 100, 5], ffee: [0, 30, 1],
  T: [0, 250, 1], tfee: [0, 30, 1], A: [0, 200, 5], L: [0, 150, 5], prem: [0, 30, .5]});
/* each kind's fee, by input */
export const FEE = Object.freeze({floor: 'ffee', toll: 'tfee', insure: 'prem'});

export const SCENES = [
  {key: 'floor', label: 'Floor and share', p: {}},
  {key: 'toll', label: 'Fixed toll', p: {kind: 'toll'}},
  {key: 'insure', label: 'Revenue insurance', p: {kind: 'insure'}},
  {key: 'share', label: 'Pure revenue share', p: {F: 0, keep: 88}},
  {key: 'calm', label: 'A calm market', p: {lo: 95, hi: 125}},
  {key: 'wild', label: 'A wild market', p: {lo: 30, hi: 250}},
].map(s => Object.freeze({...s, p: Object.freeze({...DEFAULTS, ...s.p})}));
export const sceneOf = key => SCENES.find(s => s.key === key) ?? SCENES[0];

const snap = (v, [lo, hi, step]) => {
  const d = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return Number((Math.round(Math.min(hi, Math.max(lo, v)) / step) * step).toFixed(d));
};
/* A complete, in-range input set: each number clamped and snapped to its slider; anything missing
   or unreadable takes the fallback's value; the range's ends in order. */
export function normalise(p, fallback = DEFAULTS){
  const out = {kind: p && Object.hasOwn(KINDS, p.kind) ? p.kind : fallback.kind};
  for(const k of Object.keys(RANGES)){
    const v = p && Object.hasOwn(p, k) ? Number(p[k]) : NaN;
    out[k] = snap(Number.isFinite(v) ? v : fallback[k], RANGES[k]);
  }
  if(out.lo > out.hi) [out.lo, out.hi] = [out.hi, out.lo];
  return out;
}

/* The merchant year: its quantile function (the shared grid's) and density. */
export function market(lo, hi){
  const q = rangeQuantile(lo, hi, 'logn'), logn = lo > 0;
  if(lo === hi) return {q, pdf: x => Math.abs(x - lo) < .5 ? 1 : 0, logn};
  const mu = logn ? (Math.log(lo) + Math.log(hi)) / 2 : (lo + hi) / 2;
  const sg = logn ? (Math.log(hi) - Math.log(lo)) / (2 * Z90) : (hi - lo) / (2 * Z90);
  const pdf = x => {
    if(logn){ if(x <= 0) return 0; const z = (Math.log(x) - mu) / sg; return Math.exp(-z * z / 2) / (x * sg * 2.5066282746); }
    const z = (x - mu) / sg; return Math.exp(-z * z / 2) / (sg * 2.5066282746);
  };
  return {q, pdf, logn};
}

/* What a contract pays in a year whose merchant revenue is m, before its fee (pay0); its fee; and
   the merchant revenue below which it pays out (at; null when it never does). */
export function contract(p){
  if(p.kind === 'toll') return {pay0: () => p.T, fee: p.tfee, at: p.T - p.tfee};
  if(p.kind === 'insure') return {pay0: m => m + Math.min(Math.max(0, p.A - m), p.L), fee: p.prem, at: p.L > 0 ? p.A : null};
  const s = p.keep / 100;
  return {pay0: m => m <= p.F ? p.F : p.F + s * (m - p.F), fee: p.ffee, at: p.F > 0 ? p.F : null};
}

export const GRID = 4000;
/* The whole picture for one input set. Averages over the year (£k/MW/yr): meanM merchant, meanC
   the contract; cost = meanM − meanC. upside: what the contract takes in years it pays less than
   merchant before its fee; protection: what it adds in years it pays more; fair: the fee at which
   it costs nothing on average (protection − upside). gain / lose: the same split after the fee.
   bind: the share of years it pays out (a toll: years it beats merchant). shortM / shortC: the
   share of years below debt service. bad, typ, good: the 10th, 50th and 90th of 100 years. */
export function runDeal(input, pin = null){
  const p = normalise(input), M = market(p.lo, p.hi), C = contract(p), pay = m => C.pay0(m) - C.fee;
  let sm = 0, sp = 0, up = 0, down = 0, gain = 0, lose = 0, binds = 0, shortM = 0, shortC = 0;
  for(let i = 0; i < GRID; i++){
    const m = M.q((i + .5) / GRID), v0 = C.pay0(m), v = v0 - C.fee;
    sm += m; sp += v;
    if(v0 < m) up += m - v0; else down += v0 - m;
    if(v > m) gain += v - m; else lose += m - v;
    if(C.at !== null && m < C.at) binds++;
    if(p.debt > 0){ if(m < p.debt) shortM++; if(v < p.debt) shortC++; }
  }
  const at = r => { const m = M.q(r); return {m, c: pay(m)}; };
  const out = {p, M, pay, fee: C.fee, at: C.at, meanM: sm / GRID, meanC: sp / GRID, cost: (sm - sp) / GRID,
    upside: up / GRID, protection: down / GRID, fair: (down - up) / GRID, gain: gain / GRID, lose: lose / GRID,
    bind: C.at === null ? null : binds / GRID, shortM: shortM / GRID, shortC: shortC / GRID,
    bad: at(.1), typ: at(.5), good: at(.9)};
  out.pin = pin ? runDeal({...p, ...pinOf(pin)}) : null;
  return out;
}
/* a pinned contract: just its own inputs, in range */
export function pinOf(x){
  if(!x || typeof x !== 'object') return null;
  const n = normalise({...DEFAULTS, ...x});
  return Object.fromEntries(CONTRACT.map(k => [k, n[k]]));
}

/* Goals to try. Each is reachable from the sliders (tested). */
export const TRIES = [
  {n: 'Lift a bad year by £20k', ok: R => R.bad.c - R.bad.m >= 20, w: 'Protection is worth most where it sits near your bad years.'},
  {n: 'No year short of £90k debt service', ok: R => R.p.debt >= 90 && R.shortC < .005, w: 'Lenders size a loan on the bad years. Lifting them is what lets a project borrow more.'},
  {n: 'Beat merchant in a typical year', ok: R => R.typ.c > R.typ.m + .05, w: 'Only a contract set above your typical year does that, and someone has to be paid to write it.'},
  {n: 'Cost under £1k a year', ok: R => R.cost < 1, w: 'A contract this cheap is one few would write for that fee.'},
  {n: 'A floor that never pays', ok: R => R.p.kind === 'floor' && R.bind !== null && R.bind < .005, w: 'Then the share and the fee are all it does.'},
  {n: 'Pays out one year in three', ok: R => R.p.kind !== 'toll' && R.bind !== null && R.bind >= .33, w: 'A floor or cover set high pays often, and charges for it.'},
];
