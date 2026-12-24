/* The inverse of parse.js, plus moving a range to a new average.
   Pure, no DOM. The priced-insistence slider's variable is an input's AVERAGE; committing it
   must move the stated 90% interval to that average WITHOUT collapsing its width (that
   would silently change the MC verdict). Round-trip guaranteed by test: parse(format(...)) ≈ input. */
import {rangeMean, probabilityMean} from './engine.js';

/* number → "1.05M" / "-150k" / "250"; parseMoney reads it back.
   Up to 6 mantissa decimals (stripped) keeps the round-trip error negligible for a slider. */
export function formatMoney(v){
  if(!isFinite(v)) return '0';
  if(v === 0) return '0';
  const neg = v < 0 ? '-' : '';
  const a = Math.abs(v);
  const [suf, div] = a >= 1e9 ? ['B', 1e9] : a >= 1e6 ? ['M', 1e6] : a >= 1e3 ? ['k', 1e3] : ['', 1];
  const mant = (a / div).toFixed(6).replace(/\.?0+$/, '');
  return neg + mant + suf;
}

/* probability → "0.6" — a plain decimal parseP reads as {lo,hi}; display clamped to [0,1]. */
export function formatP(v){
  const c = Math.min(1, Math.max(0, v));
  return c.toFixed(6).replace(/\.?0+$/, '') || '0';
}

/* {lo,hi} → DSL text: a point renders as one number, a range as "lo to hi" (parseMoney reads
   " to " for any sign; a dash range is only valid for non-negatives, so " to " is the safe form). */
export function formatRange(range, isProb = false){
  const f = isProb ? formatP : formatMoney;
  return range.lo === range.hi ? f(range.lo) : f(range.lo) + ' to ' + f(range.hi);
}

/* Move an interval so that its AVERAGE is `mean`: the figure the slider shows and the recommendation uses. A point stays a
   point.
   - An amount above zero moving to another amount above zero is scaled: it keeps its ± in proportion and cannot go negative.
     An amount below zero is the mirror image, here and in the next rule.
   - Any other amount slides at its own width. If that carries it above zero it becomes log-normal, whose average is not its
     middle, so the low end is solved for.
   - A probability slides at its own width too, giving some up only against 0 or 100%. Its average must land exactly where
     the drag ended, or the commit could cross back over the flip the drag had just crossed (Fable C-1). */
export function shiftRange(range, mean, isProb = false){
  const {lo, hi} = range, width = hi - lo, average = isProb ? probabilityMean : rangeMean;
  if(isProb) mean = Math.max(0, Math.min(1, mean));
  if(!width || isProb && (mean === 0 || mean === 1)) return {lo: mean, hi: mean};
  const now = average(range);
  if(Math.abs(now - mean) <= 1e-9 * Math.max(Math.abs(lo), Math.abs(hi))) return {lo, hi};
  /* the input whose range `at(x)` averages `mean`, for an average that rises with x */
  const solve = (at, a, b) => {
    for(let k = 0; k < 60; k++){ const m = (a + b) / 2; if(average(at(m)) < mean) a = m; else b = m; }
    return at((a + b) / 2);
  };
  const slid = low => ({lo: low, hi: isProb ? Math.min(1, low + width) : low + width});
  if(isProb){
    if(mean <= average(slid(0))) return solve(high => ({lo: 0, hi: high}), 0, width);
    return solve(slid, 0, 1);
  }
  if(mean < 0){ const m = shiftRange({lo: -hi, hi: -lo}, -mean); return {lo: -m.hi, hi: -m.lo}; }
  const least = width / (Math.exp(5) - 1);   // below this low end (a ratio above e^5) a log-normal average rises again
  if(lo > 0 && mean > 0) return {lo: lo * mean / now, hi: hi * mean / now};
  if(mean <= width / 2) return {lo: mean - width / 2, hi: mean + width / 2};
  return solve(slid, least, mean);
}

