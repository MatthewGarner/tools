/* /cycles (E1): what one cycle of a battery costs, year by year over its life. Pure.
   A cycle has a price. The battery cycles on a day only when that day's spread, less the
   energy lost on the round trip, beats it. The price is the higher of two limits:
   - wear: each cycle destroys a little capacity, worth what that capacity would earn in the
     years after this one (or, before a planned top-up, what the top-up will pay to replace it);
   - the warranty: a fixed number of cycles over the years, spread evenly over what is left.
   Wear depends on what capacity earns, and what it earns depends on the price, so the two are
   solved together (a damped fixed point). One point value per input: a teaching model. */
import {rangeQuantile} from '../../assets/quantile-grid.js';

export const DAYS = 365, FLOOR = .1;
/* Inputs. lo..hi: the daily spread (dearest hour less cheapest, £/MWh) on 90% of days. second: a
   day's second cycle as a % of its first. charge: the price paid to charge (£/MWh), which the
   round-trip loss is charged at. drift: spreads change by this % a year. rte: round trip, %.
   mwh: energy. fade: capacity lost per cycle, % of nameplate. cal: capacity lost per year
   regardless, %. budget cycles over years. aug: top-up cost, £/kWh; augAt: the year the battery
   is topped up to nameplate (0: never). disc: discount rate, %. */
export const DEFAULTS = Object.freeze({lo: 30, hi: 90, second: 45, charge: 40, drift: -2, rte: 87, mwh: 200, fade: .004, cal: 1.2,
  budget: 6000, years: 15, aug: 150, augAt: 0, disc: 8});
/* [min, max, step] for each input: the sliders' own ranges, and what a link may carry. */
export const RANGES = Object.freeze({lo: [0, 250, 5], hi: [0, 250, 5], second: [0, 80, 5], charge: [0, 150, 5], drift: [-10, 4, .5],
  rte: [70, 95, 1], mwh: [10, 2000, 10], fade: [0, .015, .0005], cal: [0, 4, .1], budget: [1000, 12000, 50], years: [8, 25, 1],
  aug: [20, 300, 5], augAt: [0, 25, 1], disc: [0, 15, .5]});

export const SCENES = [
  {key: 'typ', label: 'A 2-hour battery today', p: {}},
  {key: 'one', label: 'One cycle a day', p: {second: 0}},
  {key: 'tight', label: 'Tight warranty', p: {budget: 3650}},
  {key: 'wild', label: 'Wild spreads', p: {lo: 20, hi: 180}},
  {key: 'fade', label: 'Shrinking spreads', p: {drift: -7}},
  {key: 'cheap', label: 'Cheap top-ups', p: {aug: 60, augAt: 8}},
].map(s => Object.freeze({...s, p: Object.freeze({...DEFAULTS, ...s.p})}));
export const sceneOf = key => SCENES.find(s => s.key === key) ?? SCENES[0];

const snap = (v, [lo, hi, step]) => {
  const d = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return Number((Math.round(Math.min(hi, Math.max(lo, v)) / step) * step).toFixed(d));
};
/* A complete, in-range input set: each value clamped and snapped to its slider; anything missing
   or unreadable takes the fallback's value; the spread's ends in order; a top-up after the last
   year is no top-up. */
export function normalise(p, fallback = DEFAULTS){
  const out = {};
  for(const k of Object.keys(DEFAULTS)){
    const v = p && Object.hasOwn(p, k) ? Number(p[k]) : NaN;
    out[k] = snap(Number.isFinite(v) ? v : fallback[k], RANGES[k]);
  }
  if(out.lo > out.hi) [out.lo, out.hi] = [out.hi, out.lo];
  if(out.augAt > out.years) out.augAt = 0;
  return out;
}

/* Every chance to cycle in a year at this year's spreads, best first: each day's first cycle
   (its spread, on a lognormal whose 90% range is lo..hi, read on a quantile grid) and its
   second (second% of the first). pre: running sums; ones: running count of first cycles. */
