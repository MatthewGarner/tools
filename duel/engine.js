/* Pairwise-showdown engine. Pure — no DOM. Duels are index-based numeric objects
   {a, b, w} (w is a or b; the winner), optionally {sup:true} (superseded by a
   re-duel) and {tag} (a criterion named on a loop edge). Item labels never appear
   here. Copeland over DIRECTLY observed duels only; Tarjan for intransitivity. */

export const active = duels => duels.filter(x => !x.sup);
const other = x => x.w === x.a ? x.b : x.a;

/* wins − losses per item over active duels */
export function copeland(n, duels){
  const s = new Array(n).fill(0);
  for(const x of active(duels)){ s[x.w]++; s[other(x)]--; }
  return s;
}

/* A tied group, winner first: by wins less losses among themselves, then the same again inside any group still
   level. Items that nothing separates, such as a full circle, keep the order they were entered in. */
function settleTie(group, duels){
  if(group.length < 2) return group;
  const inside = new Set(group), s = new Map(group.map(i => [i, 0]));
  for(const x of duels){ const l = other(x); if(inside.has(x.w) && inside.has(l)){ s.set(x.w, s.get(x.w) + 1); s.set(l, s.get(l) - 1); } }
  const levels = [...new Set(s.values())].sort((a, b) => b - a);
  return levels.length === 1 ? group : levels.flatMap(v => settleTie(group.filter(i => s.get(i) === v), duels));
}

/* sorted [{idx, score, rank}]; equal scores share a rank (competition ranking) and are listed by who beat whom */
export function impliedOrder(n, duels){
  const s = copeland(n, duels);
  const act = active(duels), all = Array.from({length: n}, (_, i) => i);
  const idx = [...new Set(s)].sort((p, q) => q - p).flatMap(v => settleTie(all.filter(i => s[i] === v), act));
  const out = []; let rank = 1;
  idx.forEach((i, pos) => {
    if(pos > 0 && s[i] < s[idx[pos - 1]]) rank = pos + 1;
    out.push({idx: i, score: s[i], rank});
  });
  return out;
}

/* iterative Tarjan SCCs over the beats-digraph (winner → loser) */
function tarjan(n, adj){
  const idx = new Array(n).fill(-1), low = new Array(n).fill(-1), onStk = new Array(n).fill(false);
  const stk = [], out = [];
  let counter = 0;
  for(let start = 0; start < n; start++){
    if(idx[start] !== -1) continue;
    const call = [{v: start, i: 0}];
    while(call.length){
      const frame = call[call.length - 1], v = frame.v;
      if(frame.i === 0){ idx[v] = low[v] = counter++; stk.push(v); onStk[v] = true; }
      if(frame.i < adj[v].length){
        const w = adj[v][frame.i++];
        if(idx[w] === -1) call.push({v: w, i: 0});
        else if(onStk[w]) low[v] = Math.min(low[v], idx[w]);
      } else {
        if(low[v] === idx[v]){
          const comp = []; let w;
          do { w = stk.pop(); onStk[w] = false; comp.push(w); } while(w !== v);
          out.push(comp);
        }
        call.pop();
        if(call.length){ const p = call[call.length - 1].v; low[p] = Math.min(low[p], low[v]); }
      }
    }
  }
  return out;
}

/* SCCs of size ≥ 3 (the intransitive knots), each with its 3-cycles enumerated */
export function loops(n, duels){
  const adj = Array.from({length: n}, () => []);
  const beats = new Set();
  for(const x of active(duels)){
    const l = other(x);
    adj[x.w].push(l); beats.add(x.w + '>' + l);
  }
  return tarjan(n, adj).filter(c => c.length >= 3).map(members => {
    const m = [...members].sort((a, b) => a - b);
    const tri = [];
    for(let i = 0; i < m.length; i++) for(let j = 0; j < m.length; j++) for(let k = 0; k < m.length; k++){
      if(i === j || j === k || i === k) continue;
      if(m[i] < m[j] && m[i] < m[k] &&                   // canonical start avoids rotations
         beats.has(m[i] + '>' + m[j]) && beats.has(m[j] + '>' + m[k]) && beats.has(m[k] + '>' + m[i]))
        tri.push([m[i], m[j], m[k]]);
    }
    return {members, triangles: tri};
  }).filter(loop => loop.triangles.length > 0 || loopCycle(loop.members, duels).length >= 3);
}

