/* Signal-detection engine for /alarm. Pure — no DOM.
   One normal "score" per case (benign centred 0, real centred d′); a threshold t
   splits alarm from quiet. Everything the page quotes — sensitivity, FPR, the
   expected outcome of 1,000 cases, the natural-frequency verdict — is defined here. */
import {mulberry32, gaussian} from '../assets/series.js';

export const SEED = 0xA1A2;
export const N = 1000;

/* Standard normal CDF via Abramowitz & Stegun 7.1.26 (erf, |err| < 1.5e-7). */
export function phi(x){ return 0.5 * (1 + erf(x / Math.SQRT2)); }
function erf(x){
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
    - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

/* Inverse normal CDF via Acklam's rational approximation (rel err ~1.15e-9). */
export function probit(p){
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02,
    1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02,
    6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
    -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00,
    3.754408661907416e+00];
  const plow = 0.02425, phigh = 1 - plow;
  let q;
  if(p < plow){
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
      ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  if(p <= phigh){
    q = p - 0.5; const r = q*q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q /
      (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
    ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
}

/* The four rates implied by (d′, t); base rate doesn't move them (it moves the mix). */
export function derived({dprime, t}){
  const sensitivity = phi(dprime - t);   // P(alarm | real)
  const fpr = phi(-t);                    // P(alarm | benign)
  return {sensitivity, fpr, specificity: 1 - fpr, auc: phi(dprime / Math.SQRT2)};
}

/* As far as the controls go. A 99.9% / 99.9% claim, the strongest the page takes, needs d′ 6.18. */
export const LIMITS = {dprime: 6.2, tMin: -3, tMax: 6};

/* A vendor's "99% sensitive, 99% specific" claim → the (d′, t) that produces it. */
export function fromClaim(sens, spec){
  return {dprime: probit(sens) + probit(spec), t: probit(spec)};
}

/* 1,000 dots that never reshuffle: u decides who is real, g is the score. A dot changes side only when a
   slider moves past it. */
export function population(seed = SEED, n = N){
  const rand = mulberry32(seed);
  const gauss = gaussian(rand);
  const out = [];
  for(let i = 0; i < n; i++){
    const u = rand();
    const g = gauss();
    out.push({u, g});
  }
  return out;
}

/* The expected outcome of the cases, in whole cases. One random 1,000 would hold a handful of real issues,
   and its luck would show: 3 in 5 alarms false where the detector gives 1 in 2. */
export function expected({baseRate, dprime, t}, n = N){
  const {sensitivity, fpr} = derived({dprime, t});
  const reals = Math.round(n * baseRate);
  const tp = Math.min(reals, Math.round(n * baseRate * sensitivity)), fp = Math.min(n - reals, Math.round(n * (1 - baseRate) * fpr));
  return {tp, fp, tn: n - reals - fp, fn: reals - tp};
}

/* Deal those counts to the dots: the lowest u are real, and in each class the highest scores set off the alarm. */
export function classify(pop, params){
  const counts = expected(params, pop.length);
  const byU = pop.map((p, i) => i).sort((a, b) => pop[a].u - pop[b].u);
  const real = new Set(byU.slice(0, counts.tp + counts.fn));
  const top = (isReal, k) => byU.filter(i => real.has(i) === isReal).sort((a, b) => pop[b].g - pop[a].g).slice(0, k);
  const alarm = new Set([...top(true, counts.tp), ...top(false, counts.fp)]);
  return {dots: pop.map((p, i) => ({i, real: real.has(i), alarm: alarm.has(i)})), counts};
}

/* Smallest honest small-integer fraction: first denominator whose nearest k/d lands within 0.02 of
   frac, and within a tenth of the smaller side (the share, or what is left over). The second limit is what
   keeps 0.3% and 1% apart, and 97.5% apart from 99.5%. Rarer than the list can say, it is 1 in the
   nearest whole number, or all but 1. */
const DENOMS = [2, 3, 4, 5, 6, 8, 10, 12, 20, 25, 50, 100];
const TOL = 0.02, REL = 0.1;
export function inN(frac){
  if(!(frac > 0)) return {k: 0, d: 0, text: 'none'};
  if(frac >= 1) return {k: 1, d: 1, text: 'every one'};
  const say = (k, d) => ({k, d, text: k.toLocaleString('en-GB') + ' in ' + d.toLocaleString('en-GB')});
  const side = Math.min(frac, 1 - frac), tol = Math.min(TOL, REL * side) + 1e-12;
  for(const d of DENOMS){
    const k = Math.max(1, Math.min(d - 1, Math.round(frac * d)));
    if(Math.abs(frac - k / d) <= tol) return say(k, d);
  }
  const d = Math.round(1 / side);
  return say(frac < 0.5 ? 1 : d - 1, d);
}

/* A share in words. Past 1 in 1,000 the exact figure says more than the model knows. */
function share(frac){
  if(frac < 0.001 - 1e-9) return 'Fewer than 1 in 1,000';
  if(frac > 0.999 + 1e-9) return 'More than 999 in 1,000';
  return inN(frac).text;
}

/* The quotable lines, from the model's rates. alarm = share of alarms that are false (the headline);
   miss = share of real issues that sail through.
   `alarmFig` is the ONE load-bearing run inside `alarm` — the Swiss 6b verdict block
   inks exactly that substring in brand red, so the engine names it rather than the
   app re-deriving it with a regex. It always appears verbatim in `alarm`. */
export function verdicts(params){
  const {sensitivity, fpr, specificity} = derived(params), b = params.baseRate;
  const alarms = b * sensitivity + (1 - b) * fpr, precision = alarms ? b * sensitivity / alarms : 0;
  const quiet = alarms < 0.001;
  const alarmFig = quiet ? 'Fewer than 1 in 1,000' : share(1 - precision);
  const alarm = alarmFig + (quiet ? ' cases set off the alarm at this threshold.' : ' alarms at this threshold are false.');
  const miss = share(1 - sensitivity) + ' real issues are missed.';
  return {alarm, alarmFig, miss, rates: {precision, sensitivity, specificity}};
}

/* A rate as a percentage that never rounds to a false 0% or 100%. */
export const ratePct = x => x > 0 && x < 0.005 ? '<1%' : x < 1 && x >= 0.995 ? '>99%' : Math.round(x * 100) + '%';
export const ratesLine = ({precision, sensitivity, specificity}) =>
  'Precision ' + ratePct(precision) + ', sensitivity ' + ratePct(sensitivity) + ', specificity ' + ratePct(specificity) + '.';

/* Copy-for-doc markdown: the picture as a paste-able paragraph. */
export function markdown(params, counts, v, href){
  const lines = [
    '**Alarm:** base rate ' + Number((params.baseRate * 100).toPrecision(3)) + '%, d′ ' + params.dprime.toFixed(2) +
      ', threshold ' + params.t.toFixed(2) + '.',
    '',
    '- ' + v.alarm,
    '- ' + v.miss,
    '- In 1,000 cases, on average: ' + counts.tp + ' true alarms, ' + counts.fp + ' false alarms, ' +
      counts.fn + ' missed, ' + counts.tn + ' correctly quiet.',
    '- ' + ratesLine(v.rates),
  ];
  if(href) lines.push('', '[Open this model](' + href + ')');
  return lines.join('\n') + '\n';
}
