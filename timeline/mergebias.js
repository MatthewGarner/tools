import {sourcesOf, linkedGroups, together} from './shared.js';

/* Merge-bias: fit each lane's completion milestone as Normal(p50, p90) and ask
   how likely ALL parallel lanes land by the nominal date. Pure; no DOM. The
   "five lanes each 80% ≈ 33%" insight, from the P50/P90 already parsed. */

export const Z_P90 = 1.2815515655446004;                              // Φ⁻¹(0.90) — NOT series.Z90 (=Φ⁻¹(0.95))

/* The normal curve, to double precision (error below 1e-13 over the range used).
   Q(x) = P(Z > x) for x >= 0: a Taylor series for the body, the Lentz continued
   fraction beyond, and the log of it from the same fraction so a lane 60 standard
   deviations late never underflows. */
const LN_SQ2PI = 0.5 * Math.log(2 * Math.PI);
function bodyQ(x){                                       // x in [0, 2): Q = 1/2 - phi(x) * (x + x^3/3 + x^5/15 + ...)
  let term = x, sum = x;
  for(let n = 1; n < 200 && Math.abs(term) > 1e-18; n++){ term *= x * x / (2 * n + 1); sum += term; }
  return 0.5 - Math.exp(-x * x / 2) / Math.SQRT2 / Math.sqrt(Math.PI) * sum;
}
function tailCF(x){                                      // x >= 2: 1 / (x + 1/(x + 2/(x + 3/(x + ...))))
  const K = x < 3 ? 400 : x < 6 ? 120 : 40;
  let f = 0; for(let k = K; k >= 1; k--) f = k / (x + f);
  return 1 / (x + f);
}
const logQ = x => x < 2 ? Math.log(bodyQ(x)) : -x * x / 2 - LN_SQ2PI + Math.log(tailCF(x));   // x >= 0
export function normCdf(z){
  if(Number.isNaN(z)) return NaN;
  const x = Math.abs(z);
  const q = x < 2 ? bodyQ(x) : Math.exp(logQ(x));
  return z < 0 ? q : 1 - q;
}
/* ln(1 − Φ(z)): the log of the chance of NOT being done by z standard deviations. */
export function logSurvival(z){
  return z >= 0 ? logQ(z) : Math.log1p(-(Math.abs(z) < 2 ? bodyQ(-z) : Math.exp(logQ(-z))));
}

/* A lane's chance of being done by day D. A lane has several open ranged items; it
   is done when the LAST of them is, so G(D) = min F_i(D) and its survival is the
   largest of theirs. And an open lane has NOT finished by today, so with a `today`
   the answer is P(done by D | not done by today) = 1 − S(D)/S(today), taken through
   log-survival so it stays finite however late the lane runs. A lane without `items`
   is one item. Without `today` there is no conditioning.
   A dated item is the normal curve through its written P50 and P90. A derived one carries the
   finish its durations give (`curve`, from derive.js), which is skewed, so its chances come from
   that and not from a normal through its P50 and P90. Both are read at the same moment, so the chance of finishing
   by a P50 day is 50% however the work is written. A curve worked out on whole days holds P(finish < d + 1/2) at day d
   (derive.js rounds to the nearest day), so it is read half a day earlier. The part that lands on a day exactly (`lumps`)
   is done by that day in full. */
const laneItems = l => l.items || [l];
function curveLogSurvival(c, x){
  if(c.median){                                          // an actual start plus a lognormal duration
    const d = x - c.start;
    return d <= 0 ? 0 : logSurvival(Math.log(d / c.median) / c.sigma);
  }
  const lumps = t => c.lumps ? c.lumps.reduce((a, [d, p]) => d <= t ? a + p : a, 0) : 0;
  const spread = t => (t < c.lo ? 0 : t >= c.lo + c.cdf.length - 1 ? 1 : c.cdf[t - c.lo]) - lumps(t);
  const d = Math.floor(x - 0.5), f = x - 0.5 - d;
  return Math.log1p(-Math.min(1, spread(d) * (1 - f) + spread(d + 1) * f + lumps(x)));
}
const itemLogSurvival = (it, x) => it.curve ? curveLogSurvival(it.curve, x) : logSurvival((x - it.p50) / it.sigma);
export function lateProb(lane, D, today){
  const logS = x => { let m = -Infinity; for(const it of laneItems(lane)) m = Math.max(m, itemLogSurvival(it, x)); return m; };
  if(today === undefined || today === null) return Math.min(1, Math.max(0, -Math.expm1(logS(D))));
  if(D <= today) return 0;
  const open = logS(today);
  return open === -Infinity ? 1 : Math.min(1, Math.max(0, -Math.expm1(logS(D) - open)));
}
/* All lanes by day D. Lanes multiply as independent, except a group built on the same open work (`linked`, from
   laneFits), which shared.js reads together. */