/* A deterministic, directly observed cycle for an SCC. Triangles are useful
   when they exist, but a four-or-more-item loop can have no three-cycle at all;
   callers that need to tag or re-duel edges must never invent one. */
export function loopCycle(members, duels){
  const allowed = new Set(members);
  const adjacency = new Map([...members].sort((a, b) => a - b).map(member => [member, []]));
  for(const duel of active(duels)){
    const l = other(duel);
    if(allowed.has(duel.w) && allowed.has(l)) adjacency.get(duel.w).push(l);
  }
  for(const next of adjacency.values()) next.sort((a, b) => a - b);
  const visit = (start, current, path, seen) => {
    for(const next of adjacency.get(current) || []){
      if(next === start && path.length >= 3) return path;
      if(seen.has(next)) continue;
      seen.add(next);
      const found = visit(start, next, [...path, next], seen);
      if(found) return found;
      seen.delete(next);
    }
    return null;
  };
  for(const start of [...members].sort((a, b) => a - b)){
    const found = visit(start, start, [start], new Set([start]));
    if(found) return found;
  }
  return [];
}

/* per rank-position 'settled' | 'mushy': settled iff every neighbour in the order
   was directly duelled AND the higher-ranked one won (spec §"Settled vs mushy") */
export function settledness(n, duels){
  const order = impliedOrder(n, duels);
  const act = active(duels);
  const provenAdj = pos => {                    // adjacency (pos, pos+1) proven?
    const a = order[pos].idx, b = order[pos + 1].idx;
    const dl = act.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    return !!dl && dl.w === a;                   // the earlier (higher-ranked) item must have won
  };
  return order.map((_, pos) => {
    const leftOk = pos === 0 || provenAdj(pos - 1);
    const rightOk = pos === order.length - 1 || provenAdj(pos);
    return leftOk && rightOk ? 'settled' : 'mushy';
  });
}

/* budget: full round-robin at n ≤ 7, else ~2.5n; minDuels enables "finish now" */
export const budget = n => n <= 7 ? n * (n - 1) / 2 : Math.ceil(2.5 * n);
export const minDuels = n => Math.min(budget(n), Math.ceil(1.5 * n));

/* the next pair to serve, or null. Information-driven priority tiers:
   (1) close an observed triangle (x>y, y>z, x–z unduelled) → the transitivity test;
   (2) unduelled pair adjacent in the current implied order;
   (3) unduelled pair with the smallest Copeland gap; (4) any unduelled pair.
   Deterministic: lowest-index pair wins within a tier. */
export function nextPair(n, duels, {force = false} = {}){
  const act = active(duels);
  if(!force && act.length >= budget(n)) return null;
  const dueled = new Set();
  for(const x of act) dueled.add(Math.min(x.a, x.b) + '-' + Math.max(x.a, x.b));
  const isUnd = (i, j) => !dueled.has(Math.min(i, j) + '-' + Math.max(i, j));
  let anyUnd = false;
  for(let i = 0; i < n && !anyUnd; i++) for(let j = i + 1; j < n; j++) if(isUnd(i, j)){ anyUnd = true; break; }
  if(!anyUnd) return null;

  const beats = new Map();                       // winner → Set(losers)
  for(const x of act){ const w = x.w, l = other(x); (beats.get(w) || beats.set(w, new Set()).get(w)).add(l); }
  let t1 = null;                                 // tier 1: triangle-closing
  for(const [x, losers] of beats) for(const y of losers){
    const yl = beats.get(y); if(!yl) continue;
    for(const z of yl){
      if(z === x || !isUnd(x, z)) continue;
      const pair = [Math.min(x, z), Math.max(x, z)];
      if(!t1 || pair[0] < t1[0] || (pair[0] === t1[0] && pair[1] < t1[1])) t1 = pair;
    }
  }
  if(t1) return t1;

  const order = impliedOrder(n, duels);          // tier 2: adjacent-in-order
  for(let pos = 0; pos < order.length - 1; pos++){
    const a = order[pos].idx, b = order[pos + 1].idx;
    if(isUnd(a, b)) return [Math.min(a, b), Math.max(a, b)];
  }

  const s = copeland(n, duels);                  // tier 3/4: smallest gap, ties → lowest [i,j]
  let best = null, bestDiff = Infinity;
  for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++){
    if(!isUnd(i, j)) continue;
    const diff = Math.abs(s[i] - s[j]);
    if(diff < bestDiff){ bestDiff = diff; best = [i, j]; }
  }
  return best;
}