/* ---------- priced-insistence copy (B3) ----------
   Pure text builders — no DOM, no engine calls. tree/app.js supplies the numbers (the nearest
   flip boundary inside the slider's track, and — only when there is none — whether one exists
   further out via engine.js's hingesBeyondTrack) computed from flipAlong/sliderExtent; these
   functions only turn numbers into the house copy pattern, so they're unit-testable with plain
   numbers and no tree fixture at all. */

const pct = v => {
  const r = Math.round(v * 1000) / 10;   // one decimal, e.g. "62.5%"; whole numbers drop the .0
  return (Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)) + '%';
};
const points = (a, b) => {
  const d = Math.round(Math.abs(a - b) * 1000) / 10;
  return (Number.isInteger(d) ? d.toFixed(0) : d.toFixed(1)) + (d === 1 ? ' point' : ' points');
};
/* An amount in the tree's own unit: £, $ and € go in front, any other unit after. `size` writes the number. */
export const amountIn = (unit = '£', size) => v => (v < 0 ? '−' : '') + (/^[£$€]$/.test(unit) ? unit + size(Math.abs(v)) : size(Math.abs(v)) + ' ' + unit);
/* two ends of a range; a unit that goes after is written once */
export const spanIn = (unit = '£', size) => (a, b, join) => {
  const low = amountIn(unit, size)(a);
  return (/^[£$€]$/.test(unit) ? low : low.slice(0, -unit.length - 1)) + join + amountIn(unit, size)(b);
};
const priceMoney = (v, currency) => amountIn(currency, formatMoney)(v);

/* {winnerLabel, kind, label, currency, x, boundary, hingesBeyond, trackLo, trackHi} →
   the two-sided priced-insistence line (I1/I4). `boundary` is the nearest flip inside the
   input's track (null when none was found there); `hingesBeyond` — consulted only when
   boundary is null — is the far boundary hingesBeyondTrack found (or null), distinguishing
   "never hinges" from "hinges, but only past a plausible value" (a probability's track IS
   [0,1] already, so that case can only arise for a money value). */
export function pricedCopy({winnerLabel, kind, label, currency = '£', x, boundary, hingesBeyond, trackLo, trackHi}){
  const isProb = kind === 'prob';
  const noun = isProb ? 'odds' : 'payoff';
  if(boundary === null || boundary === undefined){
    if(hingesBeyond !== null && hingesBeyond !== undefined){
      const bound = hingesBeyond > x ? trackHi : trackLo;
      const boundStr = isProb ? pct(bound) : priceMoney(bound, currency);
      return `The ${noun} of ${label} must go past ${boundStr} to change the call. That is outside the range explored.`;
    }
    return `With these numbers, the call does not depend on ${label}'s ${noun}.`;
  }
  // "its" when the winner is exploring its OWN field (avoids "Submit bid holds until Submit bid's…")
  const subject = winnerLabel === label ? 'its ' + noun : 'the ' + noun + ' of ' + label;
  const plural = isProb ? '' : 's';
  const gap = Math.abs(boundary - x);
  const eps = isProb ? 5e-4 : Math.max(Math.abs((trackHi ?? 0) - (trackLo ?? 0)) * 1e-3, 1);
  if(gap <= eps){   // the current value sits ON the flip — no honest distance to quote
    return `${winnerLabel}: ${subject} ${isProb ? 'are' : 'is'} at the flip point. A small change in either direction changes the call.`;
  }
  const cross = boundary > x ? 'rise' + plural + ' above' : 'fall' + plural + ' below';
  const xStr = isProb ? pct(boundary) : priceMoney(boundary, currency);
  const dist = isProb ? points(boundary, x) : priceMoney(gap, currency);
  return `${winnerLabel} stays the best option until ${subject} ${cross} ${xStr}. That is ${dist} from the current value.`;
}

