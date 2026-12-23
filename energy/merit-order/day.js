/* Merit order's day: one illustrative GB day cleared hour by hour on a uniform price.
   Pure, no DOM. Every hour stacks the offers cheapest first; the dearest offer needed
   sets the price. Days repeat, so a battery can sell in the morning what it bought the
   afternoon before. The grid's battery fleet acts only through demand: it charges in the
   cheapest hours and discharges in the dearest, a slice at a time, choosing each hour by
   the price it would leave behind, until the gap no longer covers its loss. Competing
   batteries flatten the peaks that way. "Your battery" is a price taker that trades one
   cycle against the prices the fleet leaves. Interconnectors run both ways: neighbours sell to
   Britain when its price is above theirs and buy from it when its price is below. Offer prices use stack.js's fuel and carbon arithmetic;
   plants of one type span a range of costs, so the stack is a slope, not a few steps. */
import {gasLHV, srmc, ccsBid} from './stack.js';

/* An illustrative still January weekday, GW. Demand and wind are shapes the sliders scale;
   wind is shown against a 32 GW fleet and solar against a 22 GW one, then turned into
   capacity factors, so a bigger fleet scales them. Not measured data for any real day. */
export const DEMAND = [31,29,28,27,27,28,31,35,38,39,39,39,38,38,38,39,40,41,42,40,38,36,34,32];
const WIND_SHAPE = [17.6,17.9,17.9,17.6,16.6,15.4,13.4,11.5,9.9,8.6,7.7,7,6.4,6.1,5.8,5.4,4.8,4.5,4.5,4.8,5.4,6.4,8,9.6];
const SUN_SHAPE = Array.from({length: 24}, (_, h) => ({8:.3,9:1.1,10:2.2,11:2.6,12:2.6,13:2.2,14:1.1,15:.3})[h] ?? 0);
export const WIND_CF = WIND_SHAPE.map(v => v / 32), SUN_CF = SUN_SHAPE.map(v => v / 22);
export const SHORTAGE = 1000;         // £/MWh: the model's price when demand outruns every offer
export const FLEET_RTE = 0.85;        // the grid battery fleet's round trip
const PIECE = 0.5;                    // GW: one plant within a type's range of costs

export const DEFAULTS = {
  wind: 1, sun: 1, light: 8, dem: 1, swing: 1, gas: 100, carbon: 50, windBid: 0,
  windCap: 32, solarCap: 22, nuclear: 6, biomass: 4, imp: 3, exp: 0, impLo: 40, impHi: 90,
  ccgt: 31, ccLo: 47, ccHi: 60, ocgt: 2.5, ocLo: 34, ocHi: 42, ccs: 0, h2: 0, dsr: 0,
  fleet: 5, fleetH: 2, myMW: 50, myH: 2, myRTE: 85,
};
/* Each control's range and step: the sliders, the link decoder and the embed schema all read this. */
export const RANGES = {
  wind: [0, 7, .05], sun: [0, 8, .1], light: [7, 17, .5], dem: [.6, 1.8, .01], swing: [0, 2, .05], gas: [20, 400, 5], carbon: [0, 200, 5], windBid: [-80, 0, 5],
  windCap: [0, 150, 1], solarCap: [0, 100, 1], nuclear: [0, 15, .1], biomass: [0, 10, .1], imp: [0, 20, .5], exp: [0, 20, .5],
  impLo: [0, 400, 5], impHi: [0, 400, 5], ccgt: [0, 50, .5], ccLo: [30, 62, 1], ccHi: [30, 62, 1],
  ocgt: [0, 20, .5], ocLo: [25, 45, 1], ocHi: [25, 45, 1], ccs: [0, 20, .5], h2: [0, 15, .5], dsr: [0, 10, .5],
  fleet: [0, 60, .5], fleetH: [1, 8, 1], myMW: [10, 500, 10], myH: [1, 8, 1], myRTE: [60, 95, 1],
};
/* Pairs that are one range: low never above high. */
export const PAIRS = [['impLo', 'impHi'], ['ccLo', 'ccHi'], ['ocLo', 'ocHi']];

