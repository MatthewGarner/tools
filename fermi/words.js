/* What Fermi says about its results: pure sentence and format helpers, no DOM, no random
   stream. app.js and the renderers import these so every surface prints a figure the
   same way and the sentences can be tested in node. */
import {fmt, sig, ratioStr, effDist, parseNum, readNumber, shareAbove, probAbove} from './engine.js';
export {shareAbove};

/* a probability, wherever it appears. Default, for a closed-form figure: tenths in both tails,
   whole percent between, and never a flat 0% or 100%. precision 'whole' is for a probability
   counted from the runs (estimate or cash flow), which cannot support tenths: whole percent from
   1% to 99%, "<1%" and ">99%" outside. */
export function pctProb(p, precision = 'tenths'){
  if(precision === 'whole'){
    if(!(p >= 0.01)) return '<1%';
    if(p > 0.99) return '>99%';
    return Math.round(p * 100) + '%';
  }
  if(!(p >= 0.001)) return '<0.1%';
  if(p > 0.999) return '>99.9%';
  return (p * 100).toFixed(p < 0.095 || p > 0.905 ? 1 : 0) + '%';
}
/* P(answer > T) as printed for an estimate summary. Exact: tenths in the tails, and "100%" where
   it is a certainty (a positive answer is above any threshold of zero or less). Counted: whole
   percent, so a count of 20,000 of 20,000 is ">99%", never "100%". */
export const probText = (summary, t) => summary.exact
  ? (t > 0 ? pctProb(probAbove(summary, t)) : '100%')
  : pctProb(probAbove(summary, t), 'whole');
/* A/B compare in words (engine.compareEstimates). comparePct is null where a percentage would be the wrong thing to say:
   the two answers are always equal, or one side wins every time by construction. */
export function comparePct(c){
  if(!c || c.equal === 1 || c.exact && (c.above === 0 || c.above === 1)) return null;
  return pctProb(c.above, c.exact ? 'tenths' : 'whole');   // tenths only from the closed form
}
export function compareSentence(c){
  if(!c) return '';
  if(c.equal === 1) return 'A and B give the same answer. Change an input in one of them to compare.';
  const pct = comparePct(c);
  return pct ? 'B exceeds A in ' + pct + ' of runs.' : c.above ? 'B exceeds A in every run.' : 'B never exceeds A.';
}
export const COMPARE_NOTE = 'An input with the same name, range and shape in A and B is the same unknown, so it takes the same value in both.';
/* IRR, wherever it appears: one decimal place */
export const pctOne = v => v == null ? '—' : (v < 0 ? '−' : '') + (Math.abs(v) * 100).toFixed(1) + '%';

/* the shape a range is really sampled with, in words */
export function shapeLabel(dist, lo, hi){
  const d = effDist(dist, lo, hi);
  if(dist === 'logn' && d !== 'logn') return 'normal (log-normal needs a range that stays on one side of zero)';
  return d === 'logn' ? 'log-normal' : d === 'uni' ? 'uniform (full range)' : 'normal';
}

/* a solved stretch: two figures, and a factor below 1 is a shrink */
export function stretchLabel(r){
  if(r.kind !== 'mult') return 'shifted ' + (r.delta >= 0 ? '+' : '−') + fmt(Math.abs(r.delta));
  const f = r.factor;
  const text = f >= 2 ? sig(f, 2)
    : f > 1 ? ratioStr(f)
    : f > 0.5 && f < 1 ? String(Number((1 - Number((1 - f).toPrecision(2))).toFixed(12)))
    : sig(f, 2);
  return '×' + text + (f < 1 ? ' shrink' : ' stretch');
}

/* Sampled money prints to one shared step per group of figures (NPV P10/P50/P90; equity NPV
   likewise): a tenth of the power of ten of the largest magnitude, so 80,100 sets a step of 1,000
   and the trio reads "−51k", "+15k", "+80k". No figure is printed finer than the noise under it. */
export function moneyStep(values){
  const big = Math.max(...values.map(Math.abs));
  return big > 0 && isFinite(big) ? Math.pow(10, Math.floor(Math.log10(big)) - 1) : 1;
}
export function moneyTrio(values, step = moneyStep(values)){
  return values.map(v => {
    const r = Math.round(Math.abs(v) / step) * step;         // magnitude first: a tiny negative is a plain 0, never "−0"
    return r === 0 ? '0' : (v < 0 ? '−' : '+') + fmt(Number(r.toPrecision(12)));
  });
}

