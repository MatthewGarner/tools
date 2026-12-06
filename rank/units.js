/* Rank in pounds and weeks: a pure engine, separate from engine.js.

   Each initiative has a value a year and weeks of effort (one figure, or a 90% range), and may need other
   initiatives finished first. One pool of weeks (the capacity) is spent in order of value per week, an
   item's unfinished needs counting towards its weeks and its value. The same rule gives the central plan
   (medians) and the plan of every simulated run, so "in N% of runs" is the plan rule's own answer, not a
   second opinion.

   Random draws: every readable row owns a stream (mulberry32 seeded from SEED and the row's place) and
   in every run draws exactly two standard normals from it, value then weeks, whatever its cells hold. So
   editing one row's range, or a half-typed cell on another row, never moves any other row's draws.
   Normals come from Box-Muller (two uniforms per pair, no rejection), so the draw count never depends on
   the data. A value range starting at 0 is uniform on [0, hi]: its value normal goes through the normal CDF. */
import {mulberry32, quantile, Z90} from '../assets/series.js';
export {Z90};

export const N = 8000;
export const N_TEXT = N.toLocaleString('en-US');
export const SEED = 0x7A11;
/* The same lines verdictCopy applies in engine.js, to percentages as printed (a test holds them together) */
export const SETTLED_IN = 85, SETTLED_OUT = 15;
export const pctShown = p => Math.round(p * 100);
export const isSettledIn = p => pctShown(p) >= SETTLED_IN;
export const isSettledOut = p => pctShown(p) <= SETTLED_OUT;
export const isContested = p => !isSettledIn(p) && !isSettledOut(p);

/* ---------- readers ---------- */
const SYMBOLS = '£$€';
const SEP = /\s*(?:-|–|—|\bto\b)\s*/i;
const YEAR_TAIL = /\s*(?:\/\s*(?:yr|year|y)|per\s+year|a\s+year|p\.?\s?a\.?)\s*$/i;
const NUM = /^(\d+(?:\.\d+)?|\.\d+)\s*([km])?$/i;
const SUFFIX = {k: 1e3, m: 1e6};
const cleanThousands = s => s.replace(/(?<=\d),(?=\d{3}(?!\d))/g, '');