/* Starting days. 2035 fleets are NESO FES 2025 at 2035 (technologies.js) with today's
   hydro and waste; the battery fleet and demand are the page's own illustrative choices. In 2022
   many French nuclear plants were shut for repairs: French day-ahead power averaged about €276/MWh, dearer
   than Britain's, and Britain exported more than it imported. So that day has dear neighbours who buy. */
export const SCENES = [
  {key: 'jan', label: 'Still January day', p: {}},
  {key: 'windy', label: 'Windy night', p: {wind: 2.6, windBid: -30}},
  {key: 'crisis', label: '2022 gas crisis', p: {gas: 350, carbon: 80, fleet: 2, exp: 4, impLo: 150, impHi: 350}},
  {key: 'may', label: 'Sunny May Sunday', p: {wind: 1.3, sun: 6, light: 15.5, dem: .7, swing: .9, windBid: -10}},
  {key: 'ht', label: '2035, net zero', p: {windCap: 124, solarCap: 62, nuclear: 5, biomass: 3.7, imp: 8, ccgt: 11.5, ocgt: 3.2, ccs: 8.1, h2: 2.6, fleet: 40, dem: 1.25, carbon: 100}},
  {key: 'fb', label: '2035, falling behind', p: {windCap: 87, solarCap: 41, nuclear: 4.6, biomass: 5.1, imp: 8, ccgt: 33.1, ocgt: 14.9, ccs: 3.2, fleet: 26, dem: 1.75}},
].map(s => ({...s, p: {...DEFAULTS, ...s.p}}));
export const sceneOf = key => SCENES.find(s => s.key === key) ?? SCENES[0];

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
/* A complete, in-range parameter set from any partial one; unknown keys are dropped. */
export function normalise(p, base = DEFAULTS){
  const out = {};
  for(const k of Object.keys(DEFAULTS)){
    const v = p && Object.hasOwn(p, k) && typeof p[k] === 'number' && Number.isFinite(p[k]) ? p[k] : base[k];
    out[k] = clamp(v, RANGES[k]);
  }
  for(const [lo, hi] of PAIRS) if(out[lo] > out[hi]) out[lo] = out[hi];
  return out;
}

/* The offers that do not depend on the weather, cheapest first. A piece: {name, family, cap, cost, eff?}. */
function spread(out, name, family, cap, cost){
  if(!(cap > 1e-9)) return;
  const n = Math.max(1, Math.round(cap / PIECE)), w = cap / n;
  for(let i = 0; i < n; i++){ const t = (i + .5) / n; out.push({name, family: typeof family === 'function' ? family(t) : family, cap: w, ...cost(t)}); }
}
export function firmOffers(p){
  const o = [{name: 'Hydro', family: 'other', cap: 1.9, cost: 3}];
  /* nuclear cannot switch off for a few windy hours, so it always runs and takes the price the wind takes */
  spread(o, 'Nuclear', 'nuclear', p.nuclear, () => ({cost: p.windBid, mustRun: true}));
  spread(o, 'Waste', 'other', 4.5, t => ({cost: 14 + 12 * t}));
  spread(o, 'Biomass', 'biomass', p.biomass, t => ({cost: 68 + 14 * t}));
  const abroad = t => ({cost: p.impLo + (p.impHi - p.impLo) * t});
  spread(o, 'Imports', 'imports', p.imp, abroad);
  /* what neighbours stop buying once the price here reaches theirs: see stackWith */
  spread(o, 'Exports', 'imports', p.exp, t => ({...abroad(t), exported: true}));
  const cc = t => (p.ccHi - (p.ccHi - p.ccLo) * t) / 100, oc = t => (p.ocHi - (p.ocHi - p.ocLo) * t) / 100;
  spread(o, 'CCGT', t => t < 1 / 3 ? 'g0' : t < 2 / 3 ? 'g1' : 'g2', p.ccgt, t => ({cost: srmc(cc(t), p.gas, p.carbon, 3), eff: cc(t)}));
  spread(o, 'OCGT', t => t < .5 ? 'g3' : 'g4', p.ocgt, t => ({cost: srmc(oc(t), p.gas, p.carbon, 6), eff: oc(t)}));
  spread(o, 'Gas with CCS', 'ccs', p.ccs, t => ({cost: ccsBid(p.gas, p.carbon) + 4 * t}));
  spread(o, 'Hydrogen', 'h2', p.h2, t => ({cost: 170 + 40 * t}));
  spread(o, 'Demand response', 'dsr', p.dsr, t => ({cost: 150 + 250 * t}));
  return o.sort((a, b) => a.cost - b.cost);
}

