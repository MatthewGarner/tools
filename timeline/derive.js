/* Dependencies and durations. Pure; no DOM. parse.js hands over the milestones it
   read (a "node" each), this module resolves `[after: …]` references, drops loops,
   and works out the finish of every `[takes: …]` milestone on a day grid. No sampling. How far two
   predecessors built on the same open work finish together comes from shared.js.

   The arithmetic, in the words CONTEXT.md uses:
   - a written finish range is Normal(P50, (P90 − P50) / Z); a point is a point;
   - a duration a..b is LOGNORMAL with median a and 90th percentile b;
   - a start S is the actual start when one is written, otherwise the latest of the
     predecessors' finishes and today; the finish is T = S + D, with S and D independent;
   - predecessors are independent of each other unless they are built on the same open work, which makes
     both early or both late; one that another predecessor's finish is worked out from is left out of the maximum;
   - an open predecessor has not finished by today, so what follows it is worked out from its finish
     GIVEN that. Its own written range stays as written. */
import {normCdf, lateProb, fitOf, Z_P90} from './mergebias.js';
import {sourcesOf, linkedGroups, together} from './shared.js';

const DAY_TOL = 1e-9;                                   // a quantile is the first day whose CDF reaches q, give or take float noise
export const MAX_TAKES_DAYS = 3650;

/* ---------- [takes: a..b] ---------- */
const TAKES_PART = /^(-?\d+(?:\.\d+)?)\s*(d|days?|w|weeks?)?$/;
const unitOf = u => /^w/.test(u) ? 'w' : 'd';
/* a..b as written: the days the arithmetic uses, plus the numbers and units as typed, so a duration prints the way it was
   written ("1.5 weeks", never "11 days") */
export function parseTakes(text){
  const parts = String(text).trim().toLowerCase().split(/\s*(?:\.\.|–|—)\s*/);
  if(parts.length > 2 || parts.some(p => !p)) return {ok: false, reason: 'unreadable'};
  const m = parts.map(p => p.match(TAKES_PART));
  if(m.some(x => !x)) return {ok: false, reason: 'unreadable'};
  if(!m[m.length - 1][2]) return {ok: false, reason: 'unreadable'};
  const unit = m.map(x => unitOf(x[2] || m[m.length - 1][2])), num = m.map(x => +x[1]);
  const days = num.map((n, i) => n * (unit[i] === 'w' ? 7 : 1));
  if(days.some(d => !(d > 0))) return {ok: false, reason: 'zero'};
  if(days.some(d => d > MAX_TAKES_DAYS)) return {ok: false, reason: 'long'};
  const swapped = days.length === 2 && days[0] > days[1];
  const order = days.length === 1 ? [0, 0] : swapped ? [1, 0] : [0, 1];
  const [a, b] = order;
  return {ok: true, p50: days[a], p90: days[b], single: days[a] === days[b], swapped,
    written: {n50: num[a], u50: unit[a], n90: num[b], u90: unit[b]}};
}

/* [before: Label] or [before: Label by 2w]: the reference, and the gap as whole days. A trailing " by X" is the gap only
   when X is a duration; "Sign off by legal" is a label. */
export function parseBefore(raw){
  const text = String(raw).trim();
  if(!text) return {ok: false, msg: '[before:] names no milestone, like [before: Publisher conference], so it is ignored'};
  const m = text.match(/^(.*\S)\s+by\s+(\S.*)$/i);
  if(!m) return {ok: true, ref: text, gapDays: 0};
  const gap = parseTakes(m[2]);
  if(gap.ok && gap.single) return {ok: true, ref: m[1].trim(), gapDays: Math.round(gap.p50), gapRaw: m[2].trim()};
  /* not a duration: the whole text is the label unless the part before "by" is a milestone, which derive.js checks */
  return {ok: true, ref: text, gapDays: 0, notDuration: {ref: m[1].trim(), rest: m[2].trim()}};
}

/* ---------- distributions on a day grid: {lo, cdf[], lumps?} ----------
   cdf[i] = P(finish < lo + i + 1/2). lumps lists the [day, chance] that lands on a day exactly (a single date, a wait on
   one, or either plus a single duration) rather than being spread across it. */
