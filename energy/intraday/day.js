/* Pure day engine for the intraday toy: 24 hourly clearings over /merit-order's
   dispatch, a greedy storage schedule decided on the RAW shape, and an iterative
   back-off that re-clears with the surviving schedule as net demand until every
   surviving trade pays. No DOM. Storage acts through the
   demand line (charge adds, discharge subtracts) — no fleet block in the stack,
   and the catalogue's static storage rows are EXCLUDED (double-count guard:
   the day-aware fleet is the only storage). */

/* Normalised GB-flavoured day shape (0 = trough, 1 = peak): overnight trough
   ~03:00, morning ramp, midday plateau, evening peak 18:00. Fixed shape — the
   trough/peak params scale it; the shape itself is not editable. */
export const BASE_PROFILE = [
  0.18, 0.10, 0.04, 0.00, 0.02, 0.08, 0.22, 0.42, 0.55, 0.62, 0.66, 0.68,
  0.67, 0.65, 0.63, 0.66, 0.74, 0.88, 1.00, 0.97, 0.85, 0.68, 0.48, 0.30,
];

export const DAY_DEFAULTS = {
  trough: 21, peak: 32,                    // GW: a generic GB summer weekday (trough ~20-22 GW, peak ~30-33 GW)
  solarPeak: 9, sunrise: 5, sunset: 21,    // GW; hours: the same summer day's solar bell
  gas: 100, carbon: 50, wind: 0.32,        // merit-order levers passed through: gas is p/therm
                                            // (NOT £/MWh — see stack.js gasLHV), carbon £/tCO2,
                                            // wind availability as a fraction of installed
  fleetGW: 0, fleetH: 2, rte: 0.85,        // the day-aware storage fleet
};

export const PRESETS = {
  winter:    {label: 'Winter weekday',      mutate: {trough: 30, peak: 47, solarPeak: 2, sunrise: 8, sunset: 16}},
  summerSun: {label: 'Sunny summer Sunday', mutate: {trough: 24, peak: 35, solarPeak: 10, sunrise: 5, sunset: 21}},
  gasSpike:  {label: 'Gas spike',           mutate: {gas: 250}},
  bigFleet:  {label: 'Big fleet',           mutate: {fleetGW: 10, fleetH: 2}},
};

/* The name the page gives the day it is showing: the default day is a summer weekday; any other
   shape is a custom day. Only the shape controls count (a gas or fleet edit leaves the day's shape). */
export function dayLabel(p){
  return ['trough', 'peak', 'solarPeak', 'sunrise', 'sunset'].every(k => p[k] === DAY_DEFAULTS[k]) ? 'Summer weekday' : 'Custom day';
}

export function demandAt(h, p){ return p.trough + BASE_PROFILE[h] * (p.peak - p.trough); }

/* Half-sine solar bell between sunrise and sunset; zero outside. */
export function solarAt(h, p){
  if(p.solarPeak <= 0 || p.sunset <= p.sunrise || h <= p.sunrise || h >= p.sunset) return 0;
  return p.solarPeak * Math.sin(Math.PI * (h - p.sunrise) / (p.sunset - p.sunrise));
}

import {dispatch} from '../merit-order/model.js';
import {buildStack} from '../merit-order/model.js';
import {GB_TODAY} from '../merit-order/model.js';

export function sansStorage(catalogue){ return catalogue.filter(t => t.bid.kind !== 'storage'); }

const solarInstalled = cat => { const t = cat.find(x => x.key === 'solar'); return t ? t.installed : 0; };

/* The stack for hour h: merit-order's buildStack with the solar availability set
   by the bell (fraction of installed), storage rows excluded. Imports held at
   merit-order's default 3 GW; must-run off (negative prices are merit-order's
   lesson, not this toy's). `pre` is an optional {cat, inst} precomputed by a
   caller that already knows sansStorage(catalogue)/solarInstalled(cat) are
   the same across a run of hours (e.g. clearDay) — external callers omit it
   and get the same answer computed fresh. */