export const windAt = (h, p) => p.windCap * Math.min(1, WIND_CF[h] * p.wind);
/* The sun: January's bell stretched in time to the day's hours of daylight (8 in January). In a long
   day the clocks have gone forward, so the bell's middle moves from 12:00 towards 13:00. */
export const solarNoon = light => 12 + (light - 8) / 8;
function sunShape(h, light){
  const u = 12 + (h + .5 - solarNoon(light)) / (light / 8) - .5, i = Math.floor(u), f = u - i, at = k => SUN_CF[k] ?? 0;
  return at(i) * (1 - f) + at(i + 1) * f;
}
export const sunAt = (h, p) => p.solarCap * Math.min(1, sunShape(h, p.light) * p.sun);
/* Demand: the January shape scaled by `dem`; `swing` stretches the evening peak away from the night trough. */
const DEMAND_MEAN = DEMAND.reduce((a, b) => a + b) / 24;
export const demandAt = (h, p) => p.dem * (DEMAND_MEAN + p.swing * (DEMAND[h] - DEMAND_MEAN));
const lerp = (a, b, f) => a + (b - a) * f;
/* The weather at a continuous time t in [0, 23]: between hours it blends one into the next. */
export function weatherAt(t, p){
  const h0 = Math.max(0, Math.min(23, Math.floor(t))), h1 = Math.min(23, h0 + 1), f = Math.max(0, Math.min(1, t - h0));
  return {wind: lerp(windAt(h0, p), windAt(h1, p), f), sun: lerp(sunAt(h0, p), sunAt(h1, p), f)};
}

/* One hour's stack: nuclear, which must run, then wind and solar (at wind's offer and £0), then the
   other firm offers, with running totals for clearing. Neighbours' buying is counted as demand that
   gives way: `exports` GW are added to what the stack must meet, and each slice of them is also an offer
   at that neighbour's price. When that offer is needed, the slice stays here. */
export function stackWith(wind, sun, p, firm){
  const vre = [];
  if(wind > 1e-9) vre.push({name: 'Wind', family: 'wind', cap: wind, cost: p.windBid});
  if(sun > 1e-9) vre.push({name: 'Solar', family: 'solar', cap: sun, cost: 0});
  const offers = firm.filter(o => o.mustRun).concat(vre.sort((a, b) => a.cost - b.cost), firm.filter(o => !o.mustRun));
  let c = 0; const top = offers.map(o => (c += o.cap));
  return {offers, top, total: c, exports: firm.reduce((a, o) => a + (o.exported ? o.cap : 0), 0)};
}
const SHORT = {name: 'Shortage', family: 'short', cap: 0, cost: SHORTAGE};
/* The offer that sets the price: the last one needed. Demand on a step's edge belongs to
   the cheaper offer (as engine.js's dispatch reads it). */
export function setter(stack, demand){
  demand += stack.exports ?? 0;
  if(demand <= 1e-9) return stack.offers[0] ?? SHORT;
  let lo = 0, hi = stack.top.length - 1;
  if(hi < 0 || stack.top[hi] < demand - 1e-9) return SHORT;
  while(lo < hi){ const m = (lo + hi) >> 1; if(stack.top[m] >= demand - 1e-9) hi = m; else lo = m + 1; }
  return stack.offers[lo];
}
/* GW sent abroad in an hour: what neighbours would buy, less the slices the stack had to keep. */
export function exportsAt(stack, demand){
  if(!stack.exports) return 0;
  let left = demand + stack.exports, out = stack.exports;
  for(const o of stack.offers){ if(left <= 1e-9) break; if(o.exported) out -= Math.min(o.cap, left); left -= o.cap; }
  return Math.max(0, out);
}
export const label = o => o.name === 'Shortage' ? 'Shortage' : o.exported ? 'Export demand' : o.eff ? `${o.name} ${Math.round(o.eff * 100)}%` : o.name;

