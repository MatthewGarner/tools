/* Pure flow engine: processor-sharing queue simulation, seeded and deterministic.
   Model (spec-fixed): one WIP-limited stage; in-progress items share the team's
   capacity evenly, capped at one person per item (swarming can't compress a
   3-day item below 3 days); arrivals the limit holds out wait in an unbounded
   backlog. Two clocks: cycle (start→done) and lead (request→done).
   A busy queue has a long memory, so one run of 2,000 days can put P85 lead time
   at half or twice its usual value. Every figure pools RUNS runs. No DOM. */
import {mulberry32, gaussian} from '../assets/series.js';

export const SEED = 0xF10D;
export const WEEK = 5;                       // working days
export const RUNS = 50, HORIZON = 2000;
const WARM = 0.2;                            // each run starts empty: its first fifth is not counted
const COV = {low: 0.25, med: 0.5, high: 1.0};

/* What arrives, and how big each item is. Nothing here depends on the team or the limit,
   so runs that share a seed compare two settings on the same work. */
function workload({demandPerWeek, itemDays, cov}, seed, horizonDays, initialBacklog = 0){
  const rand = mulberry32(seed), gauss = gaussian(rand);
  const c = typeof cov === 'number' ? cov : COV[cov];
  const sg2 = Math.log(1 + c * c), mu = Math.log(itemDays) - sg2 / 2, sg = Math.sqrt(sg2);
  const size = () => Math.exp(mu + sg * gauss());
  const next = t => t - Math.log(1 - rand()) / (demandPerWeek / WEEK);
  const at = [], days = [];
  let t = next(0);
  for(let i = 0; i < initialBacklog; i++){ at.push(0); days.push(size()); }
  while(t < horizonDays){ at.push(t); days.push(size()); t = next(t); }
  return {at, days};
}
export const workloads = (params, {seed = SEED, horizonDays = HORIZON, initialBacklog = 0, runs = RUNS} = {}) =>
  Array.from({length: runs}, (_, r) => workload(params, (seed + r * 0x9E3779B9) >>> 0, horizonDays, initialBacklog));

/* One run. Everyone in progress gets the same share, so an item is done when the work each
   place has received reaches the total it had when the item started plus the item's size.
   `due` holds those totals, largest first. `done(item, now, startedAt)` hears each finish after the
   warm-up; `on` hears every event; `rush[i]` lets an item start before the ordinary ones. */
export function run({at, days}, team, limit, {horizonDays = HORIZON, done, on, rush} = {}){
  const n = at.length, due = new Float64Array(limit), who = new Int32Array(limit), started = new Float64Array(n);
  const warm = horizonDays * WARM;
  let t = 0, share = 0, busy = 0, inProgress = 0;
  let arrived = 0, taken = 0, active = 0, plain = 0, first = 0;
  while(arrived < n && at[arrived] === 0){ if(on) on(0, 'arrive', arrived); arrived++; }
  let drained = arrived ? null : 0;
  const pull = () => {
    while(active < limit && taken < arrived){
      let i = -1;
      if(rush){
        while(first < arrived && !rush[first]) first++;
        if(first < arrived) i = first++;
        else while(rush[plain]) plain++;
      }
      if(i < 0) i = plain++;
      const d = share + days[i];
      let j = active++;
      while(j > 0 && due[j - 1] < d){ due[j] = due[j - 1]; who[j] = who[j - 1]; j--; }
      due[j] = d; who[j] = i; started[i] = t; taken++;
      if(on) on(t, 'start', i);
    }
    if(drained === null && taken === arrived) drained = t;
  };
  pull();
  for(;;){
    const rate = active ? Math.min(1, team / active) : 0;
    const finish = active ? t + (due[active - 1] - share) / rate : Infinity;
    const arrival = arrived < n ? at[arrived] : Infinity;
    const now = Math.min(finish, arrival, horizonDays);
    share += rate * (now - t); busy += active * rate * (now - t); inProgress += active * (now - t);
    t = now;
    if(t >= horizonDays) break;
    if(finish <= arrival){
      const i = who[--active];
      if(done && t >= warm) done(i, t, started[i]);
      if(on) on(t, 'done', i);
    } else { if(on) on(t, 'arrive', arrived); arrived++; }
    pull();
  }
  return {busy, inProgress, drained, waiting: arrived - taken};
}