const pointDist = day => ({lo: day, cdf: Float64Array.of(1), lumps: [[day, 1]]});
const lumpAt = (D, t) => D.lumps?.find(l => l[0] === t)?.[1] || 0;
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

/* a duration's mass per whole day: day k holds F(k + 1/2) − F(k − 1/2). Only where the mass is: {off, pmf}, pmf[i] is day off + i. */
const CACHE_MAX = 600;
let nextId = 1, ids = new Map(), dists = new Map(), durations = new Map();
export function clearDeriveCache(){ ids = new Map(); dists = new Map(); durations = new Map(); }
function durationPmf(a, b, cache = true){
  const k = a + '|' + b;
  if(cache && durations.has(k)) return durations.get(k);
  let out;
  if(b === a) out = {off: Math.round(a), pmf: Float64Array.of(1)};
  else {
    const sigma = Math.log(b / a) / Z_P90;
    const F = x => x <= 0 ? 0 : normCdf(Math.log(x / a) / sigma);
    const list = []; let prev = 0, off = -1;
    for(let d = 0; d <= 3 * MAX_TAKES_DAYS; d++){
      const c = F(d + 0.5), m = c - prev; prev = c;
      if(off < 0){ if(c < 1e-9) continue; off = d; }
      list.push(m);
      if(c >= 1 - 1e-6) break;
    }
    out = {off: Math.max(off, 0), pmf: Float64Array.from(list)};
  }
  if(cache){ if(durations.size >= CACHE_MAX) durations.clear(); durations.set(k, out); }
  return out;
}