/* Your battery: a price taker too small to move the price. One cycle a day: myH hours charging
   at full power and myH discharging, losing (100 − myRTE)% of what it stores. Because days
   repeat, the best cycle pairs the cheapest hour with the dearest, the second cheapest with the
   second dearest, and so on, keeping each pair that pays. Ties go to the hour with less demand
   for buying and more for selling. */
export function yourBattery(prices, {myMW, myH, myRTE}, net = prices){
  const order = prices.map((_, h) => h).sort((a, b) => prices[a] - prices[b] || net[a] - net[b] || a - b);
  const r = myRTE / 100, buy = [], sell = [];
  let perMW = 0;
  for(let i = 0; i < Math.min(Math.round(myH), 12); i++){
    const b = order[i], s = order[23 - i], m = r * prices[s] - prices[b];
    if(m <= 0) break;
    perMW += m; buy.push(b); sell.push(s);
  }
  const mean = hs => hs.length ? hs.reduce((a, h) => a + prices[h], 0) / hs.length : NaN;
  return {earn: perMW * myMW, perMW, buy: buy.sort((a, b) => a - b), sell: sell.sort((a, b) => a - b), buyAt: mean(buy), sellAt: mean(sell)};
}

/* The grid's battery fleet: power fleetGW, energy fleetGW × fleetH, round trip FLEET_RTE.
   Each slice charges the hour that stays cheapest after charging and discharges the hour that
   stays dearest after discharging; an hour does one or the other. It stops when the gap left
   no longer covers the loss plus £3/MWh of wear. Returns per-hour GW charged and discharged. */
export function settleFleet(raw, stacks, fleetGW, fleetH){
  const net = raw.slice(), charge = new Array(24).fill(0), discharge = new Array(24).fill(0);
  const energy = fleetGW * fleetH, step = Math.max(.25, energy / 240);
  for(let e = 0; e < energy - 1e-9; e += step){
    let d = -1, c = -1, pd = -Infinity, pc = Infinity;
    for(let h = 0; h < 24; h++) if(charge[h] === 0 && discharge[h] + step * FLEET_RTE <= fleetGW + 1e-9){
      const v = setter(stacks[h], net[h] - step * FLEET_RTE).cost;
      if(v > pd || (v === pd && net[h] > net[d])){ d = h; pd = v; }
    }
    for(let h = 0; h < 24; h++) if(h !== d && discharge[h] === 0 && charge[h] + step <= fleetGW + 1e-9){
      const v = setter(stacks[h], net[h] + step).cost;
      if(v < pc || (v === pc && net[h] < net[c])){ c = h; pc = v; }
    }
    if(d < 0 || c < 0 || pd * FLEET_RTE - pc <= 3) break;
    net[d] -= step * FLEET_RTE; discharge[d] += step * FLEET_RTE; net[c] += step; charge[c] += step;
  }
  return {net, charge, discharge};
}

/* The whole day for a parameter set. */
export function runDay(input){
  const p = normalise(input);
  const firm = firmOffers(p);
  const stacks = DEMAND.map((_, h) => stackWith(windAt(h, p), sunAt(h, p), p, firm));
  const raw = DEMAND.map((_, h) => demandAt(h, p));
  const rawSet = raw.map((d, h) => setter(stacks[h], d));
  const {net, charge, discharge} = settleFleet(raw, stacks, p.fleet, p.fleetH);
  const exported = net.map((d, h) => exportsAt(stacks[h], d));
  const set = net.map((d, h) => setter(stacks[h], d)), prices = set.map(o => o.cost);
  const you = yourBattery(prices, p, net);
  return {p, firm, stacks, raw, net, exported, set, prices, rawSet, rawPrices: rawSet.map(o => o.cost), charge, discharge, you,
    spread: Math.max(...prices) - Math.min(...prices)};
}