/* One quotable verdict line, plus the ONE load-bearing figure inside it — the
   loop count when the order won't close, otherwise the duels still owed. Some
   states (a settled order, an empty line-up) turn on no number at all: `fig` is
   '' there, and the surface simply renders the line unmarked. `fig` always
   appears verbatim in `line`. */
/* `items` lets the line name what came first; it stays unnamed while two options share first place. */
export function verdictParts(order, settled, loopsFound, remainingBudget, items = null){
  if(loopsFound && loopsFound.length){
    const fig = loopsFound.length + ' loop' + (loopsFound.length === 1 ? '' : 's');
    return {line: 'No clean order. ' + fig + ': the comparisons used different criteria.', fig};
  }
  if(!order.length) return {line: 'Add options.', fig: ''};
  const first = items && order[1]?.rank > order[0].rank ? String(items[order[0].idx] ?? '') : '';
  if(settled && settled.length && settled.every(x => x === 'settled'))
    return first ? {line: first + ' comes first. ' + (remainingBudget > 0
        ? remainingBudget + (remainingBudget === 1 ? ' comparison remains.' : ' comparisons remain.')
        : 'Each option beat the one below it.'), fig: first} : {line: remainingBudget > 0
      ? 'All neighbours are compared. ' + remainingBudget + (remainingBudget === 1 ? ' comparison remains.' : ' comparisons remain.')
      : 'All neighbours are compared. The order follows from these comparisons.', fig: ''};
  const fig = remainingBudget > 0
    ? remainingBudget + ' more comparison' + (remainingBudget === 1 ? '' : 's') : '';
  const firm = fig ? ' ' + fig + ' can settle it.' : ' More comparisons can settle it.';
  const topSettled = settled && settled[0] === 'settled';
  if(topSettled && first) return {line: first + ' comes first so far. ' + (fig || 'More comparisons') + ' can settle the rest.', fig: first};
  return {line: (topSettled ? 'The top is settled. The middle is provisional.'
    : 'The order is provisional.') + firm, fig};
}

/* The plain line, unmarked — what a doc or a caller that only wants prose gets. */
export function verdictCopy(order, settled, loopsFound, remainingBudget){
  return verdictParts(order, settled, loopsFound, remainingBudget).line;
}

/* A link made by this page: 3 to 20 text contenders, duels between two of them with one the winner. Anything else is refused whole. */
const LINK_ITEMS_MAX = 20, LINK_DUELS_MAX = 2000;
export function readLinkState(h){
  if(!h || typeof h !== 'object' || Array.isArray(h)) return null;
  const {items, duels} = h;
  if(h.q !== undefined && (typeof h.q !== 'string' || h.q.length > 2000)) return null;
  if(!Array.isArray(items) || items.length < 3 || items.length > LINK_ITEMS_MAX) return null;
  if(!items.every(x => typeof x === 'string' && x.trim() && x.length <= 2000)) return null;
  if(!Array.isArray(duels) || duels.length > LINK_DUELS_MAX) return null;
  const n = items.length, at = i => Number.isInteger(i) && i >= 0 && i < n, out = [];
  for(const d of duels){
    if(!d || typeof d !== 'object' || Array.isArray(d) || !at(d.a) || !at(d.b) || d.a === d.b || (d.w !== d.a && d.w !== d.b)) return null;
    const x = {a: d.a, b: d.b, w: d.w};
    if(d.sup === true) x.sup = true;
    if(typeof d.tag === 'string') x.tag = d.tag.slice(0, 24);
    out.push(x);
  }
  return {q: h.q ?? '', items: items.slice(), duels: out, finished: h.finished === true};
}
