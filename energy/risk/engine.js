/* Pure engine: deterministic quantile-grid merchant (lognormal default + normal tail-check),
   payoff transforms per archetype, fee-clean trade decomposition, verdicts.
   Every number the UI quotes is defined here and only here.
   The lo..hi → sampler maths lives in assets/series.js (rangeSampler) since
   /cycles became its 4th consumer; fermi migrates when next touched. */
import {quantile, fmt, Z90} from '../../assets/series.js';
import {fmtShown} from '../../assets/energy-number-form.js';
import {rangeQuantile} from '../../assets/quantile-grid.js';
export {Z90};

/* the n grid points, ascending. seed is accepted and ignored (no randomness remains). */
export function draws(lo, hi, dist, seed, n){
  const q = rangeQuantile(lo, hi, dist);
  return Array.from({length: n}, (_, i) => q((i + 0.5) / n));
}

/* pay = what you receive; pay0 = the fee-free transform (risk terms only);
   bindAt = the threshold whose P(m < bindAt) is the row's headline probability */
export function payoffs(kind, p){
  if(kind === 'merchant') return {pay: m => m, pay0: m => m, fee: 0, bindAt: null};
  if(kind === 'floor'){
    const {level: F, share, fee} = p;
    const pay0 = m => m <= F ? F : F + share * (m - F);
    /* a 0% share is a constant payment: it does not "bind" in some years, so there is no probability to report */
    return {pay: m => pay0(m) - fee, pay0, fee, bindAt: share > 0 ? F : null};
  }
  if(kind === 'toll'){
    const {fixed: T, fee} = p;
    /* the toll beats merchant when T - fee > m; markers drawn at the toll level stay at T */
    return {pay: () => T - fee, pay0: () => T, fee, bindAt: T - fee};
  }
  const {premium, attach: A, limit: L} = p;
  const pay0 = m => m + Math.min(Math.max(0, A - m), L);
  /* a limit of 0 can never pay: no probability to report */
  return {pay: m => pay0(m) - premium, pay0, fee: premium, bindAt: L > 0 ? A : null};
}

export function simulate(model, {seed = 1, n = 10000} = {}){
  if(!model || !model.merchant) return null;
  const {lo, hi} = model.merchant;
  const mA = draws(lo, hi, 'logn', seed, n);   // primary: lognormal quantile grid (normal when lo <= 0)
  const mB = draws(lo, hi, 'norm', seed, n);   // tail-shape check: normal quantile grid
  const tailCheck = lo > 0;                    // at lo <= 0 the lognormal is impossible: mA IS the normal
  const mSorted = Float64Array.from(mA).sort();
  const rows = [{kind: 'merchant', label: 'Merchant', srcLine: model.merchant.srcLine,
    params: {}, p10: quantile(mSorted, .1), p50: quantile(mSorted, .5), p90: quantile(mSorted, .9),
    sorted: mSorted, bind: null, trade: null}];

  for(const s of model.structures){
    const {pay, pay0, fee, bindAt} = payoffs(s.kind, s.params);
    const sorted = Float64Array.from(mA, pay).sort();
    let bind = null;
    if(bindAt !== null){
      const frac = arr => arr.reduce((c, m) => c + (m < bindAt ? 1 : 0), 0) / n;
      const pA = frac(mA), pB = frac(mB);
      bind = tailCheck
        ? {p: pA, lo: Math.min(pA, pB), hi: Math.max(pA, pB), sensitive: Math.abs(pA - pB) > 0.05, tailCheck}
        : {p: pA, lo: pA, hi: pA, sensitive: null, tailCheck};
    }
    let up = 0, down = 0;
    let deltas = new Array(n);
    for(let i = 0; i < n; i++){
      const d0 = pay0(mA[i]) - mA[i];
      if(d0 < 0) up -= d0; else down += d0;
      deltas[i] = pay(mA[i]) - mA[i];
    }
    deltas = Float64Array.from(deltas).sort();
    rows.push({kind: s.kind, label: s.label, srcLine: s.srcLine, params: s.params,
      p10: quantile(sorted, .1), p50: quantile(sorted, .5), p90: quantile(sorted, .9),
      sorted, bind,
      trade: {upsideSold: up / n, downsideBought: down / n, fees: fee,
        typicalDelta: quantile(deltas, .5), worstDelta: quantile(sorted, .1) - rows[0].p10}});
  }

  /* shared axis: clamp to the P0.2–P99.8 band so a lognormal tail can't
     squeeze every row into the left half of the plot */
  const min = Math.min(...rows.map(r => quantile(r.sorted, .002)));
  const max = Math.max(...rows.map(r => quantile(r.sorted, .998)));
  const BINS = 64;
  for(const r of rows){
    const bins = new Array(BINS).fill(0);
    for(const v of r.sorted)
      bins[Math.max(0, Math.min(BINS - 1, Math.floor((v - min) / (max - min || 1) * BINS)))]++;
    const peak = Math.max(...bins) || 1;
    r.ribbon = bins.map(b => b / peak);
  }
  return {rows, min, max, n};
}

export function fmtUnit(v, unit){
  /* a negative amount is −£30, never £−30 */
  if(v < 0 && Math.abs(v) >= 1e-9) return '−' + fmtUnit(-v, unit);
  let m = String(unit).match(/^([£$€])(.*)$/);
  /* a "£k/…" unit already says thousands: from 1000 up, step to millions rather than print "kk" */
  if(m && /^k/.test(m[2]) && Math.abs(v) >= 1000){
    m = [m[0], m[1], 'm' + m[2].slice(1)];
    return m[1] + fmtShown(v / 1000) + m[2];
  }
  const s = fmtShown(Math.abs(v) < 1e-9 ? 0 : v);
  return m ? m[1] + s + m[2] : s + ' ' + unit;
}