/* The cash-flow method line: timing convention, the shape each period actually uses, and
   how the periods are linked. `periods` are the entered rows (numeric lo/hi). The chart
   comes from the first bandN of the n runs. */
export function cashflowMethod(spec, horizon, n, bandN = n){
  const groups = {'normal': [], 'log-normal': [], 'fixed': []};
  spec.periods.forEach((p, t) => {
    const lo = Math.min(p.lo, p.hi), hi = Math.max(p.lo, p.hi);
    groups[lo === hi ? 'fixed' : lo > 0 || hi < 0 ? 'log-normal' : 'normal'].push('t' + t);
  });
  const shapes = Object.entries(groups).filter(([, ts]) => ts.length).map(([k, ts]) => k + ': ' + ts.join(', '));
  return 'Flows arrive at the end of each period, so t0 is not discounted. Shapes (log-normal, mirrored for money out; normal if a range reaches zero): ' +
    shapes.join('; ') + '. ' + linkMethod(spec.link) + ' ' + n.toLocaleString('en-GB') + ' runs with a fixed seed' +
    (bandN < n ? '. The chart uses the first ' + bandN.toLocaleString('en-GB') + ' runs' : '') + '.';
}

/* ---------- linked periods ---------- */
const LINK_WORDS = {none: 'independent', partly: 'partly linked', full: 'fully linked'};
export const linkWords = link => LINK_WORDS[link] || LINK_WORDS.none;
function linkMethod(link){
  if(!link) return 'The periods are sampled independently.';
  return 'The periods are ' + linkWords(link) + ': money-in periods move together, and so do money-out periods (correlation ' +
    (link === 'full' ? '1' : '0.5') + ').';
}
/* what each choice would show (cashflow.js linkReading), in one line; '' when there is nothing to link */
export function linkLine(reading, {framing, grain, horizon}){
  if(!reading) return '';
  if(framing !== 'runway')
    return 'Chance NPV is above zero: ' + reading.map(x => pctProb(x.pPos, 'whole') + ' ' + linkWords(x.key)).join(', ') + '.';
  const when = ({p10, p90}) => p10 === null ? 'after ' + horizon : Math.round(p10) + ' to ' + (p90 === null ? 'after ' + horizon : Math.round(p90));
  return 'Cash runs out, P10 to P90: ' + grain + ' ' + reading.map(x => when(x.period) + ' ' + linkWords(x.key)).join(', ') + '.';
}

/* ---------- the sensitivity bars: who is the top driver ---------- */
export const TIE = 0.02;                       // shares within 2 points of the top share are a tie
export function topDrivers(sens){
  if(!sens.length) return [];
  const top = sens[0].share;
  return sens.filter(s => top - s.share <= TIE + 1e-9).map(s => s.name);
}
const nm = n => n.replace(/_/g, ' ');
export function joinNames(names){
  const l = names.map(nm);
  return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
}
/* ONE dominance rule, for the hint, the tree headline, the Markdown and the pour verdict: an
   input dominates when its share is above one half and it is not tied at the top. */
export const DOMINANT = 0.5;
export function dominantDriver(sens){
  if(!sens.length) return null;
  return sens[0].share > DOMINANT && topDrivers(sens).length === 1 ? sens[0].name : null;
}
const NO_ONE = 'No single input dominates. The spread comes from several inputs. Tighten the top two together.';
export function leverHint(sens, fullLabel){
  const dom = dominantDriver(sens);
  if(dom === null) return NO_ONE;
  const lead = 'Each bar shows the share of the spread from that input. The figure after the arrow is the spread if you know that input exactly. ';
  return lead + 'Pin ' + nm(dom) + ' and the spread falls from ' + fullLabel + ' to ' + sens[0].label + '. Research it first.';
}
export function treeHeadline(sens, fullLabel){
  if(!sens.length) return 'Give the inputs ranges to see what drives the spread.';
  const dom = dominantDriver(sens);
  if(dom === null) return 'No single input dominates. The inputs share the spread.';
  return 'Research ' + nm(dom) + ' first. Pinning it cuts the spread from ' + fullLabel + ' to ' + sens[0].label + '.';
}
export function leverLine(sens, fullLabel){
  const top = sens[0], names = topDrivers(sens);
  if(dominantDriver(sens) === null && names.length > 1)
    return 'No single input dominates. ' + joinNames(names) + ' are level at the top. Knowing any one of them exactly shrinks the spread the most.';
  return 'Biggest lever: ' + nm(top.name) + '. Knowing it exactly shrinks the spread from ' + fullLabel + ' to ' + top.label + '.';
}

