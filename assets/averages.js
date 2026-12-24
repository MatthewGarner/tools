/* The one place the average of a typed range is worked out. A range is a 90% interval. */
import {Z90} from './series.js';
import {normCdf} from './normal.js';

/* How a range is drawn from a standard normal z: sign * exp(mu + sign * sg * z), rising with z on both sides of zero,
   or mu + sg * z when sign is 0. An amount above zero is log-normal, one below zero is its mirror image, and one that
   reaches zero is normal. A chance is always normal. */
export function rangeLaw({lo, hi}, isProb = false){
  const sign = isProb ? 0 : lo > 0 ? 1 : hi < 0 ? -1 : 0;
  const a = sign ? Math.log(Math.abs(lo)) : lo, b = sign ? Math.log(Math.abs(hi)) : hi;
  return {sign, mu: (a + b) / 2, sg: Math.abs(b - a) / (2 * Z90)};
}
/* the exact average of an amount */
export function rangeMean(range){
  if(range.lo === range.hi) return range.lo;
  const {sign, mu, sg} = rangeLaw(range);
  return sign ? sign * Math.exp(mu + sg * sg / 2) : mu;
}
/* the exact average of a chance from 0 to 1, with every draw kept within 0 to 1 */
export function probabilityMean({lo, hi}){
  const clamp = x => Math.min(1, Math.max(0, x));
  if(lo === hi) return clamp(lo);
  const {mu, sg} = rangeLaw({lo, hi}, true), a = -mu / sg, b = (1 - mu) / sg;
  const density = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  return clamp(mu * (normCdf(b) - normCdf(a)) - sg * (density(b) - density(a)) + 1 - normCdf(b));
}

/* The average of a stake, payoff or impact, which can't be negative. From zero, the normal draws below zero count as
   zero, which lifts the average slightly. */
export function averageAmount([lo,hi]){
  return lo===hi||lo?rangeMean({lo,hi}):hi*.506351009103351;
}
export const averageStake=bet=>bet.stake?averageAmount(bet.stake):0;