export function hourStack(p, h, catalogue = GB_TODAY, pre = null){
  const cat = pre ? pre.cat : sansStorage(catalogue);
  const inst = pre ? pre.inst : solarInstalled(cat);
  const solarFrac = inst > 0 ? Math.min(1, solarAt(h, p) / inst) : 0;
  return buildStack({
    gas: p.gas, carbon: p.carbon, wind: p.wind, solar: solarFrac,
    imports: 3, storageAvail: 0, chargePrice: 0, mustRunOn: false, mustRunDepth: 0,
  }, cat);
}

/* One cleared day: 24 dispatch() calls. net[h] (GW) is demand + charge − discharge
   (just demand for the raw day). sansStorage/solarInstalled are pure over the
   static catalogue — compute once per day instead of once per hour. */
export function clearDay(p, net, catalogue = GB_TODAY){
  const cat = sansStorage(catalogue);
  const pre = {cat, inst: solarInstalled(cat)};
  const hours = [];
  for(let h = 0; h < 24; h++){
    const r = dispatch(hourStack(p, h, catalogue, pre), net[h]);
    hours.push({h, demand: net[h], price: r.clearingPrice, marginal: r.marginalName});
  }
  const prices = hours.map(x => x.price);
  const hi = Math.max(...prices), lo = Math.min(...prices);
  return {
    hours, prices, spread: hi - lo,
    peakHour: prices.indexOf(hi), troughHour: prices.indexOf(lo),
    changeovers: hours.filter((x, i) => i > 0 && x.marginal !== hours[i - 1].marginal)
                      .map(x => ({h: x.h, to: x.marginal})),
  };
}

export function rawDay(p, catalogue = GB_TODAY){
  return clearDay(p, Array.from({length: 24}, (_, h) => demandAt(h, p)), catalogue);
}

/* Greedy perfect-foresight pair-matching on the RAW prices — the same
   "perfect foresight is greedy pair-matching" rule earmarked for E11. The
   fleet plans against the raw shape; Task 4 prices it on the flattened one —
   that gap IS the cannibalisation lesson. Charge hour must precede discharge
   hour (starts empty, one day, no carry-over). Per-hour power ≤ fleetGW both
   directions; total discharge energy ≤ fleetGW·fleetH; 1 GWh out costs
   1/rte GWh in. Each pair adds a non-negative prefix to the SoC trace, so
   feasibility (0 ≤ SoC ≤ capacity) holds by construction; socTrace verifies.

   The book is QUANTISED: each accepted slice is capped at QUANTUM GWh, so a
   (c, d) pair may appear as several slices (identical hour totals — the fill
   order and caps are unchanged; only the granularity of `pairs` differs).
   The desk trades in clips, not monster blocks: runDay's back-off can then
   trim 0.25 GWh at a time, and the terminal book converges to the same
   market equilibrium whatever the fleet size — whole-pair cutting made the
   surviving hours an accident of cut order (measured 2026-07-10: at 1 GW the
   night lifted past the £20→£75 void, at 2 GW it happened not to). */
export const QUANTUM = 0.25;                           // GWh per accepted slice

export function greedySchedule(prices, {fleetGW, fleetH, rte}){
  const charge = new Array(24).fill(0), discharge = new Array(24).fill(0);
  const accepted = [];
  if(fleetGW > 0){
    const pairs = [];
    for(let c = 0; c < 24; c++) for(let d = c + 1; d < 24; d++){
      const margin = prices[d] - prices[c] / rte;
      if(margin > 0) pairs.push({c, d, margin});
    }
    pairs.sort((a, b) => b.margin - a.margin || a.c - b.c || a.d - b.d);
    let budget = fleetGW * fleetH;                     // GWh, discharge side
    for(const {c, d} of pairs){
      if(budget <= 0) break;
      while(budget > 0){
        const q = Math.min(QUANTUM, budget, fleetGW - discharge[d], (fleetGW - charge[c]) * rte);
        if(q <= 1e-12) break;
        discharge[d] += q; charge[c] += q / rte; budget -= q;
        accepted.push({c, d, q});
      }
    }
  }
  return {charge, discharge, soc: socTrace(charge, discharge, rte), pairs: accepted};
}