export function jointAt(lanes, D, today){
  let p = 1; const groups = new Map();
  for(const l of lanes){
    const q = lateProb(l, D, today);
    if(l.linked) (groups.get(l.linked) || groups.set(l.linked, []).get(l.linked)).push(q); else p *= q;
  }
  for(const [linked, q] of groups) p *= linked(D, q);
  return p;
}

/* Each lane's completion = its latest OPEN item (tie: max p50, then max p90). If that
   item is a single date the lane is left out (no distribution to fit). Otherwise the
   lane is a workstream whose items move together: it is done when EVERY open ranged
   item in it is, so the lane carries all of them (see lateProb). Its shown P50/P90 are
   the latest item's. [done] is landed (P=1). [fixed] is an external event, not a
   workstream: a lane holding BOTH a real whisker and a fixed gate must fit the whisker,
   or the lane silently drops out of the joint and the plan looks safer than it is.
   A lane is one lane however it is cased or spaced; the first spelling is shown. */
const laneKey = name => String(name).toLowerCase().replace(/\s+/g, ' ').trim();
export const fitOf = it => ({p50: it.p50, p90: it.p90, sigma: (it.p90 - it.p50) / Z_P90, ...(it.curve ? {curve: it.curve} : {})});
/* Dependencies break "independent lanes" in two ways, and both are read off the `[after:]`
   links. An open milestone that a DERIVED open milestone is built on (directly or down a chain of
   derived ones) is left out: the later one being done implies it. A dated milestone covers nothing. And two lanes that still count
   but both wait on the same open work are not independent: where both finishes are worked out from it they are read
   together (`linked`). A dated finish says nothing about what it waits on, so there the chance is a floor (`sharedWork`). */
const isOpen = it => it.status !== 'done' && it.status !== 'fixed' && !it.startBy;   // a start-by milestone has no finish forecast
function dependencyFacts(model){
  const bySrc = new Map(model.items.map(it => [it.srcLine, it]));
  if(!model.items.some(it => it.after?.length)) return null;
  const upstream = new Map();                              // srcLine -> every srcLine it comes after, however far
  const reach = it => {
    if(upstream.has(it.srcLine)) return upstream.get(it.srcLine);
    const out = new Set(); upstream.set(it.srcLine, out);
    for(const l of it.after || []){ out.add(l.srcLine); const p = bySrc.get(l.srcLine); if(p) for(const x of reach(p)) out.add(x); }
    return out;
  };
  model.items.forEach(reach);
  return {bySrc, upstream};
}

