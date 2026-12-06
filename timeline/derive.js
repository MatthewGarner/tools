/* Dependencies and durations. Pure; no DOM. parse.js hands over the milestones it
   read (a "node" each), this module resolves `[after: …]` references, drops loops,
   and works out the finish of every `[takes: …]` milestone on a day grid. No sampling.

   The arithmetic, in the words CONTEXT.md uses:
   - a written finish range is Normal(P50, (P90 − P50) / Z); a point is a point;
   - a duration a..b is LOGNORMAL with median a and 90th percentile b;
   - a start S is the actual start when one is written, otherwise the latest of the
     predecessors' finishes and today; the finish is T = S + D, with S and D independent;
   - predecessors are independent of each other, except that one a later predecessor
     already comes after is left out of the maximum. */
import {normCdf, Z_P90} from './mergebias.js';

const DAY_TOL = 1e-9;                                   // a quantile is the first day whose CDF reaches q, give or take float noise
export const MAX_TAKES_DAYS = 3650;

/* ---------- [takes: a..b] ---------- */
const TAKES_PART = /^(-?\d+(?:\.\d+)?)\s*(d|days?|w|weeks?)?$/;
const unitDays = u => /^w/.test(u) ? 7 : 1;
export function parseTakes(text){
  const parts = String(text).trim().toLowerCase().split(/\s*(?:\.\.|–|—)\s*/);
  if(parts.length > 2 || parts.some(p => !p)) return {ok: false, reason: 'unreadable'};
  const m = parts.map(p => p.match(TAKES_PART));
  if(m.some(x => !x)) return {ok: false, reason: 'unreadable'};
  if(m.length === 1 && !m[0][2]) return {ok: false, reason: 'unreadable'};
  if(m.length === 2 && !m[1][2]) return {ok: false, reason: 'unreadable'};
  const unit = m.map((x, i) => x[2] || m[m.length - 1][2]);
  const days = m.map((x, i) => +x[1] * unitDays(unit[i]));
  if(days.some(d => !(d > 0))) return {ok: false, reason: 'zero'};
  if(days.some(d => d > MAX_TAKES_DAYS)) return {ok: false, reason: 'long'};
  const swapped = days.length === 2 && days[0] > days[1];
  const [a, b] = days.length === 1 ? [days[0], days[0]] : swapped ? [days[1], days[0]] : days;
  return {ok: true, p50: a, p90: b, single: a === b, swapped};
}

/* ---------- distributions on a day grid: {lo, cdf[]} — cdf[i] = P(finish <= lo + i) ---------- */
const pointDist = day => ({lo: day, cdf: Float64Array.of(1)});
const cdfAt = (D, t) => t < D.lo ? 0 : t >= D.lo + D.cdf.length - 1 ? 1 : D.cdf[t - D.lo];
export function quantile(D, q){
  for(let i = 0; i < D.cdf.length; i++) if(D.cdf[i] >= q - DAY_TOL) return D.lo + i;
  return D.lo + D.cdf.length - 1;
}
function normalDist(p50, p90){
  const sigma = (p90 - p50) / Z_P90, lo = Math.floor(p50 - 6 * sigma) - 1, hi = Math.ceil(p50 + 6 * sigma) + 1;
  const cdf = new Float64Array(hi - lo + 1);
  for(let d = lo; d <= hi; d++) cdf[d - lo] = normCdf((d + 0.5 - p50) / sigma);
  return {lo, cdf};
}
const pmfOf = D => Float64Array.from(D.cdf, (c, i) => c - (i ? D.cdf[i - 1] : 0));

/* a duration's mass per whole day, from day 0: day k holds F(k + 1/2) − F(k − 1/2) */
function durationPmf(a, b){
  if(b === a){ const p = new Float64Array(Math.round(a) + 1); p[Math.round(a)] = 1; return p; }
  const sigma = Math.log(b / a) / Z_P90;
  const F = x => x <= 0 ? 0 : normCdf(Math.log(x / a) / sigma);
  const out = []; let prev = 0;
  for(let k = 0; k <= 3 * MAX_TAKES_DAYS; k++){
    const c = F(k + 0.5);
    out.push(c - prev); prev = c;
    if(c >= 1 - 1e-7) break;
  }
  return Float64Array.from(out);
}