function socTrace(charge, discharge, rte){
  const soc = [0];
  for(let h = 0; h < 24; h++) soc.push(soc[h] + charge[h] * rte - discharge[h]);
  return soc;
}

/* Rebuild a {charge, discharge, soc} schedule by summing accepted pairs —
   used to reconstruct the fleet's plan after the back-off pass drops the
   losing ones. Same shapes as greedySchedule's own return. */
export function scheduleFromPairs(pairs, rte){
  const charge = new Array(24).fill(0), discharge = new Array(24).fill(0);
  for(const {c, d, q} of pairs){ charge[c] += q / rte; discharge[d] += q; }
  return {charge, discharge, soc: socTrace(charge, discharge, rte)};
}

/* The whole toy in one call: raw day → greedy schedule on raw prices →
   iterative back-off — the desk trims its book one losing trade at a time
   until every survivor pays; survivors only improve as the book shrinks.
   The naive plan can go underwater once the fleet outgrows the cheap night
   it planned against (at GB-honest defaults the trough is only ~1 GW deep).
   Each round: re-clear with the surviving slices as net demand, find the
   slice with the WORST realised margin on those prices; if it pays (≥ 0),
   stop — otherwise cut that one slice and repeat (cuts are never undone
   inside the loop — the re-entry pass below offers them back afterwards; ties break deterministically: lowest margin, then largest q,
   then earliest c, then earliest d). Because the book is quantised (see
   greedySchedule), each cut trims QUANTUM GWh, so the terminal book settles
   at the market's true absorption capacity regardless of fleet size instead
   of depending on the cut order of monster blocks. Cutting a slice only
   improves the rest (less charging lifts the trough back up, less
   discharging restores the peak), so the loop terminates with every
   surviving slice non-negative — achievedMargin ≥ 0 holds PER-SLICE, not
   just in aggregate. Terminates in ≤ |pairs| rounds of one clearDay each
   (~66 slices at 8 GW, ~1.5ms total).
   Margins are £k/day (£/MWh × GWh); margin ÷ fleetGW reads as £/MW/day. */