/* the full convolution of two masses: directly when small, by FFT when both are long (a chain of forty is ~700 x ~200 days) */
function fft(re, im, inverse){
  const n = re.length;
  for(let i = 1, j = 0; i < n; i++){
    let bit = n >> 1;
    for(; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if(i < j){ [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for(let len = 2; len <= n; len <<= 1){
    const ang = 2 * Math.PI / len * (inverse ? -1 : 1), wr = Math.cos(ang), wi = Math.sin(ang);
    for(let i = 0; i < n; i += len){
      let cr = 1, ci = 0;
      for(let k = 0; k < len / 2; k++){
        const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if(inverse) for(let i = 0; i < n; i++){ re[i] /= n; im[i] /= n; }
}
function conv(a, b){
  const out = new Float64Array(a.length + b.length - 1);
  if(a.length * b.length <= 20000){
    for(let i = 0; i < a.length; i++){
      const s = a[i]; if(s < 1e-10) continue;
      for(let j = 0; j < b.length; j++) out[i + j] += s * b[j];
    }
    return out;
  }
  let n = 1; while(n < out.length) n <<= 1;
  const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
  ar.set(a); br.set(b);
  fft(ar, ai, false); fft(br, bi, false);
  for(let i = 0; i < n; i++){ const r = ar[i] * br[i] - ai[i] * bi[i]; ai[i] = ar[i] * bi[i] + ai[i] * br[i]; ar[i] = r; }
  fft(ar, ai, true);
  for(let i = 0; i < out.length; i++) out[i] = Math.max(0, ar[i]);
  return out;
}

/* the finish T = S + D as a distribution, from S's mass and a duration's. Only a single duration keeps S's lumps. */
function convolve(sLo, sPmf, D, lumps){
  const out = conv(sPmf, D.pmf);
  const cdf = new Float64Array(out.length); let run = 0;
  for(let i = 0; i < out.length; i++){ run += out[i]; cdf[i] = Math.min(1, run); }
  let a = 0, z = cdf.length - 1;
  while(a < z && cdf[a] < 1e-8) a++;
  while(z > a && cdf[z - 1] >= 1 - 1e-8) z--;
  return {lo: sLo + D.off + a, cdf: cdf.slice(a, z + 1), lumps: D.pmf.length === 1 ? lumps.map(([d, p]) => [d + D.off, p]) : []};
}

/* an open milestone's finish D, given it has not finished by today. One that lies wholly ahead is returned as it is;
   a single date carries no spread to condition. */
function stillOpen(D, item, today){
  if(item.single || !(item.p90 > item.p50) || cdfAt(D, today) < 1e-12) return D;
  const fit = fitOf(item), cdf = [], open = 1 - cdfAt(D, today);
  for(let t = today + 1; cdf.length <= 3 * MAX_TAKES_DAYS; t++){
    const c = lateProb(fit, t + 0.5, today + 0.5);           // the grid holds P(finish < t + 1/2) at day t
    cdf.push(c);
    if(c >= 1 - 1e-8) break;
  }
  return {lo: today + 1, cdf: Float64Array.from(cdf), lumps: D.lumps?.filter(l => l[0] > today).map(([d, p]) => [d, p / open])};
}

/* the start: the latest of several finishes, and not before today. `links` are the groups that share open work */
function startMass(preds, today, links = []){
  const tied = new Set(links.flatMap(l => l.at));
  let lo = today, hi = today;
  for(const P of preds){ lo = Math.max(lo, P.lo); hi = Math.max(hi, P.lo + P.cdf.length - 1); }
  hi = Math.max(hi, lo);
  const pmf = new Float64Array(hi - lo + 1); let prev = 0;
  const joint = links.map(l => l.read(Array.from(pmf, (_, d) => lo + d + 0.5), Array.from(pmf, (_, d) => l.at.map(i => cdfAt(preds[i], lo + d)))));
  for(let t = lo; t <= hi; t++){
    let g = 1; preds.forEach((P, i) => { if(!tied.has(i)) g *= cdfAt(P, t); });
    for(const j of joint) g *= j[t - lo];
    pmf[t - lo] = g - prev; prev = g;
  }
  /* what lands on a day exactly: the chance all are done by the day less the chance all are done before it, taking
     half of a day's spread mass as before its middle. Linked predecessors carry their share of the group's mass. */
  const apart = [pointDist(today), ...preds.filter((_, i) => !tied.has(i))], lumps = [];
  for(const t of new Set([today, ...preds.flatMap(P => (P.lumps || []).map(l => l[0]))])) if(t >= lo && t <= hi){
    let by = 1, before = 1;
    const take = (mid, own) => { by *= mid + own / 2; before *= mid - own / 2; };
    for(const P of apart) take((cdfAt(P, t - 1) + cdfAt(P, t)) / 2, lumpAt(P, t));
    links.forEach((l, k) => {
      const now = joint[k][t - lo], was = t > lo ? joint[k][t - lo - 1] : 0, of = l.at.map(i => preds[i]);
      const mass = of.reduce((a, P) => a + cdfAt(P, t) - cdfAt(P, t - 1), 0), own = of.reduce((a, P) => a + lumpAt(P, t), 0);
      take((was + now) / 2, mass > 0 ? (now - was) * Math.min(1, own / mass) : 0);
    });
    if(by - before > 1e-9) lumps.push([t, Math.min(pmf[t - lo], by - before)]);
  }
  return {lo, pmf, lumps};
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
export function deriveNodes(nodes, today, {warn, fmtItemDay, cache = true}){
  const keys = nodes.map(n => keyOf(n.label));
  const say = (i, msg) => warn(nodes[i].srcLine, msg);

  /* a reference resolves by label alone: the exact one, else the one label that starts with it */
  const lookup = ref => {
    const r = keyOf(ref);
    let hits = keys.flatMap((k, j) => k === r ? [j] : []);
    if(!hits.length) hits = keys.flatMap((k, j) => r && k.startsWith(r) ? [j] : []);
    return {hits, r};
  };
  const lineList = list => list.map(j => nodes[j].srcLine + 1).join(', ');

  /* 1. resolve each [after: …]: exact label, else the one label that starts with it */
  nodes.forEach(n => { n.preds = []; n.predRefs = new Map(); });
  let refLinks = null, beforeLinks = null;
  nodes.forEach((n, i) => {
    for(const ref of n.afterRefs || []){
      const {hits, r} = lookup(ref);
      const lines = list => list.map(j => nodes[j].srcLine + 1).join(', ');
      const bad = msg => say(i, msg);
      if(hits.length > 1) bad('"' + ref + '" matches more than one milestone (lines ' + lines(hits) + '), so the link is ignored');
      else if(hits.length === 1){
        if(hits[0] === i) bad('"' + n.label + '" is written as coming after itself, so the link is ignored');
        else {
          if(!n.preds.includes(hits[0])) n.preds.push(hits[0]);
          (refLinks ||= []).push({srcLine: n.srcLine, ref, targetLine: nodes[hits[0]].srcLine});
          (n.predRefs.get(hits[0]) || n.predRefs.set(hits[0], []).get(hits[0])).push(ref);
        }
      } else {
        const near = nodes.find((o, j) => j !== i && editDistance(r, keys[j], 2) <= 2);
        bad('no milestone called "' + ref + '"' + (near ? '. Write "' + near.label + '" instead' : '') + '. The link is ignored');
      }
    }
  });

  /* 1b. resolve each [before: …]: a deadline is only ever checked against a [fixed] date. */
  nodes.forEach((n, i) => {
    if(!n.before) return;
    let {hits, r} = lookup(n.before.ref);
    let target = null;
    const nd = n.before.notDuration, ndHits = nd && !hits.length ? lookup(nd.ref).hits : [];
    if(ndHits.length === 1) say(i, '"' + nd.rest + '" is not a duration. Write [before: ' + nodes[ndHits[0]].label + ' by 2w]');
    else if(hits.length > 1) say(i, '"' + n.before.ref + '" matches more than one milestone (lines ' + lineList(hits) + '), so the deadline is ignored');
    else if(hits.length === 1){
      const t = nodes[hits[0]];
      if(hits[0] === i) say(i, '"' + n.label + '" is written as due before itself, so the deadline is ignored');
      else if(t.kind !== 'dated' || t.item.status !== 'fixed')
        say(i, '[before:] checks against a fixed date. To say "' + t.label + '" comes after "' + n.label + '", write [after: ' + n.label + '] on "' + t.label + '"');
      else target = hits[0];
    } else {
      const near = nodes.find((o, j) => j !== i && editDistance(r, keys[j], 2) <= 2);
      say(i, 'no milestone called "' + n.before.ref + '"' + (near ? '. Write "' + near.label + '" instead' : '') + '. The deadline is ignored');
    }
    n.beforeTarget = target;
    if(target != null) (beforeLinks ||= []).push({srcLine: n.srcLine, ref: n.before.ref, targetLine: nodes[target].srcLine});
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
    /* one warning for the whole loop: a member left with nothing to start from is named here, not again on its own line */
    const stuck = g.filter(v => nodes[v].kind === 'derived' && !nodes[v].preds.length && (nodes[v].started === null || nodes[v].started === undefined));
    const who = !stuck.length ? '' : stuck.length < g.length ? ', so ' + stuck.map(v => '"' + nodes[v].label + '"').join(', ') + ' cannot be placed'
      : g.length === 2 ? ', so neither can be placed' : ', so none of them can be placed';
    say(g[0], 'these milestones come after each other in a loop: ' + g.map(v => '"' + nodes[v].label + '"').join(', ') + '. Those links are ignored' + who + (stuck.length ? '. Remove one of the links to break the loop' : ''));
    stuck.forEach(v => { nodes[v].looped = true; });
  }

  /* 3. in dependency order, work out each finish */
  const order = [], seen = new Set();
  const dfs = v => { if(seen.has(v)) return; seen.add(v); nodes[v].preds.forEach(dfs); order.push(v); };
  nodes.forEach((_, v) => dfs(v));
  const placed = new Array(nodes.length).fill(false), dist = [], dropped = [];

  const isOpen = w => nodes[w].item.status !== 'done' && nodes[w].item.status !== 'fixed';
  const nodeId = [];                                      // each placed node's cache id: its own inputs plus its predecessors' ids
  const intern = str => { let i = ids.get(str); if(i === undefined){ if(ids.size >= CACHE_MAX){ ids.clear(); dists.clear(); } i = nextId++; ids.set(str, i); } return i; };
  const deadlineOf = (node, day) => {
    const t = nodes[node.beforeTarget], d = {day, gapDays: node.before.gapDays, targetLine: t.srcLine, targetLabel: t.label, targetDay: t.item.p50};
    if(day < today){
      d.passed = true;
      warn(node.srcLine, 'the deadline for "' + node.label + '", ' + fmtItemDay({p50: day}) + ', is before today');
    }
    return d;
  };
  const byLine = new Map(nodes.map((n, i) => [n.srcLine, i])), itemAt = line => nodes[byLine.get(line)]?.item;
  const sharedLinks = need => {
    const sources = need.map(w => sourcesOf(nodes[w].item, itemAt));
    return linkedGroups(sources, itemAt).map(at => {
      const lines = [...new Set(at.flatMap(i => [...sources[i]]))].sort((a, b) => a - b), k = line => lines.indexOf(line);
      return {at, shape: lines.map(line => nodeId[byLine.get(line)] + ':' + (itemAt(line).drivers || []).map(k).join('.')).join(';') + '>' + at.map(i => k(nodes[need[i]].srcLine)).join('.')};
    });
  };
  for(const v of order){
    const n = nodes[v];
    if(n.kind === 'unplaceable') continue;
    const item = n.item;
    if(n.kind === 'dated'){
      n.preds = n.preds.filter(w => placed[w]);          // a link to something left off cannot be drawn
      const point = item.single || item.status === 'done' || item.status === 'fixed';
      const id = intern('D|' + item.p50 + '|' + (point ? 'p' : item.p90));
      nodeId[v] = id;
      dist[v] = cache && dists.get(id) || (point ? pointDist(item.p50) : normalDist(item.p50, item.p90));
      if(cache) dists.set(id, dist[v]);
      placed[v] = true; continue;
    }
    /* derived */
    let need = [];
    if(n.started !== null && n.started !== undefined) n.preds = n.preds.filter(w => placed[w]);
    else {
      const unplacedPred = n.preds.find(w => !placed[w]);
      if(unplacedPred !== undefined){
        /* a predecessor placed backwards is on the chart with a start-by date, so "could not be placed" would contradict the page */
        const why = nodes[unplacedPred].item?.startBy ? 'has a start-by date but no forecast finish' : 'could not be placed';
        say(v, '"' + n.label + '" comes after "' + nodes[unplacedPred].label + '", which ' + why + ', so "' + n.label + '" is left off the chart');
        dropped.push(n); continue;
      }
      if(!n.preds.length && n.beforeTarget != null && !n.looped){
        /* nothing to start from, but it must be done by a date: placed backwards. It has no finish forecast, so it
           is not "placed" for anything that wants one (a later [after:] on it warns as it does today). */
        const day = nodes[n.beforeTarget].item.p50 - n.before.gapDays;
        const sb = {p90Day: day - Math.round(n.takes.p90), p50Day: day - Math.round(n.takes.p50)};
        sb.single = sb.p90Day === sb.p50Day;
        item.p50 = item.p90 = day; item.single = true; item.startBy = sb;
        item.deadline = deadlineOf(n, day);
        continue;
      }
      if(!n.preds.length){
        if(!n.looped) say(v, '"' + n.label + '" cannot be placed because it has nothing to start from. Add [after: Other milestone] or [started: YYYY-MM-DD]');
        dropped.push(n); continue;
      }
      /* one another predecessor's finish is worked out from is implied by it. A link alone is not enough: work with an
         actual start or its own dates can finish before what it comes after. */
      need = n.preds.filter(p => !n.preds.some(q => q !== p && sourcesOf(nodes[q].item, itemAt).has(nodes[p].srcLine)));
    }
    const hasStart = n.started !== null && n.started !== undefined;
    /* predecessors that share open work: the shape of what they share is part of what this finish depends on */
    const links = need.length > 1 && !hasStart ? sharedLinks(need) : [];
    const id = intern('V|' + today + '|' + (hasStart ? n.started : '') + '|' + n.takes.p50 + '|' + n.takes.p90 + '|' + need.map(w => nodeId[w] + (isOpen(w) ? 'o' : '')).sort().join(',') + links.map(l => '|' + l.shape).join(''));
    nodeId[v] = id;
    let hit = cache ? dists.get(id) : null;
    if(!hit){
      const S = hasStart ? {lo: n.started, pmf: Float64Array.of(1), lumps: []} : startMass(need.map(w => isOpen(w) ? stillOpen(dist[w], nodes[w].item, today) : dist[w]), today,
        links.map(l => ({at: l.at, read: together(l.at.map(i => [nodes[need[i]].item]), itemAt, today)})));
      const T = convolve(S.lo, S.pmf, durationPmf(n.takes.p50, n.takes.p90, cache), S.lumps);
      let acc = 0, startMedian = S.lo;
      for(let i = 0; i < S.pmf.length; i++){ acc += S.pmf[i]; if(acc >= 0.5 - DAY_TOL){ startMedian = S.lo + i; break; } }
      hit = {T, startMedian, p50: quantile(T, 0.5), p90: quantile(T, 0.9)};
      if(cache) dists.set(id, hit);
    }
    dist[v] = hit.T;
    item.p50 = hit.p50; item.p90 = hit.p90;
    item.single = item.p90 === item.p50;
    item.startP50 = hit.startMedian; item.startExpected = !hasStart;
    if(!item.single) item.curve = hasStart ? {start: n.started, median: n.takes.p50, sigma: Math.log(n.takes.p90 / n.takes.p50) / Z_P90} : hit.T;
    /* an open predecessor whose written range reaches back before today, for the page to explain the later start */
    if(!hasStart && need.some(w => isOpen(w) && !nodes[w].item.single && cdfAt(dist[w], today) > 0.005)) item.held = true;
    item.drivers = need.map(w => nodes[w].srcLine);       // the predecessors its arithmetic is actually built on
    placed[v] = true;
  }
  /* a deadline's chance: open ranged work asks the Forecast's own question through its curve, so one milestone has
     one chance everywhere; `written` drops today's condition. Other work keeps its own distribution. */
  nodes.forEach((n, v) => {
    if(n.beforeTarget == null || !placed[v] || !n.item) return;
    const day = nodes[n.beforeTarget].item.p50 - n.before.gapDays, it = n.item;
    if(it.status !== 'done' && it.status !== 'fixed' && !it.single && it.p90 > it.p50){
      const fit = fitOf(it);
      it.deadline = {...deadlineOf(n, day), p: lateProb(fit, day, today), written: lateProb(fit, day), dueToday: day === today};
    }else it.deadline = {...deadlineOf(n, day), p: cdfAt(dist[v], day)};
  });
  /* links as plain data (no object cycles): who this comes after, and who waits on it */
  const droppedSet = new Set(dropped);
  const ref = n => ({srcLine: n.srcLine, label: n.item.label, lane: n.item.lane, p50: n.item.p50, p90: n.item.p90});
  nodes.forEach(n => { if(n.item && !droppedSet.has(n)){ n.preds = n.preds.filter(w => placed[w]); if(n.kind === 'derived' || n.afterRefs?.length) n.item.after = n.preds.map(w => ({...ref(nodes[w]), refs: n.predRefs.get(w) || []})); } });
  nodes.forEach(n => { if(n.item && !droppedSet.has(n)) for(const w of n.preds) (nodes[w].item.waiting ||= []).push(ref(n)); });

  /* 4. work under way before something it comes after has finished, and a dated milestone before one it comes after */
  nodes.forEach((n, v) => {
    if(placed[v] && n.started != null){
      const early = n.preds.filter(w => isOpen(w) || nodes[w].item.p50 > n.started).map(w => '"' + nodes[w].label + '"');
      if(early.length) say(v, '"' + n.label + '" started before ' + early.join(' and ') + (early.length > 1 ? ' were' : ' was') +
        ' finished, so its own finish does not wait for ' + (early.length > 1 ? 'them' : 'it'));
    }
    if(n.kind !== 'dated' || !placed[v]) return;
    for(const w of n.preds){
      const p = nodes[w].item;
      if(n.item.p50 < p.p50)
        say(v, '"' + n.label + '" is forecast for ' + fmtItemDay(n.item) + ', before "' + p.label + '" (' + fmtItemDay(p) + '), which it comes after');
    }
  });
  const unplaced = [...nodes.filter(n => n.kind === 'unplaceable'), ...dropped].sort((a, b) => a.srcLine - b.srcLine)
    .map(n => ({srcLine: n.srcLine, lane: n.lane, label: n.label}));
  return {dropped: dropped.map(n => n.item), unplaced, refLinks, beforeLinks};
}
