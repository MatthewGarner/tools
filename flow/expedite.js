/* Priority-lane sensitivity: expedited work jumps the shared queue; it does not
   create capacity. It runs on the same work as the main result, with a share of
   the items marked to start first. */
import {mulberry32} from '../assets/series.js';
import {SEED, WEEK, HORIZON, RUNS, workloads, run, quantileOf} from './engine.js';

const dist = values => values.length ? {mean: values.reduce((a, x) => a + x, 0) / values.length,
  p85: quantileOf(values, values.length, .85), count: values.length} : null;

export function expediteSensitivity(params, {expeditePerWeek = 0, seed = SEED, runs = RUNS} = {}){
  // Leave a standard lane by construction. The slider asks for a demand rate,
  // not a fictional percentage of guaranteed capacity.
  const demand = Math.max(.01, params.demandPerWeek);
  const effectivePerWeek = Math.max(0, Math.min(Number(expeditePerWeek) || 0, demand * .8));
  const mark = mulberry32(seed + 71), first = [], rest = [];
  for(const work of workloads({...params, demandPerWeek: demand}, {seed, runs})){
    const rush = work.at.map(() => mark() < effectivePerWeek / demand);
    run(work, params.team, params.wipLimit, {rush, done: (i, now) => (rush[i] ? first : rest).push(now - work.at[i])});
  }
  return {requestedPerWeek: Number(expeditePerWeek) || 0, effectivePerWeek, all: dist(first.concat(rest)), expedite: dist(first), standard: dist(rest),
    throughputPerWeek: (first.length + rest.length) / (HORIZON * runs * .8) * WEEK};
}