/* ---------- statements about the answer ---------- */
/* P10 to P90 holds four runs in five; the sentence says so and claims no more */
export function verdictSentence(p10, p50, p90, unit){
  return '“About ' + p50 + (unit ? ' ' + unit : '') + '. 4 runs in 5 give a value between ' + p10 + ' and ' + p90 + '.”';
}
/* the middle figure is a best guess only while there is one answer to guess at */
export const p50Name = split => split ? 'middle run' : 'median';
/* A divisor that takes both signs (engine.divisorCrossings): the quotient flips sign and has no limit at zero. A smaller
   side of 10% or more replaces the verdict (sentence); 0.5% to 10% adds a note under the results. Several: the sentence
   names the worst, the rest become notes. */
const crossPct = share => share >= 0.1 ? Math.round(share * 100) + '%' : sig(share * 100, 2) + '%';
export function divisorCaution(crossings){
  const small = c => Math.min(c.negative, c.positive);
  const ranked = (crossings || []).filter(c => small(c) >= 0.005).sort((a, b) => small(b) - small(a));
  const noteFor = c => c.text + ' is a divisor that crosses zero. It is below zero in ' + crossPct(c.negative) + ' of runs and above zero in ' +
    crossPct(c.positive) + '. The quotient has no limit near zero, so the tails are less certain than they look.';
  if(!ranked.length || small(ranked[0]) < 0.1) return {sentence: null, notes: ranked.map(noteFor)};
  const [worst, ...others] = ranked, below = Math.round(worst.negative * 100);
  return {
    sentence: '“There is no single answer. ' + worst.text + ' is below zero in ' + below + '% of runs and above zero in ' + (100 - below) +
      '%. The result changes sign and has no limit where the divisor is zero.”',
    notes: others.map(noteFor)};
}
/* a caution as plain sentences; with a variant name (compare mode), each line says whose it is */
export const cautionLines = (c, v) => [c?.sentence?.replace(/[“”]/g, ''), ...(c?.notes || [])].filter(Boolean).map(t => v ? 'Variant ' + v + ': ' + t : t);
/* "already at even odds" is about P(>T) being within 2 points of 50%, not how near T is to P50.
   Takes an estimate summary (exact or counted) or, for plain arrays, a sorted sample. */
export function evenOdds(src, t){
  const p = Array.isArray(src) || ArrayBuffer.isView(src) ? shareAbove(src, t) : probAbove(src, t);
  return Math.abs(p - 0.5) <= 0.02;
}