/* the finish T = S + D as a distribution, from S's mass and a duration's */
function convolve(sLo, sPmf, dPmf){
  const out = new Float64Array(sPmf.length + dPmf.length - 1);
  for(let i = 0; i < sPmf.length; i++){
    const s = sPmf[i]; if(s < 1e-14) continue;
    for(let j = 0; j < dPmf.length; j++) out[i + j] += s * dPmf[j];
  }
  const cdf = new Float64Array(out.length); let run = 0;
  for(let i = 0; i < out.length; i++){ run += out[i]; cdf[i] = Math.min(1, run); }
  let a = 0, z = cdf.length - 1;
  while(a < z && cdf[a] < 1e-10) a++;
  while(z > a && cdf[z - 1] >= 1 - 1e-10) z--;
  return {lo: sLo + a, cdf: cdf.slice(a, z + 1)};
}

/* the start: the latest of several independent finishes, and not before today */
function startMass(preds, today){
  let lo = today, hi = today;
  for(const P of preds){ lo = Math.max(lo, P.lo); hi = Math.max(hi, P.lo + P.cdf.length - 1); }
  hi = Math.max(hi, lo);
  const pmf = new Float64Array(hi - lo + 1); let prev = 0;
  for(let t = lo; t <= hi; t++){
    let g = 1; for(const P of preds) g *= cdfAt(P, t);
    pmf[t - lo] = g - prev; prev = g;
  }
  return {lo, pmf};
}