/* The q-th quantile of the first n values, by selection: sorting every pooled sample for every
   limit would take longer than the runs. Reorders the array. */
export function quantileOf(a, n, q){
  if(!n) return NaN;
  const at = q * (n - 1), k = Math.floor(at);
  let lo = 0, hi = n - 1;
  while(lo < hi){
    const x = a[(lo + hi) >> 1];
    let i = lo, j = hi;
    while(i <= j){
      while(a[i] < x) i++;
      while(a[j] > x) j--;
      if(i <= j){ const v = a[i]; a[i++] = a[j]; a[j--] = v; }
    }
    if(k <= j) hi = j; else if(k >= i) lo = i; else break;
  }
  let above = Infinity;
  for(let i = k + 1; i < n; i++) if(a[i] < above) above = a[i];
  return at > k ? a[k] + (above - a[k]) * (at - k) : a[k];
}
const total = (a, n) => { let sum = 0; for(let i = 0; i < n; i++) sum += a[i]; return sum; };
const spread = (a, n) => ({p50: quantileOf(a, n, .5), p85: quantileOf(a, n, .85), p95: quantileOf(a, n, .95), mean: total(a, n) / (n || 1)});

const capacity = ({team, wipLimit, itemDays}) => Math.min(team, wipLimit) * WEEK / itemDays;

/* Lead and cycle times pooled over `loads`, plus what the runs add up to. */
function pool(loads, {team, wipLimit}, horizonDays, on){
  const most = loads.reduce((sum, w) => sum + w.at.length, 0);
  const lead = new Float64Array(most), cycle = new Float64Array(most), drained = [];
  let n = 0, worked = 0, busy = 0, inProgress = 0, waiting = 0;
  loads.forEach((w, r) => {
    const out = run(w, team, wipLimit, {horizonDays, on: r ? undefined : on,
      done(i, now, startedAt){ lead[n] = now - w.at[i]; cycle[n++] = now - startedAt; worked += w.days[i]; }});
    busy += out.busy; inProgress += out.inProgress; waiting += out.waiting;
    drained.push(out.drained ?? Infinity);
  });
  return {n, lead, cycle, worked, busy, inProgress, waiting, drained};
}

export function simulate(params, {seed = SEED, horizonDays = HORIZON, trace = false, initialBacklog = 0, runs = RUNS} = {}){
  const {demandPerWeek, team} = params, events = [];
  const on = trace ? (t, kind, id) => events.push({t: +t.toFixed(3), kind, id}) : undefined;   // the replay shows the first run
  const r = pool(workloads(params, {seed, horizonDays, initialBacklog, runs}), params, horizonDays, on);
  const days = horizonDays * runs, kept = r.n;
  const lead = spread(r.lead, kept), workMean = r.worked / (kept || 1);
  r.drained.sort((a, b) => a - b);
  const drain = r.drained[(runs - 1) >> 1];                        // the middle run; null when at least half never clear
  return {
    // A stable queue can finish a finite sample with a backlog. Classify from
    // offered load, not a 0.5/week threshold on that sampled remainder.
    stable: demandPerWeek < capacity(params),
    capacityPerWeek: capacity(params),
    cycle: spread(r.cycle, kept),
    lead,
    leadSamples: r.lead.subarray(0, kept),
    throughputPerWeek: kept / (days * (1 - WARM)) * WEEK,
    utilisation: Math.min(1, r.busy / (days * team)),
    impliedWip: r.inProgress / days,
    workDays: workMean,
    waitDays: lead.mean - workMean,
    waitShare: lead.mean ? (lead.mean - workMean) / lead.mean : 0,
    backlogSlopePerWeek: r.waiting / (days / WEEK),
    completed: kept,
    drainDays: drain === Infinity ? null : +drain.toFixed(2),
    ...(trace ? {events} : {}),
  };
}