export function chances(p){
  const q = rangeQuantile(p.lo, p.hi, 'logn'), sh = p.second / 100, all = [];
  for(let i = 0; i < DAYS; i++){ const v = Math.max(0, q(1 - (i + .5) / DAYS)); all.push({v, two: false}); if(sh > 0) all.push({v: v * sh, two: true}); }
  all.sort((a, b) => b.v - a.v || Number(a.two) - Number(b.two));
  const n = all.length, v = Float64Array.from(all, x => x.v), two = all.map(x => x.two), pre = new Float64Array(n + 1), ones = new Float64Array(n + 1);
  for(let i = 0; i < n; i++){ pre[i + 1] = pre[i] + v[i]; ones[i + 1] = ones[i] + (two[i] ? 0 : 1); }
  return {v, two, pre, ones, n, median: Math.max(0, q(.5))};
}
/* how many chances have a spread above x (v descends) */
export function countAbove(B, x){ let lo = 0, hi = B.n; while(lo < hi){ const m = (lo + hi) >> 1; if(B.v[m] > x) lo = m + 1; else hi = m; } return lo; }
/* the spread of the c-th best chance, continuous in c */
const spreadAt = (B, c) => c <= 0 ? B.v[0] : c >= B.n ? B.v[B.n - 1] : B.v[Math.floor(c) - 1] * (1 - c % 1) + B.v[Math.floor(c)] * (c % 1);
const sumTo = (B, c) => { const i = Math.floor(Math.max(0, Math.min(B.n, c))), f = c - i; return B.pre[i] + (i < B.n ? B.v[i] * f : 0); };
const daysTo = (B, c) => { const i = Math.floor(Math.max(0, Math.min(B.n, c))); return B.ones[i] + (i < B.n && !B.two[i] ? c - i : 0); };

/* One life under one top-up plan (augAt: 1-based year, 0 never). Each year:
   k = round-trip loss per MWh sold, (100/rte − 1) × charge; spreads scale by g = (1 + drift)^y;
   tWear = fade × (what capacity lost this year costs later) / capacity; tWarr = the price that holds this year's cycles to the
   allowance left ÷ years left; price = the higher; cycles = the chances whose spread less k
   beats it, at most the allowance; perMwh = £ earned per MWh of capacity; rev = capacity × perMwh.
   V[y]: what 1 MWh of capacity missing from the start of year y costs, discounted to that start. A cycle in
   year y takes its capacity from year y + 1 on, so its wear is priced at V[y + 1]: at the top-up's cost in the
   year before a top-up, and at nothing in the last year. */