export function runDay(p, catalogue = GB_TODAY){
  const raw = rawDay(p, catalogue);
  const netOf = sched => Array.from({length: 24}, (_, h) =>
    demandAt(h, p) + sched.charge[h] - sched.discharge[h]);

  const plan = greedySchedule(raw.prices, p);
  const keep = plan.pairs.slice();
  let sched = scheduleFromPairs(keep, p.rte);
  let flat = clearDay(p, netOf(sched), catalogue);
  while(keep.length > 0){
    const marginOf = ({c, d}) => flat.prices[d] - flat.prices[c] / p.rte;
    let worst = 0;
    for(let i = 1; i < keep.length; i++){
      const a = keep[i], b = keep[worst];
      const ma = marginOf(a), mb = marginOf(b);
      if(ma < mb || (ma === mb && (a.q > b.q ||
        (a.q === b.q && (a.c < b.c || (a.c === b.c && a.d < b.d)))))) worst = i;
    }
    if(marginOf(keep[worst]) >= 0) break;
    keep.splice(worst, 1);
    sched = scheduleFromPairs(keep, p.rte);
    flat = clearDay(p, netOf(sched), catalogue);
  }

  /* Re-entry pass (engine audit F-ID-1). The back-off can overshoot: it cuts one slice at a time
     and never looks back, so a smaller profitable book can be lost (1 GW x 1 h earned nothing where
     0.5 GW x 1 h earned). Offer the dropped slices back in plan order (best raw margin first); keep
     one when the re-cleared day leaves EVERY slice, itself included, at or above zero. Repeat until
     a pass adds nothing. The terminal book is then an equilibrium both ways: no kept slice loses,
     and no dropped slice could rejoin with all still paying. */
  const paysAll = (book, fl) => book.every(sl => fl.prices[sl.d] - fl.prices[sl.c] / p.rte >= 0);
  const tryBook = trial => { const sc = scheduleFromPairs(trial, p.rte), fl = clearDay(p, netOf(sc), catalogue); return paysAll(trial, fl) ? {sc, fl} : null; };
  let dropped = plan.pairs.filter(sl => !keep.includes(sl));
  /* Second ruling: whole 0.25 GWh slices are an artefact of the plan, so when no whole slice can rejoin,
     each still-dropped slice is offered back at the largest part of it (in steps of a tenth of the slice)
     that leaves every trade paying; the remainder stays dropped. More volume mostly lowers margins, so the
     largest paying part is found by bisection over the steps. It is only "mostly": a charge in the hour
     another slice discharges (a chain) can lift that slice's margin, so a part added now can make an
     earlier refusal pass. The two passes therefore repeat until a full round adds nothing; that is what
     makes the terminal book an equilibrium (each round adds volume out of a finite stock, so it ends). */
  for(let added = true; added && dropped.length > 0;){
    added = false;
    for(const sl of dropped.slice()){                       // whole slices, plan order
      const hit = tryBook([...keep, sl]);
      if(hit){ keep.push(sl); sched = hit.sc; flat = hit.fl; dropped.splice(dropped.indexOf(sl), 1); added = true; }
    }
    if(added) continue;
    for(const sl of dropped.slice()){                       // parts of the still-dropped slices, plan order
      const unit = sl.unit ?? sl.q / 10, n = Math.round(sl.q / unit);
      const part = k => ({c: sl.c, d: sl.d, q: unit * k, unit});
      let hit = tryBook([...keep, part(1)]);
      if(!hit) continue;                                    // not even the smallest part pays
      let lo = 1, best = hit, hi = n + 1;                   // lo pays, hi is known (or assumed) not to
      while(hi - lo > 1){
        const mid = (lo + hi) >> 1, h = tryBook([...keep, part(mid)]);
        if(h){ lo = mid; best = h; } else hi = mid;
      }
      keep.push(part(lo)); sched = best.sc; flat = best.fl;
      const i = dropped.indexOf(sl);
      if(lo >= n) dropped.splice(i, 1); else dropped[i] = {c: sl.c, d: sl.d, q: unit * (n - lo), unit};
      added = true;
    }
  }

  const marginOn = (s, prices) =>
    s.discharge.reduce((sum, v, h) => sum + v * prices[h], 0) -
    s.charge.reduce((sum, v, h) => sum + v * prices[h], 0);
  const dischargedGWh = sched.discharge.reduce((a, b) => a + b, 0);
  const planDischargedGWh = plan.discharge.reduce((a, b) => a + b, 0);

  return {
    raw, flat, sched, planSched: plan,
    book: keep, dropped,                                       // terminal slices kept / dropped (an equilibrium both ways)
    plannedMargin: marginOn(plan, raw.prices),
    achievedMargin: marginOn(sched, flat.prices),
    dischargedGWh,
    droppedGWh: planDischargedGWh - dischargedGWh,
  };
}

/* One plain sentence when a preset leaves the day exactly where the defaults have it: today that is Gas spike,
   because gas sets no hour's price (a gas-set hour would move with the gas price). '' otherwise. `base` is the
   day the preset applies to. */
export function presetNote(label, mutate, base = DAY_DEFAULTS){
  const keys = Object.keys(mutate).filter(k => mutate[k] !== base[k]);
  if(!keys.length) return '';
  const a = runDay(base), b = runDay({...base, ...mutate});
  const same = (x, y) => x.every((v, i) => v === y[i]);
  if(!(same(a.raw.prices, b.raw.prices) && same(a.flat.prices, b.flat.prices) &&
       same(a.sched.charge, b.sched.charge) && same(a.sched.discharge, b.sched.discharge))) return '';
  return keys.every(k => k === 'gas') ? `${label} changes nothing on this day: gas sets no hour's price.` : `${label} changes nothing on this day.`;
}