/* The at-rest honesty seam (I-6): whenever the pick at average values differs from the
   settled MC policy's (possible only where ranged probabilities are scaled to sum to one: engine.js evalDet), a PERSISTENT line says so — never claims the MC verdict flipped, only that
   the two stories currently disagree. Empty string ⇒ nothing to show (they agree, or there's no
   decision to compare). */
export function seamCopy(detLabel, mcLabel){
  if(!detLabel || !mcLabel || detLabel === mcLabel) return '';
  return `At average values, ${detLabel} is ahead. Across the full ranges, ${mcLabel} is ahead.`;
}

// A real flip can be closer than 0.005 to 0, 1 or another boundary.
// Keep two decimals normally. At a collision retain two significant digits
// of the gap so the displayed interval remains possible.
export function flipProbability(value, neighbours = []){
  const rounded = value.toFixed(2);
  const collisions = [0, 1, ...neighbours].filter(v => v !== value && v.toFixed(2) === rounded);
  if(!collisions.length) return rounded;
  const gap = Math.min(...collisions.map(v => Math.abs(value - v)));
  const places = 1 - Math.floor(Math.log10(gap));
  return places > 17 ? String(value) : String(Number(value.toFixed(places)));
}

/* The printed words for one probability flip (TR-8): every stretch of [0,1] where the call differs
   from the base recommendation, e.g. "flips if p(X) < 0.08 or > 0.48". A stretch touching 0 or 1
   is open-ended; one in the middle reads "between a and b". `regions` comes from engine.js's
   evaluate(); a lone boundary reads exactly as it always did. */
export function flipCopy(f){
  /* a probability above 1 or below 0 is not a flip: a region (or a lone threshold) outside [0, 1] is left out, and with
     nothing left there is nothing to print */
  const all = f.regions || [];
  const regions = all.filter(r => r.to > 0 && r.from < 1);
  if(all.length && !regions.length) return null;
  const borders = regions.flatMap(r => [r.from, r.to]);
  const t = v => flipProbability(v, borders);
  const parts = regions.map(r => r.from <= 0 ? '< ' + t(r.to) : r.to >= 1 ? '> ' + t(r.from) : 'between ' + t(r.from) + ' and ' + t(r.to));
  if(!parts.length && !(f.threshold > 0 && f.threshold < 1)) return null;
  const text = parts.length ? parts.join(' or ') : f.direction + ' ' + t(f.threshold);
  return 'flips if p(' + f.label + ') ' + text;
}

/* A counted share of simulations as whole percent (TR-10): 1% to 99% as the nearest whole number,
   "<1%" and ">99%" outside, so a share that is not none or all never prints a flat 0% or 100%.
   `certain` is true only when nothing in the comparison is uncertain (both options point-valued),
   where none or all really is none or all. */
export function sharePct(share, certain){
  if(certain && share === 1) return '100%';
  if(certain && share === 0) return '0%';
  const n = share * 100;
  if(n < 1) return '<1%';
  if(n > 99) return '>99%';
  return Math.round(n) + '%';
}

/* A sampled P10/P90 pair printed on ONE shared step: one hundredth of the power of ten of the larger
   magnitude (1.56M -> step 10k), so neither end claims more digits than the spread supports. A value
   that rounds to zero is zero. Expected values are exact and keep the house three significant figures. */
export function sharedStep(a, b){
  const m = Math.max(Math.abs(a), Math.abs(b));
  if(!(m > 0)) return [0, 0];
  const step = Math.pow(10, Math.floor(Math.log10(m)) - 2);
  const r = v => { const x = Math.round(v / step) * step; return x === 0 ? 0 : x; };
  return [r(a), r(b)];
}

/* Markdown: one escaping rule, identical in Bets, Tree and Paths (each keeps its own copy): a backslash before each of
   \ | * _ ` [ ] < >, a newline as a space, and no HTML entities. */
export const mdEscape = value => String(value == null ? '—' : value).replace(/\r?\n/g, ' ').replace(/[\\|*_`[\]<>]/g, '\\$&');