export function life(p, B, augAt = p.augAt){
  const H = p.years, E0 = p.mwh, f = p.fade / 100, cal = p.cal / 100, d = p.disc / 100, k = (100 / p.rte - 1) * p.charge;
  const a = augAt >= 1 && augAt <= H ? augAt - 1 : -1, topUp = p.aug * 1000;   // £ per MWh restored
  const V = new Float64Array(H);
  let out = null, converged = false;
  for(let it = 0; it < 60; it++){
    let soh = 1, left = p.budget, endSoh = 1;
    const Y = [];
    for(let y = 0; y < H; y++){
      let augCost = 0;
      if(y === a){ augCost = topUp * E0 * (1 - soh); soh = 1; }
      const cap = Math.max(soh, FLOOR), g = Math.pow(1 + p.drift / 100, y), Ey = E0 * cap;
      const lost = y === a - 1 ? topUp / (1 + d) : y + 1 < H ? V[y + 1] : 0;
      const tWear = f * lost / cap;
      const allow = Math.max(0, left) / (H - y);
      const paying = countAbove(B, k / g);
      const tWarr = allow >= paying ? 0 : Math.max(0, g * spreadAt(B, allow) - k);
      const tau = Math.max(tWear, tWarr);
      const c = Math.min(countAbove(B, (tau + k) / g), allow);
      const perMwh = g * sumTo(B, c) - k * c;
      Y.push({year: y + 1, tau, tWear, tWarr, warr: tWarr > tWear, c, days: daysTo(B, c), allow, perMwh, rev: Ey * perMwh, soh: cap, left, g, augCost,
        median: g * B.median - k});
      left -= c;
      soh = Math.max(FLOOR, soh - f * c - cal);
      endSoh = soh;
    }
    /* V backwards. Before a top-up, lost capacity is lost only until the top-up, which then
       pays to replace it. */
    const nV = new Float64Array(H);
    let acc = 0;
    for(let y = H - 1; y >= 0; y--){
      if(y === a - 1) acc = topUp / (1 + d);
      acc = (Y[y].perMwh + acc) / (1 + d); nV[y] = acc;
    }
    let moved = 0;
    for(let y = 0; y < H; y++){ const n = it ? (V[y] + nV[y]) / 2 : nV[y]; moved = Math.max(moved, Math.abs(n - V[y]) / (1 + Math.abs(n))); V[y] = n; }
    out = {Y, V: Float64Array.from(V), endSoh, unused: Math.max(0, left), moved};
    if(it > 2 && moved < 1e-6){ converged = true; break; }
  }
  /* Where capacity reaches its floor the two limits can trade places year to year; the damped
     average then settles into a tiny cycle around the answer, which is accepted. */
  out.converged = converged || out.moved < 5e-3;
  out.npv = out.Y.reduce((s, r, y) => s + (r.rev - r.augCost) / Math.pow(1 + d, y + 1), 0);
  return out;
}

/* The whole picture for one input set: the planned life, the same life never topped up (gain is
   the difference), and the best year to top up (2 to the last year; 0 when no year pays). */
export function runLife(input){
  const p = normalise(input), B = chances(p), R = life(p, B), never = p.augAt ? life(p, B, 0) : R;
  let best = 0, bestGain = 0;
  for(let at = 2; at <= p.years; at++){ const gain = life(p, B, at).npv - never.npv; if(gain > bestGain){ bestGain = gain; best = at; } }
  return {...R, p, B, k: (100 / p.rte - 1) * p.charge, gain: R.npv - never.npv, neverNpv: never.npv, best, bestGain,
    worthIt: best > 0 && bestGain >= .005 * Math.max(1, Math.abs(never.npv))};
}

/* The year as a continuous quantity, for motion: the figures blend between whole years. */
export function yearAt(R, t){
  const n = R.Y.length, y0 = Math.max(0, Math.min(n - 1, Math.floor(t))), y1 = Math.min(n - 1, y0 + 1), f = Math.max(0, Math.min(1, t - y0));
  const A = R.Y[y0], Z = R.Y[y1], L = key => A[key] + (Z[key] - A[key]) * f;
  return {tau: L('tau'), tWear: L('tWear'), c: L('c'), g: L('g'), soh: L('soh'), rev: L('rev'), warr: (f < .5 ? A : Z).warr};
}

/* Goals to try, judged on the planned life. Each is reachable from the sliders (tested). */
export const TRIES = [
  {n: 'Wear sets the price', ok: R => !R.Y[0].warr, w: 'With room in the warranty, only wear stops a cycle.'},
  {n: 'Cycle every day', ok: R => R.Y[0].days >= DAYS - .5, w: 'When cycles are cheap, even a dull day is worth one.'},
  {n: 'Leave 1,000 cycles unused', ok: R => R.unused >= 1000, w: 'When wear is the limit, the warranty never fills up.'},
  {n: 'A cycle over £50', ok: R => R.Y[0].tau >= 50, w: 'Scarce cycles go only to the best days.'},
  {n: 'Topping up pays', ok: R => R.p.augAt > 0 && R.gain > 0, w: 'Cheap cells, worn capacity and years left to earn.'},
  {n: 'Half the capacity gone', ok: R => R.endSoh <= .5, w: 'Hard cycling now, a smaller battery later.'},
];