/* ---------- references ---------- */
const keyOf = s => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
function editDistance(a, b, max){
  if(Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for(let i = 1; i <= a.length; i++){
    const cur = [i];
    for(let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/* nodes: [{srcLine, lane, label, kind: 'dated' | 'derived' | 'unplaceable', item, afterRefs, takes, started}]
   Fills every placed item's `after` / `waiting` / (derived) p50 p90 single startP50 startExpected,
   and returns the nodes that were left off the chart (the caller removes them from the model). */
export function deriveNodes(nodes, today, {warn, fmtItemDay}){
  const keys = nodes.map(n => keyOf(n.label));
  const say = (i, msg) => warn(nodes[i].srcLine, msg);

  /* 1. resolve each [after: …]: exact label, else the one label that starts with it */
  nodes.forEach(n => { n.preds = []; n.predRefs = new Map(); });
  nodes.forEach((n, i) => {
    for(const ref of n.afterRefs || []){
      const r = keyOf(ref);
      let hits = keys.flatMap((k, j) => k === r ? [j] : []);
      if(!hits.length) hits = keys.flatMap((k, j) => r && k.startsWith(r) ? [j] : []);
      const lines = list => list.map(j => nodes[j].srcLine + 1).join(', ');
      const bad = msg => say(i, msg);
      if(hits.length > 1) bad('"' + ref + '" matches more than one milestone (lines ' + lines(hits) + ') — link ignored');
      else if(hits.length === 1){
        if(hits[0] === i) bad('"' + n.label + '" is written as coming after itself — link ignored');
        else {
          if(!n.preds.includes(hits[0])) n.preds.push(hits[0]);
          (n.predRefs.get(hits[0]) || n.predRefs.set(hits[0], []).get(hits[0])).push(ref);
        }
      } else {
        const near = nodes.find((o, j) => j !== i && editDistance(r, keys[j], 2) <= 2);
        bad('no milestone called "' + ref + '"' + (near ? ' — did you mean "' + near.label + '"?' : '') + ' — link ignored');
      }
    }
  });

  /* 2. loops: strongly connected groups. Every link inside one goes; the milestones stay named. */
  const index = new Array(nodes.length).fill(-1), low = [], onStack = new Set(), stack = [], groups = [];
  let counter = 0;
  const visit = v => {
    index[v] = low[v] = counter++; stack.push(v); onStack.add(v);
    for(const w of nodes[v].preds){
      if(index[w] < 0){ visit(w); low[v] = Math.min(low[v], low[w]); }
      else if(onStack.has(w)) low[v] = Math.min(low[v], index[w]);
    }
    if(low[v] === index[v]){
      const g = []; let w;
      do { w = stack.pop(); onStack.delete(w); g.push(w); } while(w !== v);
      if(g.length > 1) groups.push(g.sort((a, b) => a - b));
    }
  };
  nodes.forEach((_, v) => { if(index[v] < 0) visit(v); });
  for(const g of groups){
    for(const v of g) nodes[v].preds = nodes[v].preds.filter(w => !g.includes(w));
    say(g[0], 'these milestones come after each other in a loop: ' + g.map(v => '"' + nodes[v].label + '"').join(' → ') +
      ' → "' + nodes[g[0]].label + '" — those links are ignored');
    g.forEach(v => { nodes[v].looped = true; });
  }

  /* 3. in dependency order, work out each finish */
  const order = [], seen = new Set();
  const dfs = v => { if(seen.has(v)) return; seen.add(v); nodes[v].preds.forEach(dfs); order.push(v); };
  nodes.forEach((_, v) => dfs(v));
  const ancestors = v => { const out = new Set(), st = [...nodes[v].preds]; while(st.length){ const u = st.pop(); if(!out.has(u)){ out.add(u); st.push(...nodes[u].preds); } } return out; };
  const placed = new Array(nodes.length).fill(false), dist = [], dropped = [];

  for(const v of order){
    const n = nodes[v];
    if(n.kind === 'unplaceable') continue;
    const item = n.item;
    if(n.kind === 'dated'){
      n.preds = n.preds.filter(w => placed[w]);          // a link to something left off cannot be drawn
      dist[v] = item.single || item.status === 'done' || item.status === 'fixed' ? pointDist(item.p50) : normalDist(item.p50, item.p90);
      placed[v] = true; continue;
    }
    /* derived */
    let S, startDay;
    if(n.started !== null && n.started !== undefined){
      n.preds = n.preds.filter(w => placed[w]);
      S = {lo: n.started, pmf: Float64Array.of(1)};
    } else {
      const unplacedPred = n.preds.find(w => !placed[w]);
      if(unplacedPred !== undefined){
        say(v, '"' + n.label + '" comes after "' + nodes[unplacedPred].label + '", which could not be placed — "' + n.label + '" is left off the chart');
        dropped.push(n); continue;
      }
      if(!n.preds.length){
        say(v, '"' + n.label + '" cannot be placed: ' + (n.looped ? 'its [after:] links were ignored (a loop), so ' : 'it has ') +
          'nothing to start from — add [after: Other milestone] or [started: YYYY-MM-DD]; it is left off the chart');
        dropped.push(n); continue;
      }
      const need = n.preds.filter(p => !n.preds.some(q => q !== p && ancestors(q).has(p)));   // an implied ancestor plays no part
      S = startMass(need.map(w => dist[w]), today);
    }
    const dur = durationPmf(n.takes.p50, n.takes.p90);
    const T = convolve(S.lo, S.pmf, dur);
    dist[v] = T;
    item.p50 = quantile(T, 0.5); item.p90 = quantile(T, 0.9);
    item.single = item.p90 === item.p50;
    let acc = 0, startMedian = S.lo;
    for(let i = 0; i < S.pmf.length; i++){ acc += S.pmf[i]; if(acc >= 0.5 - DAY_TOL){ startMedian = S.lo + i; break; } }
    item.startP50 = startMedian; item.startExpected = n.started == null;
    placed[v] = true;
  }
  /* links as plain data (no object cycles): who this comes after, and who waits on it */
  const droppedSet = new Set(dropped);
  const ref = n => ({srcLine: n.srcLine, label: n.item.label, lane: n.item.lane, p50: n.item.p50, p90: n.item.p90});
  nodes.forEach(n => { if(n.item && !droppedSet.has(n)){ n.preds = n.preds.filter(w => placed[w]); if(n.kind === 'derived' || n.afterRefs?.length) n.item.after = n.preds.map(w => ({...ref(nodes[w]), refs: n.predRefs.get(w) || []})); } });
  nodes.forEach(n => { if(n.item && !droppedSet.has(n)) for(const w of n.preds) (nodes[w].item.waiting ||= []).push(ref(n)); });

  /* 4. a dated milestone before something it comes after */
  nodes.forEach((n, v) => {
    if(n.kind !== 'dated' || !placed[v]) return;
    for(const w of n.preds){
      const p = nodes[w].item;
      if(n.item.p50 < p.p50)
        say(v, '"' + n.label + '" is forecast for ' + fmtItemDay(n.item) + ', before "' + p.label + '" (' + fmtItemDay(p) + '), which it comes after');
    }
  });
  return dropped.map(n => n.item);
}