function parseMoney(part){
  const m = NUM.exec(part.trim());
  return m ? {n: parseFloat(m[1]), suf: m[2] ? m[2].toLowerCase() : ''} : null;
}
export function readValue(str){
  if(typeof str !== 'string' && typeof str !== 'number') return null;
  let s = String(str).trim();
  if(!s) return null;
  s = s.replace(YEAR_TAIL, '');
  let symbol = '';
  for(const ch of s) if(SYMBOLS.includes(ch)){ symbol = ch; break; }
  s = cleanThousands(s.replace(/[£$€]/g, '')).trim();
  if(!s || s.startsWith('-') || s.startsWith('–') || s.startsWith('—')) return null;
  const parts = s.split(SEP);
  if(parts.length > 2) return null;
  const read = parts.map(parseMoney);
  if(read.some(r => !r)) return null;
  if(read.length === 2 && !read[0].suf && read[1].suf) read[0].suf = read[1].suf;
  const figs = read.map(r => r.n * (SUFFIX[r.suf] || 1));
  const [lo, hi] = figs.length === 1 ? [figs[0], figs[0]] : figs;
  if(!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return lo <= hi ? {lo, hi, symbol} : {lo: hi, hi: lo, symbol};
}

const WEEKS_TAIL = /\s*(?:weeks?|wks?|w)\s*$/i;
export function readWeeks(str){
  if(typeof str !== 'string' && typeof str !== 'number') return null;
  let s = String(str).trim();
  if(!s) return null;
  s = s.replace(WEEKS_TAIL, '');
  if(!s || s.startsWith('-') || s.startsWith('–') || s.startsWith('—')) return null;
  const parts = s.split(SEP);
  if(parts.length > 2) return null;
  const nums = parts.map(p => /^(\d+(?:\.\d+)?|\.\d+)$/.test(p.trim()) ? parseFloat(p) : NaN);
  if(nums.some(v => !(v > 0) || !Number.isFinite(v))) return null;
  const [lo, hi] = nums.length === 1 ? [nums[0], nums[0]] : nums;
  return lo <= hi ? {lo, hi} : {lo: hi, hi: lo};
}

/* names: every row's name; self: this row's place, which it cannot need. Returns idx (row places), unknown
   ({text, reason}) and ambiguous ({text, matches}). */
export function readNeeds(str, names, self = -1){
  const out = {idx: [], unknown: [], ambiguous: []};
  const lower = names.map(n => String(n ?? '').trim().toLowerCase());
  for(const raw of String(str ?? '').split(/[,;]/)){
    const text = raw.trim();
    if(!text) continue;
    const key = text.toLowerCase();
    let hits = lower.flatMap((n, i) => n && n === key ? [i] : []);
    if(!hits.length) hits = lower.flatMap((n, i) => n && n.startsWith(key) ? [i] : []);
    if(hits.length > 1){ out.ambiguous.push({text, matches: hits}); continue; }
    if(!hits.length){ out.unknown.push({text, reason: 'no initiative has that name'}); continue; }
    if(hits[0] === self){ out.unknown.push({text, reason: 'an initiative cannot need itself'}); continue; }
    if(!out.idx.includes(hits[0])) out.idx.push(hits[0]);
  }
  return out;
}

/* ---------- distributions ---------- */
export function dist(lo, hi){
  if(lo === hi) return {kind: 'fixed', lo, hi, median: lo};
  if(lo === 0) return {kind: 'uniform', lo, hi, median: hi / 2};
  const a = Math.log(lo), b = Math.log(hi);
  return {kind: 'lognormal', lo, hi, mu: (a + b) / 2, sigma: (b - a) / (2 * Z90), median: Math.sqrt(lo * hi)};
}
/* Φ, Abramowitz and Stegun 7.1.26 (error under 1.5e-7, far below the Monte Carlo noise) */
export function normalCdf(z){
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export const sample = (d, z) => d.kind === 'fixed' ? d.lo : d.kind === 'uniform' ? d.hi * normalCdf(z) : Math.exp(d.mu + d.sigma * z);

/* ---------- money and weeks, as printed ---------- */
export function fmtMoney(v, symbol = '£'){
  const sym = symbol || '£', x = Math.abs(v), sign = v < 0 ? '-' : '';
  const trim = n => String(Math.round(n * 10) / 10);
  if(x < 999.5) return sign + sym + Math.round(x);
  if(x < 999500){ const k = x / 1e3; return sign + sym + (k < 10 ? trim(k) : Math.round(k)) + 'k'; }
  const m = x / 1e6; return sign + sym + (m < 10 ? trim(m) : Math.round(m)) + 'm';
}
export const fmtWeeks = w => String(Math.round(w * 10) / 10);
const weeksWord = w => fmtWeeks(w) + (Math.round(w * 10) / 10 === 1 ? ' week' : ' weeks');

/* ---------- the plan rule ----------
   One function for the central case and every run. val/wk are per-item arrays over the readable items;
   tcOrder[i] is item i's unfinished-or-not transitive needs in dependency order (needs first). Returns the
   chosen items in sequence; `pulled` (optional Uint8Array) marks items that came in as someone's prerequisite and
   `rates` (optional Float64Array) holds, for each item taken as a bundle's head, the value per week it was taken at
   (its unfinished needs counted in both) and `bundled` whether it brought any unfinished needs with it. */
export function choosePlan(val, wk, tcOrder, cap, pulled, rates, bundled, allowed){
  const m = val.length, chosen = new Uint8Array(m), seq = [];
  if(pulled) pulled.fill(0);
  if(rates){ rates.fill(NaN); bundled.fill(0); }
  let remaining = cap;
  for(;;){
    let best = -1, bestRatio = -Infinity, bestW = 0;
    for(let i = 0; i < m; i++){
      if(chosen[i] || (allowed && !allowed[i])) continue;
      let W = wk[i], V = val[i];
      for(const j of tcOrder[i]) if(!chosen[j]){ W += wk[j]; V += val[j]; }
      if(V <= 0 || W > remaining + 1e-9) continue;
      const ratio = V / W;
      if(ratio > bestRatio){ best = i; bestRatio = ratio; bestW = W; }
    }
    if(best < 0) break;
    for(const j of tcOrder[best]) if(!chosen[j]){ chosen[j] = 1; seq.push(j); if(pulled) pulled[j] = 1; if(bundled) bundled[best] = 1; }
    chosen[best] = 1; seq.push(best);
    if(rates) rates[best] = bestRatio;
    remaining -= bestW;
  }
  return seq;
}

/* ---------- the plan rule, as it stands ----------
   The plan is the set of items worth the most a year that fits in the capacity, closed under needs (an item is in only if
   everything it needs is in). Ties: fewer weeks, then the earlier source order (the set holding the first item the two differ on).
   An item that adds no value and that no chosen item needs is never in: it only adds weeks.
   Depth-first branch and bound. Items are tried in order of their own value per week; including one pulls in its unmet needs,
   excluding one rules out everything that needs it. The bound is the value so far plus a fractional knapsack over the undecided
   items on their own value per week, which ignores needs and so can only be too generous. The search starts from the greedy
   plan, so the answer is never worse than taking items by value per week. It stops after SEARCH_NODE_CAP nodes and the best
   found stands, with info.exact = false. The same function plans the central case and every run.
   Returns the chosen items in sequence (needs first, then bundles by value per week), as choosePlan does with the same
   `pulled`, `rates` and `bundled` outputs. */
export const SAFE_BELOW = 0.67, SAFE_FIT = 0.8;   // say what makes a plan safer when it fits in fewer than 67% of runs; prefer a drop that reaches 80%
export const SEARCH_NODE_CAP = 4000;
const EPS = 1e-9, same = (a, b) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
const dependentsCache = new WeakMap();
const dependentsOf = tcOrder => {
  let d = dependentsCache.get(tcOrder);
  if(!d){ d = tcOrder.map(() => []); tcOrder.forEach((ns, i) => ns.forEach(j => d[j].push(i))); dependentsCache.set(tcOrder, d); }
  return d;
};
export function bestPlan(val, wk, tcOrder, cap, pulled, rates, bundled, info){
  const m = val.length, dep = dependentsOf(tcOrder);
  const greedy = choosePlan(val, wk, tcOrder, cap);
  const bestSet = new Uint8Array(m);
  let bestV = 0, bestW = 0;
  for(const j of greedy){ bestSet[j] = 1; bestV += val[j]; bestW += wk[j]; }
  const better = (V, W, st) => {
    if(!same(V, bestV)) return V > bestV;
    if(!same(W, bestW)) return W < bestW;
    for(let i = 0; i < m; i++){ const a = st[i] === 1 ? 1 : 0; if(a !== bestSet[i]) return a === 1; }
    return false;
  };
  const order = Array.from({length: m}, (_, i) => i).filter(i => val[i] > 0 && wk[i] > 0)
    .sort((a, b) => val[b] / wk[b] - val[a] / wk[a] || a - b);
  const state = new Uint8Array(m);   // 0 undecided, 1 in, 2 out
  let nodes = 0, exact = true, V = 0, W = 0;
  const bound = from => {
    let room = cap - W, b = V;
    for(let k = from; k < order.length && room > 0; k++){
      const i = order[k]; if(state[i]) continue;
      if(wk[i] <= room){ b += val[i]; room -= wk[i]; } else { b += val[i] * room / wk[i]; room = 0; }
    }
    return b;
  };
  const visit = k => {
    if(!exact) return;
    if(++nodes > SEARCH_NODE_CAP){ exact = false; return; }
    if(V >= bestV - EPS * Math.max(1, bestV) && better(V, W, state)){ bestV = V; bestW = W; for(let i = 0; i < m; i++) bestSet[i] = state[i] === 1 ? 1 : 0; }
    while(k < order.length && state[order[k]]) k++;
    if(k >= order.length) return;
    if(bound(k) < bestV - EPS * Math.max(1, Math.abs(bestV))) return;
    const i = order[k], added = [];
    /* include: the item and its unmet needs */
    let addW = 0, ok = true;
    const nd = tcOrder[i];
    for(let q = 0; q <= nd.length; q++){ const j = q < nd.length ? nd[q] : i; if(state[j] === 2){ ok = false; break; } if(state[j] === 0){ added.push(j); addW += wk[j]; } }
    if(ok && W + addW <= cap + EPS){
      let addV = 0; for(const j of added){ state[j] = 1; addV += val[j]; }
      V += addV; W += addW;
      visit(k + 1);
      V -= addV; W -= addW; for(const j of added) state[j] = 0;
    }
    /* exclude: the item and everything that needs it */
    const out = [], di = dep[i];
    if(state[i] === 0){ state[i] = 2; out.push(i); }
    for(let q = 0; q < di.length; q++){ const j = di[q]; if(state[j] === 0){ state[j] = 2; out.push(j); } }
    visit(k + 1);
    for(const j of out) state[j] = 0;
  };
  visit(0);
  if(info) info.exact = exact;
  /* the sequence: the chosen set, taken in the greedy order among themselves */
  return choosePlan(val, wk, tcOrder, Infinity, pulled, rates, bundled, bestSet);
}

/* ---------- the model ---------- */
const isBlank = s => !String(s ?? '').trim();
function graph(m, directNeeds){
  /* cyclic items: reachable from themselves. Their needs are dropped. */
  const reach = i => { const seen = new Set(), stack = [...directNeeds[i]]; while(stack.length){ const j = stack.pop(); if(seen.has(j)) continue; seen.add(j); stack.push(...directNeeds[j]); } return seen; };
  const cyclic = Array.from({length: m}, (_, i) => reach(i).has(i));
  const groups = [];
  const placed = new Set();
  for(let i = 0; i < m; i++){
    if(!cyclic[i] || placed.has(i)) continue;
    const ri = reach(i), g = [i];
    for(let j = i + 1; j < m; j++) if(cyclic[j] && ri.has(j) && reach(j).has(i)) g.push(j);
    g.forEach(x => placed.add(x)); groups.push(g);
  }
  const needs = directNeeds.map((d, i) => cyclic[i] ? [] : d.slice());
  const tcOrder = needs.map(() => []);
  for(let i = 0; i < m; i++){
    const seen = new Set([i]), out = [];
    const visit = j => { if(seen.has(j)) return; seen.add(j); for(const k of [...needs[j]].sort((a, b) => a - b)) visit(k); out.push(j); };
    for(const k of [...needs[i]].sort((a, b) => a - b)) visit(k);
    tcOrder[i] = out;
  }
  return {needs, tcOrder, groups};
}

export function planUnits({items = [], cap} = {}){
  const warnings = [];
  const rows = items.map((it, row) => {
    const v = readValue(it.v), w = readWeeks(it.w);
    const name = String(it.name ?? '').trim() || 'Initiative ' + (row + 1);
    const touched = !isBlank(it.name) || !isBlank(it.v) || !isBlank(it.w) || !isBlank(it.needs);
    return {row, name, v, w, ok: !!(v && w), touched, src: it};
  });
  const live = rows.filter(r => r.ok), m = live.length;
  rows.filter(r => !r.ok && r.touched).forEach(r => {
    const bad = !r.v && !r.w ? 'value and weeks' : !r.v ? 'value' : 'weeks';
    const typed = [!r.v && !isBlank(r.src.v) ? String(r.src.v).trim() : '', !r.w && !isBlank(r.src.w) ? String(r.src.w).trim() : ''].filter(Boolean);
    warnings.push({kind: 'unreadable', i: r.row, name: r.name, field: bad,
      text: r.name + ': the ' + bad + (typed.length ? ' cannot be read (' + typed.join('; ') + ').' : bad === 'value and weeks' ? ' are empty.' : ' is empty.').replace('the weeks is', 'the weeks are')});
  });
  const symbol = live.map(r => r.v.symbol).find(Boolean) || '£';
  const capOk = Number.isFinite(+cap) && +cap > 0;
  const capW = capOk ? +cap : 0;
  const empty = {order: [], rows: [], items: [], plan: null, warnings, symbol, n: N, cap: capW, readable: m};
  if(!m) return empty;

  /* needs, in the readable items' own places */
  const place = new Map(live.map((r, j) => [r.row, j]));
  const names = rows.map(r => r.src.name);
  const directNeeds = live.map(() => []);
  live.forEach((r, j) => {
    const rd = readNeeds(r.src.needs, names, r.row);
    rd.unknown.forEach(u => warnings.push({kind: 'unknown-need', i: r.row, name: r.name, text: u.text, reason: u.reason,
      message: r.name + ': “' + u.text + '” is ignored (' + u.reason + ').'}));
    rd.ambiguous.forEach(a => warnings.push({kind: 'ambiguous-need', i: r.row, name: r.name, text: a.text,
      message: r.name + ': “' + a.text + '” matches more than one initiative, so it is ignored.'}));
    rd.idx.forEach(x => {
      if(place.has(x)) directNeeds[j].push(place.get(x));
      else warnings.push({kind: 'need-unreadable', i: r.row, name: r.name, text: names[x],
        message: r.name + ': “' + (String(names[x]).trim() || 'an initiative') + '” has no readable value and weeks, so the need is ignored.'});
    });
  });
  const g = graph(m, directNeeds);
  g.groups.forEach(grp => warnings.push({kind: 'cycle', names: grp.map(j => live[j].name),
    message: 'These need each other, so their needs are ignored: ' + grp.map(j => live[j].name).join(', ') + '.'}));

  /* central plan */
  const dV = live.map(r => dist(r.v.lo, r.v.hi)), dW = live.map(r => dist(r.w.lo, r.w.hi));
  const cVal = dV.map(d => d.median), cWk = dW.map(d => d.median);
  const pulled = new Uint8Array(m), rates = new Float64Array(m), bundled = new Uint8Array(m);
  const centralInfo = {}, seq = bestPlan(cVal, cWk, g.tcOrder, capW, pulled, rates, bundled, centralInfo);
  const greedySeq = choosePlan(cVal, cWk, g.tcOrder, capW);   // strictly by value per week: kept for the comparison sentence only
  const inPlan = new Uint8Array(m); seq.forEach(j => { inPlan[j] = 1; });
  const pulledFlag = Uint8Array.from(pulled);

  /* the runs */
  const zV = new Float64Array(m * N), zW = new Float64Array(m * N);
  live.forEach((r, j) => {
    const rand = mulberry32(Math.imul(SEED ^ (r.row + 1), 0x9E3779B1) ^ 0x85EBCA6B);
    for(let s = 0; s < N; s++){
      const u1 = rand(), u2 = rand(), R = Math.sqrt(-2 * Math.log(1 - u1)), a = 2 * Math.PI * u2;
      zV[j * N + s] = R * Math.cos(a); zW[j * N + s] = R * Math.sin(a);
    }
  });
  /* the exact plan SETS across the runs: a bitmask while it fits in a double, else the sorted places */
  const maskable = m <= 52, setCounts = new Map();
  const keyOf = sq => { if(maskable){ let k = 0; for(const j of sq) k += Math.pow(2, j); return k; } return sq.slice().sort((a, b) => a - b).join(','); };
  const centralKey = keyOf(seq);
  /* what would make the plan safer: each in-plan item with a value of its own that no other in-plan item needs, dropped with
     any zero-value enabler nothing left needs. Judged on the same draws the runs below already use. */
  const needsClosure = j => new Set(g.tcOrder[j]);
  const candidates = [];
  for(const c of seq){
    if(!(cVal[c] > 0) || seq.some(k => k !== c && needsClosure(k).has(c))) continue;
    const drop = new Set([c]);
    for(let grew = true; grew;){
      grew = false;
      for(const e of seq){
        if(drop.has(e) || cVal[e] > 0) continue;
        const users = seq.filter(k => needsClosure(k).has(e));
        if(users.length && users.every(k => drop.has(k))){ drop.add(e); grew = true; }
      }
    }
    candidates.push({c, drop: [...drop], enablers: [...drop].filter(x => x !== c), fit: 0, lost: new Float64Array(N)});
  }
  const val = new Float64Array(m), wk = new Float64Array(m);
  const inCount = new Float64Array(m), totW = new Float64Array(N), totV = new Float64Array(N);
  let fits = 0, cutShort = 0;
  const runInfo = {};
  for(let s = 0; s < N; s++){
    for(let j = 0; j < m; j++){ val[j] = sample(dV[j], zV[j * N + s]); wk[j] = sample(dW[j], zW[j * N + s]); }
    const sq = bestPlan(val, wk, g.tcOrder, capW, undefined, undefined, undefined, runInfo);
    if(!runInfo.exact) cutShort++;
    for(const j of sq) inCount[j]++;
    const key = keyOf(sq), seen = setCounts.get(key);
    if(seen) seen.n++; else setCounts.set(key, {n: 1, set: sq.slice()});
    let tw = 0, tv = 0;
    for(const j of seq){ tw += wk[j]; tv += val[j]; }
    totW[s] = tw; totV[s] = tv;
    if(tw <= capW + 1e-9) fits++;
    for(const cd of candidates){
      let dw = 0, dv = 0;
      for(const j of cd.drop){ dw += wk[j]; dv += val[j]; }
      cd.lost[s] = dv;
      if(tw - dw <= capW + 1e-9) cd.fit++;
    }
  }
  const sw = Float64Array.from(totW).sort(), sv = Float64Array.from(totV).sort();

  /* items and order */
  let clock = 0;
  const startEnd = new Map();
  seq.forEach(j => { startEnd.set(j, [clock, clock + cWk[j]]); clock += cWk[j]; });
  const planEnd = clock;
  const neededBy = live.map(() => []);
  g.needs.forEach((ns, j) => ns.forEach(k => neededBy[k].push(j)));
  /* value per week as the rule sees it: a plan item at the rate it was taken at, a left-out item against the plan as
     it stands (needs already in the plan are done; the rest count in both its weeks and its value). A prerequisite
     pulled in for someone else shows its own. */
  const bundleOf = j => g.tcOrder[j].filter(k => !inPlan[k]);
  const perWeek = j => {
    if(inPlan[j]) return Number.isNaN(rates[j]) ? cVal[j] / cWk[j] : rates[j];
    const b = bundleOf(j); return (cVal[j] + b.reduce((a, k) => a + cVal[k], 0)) / (cWk[j] + b.reduce((a, k) => a + cWk[k], 0));
  };
  const withNeeds = j => inPlan[j] ? !!bundled[j] : bundleOf(j).length > 0;
  const left = live.map((_, j) => j).filter(j => !inPlan[j]).sort((a, b) => perWeek(b) - perWeek(a) || a - b);
  const orderJ = [...seq, ...left];
  const posOf = new Map(orderJ.map((j, p) => [j, p + 1]));
  const rowOf = j => live[j].row;
  /* what the plan would look like most often if it were not this one */
  let altEntry = null;
  for(const [key, e] of setCounts) if(key !== centralKey && (!altEntry || e.n > altEntry.n)) altEntry = e;
  const inSeq = new Set(seq), byPlace = j => posOf.get(j);
  const alt = altEntry && {share: altEntry.n / N,
    out: seq.filter(j => !altEntry.set.includes(j)).map(j => live[j].name),
    in: altEntry.set.filter(j => !inSeq.has(j)).sort((a, b) => a - b).map(j => live[j].name)};
  const dependentsOf = j => live.map((_, k) => k).filter(k => k !== j && g.tcOrder[k].includes(j) && (!inPlan[j] || inPlan[k])).sort((a, b) => byPlace(a) - byPlace(b)).map(rowOf);
  const out = live.map((r, j) => {
    const [start, end] = inPlan[j] ? startEnd.get(j) : [planEnd, planEnd + cWk[j]];
    return {i: r.row, name: r.name, inPlan: !!inPlan[j], pos: posOf.get(j), start, end, weeks: cWk[j], value: cVal[j],
      perWeek: perWeek(j), ownPerWeek: cVal[j] / cWk[j], withNeeds: withNeeds(j), pIn: inCount[j] / N, needs: g.needs[j].map(rowOf), neededBy: neededBy[j].map(rowOf),
      pulledIn: !!pulledFlag[j], dependents: dependentsOf(j), valueRange: [r.v.lo, r.v.hi], weeksRange: [r.w.lo, r.w.hi]};
  });
  const byRow = new Map(out.map(o => [o.i, o]));
  const q = (a, p) => quantile(a, p);
  const plan = {count: seq.length, weeksP5: q(sw, .05), weeksP50: q(sw, .5), weeksP95: q(sw, .95),
    valueP5: q(sv, .05), valueP50: q(sv, .5), valueP95: q(sv, .95), fitShare: seq.length ? fits / N : 0, planShare: (setCounts.get(centralKey)?.n ?? 0) / N, alt, unused: capW - planEnd, centralWeeks: planEnd};
  /* what taking items strictly by value per week would have done, and the best left-out piece of work */
  const sumOf = (list, a) => list.reduce((t, j) => t + a[j], 0);
  const gSet = new Set(greedySeq), gain = sumOf(seq, cVal) - sumOf(greedySeq, cVal);
  const gDiff = seq.some(j => !gSet.has(j)) || greedySeq.some(j => !inPlan[j]);
  const greedy = gDiff && gain > 1e-6 ? {gain, unused: capW - sumOf(greedySeq, cWk),
    leaveOut: seq.filter(j => !gSet.has(j) && cVal[j] > 0).sort((a, b) => a - b).map(j => live[j].name),
    instead: greedySeq.filter(j => !inPlan[j] && cVal[j] > 0).sort((a, b) => a - b).map(j => live[j].name)} : null;
  const nextJ = left.find(j => perWeek(j) > 0 && Number.isFinite(perWeek(j)));
  const next = nextJ === undefined ? null : (() => {
    const b = bundleOf(nextJ);
    return {name: live[nextJ].name, withNeeds: b.length > 0, weeks: cWk[nextJ] + sumOf(b, cWk), range: b.length ? null : [live[nextJ].w.lo, live[nextJ].w.hi]};
  })();
  let safer = null;
  if(seq.length > 1 && plan.fitShare < SAFE_BELOW && candidates.length){
    const scored = candidates.map(cd => ({cd, fit: cd.fit / N, lost: quantile(Float64Array.from(cd.lost).sort(), .5)}));
    const good = scored.filter(x => x.fit >= SAFE_FIT).sort((a, b) => a.lost - b.lost || seq.indexOf(a.cd.c) - seq.indexOf(b.cd.c));
    const pick = good[0] || scored.sort((a, b) => b.fit - a.fit || a.lost - b.lost)[0];
    safer = {name: live[pick.cd.c].name, also: pick.cd.enablers.map(j => live[j].name), fit: pick.fit, lost: pick.lost};
  }
  Object.assign(plan, {exact: centralInfo.exact, cutShort, greedy, next, safer});
  const order = orderJ.map(rowOf);
  return {order, rows: order.map(i => byRow.get(i)), items: out, plan, warnings, symbol, n: N, cap: capW, readable: m};
}

/* ---------- the verdict, in verdictCopy's shape ---------- */
const joinNames = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
export const runsShare = p => p > .995 ? 'over 99%' : p < .005 ? 'under 1%' : pctShown(p) + '%';
const range = (a, b, f) => f(a) === f(b) ? 'about ' + f(a) : f(a) + ' to ' + f(b);

export function unitsVerdict(r){
  if(!r || !r.readable || !r.plan){
    return {headline: 'Nothing to plan yet.', fig: '', contested: [], body: ' Give at least one initiative a value a year and weeks of effort.'};
  }
  const {plan, rows, cap, symbol, readable} = r, capText = weeksWord(cap);
  const count = plan.count;
  const settled = rows.filter(s => isSettledIn(s.pIn)), contested = rows.filter(s => isContested(s.pIn));
  let headline, fig;
  if(count === 0){ headline = 'Nothing fits in ' + capText + '.'; fig = ''; }
  else if(readable === 1){ headline = 'The only initiative fits in ' + capText + '.'; fig = ''; }
  else if(count === readable){ headline = 'All ' + count + ' fit in ' + capText + '.'; fig = String(count); }
  else if(contested.length){
    if(settled.length){ headline = settled.length + ' of ' + readable + (settled.length === 1 ? ' is' : ' are') + ' settled for ' + capText + '.'; fig = String(settled.length); }
    else { headline = 'Nothing is settled for ' + capText + '.'; fig = ''; }
  }
  else { headline = count + ' of ' + readable + (count === 1 ? ' fits' : ' fit') + ' in ' + capText + '.'; fig = String(count); }
  const parts = [];
  if(count === 0){
    /* the smallest qualifying bundle: lowest total weeks among items whose bundle has value above 0 */
    let best = null;
    for(const it of rows){
      const closure = new Set(), stack = [...it.needs];
      while(stack.length){ const k = stack.pop(); if(closure.has(k)) continue; closure.add(k); stack.push(...rows.find(x => x.i === k).needs); }
      const members = [it, ...[...closure].map(k => rows.find(x => x.i === k))];
      const W = members.reduce((a, x) => a + x.weeks, 0), V = members.reduce((a, x) => a + x.value, 0);
      if(V > 0 && (!best || W < best.W - 1e-9)) best = {it, W};
    }
    parts.push(best ? 'The smallest piece of work worth doing is ' + best.it.name + (best.W > best.it.weeks + 1e-9 ? ' with what it needs' : '') +
      ', at ' + weeksWord(best.W) + '.' : 'No initiative has a value above zero.');
    return {headline, fig, contested: [], body: ' ' + parts.join(' ')};
  }
  if(settled.length) parts.push(joinNames(settled.map(s => s.name)) + (settled.length === 1 ? ' is' : ' are') + ' in on any reading of the ranges.');
  if(contested.length){
    /* the contest, stated as a trade: what the best estimates put in the weeks left over, and what else happens */
    const inContest = contested.filter(s => s.inPlan);
    const left = cap - rows.filter(s => s.inPlan && isSettledIn(s.pIn)).reduce((a, s) => a + s.weeks, 0);
    if(inContest.length){
      const used = inContest.reduce((a, s) => a + s.weeks, 0), many = inContest.length > 1;
      parts.push('On best estimates ' + (many ? joinNames(inContest.map(s => s.name + ' (' + pctShown(s.pIn) + '%)')) + ' take ' : inContest[0].name + ' takes ') +
        fmtWeeks(used) + ' of the remaining ' + fmtWeeks(left) + ' weeks' + (many ? '.' : ' (in ' + pctShown(inContest[0].pIn) + '% of runs).'));
    }
    const alt = plan.alt;
    if(alt){
      const sameOut = alt.out.length === inContest.length && alt.out.every(n => inContest.some(s => s.name === n)), who = joinNames(alt.in), share = runsShare(alt.share);
      if(alt.in.length && alt.out.length) parts.push('In ' + share + ' of runs ' + who + (alt.in.length === 1 ? ' goes' : ' go') + ' in instead' + (sameOut ? '' : ' of ' + joinNames(alt.out)) + '.');
      else if(alt.in.length) parts.push('In ' + share + ' of runs the plan also includes ' + who + '.');
      else parts.push('In ' + share + ' of runs the plan drops ' + joinNames(alt.out) + '.');
      if(plan.planShare >= alt.share) parts.push('This exact plan comes up in ' + runsShare(plan.planShare) + ' of runs.');
    }
  }
  parts.push('The plan is worth ' + range(plan.valueP5, plan.valueP95, v => fmtMoney(v, symbol)) +
    ' a year and takes ' + range(plan.weeksP5, plan.weeksP95, v => String(Math.round(v))) + ' weeks; it fits in ' + capText +
    ' in ' + runsShare(plan.fitShare) + ' of runs.');
  if(plan.safer){
    const sf = plan.safer;
    parts.push('Leaving out ' + sf.name + (sf.also.length ? ', and ' + joinNames(sf.also) + ' with it,' : '') + ' makes it fit in ' + runsShare(sf.fit) + ' of runs and costs about ' + fmtMoney(sf.lost, symbol) + ' a year.');
  }
  if(plan.greedy){
    const g = plan.greedy;
    parts.push('Taking items strictly by value per week would ' + (g.leaveOut.length ? 'leave out ' + joinNames(g.leaveOut) : 'give a different set of items') +
      (g.unused >= 1 ? ', with ' + weeksWord(g.unused) + ' unused' : '') + '; this plan is worth about ' + fmtMoney(g.gain, symbol) + ' a year more.');
  }
  const inPlan = rows.filter(s => s.inPlan), pulled = inPlan.filter(s => s.pulledIn);
  for(const p of pulled){
    const by = inPlan.filter(s => s.i !== p.i && closureHas(rows, s, p.i));
    if(by.length) parts.push(p.name + ' is in because ' + joinNames(by.map(s => s.name)) + (by.length === 1 ? ' needs' : ' need') + ' it.');
  }
  if(plan.unused >= 1){
    const nx = plan.next, left = weeksWord(plan.unused) + (Math.round(plan.unused * 10) / 10 === 1 ? ' is' : ' are') + ' left over';
    parts.push(nx ? left + '; the next item, ' + nx.name + ', needs ' + (nx.range ? range(nx.range[0], nx.range[1], fmtWeeks) + ' weeks.' : 'about ' + fmtWeeks(nx.weeks) + ' weeks with its needs.') : left + '.');
  }
  return {headline, fig, contested, body: ' ' + parts.join(' ')};
}
function closureHas(rows, item, target){
  const seen = new Set(), stack = [...item.needs];
  while(stack.length){ const k = stack.pop(); if(k === target) return true; if(seen.has(k)) continue; seen.add(k); stack.push(...rows.find(x => x.i === k).needs); }
  return false;
}

/* ---------- paste: name, value, weeks[, needs] ---------- */
/* A header cell takes a role from the whole words in it. A cell that fits two roles goes to the first not yet taken
   (name, value, weeks, needs); a derived column ("Value per week") only stands in for the value when nothing plainer does. */
export const ROLE_WORDS = {
  name: ['item', 'initiative', 'name', 'title', 'summary', 'feature', 'epic'],
  v: ['value', 'benefit', 'revenue', 'saving', 'savings', 'worth', '£', '$', '€'],
  w: ['weeks', 'effort', 'estimate', 'size'],
  needs: ['needs', 'depends', 'dependency', 'dependencies', 'blocked', 'after'],
};
const ROLES = ['name', 'v', 'w', 'needs'];
const words = c => String(c).toLowerCase().match(/[£$€]|[a-z]+/g) || [];
const rolesOf = c => { const w = words(c); return ROLES.filter(r => w.some(x => ROLE_WORDS[r].includes(x))); };
const BARE = /^([£$€]?)\s*(\d[\d,]*(?:\.\d+)?|\.\d+)$/;
export const WEEK_UNITS_REFUSED = ['months', 'month', 'sprints', 'sprint', 'points', 'point', 'hours', 'hour'];
const num2 = n => String(Math.round(n * 100) / 100);
/* a cell whose every figure is bare is rewritten to carry the column's unit; a cell with its own suffix is left alone */
function rewriteBare(text, fn){
  const parts = String(text).trim().split(SEP);
  if(parts.length > 2) return text;
  const m = parts.map(p => BARE.exec(p.trim()));
  if(m.some(x => !x)) return text;
  return m.map(x => fn(x[1], x[2].replace(/,/g, ''))).join('-');
}
const thousands = s => s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u0001');
const unthousands = s => s.replace(/\u0001/g, ',');
export function parseUnitsPaste(text){
  const items = [], bad = [], ignored = [], notes = [], fix = [];
  let header = null, map = {name: 0, v: 1, w: 2, needs: 3}, mapped = false, maxCols = 4, missing = [], unitError = null, vUnit = null, daysToWeeks = false;
  const skip = (line, t, reason) => bad.push({line, text: t, reason});
  const lines = String(text ?? '').split(/\r?\n/);
  /* A reply from an assistant is a table inside one code fence with a sentence before it and notes after. With exactly
     one fenced block only the lines inside it can be rows; the fence lines themselves are never rows. Once a header row
     has set the separator (pipes or tabs), a line without it is a note, not a row. Such lines are counted, not listed. */
  const fences = lines.map((l, i) => /^\s*(`{3,}|~{3,})/.test(l) ? i : -1).filter(i => i >= 0);
  const inBlock = fences.length === 2 ? i => i > fences[0] && i < fences[1] : () => true;
  let notRows = 0, headerSep = null;
  for(let li = 0; li < lines.length; li++){
    const raw = lines[li].trim(), at = li + 1;
    if(!raw || fences.includes(li)) continue;
    if(!inBlock(li)){ notRows++; continue; }
    if(/^\|?[\s:|-]+\|?$/.test(raw)) continue;
    let cells, sep;
    if(raw.includes('|')){ sep = 'pipe'; cells = raw.replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim()); }
    else if(raw.includes('\t')){ sep = 'tab'; cells = raw.split('\t').map(s => s.trim()); }
    else {
      sep = 'comma'; cells = raw.split(',').map(s => s.trim());
      const readable = c => c.length >= 3 && readValue(c[1]) && readWeeks(c[2]);
      if(cells.length > maxCols || !readable(cells)){
        const merged = thousands(raw).split(',').map(s => unthousands(s.trim()));
        if(merged.length >= 3 && readable(merged) && (cells.length > maxCols || !readable(cells))) cells = merged;
      }
    }
    if(headerSep && sep !== headerSep){ notRows++; continue; }
    if(!header && !items.length){
      const roles = cells.map(rolesOf);
      const dataLike = cells.length >= 3 && readValue(cells[1]) && readWeeks(cells[2]);
      const byWord = roles.some(r => r.some(x => x !== 'name'));
      const hasText = cells.slice(1).some(c => c !== '') && !dataLike && cells.slice(1).every(c => !readValue(c) && !readWeeks(c));
      if(!dataLike && (byWord || hasText)){
        header = {line: at, text: raw};
        if(sep !== 'comma') headerSep = sep;
        if(byWord){
          const taken = new Set(), m = {};
          for(const role of ROLES){
            const cand = cells.map((_, i) => i).filter(i => !taken.has(i) && roles[i].includes(role));
            const plain = cand.filter(i => !words(cells[i]).includes('per'));
            const pick = (plain.length ? plain : role === 'v' ? cand : [])[0];
            if(pick !== undefined){ m[role] = pick; taken.add(pick); }
          }
          if(m.name === undefined) m.name = cells.findIndex((_, i) => !taken.has(i) && !roles[i].length) >= 0 ? cells.findIndex((_, i) => !taken.has(i) && !roles[i].length) : [...cells.keys()].find(i => !taken.has(i)) ?? 0;
          taken.add(m.name);
          map = {name: m.name, v: m.v ?? -1, w: m.w ?? -1, needs: m.needs ?? -1};
          mapped = true; maxCols = cells.length;
          missing = [['v', 'value'], ['w', 'weeks']].filter(([k]) => map[k] < 0).map(([, n]) => n);
          if(missing.length) break;
          cells.forEach((c, i) => { if(c && !Object.values(map).includes(i)) ignored.push(c); });
          const vh = cells[map.v].match(/(?<![A-Za-z])([£$€]?)\s*(k|m)(?![A-Za-z])/i);
          if(vh) vUnit = {sym: vh[1], suf: vh[2].toLowerCase()};
          const wu = words(cells[map.w]);
          const refused = WEEK_UNITS_REFUSED.find(u => wu.includes(u));
          if(refused){ unitError = refused; break; }
          daysToWeeks = wu.includes('days') || wu.includes('day');
          if(vUnit) notes.push('Value read in ' + vUnit.sym + vUnit.suf + ': a bare 200 is stored as ' + (vUnit.sym || '') + '200' + vUnit.suf + '.');
          if(daysToWeeks) notes.push('Effort converted from days at 5 days a week.');
        }
        continue;
      }
    }
    const nameCell = cells[map.name] ?? '';
    let vCell, wCell, nCell;
    if(mapped){ vCell = cells[map.v] ?? ''; wCell = cells[map.w] ?? ''; nCell = map.needs >= 0 ? cells[map.needs] ?? '' : ''; }
    else {
      if(cells.length < 3){ skip(at, raw, 'needs a name, a value and weeks'); continue; }
      vCell = cells[1]; wCell = cells[2]; nCell = cells.slice(3).join(sep === 'comma' ? ', ' : ' ');
    }
    if(vUnit && vCell) vCell = rewriteBare(vCell, (sym, n) => (sym || vUnit.sym) + (n === '0' ? '0' : n + vUnit.suf));
    if(daysToWeeks && wCell) wCell = rewriteBare(wCell, (_, n) => num2(parseFloat(n) / 5));
    if(!nameCell){ skip(at, raw, 'has no name'); continue; }
    const vBad = !readValue(vCell), wBad = !readWeeks(wCell);
    if(vBad || wBad) fix.push({name: nameCell, field: vBad && wBad ? 'value and weeks' : vBad ? 'value' : 'weeks', line: at});   // kept as typed; the page marks the cell
    items.push({name: nameCell, v: vCell, w: wCell, needs: nCell});
  }
  if(headerSep){   // a sentence above the table was read before the header was known
    const mark = headerSep === 'pipe' ? '|' : '\t';
    for(let i = bad.length - 1; i >= 0; i--) if(bad[i].line < header.line && !bad[i].text.includes(mark)){ bad.splice(i, 1); notRows++; }
  }
  /* needs that match no imported item (or match more than one) */
  const names = items.map(i => i.name), unmatched = [];
  items.forEach((it, i) => {
    const r = readNeeds(it.needs, names, i);
    r.unknown.forEach(u => unmatched.push({item: it.name, text: u.text, reason: u.reason}));
    r.ambiguous.forEach(a => unmatched.push({item: it.name, text: a.text, reason: 'matches more than one initiative'}));
  });
  return {items: unitError ? [] : items, bad, fix: unitError ? [] : fix, header, ignored, missing, unmatched, notes, unitError, notRows};
}
/* The import message as segments, so the page can colour what was done as ordinary text and only what needs attention as a warning.
   kind: 'info' (what was imported, notes, ignored columns), 'attention' (rows to fix, skipped lines, needs that match nothing),
   'error' (nothing was imported). `attach` joins a segment to the one before it without a space. */
export function unitsPasteParts({items, bad, fix = [], ignored = [], missing = [], unmatched = [], notes = [], unitError = null, notRows = 0}, limit = 6){
  const more = n => n > limit ? ' and ' + (n - limit) + ' more' : '', clip = t => t.length > 40 ? t.slice(0, 39) + '…' : t;
  if(unitError) return [{t: 'The weeks column is in ' + (unitError.endsWith('s') ? unitError : unitError + 's') + ', not weeks. Convert it to weeks first, then paste again.', kind: 'error'}];
  if(missing.length) return [{t: 'The header has no ' + missing.join(' or ') + ' column. Name them Value and Weeks, or paste the rows without a header.', kind: 'error'}];
  const parts = [];
  if(!items.length) parts.push({t: 'No rows parsed — expected: name, value, weeks, then what it needs, per line.', kind: 'error'});
  else if(fix.length){
    const fields = new Set(fix.map(f => f.field)), what = fields.size > 1 || fields.has('value and weeks') ? 'a value or weeks' : fields.has('value') ? 'a value' : 'weeks';
    parts.push({t: items.length + ' imported', kind: 'info'},
      {t: ', ' + fix.length + (fix.length === 1 ? ' needs ' : ' need ') + what + ': ' + fix.slice(0, limit).map(f => f.name).join(', ') + more(fix.length) + '.', kind: 'attention', attach: true});
  }
  else if(bad.length || ignored.length || unmatched.length || notes.length || notRows) parts.push({t: items.length + ' imported.', kind: 'info'});
  notes.forEach(t => parts.push({t, kind: 'info'}));
  if(ignored.length) parts.push({t: 'Ignored columns: ' + ignored.slice(0, limit).join(', ') + more(ignored.length) + '.', kind: 'info'});
  if(notRows) parts.push({t: notRows === 1 ? '1 other line was not a table row and was left out.' : notRows + ' other lines were not table rows and were left out.', kind: 'info'});
  if(bad.length) parts.push({t: 'Skipped: ' + bad.slice(0, limit).map(b => 'line ' + b.line + ' “' + clip(b.text) + '” (' + b.reason + ')').join('; ') + more(bad.length) + '.', kind: 'attention'});
  if(unmatched.length) parts.push({t: 'Needs that match no initiative: ' + unmatched.slice(0, limit).map(u => '“' + u.text + '” (on ' + u.item + ')').join('; ') + more(unmatched.length) + '.', kind: 'attention'});
  return parts;
}
export const unitsPasteMessage = (result, limit) => unitsPasteParts(result, limit).map((p, i) => (i && !p.attach ? ' ' : '') + p.t).join('');

/* ---------- the link: `m: 'u'` picks the mode, `u: {i: [[name, value, weeks, needs]], c: weeks}` holds its rows.
   Both ride beside the scores fields; a link without them is a scores link and opens as it always did. ---------- */
export const DEFAULT_CAP = 12;
export function readUnitsLink(s){
  const u = s && typeof s === 'object' ? s.u : null;
  if(!u || !Array.isArray(u.i)) return {mode: 'scores', units: null};
  const items = u.i.slice(0, 200).map(r => { const a = Array.isArray(r) ? r : []; return {name: String(a[0] ?? ''), v: String(a[1] ?? ''), w: String(a[2] ?? ''), needs: String(a[3] ?? '')}; });
  const cap = Number.isFinite(+u.c) && +u.c > 0 ? +u.c : DEFAULT_CAP;
  return {mode: s.m === 'u' ? 'units' : 'scores', units: {items, cap}};
}
export const unitsToLink = ({items, cap}) => ({i: items.map(r => [r.name, r.v, r.w, r.needs]), c: cap});

/* Renaming row `index` from oldName to newName: the other rows' needs that matched the old name (exact, or the unique prefix
   readNeeds allows) are rewritten to the new one. `items` already holds the new name. Returns [{index, needs}] for the rows that change. */
export function renameNeeds(items, index, oldName, newName){
  const next = String(newName ?? '').trim(), prev = String(oldName ?? '').trim();
  if(!next || !prev || next === prev) return [];
  const names = items.map((it, k) => k === index ? prev : it.name), changes = [];
  items.forEach((it, k) => {
    if(k === index || !String(it.needs ?? '').trim()) return;
    let changed = false;
    const needs = String(it.needs).split(/([,;])/).map(tok => {
      if(tok === ',' || tok === ';' || !tok.trim()) return tok;
      const hit = readNeeds(tok, names, k);
      if(hit.idx.length !== 1 || hit.idx[0] !== index || hit.unknown.length || hit.ambiguous.length) return tok;
      changed = true;
      return tok.match(/^\s*/)[0] + next + tok.match(/\s*$/)[0];
    }).join('');
    if(changed) changes.push({index: k, needs});
  });
  return changes;
}