/* The page's named simplifications: ONE source for the About paragraph (index.html, bound by a test)
   and the markdown export's "Limits". */
export const LEAVES_OUT = [
  'The toll is a fully fixed payment. Availability incentives and performance obligations are not in the model.',
  'Insure is a clean indemnity with an attachment point and a limit. It has no deductibles and no basis risk.',
  'Every structure uses the same merchant year. The model does not price counterparty credit risk: a floor is only as good as the party that wrote it.',
  'The model covers one representative year. Multi-year sequencing, debt covenants and path-dependence need a cashflow model.',
];

/* What the merchant pills mean: lo and hi are the 5th and 95th percentiles of the one-year merchant revenue
   the fitted distribution describes (see assets/quantile-grid.js). ONE sentence for canvas, markdown and page. */
export const RANGE_KEY = 'P5 and P95 are the ends of your merchant range: one year in 20 is below P5, and one year in 20 is above P95.';

const pct = p => Math.round(p * 100) + '%';
/* The ONE rounded figure for "how often": whole percent. The chip on the row and the verdict both read it,
   so they cannot disagree. (Years-in-10 was coarser: 4% and 14% both read "1 year in 10".) */
export const bindPercent = bind => Math.round(bind.p * 100);
export function bindChip(row){
  const b = row.bind;
  if(!b) return null;
  return (row.kind === 'toll' ? 'beats merchant ' : 'binds ') + (b.sensitive ? pct(b.lo) + '–' + pct(b.hi) : bindPercent(b) + '%').replace('%–', '–');
}
/* "The floor binds …" / "The toll beats merchant …" / "Cover pays …" with the extremes said as they are */
function bindSentence(row){
  const {kind, bind} = row;
  const subject = kind === 'floor' ? 'The floor' : kind === 'toll' ? 'The toll' : 'Cover';
  const verb = kind === 'floor' ? 'binds' : kind === 'toll' ? 'beats merchant' : 'pays';
  const unavailable = bind.sensitive === null ? ' (the tail-shape check is not available: the range reaches zero)' : '';
  if(bind.sensitive) return subject + ' ' + verb + (kind === 'floor' ? ' ' : ' in ') + pct(bind.lo) + '–' + pct(bind.hi) + ' of years depending on tail shape';
  const n = bindPercent(bind);
  /* a floor or toll that engages in under 5% of years sits below the low end of the range (its P5): the trade is
     near-pure cost, and the sentence says why. The figure is the row's own binding share, not a second calculation. */
  const lowEnd = (kind === 'floor' || kind === 'toll') && bind.p < 0.05 - 1e-9
    ? '. Its ' + (kind === 'floor' ? 'level' : 'payment after fees') + ' is below the low end of your range (the 5th percentile)' +
      (kind === 'floor' ? ', so it is unlikely to matter' : '') : '';
  if(bind.p === 0) return subject + ' never ' + verb + lowEnd + unavailable;
  if(n === 0) return subject + ' almost never ' + verb + lowEnd + unavailable;
  if(bind.p === 1) return subject + ' ' + verb + ' in every year' + unavailable;
  if(n === 100) return subject + ' ' + verb + ' in almost every year' + unavailable;
  return subject + ' ' + verb + ' in ' + n + '% of years' + lowEnd + unavailable;
}

/* The trade sentence's ONE key figure (Swiss 6c): the FIRST money figure it
   quotes — the average upside you sold (floor/toll) or the premium you paid
   (insure). First by construction, so assets/verdict.js's first-occurrence
   split can never land on a later figure that happens to format the same. */
export function tradeFigure(row, unit){
  if(!row || !row.trade) return '';
  const {upsideSold, fees} = row.trade;
  return fmtUnit(row.kind === 'floor' || row.kind === 'toll' ? upsideSold : fees, unit);
}

export function verdict(row, unit){
  if(!row.trade) return null;
  const u = v => fmtUnit(v, unit);
  const {upsideSold, downsideBought, fees, typicalDelta, worstDelta} = row.trade;
  const feeBit = fees > 0 ? ' and paid ' + u(fees) + ' in fees' : '';
  const tail = '. In a bad year (P10) the result ' + (worstDelta >= 0 ? 'improves by ' : 'worsens by ') + u(Math.abs(worstDelta)) +
    '. In a typical year it ' + (typicalDelta >= 0 ? 'gains ' : 'costs ') + u(Math.abs(typicalDelta)) + '.';
  if(row.kind === 'floor' && row.params.share === 0)
    return 'This floor keeps none of the upside, so it is a fixed ' + u(row.params.level - row.params.fee) + ' (a toll). You sold ' + u(upsideSold) +
      ' of average upside' + feeBit + ' for ' + u(downsideBought) + ' of downside protection' + tail;
  if(row.kind === 'floor')
    return bindSentence(row) + '. You sold ' + u(upsideSold) +
      ' of average upside' + feeBit + ' for ' + u(downsideBought) + ' of downside protection' + tail;
  if(row.kind === 'toll')
    return bindSentence(row) + '. You handed over ' + u(upsideSold) +
      ' of average upside for ' + u(downsideBought) + ' of bad-year cover' + tail;
  if(row.params.limit === 0)
    return 'Cover never pays. The ' + u(fees) + ' premium buys nothing' + tail;
  return bindSentence(row) + '. The ' + u(fees) + ' premium buys ' +
    u(downsideBought) + ' of expected payout' + tail;
}
