import {Z90} from '../assets/series.js';

// The average of a stake or payoff as the runs draw it. From zero, the
// normal draws below zero count as zero, which lifts the average slightly.
export function averageAmount([lo,hi]){
  if(lo===hi)return lo;
  if(!lo)return hi*.506351009103351;
  const sigma=Math.log(hi/lo)/(2*Z90);
  return Math.sqrt(lo)*Math.sqrt(hi)*Math.exp(sigma*sigma/2);
}
export const averageStake=bet=>bet.stake?averageAmount(bet.stake):0;