export function laneFits(model, today = 0){
  const dep = dependencyFacts(model);
  const open = model.items.filter(isOpen);
  /* covered: an open milestone that some other open milestone comes after */
  const through = new Map();                               // srcLine of a covered item -> the derived milestones whose finish is built on it
  /* Only a DERIVED milestone covers anything: its distribution is built from `drivers`, its predecessors. A dated
     milestone's finish is just what was written, so what it comes after still has to land on its own. Coverage runs
     down a chain of derived milestones and stops at the first dated one. */
  if(dep) for(const later of open.filter(it => it.derived)){
    const stack = [...(later.drivers || [])], seen = new Set();
    while(stack.length){
      const s = stack.pop(); if(seen.has(s)) continue; seen.add(s);
      const it = dep.bySrc.get(s);
      if(!it || !isOpen(it)) continue;
      (through.get(s) || through.set(s, []).get(s)).push(later);
      if(it.derived) stack.push(...(it.drivers || []));
    }
  }
  const byLane = new Map();
  for(const it of model.items){
    if(!isOpen(it)) continue;
    const k = laneKey(it.lane);
    let g = byLane.get(k);
    if(!g){ g = {name: it.lane, open: [], covered: []}; byLane.set(k, g); }
    (through.has(it.srcLine) ? g.covered : g.open).push(it);
  }
  const lanes = [], covered = [], excluded = []; let excludedSingle = 0, stale = 0;
  for(const g of byLane.values()){
    if(!g.open.length){
      const by = [...new Set(g.covered.flatMap(it => through.get(it.srcLine)).map(l => l.lane || l.label))].filter(n => n !== (g.name || g.covered[0].label));
      covered.push({name: g.name || g.covered[0].label, through: by});
      continue;
    }
    let latest = null;
    for(const it of g.open) if(!latest || it.p50 > latest.p50 || (it.p50 === latest.p50 && it.p90 > latest.p90)) latest = it;
    if(!latest.single && latest.p90 - latest.p50 > 0){
      const ranged = g.open.filter(it => !it.single && it.p90 - it.p50 > 0);
      lanes.push({name: g.name || latest.label, ...fitOf(latest), items: ranged.map(fitOf), bareMonth: !!latest.month?.p50, open: g.open});
      // stale = a fitted lane with an open item already PAST its own P90 finish: the joint
      // treats it as ~98% safe, so the pAll it feeds is falsified-optimistic. FLAG it (a
      // prose caveat), never exclude it — dropping the riskiest lane would only RAISE pAll.
      // Strict: p90 === today is "due today", not past.
      if(ranged.some(it => it.p90 < today)) stale++;
    }
    else { excludedSingle++; excluded.push({name: g.name || latest.label, named: !!g.name, label: latest.label, day: latest.p50}); }   // single-date or same-day range: no distribution to fit
  }
  /* two counted lanes with an item each that comes after the same open work */
  let sharedWork = false, linked = false;
  if(dep && lanes.length > 1){
    const get = line => dep.bySrc.get(line);
    const ranged = lanes.map(l => l.open.filter(it => !it.single && it.p90 - it.p50 > 0));
    const sources = ranged.map(items => new Set(items.flatMap(it => [...sourcesOf(it, get)])));
    const owner = new Map();                               // open upstream srcLine -> first counted lane that waits on it, and whether its finish is worked out from it
    lanes.forEach((l, li) => { for(const s of new Set(l.open.flatMap(it => [...dep.upstream.get(it.srcLine)]))){
      const up = get(s), built = sources[li].has(s);
      if(!up || !isOpen(up)) continue;
      const first = owner.get(s);
      if(!first) owner.set(s, {built});
      else if(!(first.built && built)) sharedWork = true;
    } });
    for(const g of linkedGroups(sources, get)){
      let read = null; const seen = new Map();             // worked out when a chance is first asked for, and kept by day
      const all = (day, chances) => {
        const key = day + '|' + chances.join();
        if(!seen.has(key)) seen.set(key, (read ||= together(g.map(i => ranged[i]), get, today))([day], [chances])[0]);
        return seen.get(key);
      };
      for(const i of g) lanes[i].linked = all;
      linked = true;
    }
  }
  return {lanes: lanes.map(({open, ...l}) => l), excludedSingle, excluded, stale, covered, sharedWork, linked};
}

/* The date the plan answers to: the LATEST fixed milestone not yet passed (today counts:
   a fixed date equal to today is the deadline, 0 days left).
   Latest, not earliest — an interim external event (a conference, a decision
   point) isn't something every lane must precede, so measuring against it would
   manufacture alarm. [fixed] certifies certainty of the DATE, not bindingness on
   the plan, so no rule is right in general: we name the target in the copy and
   disclose `count` when there was a choice. Ties resolve to document order. */
export function fixedDeadline(model, today = 0){
  let best = null, count = 0;
  for(const it of model.items){
    if(it.status !== 'fixed' || it.p50 < today) continue;
    count++;
    if(!best || it.p50 > best.day) best = {day: it.p50, label: it.label, bareMonth: !!it.month?.p50};
  }
  return best ? {...best, count} : null;
}

