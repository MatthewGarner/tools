/* How finishes move together when they wait on the same work. Pure; no DOM.
   Every open range upstream takes one value per case, so shared work is early or late for all that wait on it.
   Given a case, each finish's own last step is read off its curve. The cases are an even
   spread over the ranges (an additive recurrence), not random draws: the same plan gives the same answer. */
import {normInv} from '../assets/quantile-grid.js';
import {normCdf, Z_P90} from './mergebias.js';

const CASES = 4096, GRID = 1024, STEPS = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71].map(p => Math.sqrt(p) % 1);
const level = (k, i) => (0.5 + (i + 1) * (k < STEPS.length ? STEPS[k] : Math.sqrt(k * k + 2) * 7 % 1)) % 1;
const isOpen = it => it.status !== 'done' && it.status !== 'fixed';
const spread = it => it.derived ? it.takes.p90 > it.takes.p50 : isOpen(it) && it.p90 > it.p50;

/* every item a finish is worked out from, itself included */
export function sourcesOf(item, get){
  const out = new Set(), stack = [item.srcLine];
  while(stack.length){
    const s = stack.pop(); if(out.has(s)) continue; out.add(s);
    stack.push(...(get(s)?.drivers || []));
  }
  return out;
}
/* groups of positions whose finishes share a range upstream; a finish that shares none is left out */
export function linkedGroups(sources, get){
  const group = sources.map((_, i) => i), root = i => group[i] === i ? i : root(group[i]), owner = new Map();
  sources.forEach((set, i) => { for(const s of set) if(spread(get(s))){ if(owner.has(s)) group[root(i)] = root(owner.get(s)); else owner.set(s, i); } });
  const by = new Map();
  sources.forEach((_, i) => { const r = root(i); (by.get(r) || by.set(r, []).get(r)).push(i); });
  return [...by.values()].filter(g => g.length > 1);
}

/* members: lists of items, each finished when its last item is. Returns the chance that all are, by each of `times`,
   given the chance each has on its own there. Shared work can only help them agree, so the answer lies between
   multiplying the chances and the smallest of them. */
export function together(members, get, today){
  const lines = [...new Set(members.flat().flatMap(it => [...sourcesOf(it, get)]))].sort((a, b) => a - b);
  const slot = new Map(lines.map((s, k) => [s, k])), done = new Map();
  const law = it => it.derived ? {mid: Math.log(it.takes.p50), sigma: Math.log(it.takes.p90 / it.takes.p50) / Z_P90} : {mid: it.p50, sigma: (it.p90 - it.p50) / Z_P90};
  /* open work has not finished by today, which rules out the early part of a range already under way */
  const past = it => {
    const {mid, sigma} = law(it), at = !it.derived ? today : it.started != null && today > it.started ? Math.log(today - it.started) : null;
    return at === null ? 0 : normCdf((at - mid) / sigma);
  };
  const start = it => {
    const out = new Float64Array(CASES).fill(it.started ?? today);
    if(it.started == null) for(const d of it.drivers || []){ const f = finish(d); for(let i = 0; i < CASES; i++) if(f[i] > out[i]) out[i] = f[i]; }
    return out;
  };
  const finish = s => {
    if(done.has(s)) return done.get(s);
    const it = get(s), out = it.derived ? start(it) : new Float64Array(CASES);
    if(!spread(it)) for(let i = 0; i < CASES; i++) out[i] += it.derived ? it.takes.p50 : it.p50;
    else {
      const {mid, sigma} = law(it), p = past(it), k = slot.get(s);
      for(let i = 0; i < CASES; i++){ const x = mid + sigma * normInv(Math.min(1 - 1e-12, p + (1 - p) * level(k, i))); out[i] += it.derived ? Math.exp(x) : x; }
    }
    done.set(s, out); return out;
  };
  /* an item's own last step, tabled by the days since it started */
  let ease = Infinity;
  const reader = it => {
    const {mid, sigma} = law(it), p = past(it), exp = it.derived ? Math.exp : x => x, S = it.derived ? start(it) : new Float64Array(CASES);
    if(it.derived){ const order = S.slice().sort(), width = order[Math.floor(CASES * .9)] - order[Math.floor(CASES * .1)]; if(width > 0) ease = Math.min(ease, width * .06); }
    if(!(sigma > 0)) return (t, i) => +(t - S[i] >= exp(mid));
    const from = it.derived ? 0 : mid - 6 * sigma, step = (exp(mid + (it.derived ? 4.5 : 6) * sigma) - from) / GRID;
    const cdf = Float64Array.from({length: GRID + 1}, (_, i) => { const x = from + i * step; return Math.max(0, (normCdf(((it.derived ? Math.log(x) : x) - mid) / sigma) - p) / (1 - p)); });
    return (t, i) => {
      const x = (t - S[i] - from) / step, k = Math.floor(x);
      return !(k >= 0) ? 0 : k >= GRID ? 1 : cdf[k] + (cdf[k + 1] - cdf[k]) * (x - k);
    };
  };
  const read = members.map(items => items.map(reader)), raw = new Map();
  /* the share of cases finished by whole day t */
  const count = t => {
    if(raw.has(t)) return raw.get(t);
    let sum = 0;
    for(let i = 0; i < CASES; i++){
      let all = 1;
      for(let m = 0; m < read.length && all > 0; m++){ let one = 1; for(const r of read[m]) one = Math.min(one, r(t, i)); all *= one; }
      sum += all;
    }
    raw.set(t, sum / CASES); return sum / CASES;
  };
  /* eased over a few days, which hides the gaps between cases and widens the finish by about 1% */
  const gap = Math.max(1, Math.round(ease / 2)), near = [0];
  if(ease > 0.3 && ease < Infinity) for(let j = gap; j < 3 * ease; j += gap) near.push(j, -j);
  const weight = near.map(j => Math.exp(-0.5 * (j / ease) ** 2)), total = weight.reduce((a, b) => a + b);
  const eased = t => near.reduce((v, j, n) => v + weight[n] * count(t - j), 0) / total;
  return (times, chances) => times.map((t, d) => {
    const least = Math.min(...chances[d]), apart = chances[d].reduce((a, b) => a * b, 1), day = Math.floor(t);
    if(least - apart < 1e-6) return apart;
    const v = t > day ? eased(day) * (day + 1 - t) + eased(day + 1) * (t - day) : eased(day);
    return Math.min(least, Math.max(apart, v));
  });
}