/* ---------- notes under the results ---------- */
export function invalidNote(invalid, N){
  if(!(invalid > 0)) return '';
  const share = invalid / N * 100;
  const pct = share < 0.1 ? '<0.1%' : sig(share, 2) + '%';
  return invalid.toLocaleString('en-GB') + ' of ' + N.toLocaleString('en-GB') + ' runs (' + pct +
    ') gave invalid results and are not counted' + (invalid > N * 0.01 ? '. A range probably crosses zero.' : '.');
}
export function unmeasuredNote(names){
  return 'No bar for ' + names.map(nm).join(', ') + '. Pinning ' + (names.length > 1 ? 'either one' : 'it') +
    ' leaves too few valid runs to measure.';
}
const additive = n => n.t === 'neg' || (n.t === 'bin' && (n.op === '+' || n.op === '-' || additive(n.l) || additive(n.r)));
/* a product that underflows shows as 0; say so (only where a zero cannot be a real answer) */
export function underflowNote(sorted, ranges, ast){
  if(!sorted.length || sorted[0] !== 0 || additive(ast)) return '';
  for(const k of Object.keys(ranges)){ const [a, b] = ranges[k]; if(Math.min(a, b) <= 0 && Math.max(a, b) >= 0) return ''; }
  return 'Part of the answer is too small for the computer to store, so it shows as 0. Rescale the inputs (for example, use millions instead of units).';
}
export function arithmeticSentence(v){
  return isFinite(v)
    ? 'This formula is only arithmetic. It gives ' + fmt(v) + '. Use a name (for example attendees) to make it an estimate.'
    : 'This formula is only arithmetic, and it does not give a number (division by zero, or a result that is too large). Check the formula.';
}
const describe = (side, text) => {
  const t = text.trim();
  return t ? side + ' box “' + (t.length > 24 ? t.slice(0, 23) + '…' : t) + '” cannot be read' : side + ' box empty';
};
export function waitingMessage(entries){
  const items = [];
  for(const e of entries){
    const bad = [];
    if(!isFinite(parseNum(e.lo))) bad.push(describe('low', e.lo));
    if(!isFinite(parseNum(e.hi))) bad.push(describe('high', e.hi));
    if(bad.length) items.push(e.name + ' (' + bad.join(', ') + ')');
  }
  return 'Waiting for ranges: ' + items.join('; ') + '.';
}
/* “3m” is three million; if m is also an input, that may not be what was meant */
export function suffixWarnings({toks, ranges, varNames}){
  const clash = suf => varNames.some(v => v.toLowerCase() === suf.toLowerCase());
  const out = [];
  const add = t => { if(!out.includes(t)) out.push(t); };
  for(const tk of toks) if(tk.t === 'num' && tk.suf && clash(tk.suf))
    add('“' + tk.text + '” in the formula reads as ' + magnitude(tk.text) + ', and ' + tk.suf.toLowerCase() +
      ' is also an input here. Write ' + tk.text.slice(0, -1) + ' * ' + tk.suf.toLowerCase() + ' for a product.');
  for(const r of ranges) for(const text of [r.lo, r.hi]){
    const n = readNumber(text);
    if(n && n.suffix && clash(n.suffix))
      add('“' + text.trim() + '” in the range of ' + r.name + ' reads as ' + magnitude(text.trim()) + ', and ' +
        n.suffix.toLowerCase() + ' is also an input here.');
  }
  return out;
}
const SUFFIX_WORD = {k: 'thousand', m: 'million', b: 'billion', t: 'trillion'};
const magnitude = text => text.replace(/\s*([kmbt])(\s*[£$€]?)$/i, (_, suf, sign) => sign.trim() + ' ' + SUFFIX_WORD[suf.toLowerCase()]);

/* ---------- shapes ---------- */
export const rangeAria = (name, side, dist) => name + ' ' + side + ' (' + (dist === 'uni' ? 'full range' : '90% interval') + ')';
export function distOverrideNotes(varNames, ranges, dists){
  return varNames.filter(n => dists[n] === 'logn' && effDist('logn', Math.min(...ranges[n]), Math.max(...ranges[n])) !== 'logn')
    .map(n => nm(n) + ' is set to log-normal but its range reaches zero, so it runs as normal.');
}
/* what the estimate page's method line says: the shape each range really uses */
export function estimateMethod(varNames, ranges, dists, n, exact = false){
  const counts = new Map();
  for(const v of varNames){
    const [a, b] = ranges[v], d = effDist(dists[v], Math.min(a, b), Math.max(a, b));
    const k = a === b ? 'fixed' : d === 'logn' ? 'log-normal' : d === 'uni' ? 'uniform (full range)' : 'normal';
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const order = ['log-normal', 'normal', 'uniform (full range)', 'fixed'];
  const runs = exact ? '. Exact percentiles. Histogram of ' + n.toLocaleString('en-GB') + ' samples.'
    : '. ' + n.toLocaleString('en-GB') + ' samples, good to 2 figures.';
  // every range log-normal is the usual case, and the plain sentence is then true as it stands
  if(counts.size === 1 && counts.has('log-normal')) return 'Log-normal fit to each 90% range' + runs;
  return 'Fit to each range: ' + order.filter(k => counts.has(k)).map(k => counts.get(k) + ' ' + k).join(', ') + runs;
}
/* "nothing plausible" says how far the solver looked */
export function nothingPlausible(dir, t, cap){
  return 'No plausible change ' + (dir < 0 ? 'keeps the answer under ' : 'gets the answer to ') + t +
    '. The search went as far as ' + cap + ' half-widths of stretch, on one input or two together.';
}