/* Every WIP limit on the same work, for the charts and for the limit the page suggests (kneeWip). */
export function wipSweep(params, {seed = SEED, maxWip = 20, runs = RUNS} = {}){
  const loads = workloads(params, {seed, runs}), out = [];
  for(let wip = 1; wip <= maxWip; wip++){
    const p = {...params, wipLimit: wip}, r = pool(loads, p, HORIZON);
    out.push({wip, throughputPerWeek: r.n / (HORIZON * runs * (1 - WARM)) * WEEK,
      cycleP85: quantileOf(r.cycle, r.n, .85), leadP85: quantileOf(r.lead, r.n, .85), stable: params.demandPerWeek < capacity(p)});
  }
  return out;
}

/* The limit to suggest: the smallest whose P85 lead time is within 5% of the shortest, among limits
   that leave capacity above demand. Throughput cannot pick it: a limit that only just matches demand
   delivers all of it, late. When demand beats the team at every limit there is no lead time to
   shorten, so it is the smallest limit that keeps 95% of the throughput. */
export function kneeWip(sweep){
  const steady = sweep.filter(s => s.stable);
  if(steady.length){
    const best = Math.min(...steady.map(s => s.leadP85));
    return steady.find(s => s.leadP85 <= best * 1.05).wip;
  }
  const max = Math.max(...sweep.map(s => s.throughputPerWeek));
  return (sweep.find(s => s.throughputPerWeek >= max * 0.95) || sweep[0]).wip;
}

/* Queue triage: candidate moves ranked by what the situation needs — drain time
   when the base is unstable or sitting on a pile, steady lead P85 otherwise. */
export function leverTriage(params, {initialBacklog = 0, seed = SEED, knee} = {}){
  const run = (p, backlog = initialBacklog) => {
    const r = simulate(p, {seed, initialBacklog: backlog});
    return {leadP85: r.lead.p85, drainDays: r.stable ? r.drainDays : null, stable: r.stable};
  };
  const base = run(params);
  knee = knee ?? kneeWip(wipSweep(params, {seed}));
  const candidates = [
    {id: 'person', label: 'Add a person (' + params.team + ' → ' + (params.team + 1) + ')',
      p: {...params, team: params.team + 1}},
    {id: 'demand', label: 'Cut intake 20%', p: {...params, demandPerWeek: params.demandPerWeek * 0.8}},
    /* the same work in more, smaller items: arrivals and the waiting pile grow as the items shrink */
    {id: 'size', label: 'Slice items 25% smaller', backlog: Math.round(initialBacklog / 0.75),
      p: {...params, itemDays: params.itemDays * 0.75, demandPerWeek: params.demandPerWeek / 0.75}},
    {id: 'wip', label: 'Set the WIP limit to ' + knee, p: {...params, wipLimit: knee}, appliedWip: knee},
  ];
  const mode = (!base.stable || initialBacklog > 0) ? 'drain' : 'lead';
  const levers = candidates.map(c => {
    const r = run(c.p, c.backlog);
    return {id: c.id, label: c.label, ...(c.appliedWip ? {appliedWip: c.appliedWip} : {}),
      leadP85: r.leadP85, drainDays: r.drainDays, deltaP85: r.leadP85 - base.leadP85};
  });
  const key = l => mode === 'drain' ? [l.drainDays ?? Infinity, l.leadP85] : [l.leadP85, l.drainDays ?? Infinity];
  levers.sort((a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1]; });
  return {mode, base, levers, recommended: levers[0].id};
}