/* The latest fixed date strictly BEFORE today. When ranged work is still open past it, the
   plan's external commitment died and nothing else in the readout would say so —
   the ink diamond just sits quietly left of the TODAY rule. */
export function passedDeadline(model, today = 0){
  let best = null;
  for(const it of model.items){
    if(it.status !== 'fixed' || it.p50 >= today) continue;
    if(!best || it.p50 > best.day) best = {day: it.p50, label: it.label};
  }
  return best;
}

/* One ranged lane + a deadline: there is no MERGE to compute, but the question is
   well posed and the engine already knows the answer. Without this a one-lane plan
   says nothing at all while a two-lane plan gets a full verdict. */
export function laneVsDeadline(model, today = 0){
  const deadline = fixedDeadline(model, today);
  if(!deadline) return null;
  const {lanes, excludedSingle, stale, covered} = laneFits(model, today);
  if(lanes.length !== 1) return null;
  const l = lanes[0];
  if(l.p50 <= today) return null;                        // stale: same honesty guard as mergeBias
  return {name: l.name, deadline, p: lateProb(l, deadline.day, today), excludedSingle, stale, covered};
}

export function mergeBias(model, today = 0){
  const {lanes, excludedSingle, stale, covered, sharedWork, linked} = laneFits(model, today);
  if(lanes.length < 2) return null;

  /* The plan's OWN nominal end. This lane sits at about 0.5 there (a derived one on the
     nearest whole day), so jointAt(nominal) < 0.8 and the d80 bracket below holds. d80 stays anchored HERE even
     when byDate moves to an external deadline: d80 is a property of the plan, not
     of any date we measure it against. */
  const nominal = Math.max(...lanes.map(l => l.p50));
  // every lane's median finish already past ⇒ the fit is fiction; say nothing. (This
  // used to ride on `byDate <= today`, which stops protecting us once byDate can be
  // a future deadline — an all-overdue plan would headline ">99% clear it".)
  if(nominal <= today) return null;

  /* An external fixed date is the honest D for "will all lanes land by ...".
     deadline.day > today by construction, so the freshness guard above is the
     only date guard needed. */
  const deadline = fixedDeadline(model, today);
  const passed = deadline ? null : passedDeadline(model, today);
  const byDate = deadline ? deadline.day : nominal;
  // provenance, so a sentence can say "mid-Nov" for a date that was only ever a month
  const byMonth = deadline ? deadline.bareMonth : lanes.find(l => l.p50 === nominal).bareMonth;

  const pAll = jointAt(lanes, byDate, today);
  const laneP = lanes.map(l => lateProb(l, byDate, today));
  // d80: the first whole day reaching 80% joint. Root is above `nominal`
  // (jointAt(nominal) < 0.8), unique (product strictly monotone, σ>0
  // guaranteed). Expansion only bites at ~166+ lanes.
  let lo = nominal, hi = Math.max(...lanes.map(l => l.p50 + 3 * l.sigma));
  for(let g = 0; g < 40 && jointAt(lanes, hi, today) < 0.80; g++) hi = nominal + (hi - nominal) * 2;
  for(let i = 0; i < 60; i++){ const m = (lo + hi) / 2; if(jointAt(lanes, m, today) < 0.80) lo = m; else hi = m; }
  /* whole day, so the quoted date actually clears 0.80: settle the bisection's last
     fraction against the same joint, so d80 IS the first day a day-by-day scan finds */
  let d80 = Math.ceil(hi);
  while(d80 > nominal && jointAt(lanes, d80 - 1, today) >= 0.80) d80--;
  while(jointAt(lanes, d80, today) < 0.80) d80++;
  // NB weeksLater may be NEGATIVE when a deadline exists (the plan lands inside it)
  return {rangedLanes: lanes.length, byDate, byMonth, pAll, d80, weeksLater: (d80 - byDate) / 7,
    laneP, excludedSingle, stale, covered, sharedWork, linked, deadline,
    passed: passed ? {...passed, agoDays: today - passed.day} : null};
}
