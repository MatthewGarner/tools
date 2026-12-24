/* What each uncertain input is worth finding out: how much better the decision does on average when that one input is
   known exactly before choosing (the expected value of partial perfect information). Pure, no simulation.
   Objective: the tree's own, the highest expected value or the lowest for `min:`. Units: the payoff's.
   Method: cut the input's range into thin slices. In each, compare the best choices for that value, here and at any later
   decision, with keeping the choices made at the averages. Every other input stays at its average, which is exact for
   independent inputs while the probabilities sum to one. Where they have to be scaled to do so it is close, not exact.
   Limits: one input at a time, learned perfectly and at no cost. Two inputs known together can be worth more than their sum. */
import {evalDet} from './engine.js';
import {probabilityMean, rangeLaw} from '../assets/averages.js';
import {normCdf} from '../assets/normal.js';

/* The slices: each has the probability of falling in it and the average value within it, so the slices average exactly what
   the range does. The two ends take everything beyond four standard deviations. */
const EDGES = [-Infinity, ...Array.from({length: 161}, (_, i) => -4 + i * .05), Infinity];
const cdf = z => z === -Infinity ? 0 : z === Infinity ? 1 : normCdf(z);
const density = z => Number.isFinite(z) ? Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) : 0;
export function slices({lo, hi}, isProb = false){
  const {sign, mu, sg} = rangeLaw({lo, hi}, isProb), scale = sign * Math.exp(mu + sg * sg / 2), lean = sign * sg, out = [];
  for(let i = 1; i < EDGES.length; i++){
    const from = EDGES[i - 1], to = EDGES[i], weight = cdf(to) - cdf(from);
    if(!(weight > 0)) continue;
    const x = sign ? scale * (cdf(to - lean) - cdf(from - lean)) / weight : mu + sg * (density(from) - density(to)) / weight;
    out.push({x: isProb ? Math.min(1, Math.max(0, x)) : x, weight});
  }
  return out;
}

/* Under one time in a hundred, an answer that changes the choice is not worth listing. */
export const SELDOM = .01;

/* {ranged, list}: how many inputs are ranges, and those worth finding out, the most valuable first. Each entry is
   {kind: 'prob'|'value', line, label, option, worth, changes}; `changes` is the chance that the answer changes a choice. */
export function worthFinding(model){
  const {root} = model, none = {ranged: 0, list: []};
  if(!root || root.kind !== 'decision' || root.children.length < 2) return none;
  const choices = new Map(), base = evalDet(model, undefined, undefined, null, {record: choices}), {values} = base, rec = root.children.indexOf(base.rec);
  if(rec < 0 || !values.every(Number.isFinite)) return none;
  const sign = model.min ? -1 : 1, best = list => sign * Math.max(...list.map(v => sign * v));
  const owner = new Map();
  root.children.forEach((c, i) => (function own(n){ owner.set(n, i); n.children.forEach(own); })(c));
  const known = {values, owner};
  let ranged = 0;
  const list = [];

  function look(node, parent, option, kind){
    const isProb = kind === 'prob', range = isProb ? node.p : node.value;
    if(!range || range === 'rest' || !(range.hi > range.lo)) return;
    ranged++;
    let cut = slices(range, isProb), mayBend = false;
    if(isProb){
      const others = parent.children.reduce((sum, c) => sum + (c !== node && c.p && c.p !== 'rest' ? probabilityMean(c.p) : 0), 0);
      if(parent.children.some(c => c.p === 'rest')) mayBend = cut.at(-1).x + others > 1;
      else cut = cut.map(({x, weight}) => ({x: x + others > 0 ? x / (x + others) : 0, weight}));   // with no remainder branch, its share of the total
    }
    const at = x => {
      const over = new Map([[node, x]]), args = isProb ? [over, new Map()] : [new Map(), over];
      const free = best(evalDet(model, ...args, known).values), kept = evalDet(model, ...args, known, {held: choices}).values;
      return {free, kept};
    };
    const changed = ({free, kept}, option) => sign * (free - kept[option]) > 1e-9 * Math.max(1, Math.abs(free), Math.abs(kept[option]));
    /* The gain bends one way only: if it is nothing at both ends it is nothing between them. */
    if(!mayBend && !changed(at(cut[0].x), rec) && !changed(at(cut.at(-1).x), rec)) return;
    let total = 0, informed = 0, changes = 0;
    const kept = values.map(() => 0), looks = cut.map(({x}) => at(x));
    cut.forEach(({weight}, k) => {
      total += weight; informed += weight * looks[k].free;
      looks[k].kept.forEach((v, i) => { kept[i] += weight * v; });
    });
    /* what is chosen without knowing: the best over the whole range, which a scaled chance can make another option than at its average */
    const settled = best(kept), without = kept[rec] === settled ? rec : kept.indexOf(settled);
    cut.forEach(({weight}, k) => { if(changed(looks[k], without)) changes += weight; });
    const worth = sign * (informed - settled) / total;
    if(worth > 0 && changes / total >= SELDOM) list.push({kind, line: node.srcLine, label: node.label, option: root.children[option].label, worth, changes: changes / total});
  }
  root.children.forEach((c, i) => (function walk(node, parent){
    look(node, parent, i, 'prob'); look(node, parent, i, 'value');
    node.children.forEach(child => walk(child, node));
  })(c, root));
  list.sort((a, b) => b.worth - a.worth || a.line - b.line);
  return {ranged, list};
}
