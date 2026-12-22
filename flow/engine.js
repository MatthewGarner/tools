/* Pure flow engine: processor-sharing queue simulation, seeded and deterministic.
   Model (spec-fixed): one WIP-limited stage; in-progress items share the team's
   capacity evenly, capped at one person per item (swarming can't compress a
   3-day item below 3 days); arrivals the limit holds out wait in an unbounded
   backlog. Two clocks: cycle (start→done) and lead (request→done). No DOM. */
import {mulberry32, gaussian, quantile} from '../assets/series.js';

export const SEED = 0xF10D;
export const WEEK = 5;                       // working days
const COV = {low: 0.25, med: 0.5, high: 1.0};

export function simulate({demandPerWeek, itemDays, team, wipLimit, cov},
    {seed = SEED, horizonDays = 2000, trace = false, initialBacklog = 0} = {}){
  const rand = mulberry32(seed), gauss = gaussian(rand);
  const c = typeof cov === 'number' ? cov : COV[cov];
  const sg2 = Math.log(1 + c * c), mu = Math.log(itemDays) - sg2 / 2, sg = Math.sqrt(sg2);
  const size = () => Math.exp(mu + sg * gauss());
  const nextArrival = t => t - Math.log(1 - rand()) / (demandPerWeek / WEEK);

  const backlog = [], active = [], done = [];
  const events = [];
  const ev = (t, kind, id) => { if(trace) events.push({t: +t.toFixed(3), kind, id}); };
  let t = 0, arrivalT = nextArrival(0), nextId = 0;
  let busyPersonDays = 0, wipIntegral = 0;
  let drainDays = initialBacklog > 0 ? null : 0;   // first moment the backlog empties

  /* per-item person-rate under even sharing, one person per item at most */
  const rate = () => active.length ? Math.min(1, team / active.length) : 0;
  const pull = () => {
    while(active.length < wipLimit && backlog.length){
      const it = backlog.shift();
      it.startT = t;
      active.push(it);
      ev(t, 'start', it.id);
    }
  };
  const nextDone = () => {
    const r = rate();
    let best = Infinity, bi = -1;
    active.forEach((it, i) => {
      const d = t + it.remaining / r;
      if(d < best){ best = d; bi = i; }
    });
    return {at: best, i: bi};
  };

  for(let i = 0; i < initialBacklog; i++){
    const it = {id: nextId++, arriveT: 0, remaining: 0, work: 0};
    it.work = it.remaining = size();
    backlog.push(it);
    ev(0, 'arrive', it.id);
  }
  pull();

  while(t < horizonDays){
    const nd = active.length ? nextDone() : {at: Infinity, i: -1};
    const tNext = Math.min(arrivalT, nd.at, horizonDays);
    const dt = tNext - t, r = rate();
    for(const it of active) it.remaining -= r * dt;
    busyPersonDays += active.length * r * dt;
    wipIntegral += active.length * dt;
    t = tNext;
    if(t >= horizonDays) break;
    if(nd.at <= arrivalT && nd.i >= 0){
      const it = active.splice(nd.i, 1)[0];
      it.doneT = t;
      done.push(it);
      ev(t, 'done', it.id);
      pull();
    } else {
      const it = {id: nextId++, arriveT: t, remaining: 0, work: 0};
      it.work = it.remaining = size();
      backlog.push(it);
      ev(t, 'arrive', it.id);
      pull();
      arrivalT = nextArrival(t);
    }
    if(drainDays === null && !backlog.length) drainDays = +t.toFixed(2);
  }

  const warm = horizonDays * 0.2;
  const kept = done.filter(d => d.doneT >= warm);
  const cycleS = kept.map(d => d.doneT - d.startT).sort((a, b) => a - b);
  const leadS = kept.map(d => d.doneT - d.arriveT).sort((a, b) => a - b);
  const dist = s => ({p50: quantile(s, .5), p85: quantile(s, .85), p95: quantile(s, .95),
    mean: s.reduce((a, x) => a + x, 0) / (s.length || 1)});
  const lead = dist(leadS);
  const workMean = kept.reduce((a, d) => a + d.work, 0) / (kept.length || 1);
  return {
    // A stable queue can finish a finite sample with a backlog. Classify from
    // offered load, not a 0.5/week threshold on that sampled remainder.
    stable: demandPerWeek < Math.min(team, wipLimit) * WEEK / itemDays,
    capacityPerWeek: Math.min(team, wipLimit) * WEEK / itemDays,
    cycle: dist(cycleS),
    lead,
    leadSamples: leadS.map(v => +v.toFixed(2)),
    throughputPerWeek: kept.length / (horizonDays - warm) * WEEK,
    utilisation: Math.min(1, busyPersonDays / (horizonDays * team)),
    impliedWip: wipIntegral / horizonDays,
    workDays: workMean,
    waitDays: lead.mean - workMean,
    waitShare: lead.mean ? (lead.mean - workMean) / lead.mean : 0,
    backlogSlopePerWeek: backlog.length / (horizonDays / WEEK),
    completed: kept.length,
    drainDays,
    ...(trace ? {events} : {}),
  };
}

/* Re-run the sim across WIP limits, for the charts and for the limit the page suggests (kneeWip). */
export function wipSweep(params, {seed = SEED, maxWip = 20} = {}){
  const out = [];
  for(let w = 1; w <= maxWip; w++){
    const r = simulate({...params, wipLimit: w}, {seed});
    out.push({wip: w, throughputPerWeek: r.throughputPerWeek, cycleP50: r.cycle.p50, cycleP85: r.cycle.p85,
      leadP85: r.lead.p85, stable: r.stable});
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
