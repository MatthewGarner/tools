/* Risk register core. Pure and storage-free — schema, seeded Monte Carlo
   exposure, ranking, staleness, merge/promote, markdown, (de)serialise.
   Exposure = likelihood × impact, each sampled as a 90% interval. A likelihood is normal,
   limited to 0 to 100%, as Tree and Bets read a chance. An impact is lognormal when its low
   end is positive, else normal. */
import {averageAmount} from '../assets/averages.js';
import {rangeQuantile} from '../assets/quantile-grid.js';
import {mulberry32, gaussian, rangeSampler, quantile, fmt} from '../assets/series.js';

export const SEED = 0x4E48, NSIM = 4000;
const nextId = () => (globalThis.crypto?.randomUUID?.() ?? 'e' + (++seq));
let seq = 0;
const iso = d => (d instanceof Date ? d : new Date()).toISOString();
const effDist = lo => lo > 0 ? 'logn' : 'norm';           // matches fermi's effDist for auto
export const isRisk = e => !!e && e.kind === 'risk';   // board items (fact/assumption/belief) share doc.entries but stay off the wizard + register
export const isOpportunity = e => !!e && e.kind === 'opportunity';
export const modeOf = doc => doc?.mode === 'success' ? 'success' : 'risk';
export const registerKind = doc => modeOf(doc) === 'success' ? 'opportunity' : 'risk';
export const isRegisterEntry = (doc, entry) => entry?.kind === registerKind(doc);
export function isCompleteRange(range, min = 0, max = Infinity){
  return Array.isArray(range) && range.length === 2 &&
    range.every(v => Number.isFinite(v) && v >= min && v <= max) && range[0] <= range[1];
}
export const isScoreable = e => !!e && isCompleteRange(e.p, 0, 100) && isCompleteRange(e.impact, 0);

export function newEntry(text, over = {}){
  const now = iso(new Date());
  return {id: nextId(), text: text || '', kind: 'risk', tag: null, cluster: null, essential: false,
    p: null, impact: null, actions: [], votes: 0, status: 'open',
    created: now, lastReviewed: now, ...over};
}

/* First-run seed so premortem greets with a populated, EV-ranked register instead
   of a blank wizard form (the same first-impression fix duel makes by prefilling).
   Fictional Lantern reading app — no real products. p in %, impact in £k, both 90%
   ranges; a few carry an owned action so the register reads complete. */
export function exampleDoc(){
  const risk = (text, p, impact, action) => newEntry(text,
    {p, impact, actions: action ? [{text: action, owner: '', done: false, votes: 0}] : []});
  return {v: 1, id: 'example-lantern', title: 'Lantern 2.0 launch',
    question: "It's launch + 90 days and Lantern 2.0 flopped. Why?",
    unit: '£k', people: 5, phase: 'FRAME',
    entries: [
      risk('The new onboarding loses more users than the old flow', [30, 55], [60, 180], 'A/B the old vs new onboarding before cutover'),
      risk('The sync-engine rewrite ships a data-loss bug', [10, 30], [100, 400], 'Shadow-write for two weeks before the switch'),
      risk('App-store review rejects the referral mechanic', [15, 35], [30, 120], 'Pre-submit the referral flow for review'),
      risk('Offline downloads become a wholesale library copy', [20, 40], [20, 70]),
      risk('Push-notification changes tank opt-in rates', [25, 50], [15, 60]),
    ]};
}

/* What a risk costs on average: the average likelihood times the average impact, worked out rather than sampled,
   so two close risks keep one order. The likelihood's average allows for its limits at 0 and 100%. */
const LEVELS = 400;
function averageExposure({p, impact}){
  const at = rangeQuantile(p[0], p[1], 'norm'); let sum = 0;
  for(let i = 0; i < LEVELS; i++) sum += Math.max(0, Math.min(100, at((i + .5) / LEVELS)));
  return sum / LEVELS / 100 * averageAmount(impact);
}

/* Map<id, {mean,p50,p10,p90}> for scoreable entries, plus a .portfolio (per-sim sum). portfolio.loss is what a run
   actually costs: each risk either happens, at its impact, or does not. Exposure averages that away. Its draws
   come from their own stream, so the exposure figures do not depend on it. */
export function exposure(entries, {seed = SEED, nsim = NSIM} = {}){
  const rand = mulberry32(seed), gauss = gaussian(rand), happens = mulberry32(seed ^ 0x10555);
  const scored = entries.filter(isScoreable);
  const sm = scored.map(e => ({
    pS: rangeSampler(e.p[0], e.p[1], 'norm', rand, gauss),
    iS: rangeSampler(e.impact[0], e.impact[1], effDist(e.impact[0]), rand, gauss),
  }));
  const cols = scored.map(() => new Float64Array(nsim));
  const port = new Float64Array(nsim), loss = new Float64Array(nsim);
  for(let s = 0; s < nsim; s++){
    let sum = 0, lost = 0;
    for(let j = 0; j < sm.length; j++){
      const p = Math.max(0, Math.min(100, sm[j].pS()));
      const im = Math.max(0, sm[j].iS());
      const ex = p / 100 * im;
      cols[j][s] = ex; sum += ex;
      if(happens() < p / 100) lost += im;
    }
    port[s] = sum; loss[s] = lost;
  }
  const q3 = arr => { const s = Float64Array.from(arr).sort();
    return {p50: quantile(s, .5), p10: quantile(s, .1), p90: quantile(s, .9)}; };
  /* the average of the worst 5% of runs, which here are the dearest */
  const worst = arr => { const s = Float64Array.from(arr).sort().subarray(-Math.max(1, Math.round(.05 * nsim))); return s.reduce((t, v) => t + v, 0) / s.length; };
  const map = new Map();
  scored.forEach((e, j) => map.set(e.id, {mean: averageExposure(e), ...q3(cols[j])}));
  const mean = scored.reduce((t, e) => t + map.get(e.id).mean, 0);
  map.portfolio = sm.length ? {mean, ...q3(port), loss: {...q3(loss), tail: worst(loss)}} : {mean: 0, p50: 0, p10: 0, p90: 0, loss: {p50: 0, p10: 0, p90: 0, tail: 0}};
  return map;
}

/* scoreable entries by average exposure, highest first, then the rest in original order. The average, because a rare
   and severe risk costs little in the middle run and a lot over many. */
export function ranked(entries, exp){
  const scored = entries.filter(isScoreable).slice()
    .sort((a, b) => (exp.get(b.id)?.mean || 0) - (exp.get(a.id)?.mean || 0));
  const rest = entries.filter(e => !isScoreable(e));
  return [...scored, ...rest];
}

const DAY = 86400000;
export function staleness(entry, now = new Date()){
  if(!entry?.lastReviewed || !Number.isFinite(Date.parse(entry.lastReviewed))) return 'unknown';
  const age = (now - new Date(entry.lastReviewed)) / DAY;
  return age < 30 ? 'fresh' : age <= 90 ? 'ageing' : 'stale';
}
export function staleCount(entries, now = new Date()){
  return entries.filter(e => staleness(e, now) === 'stale').length;
}

/* src absorbed into dst (action lists concatenated), src removed; new array */
export function mergeEntries(entries, srcId, dstId){
  const src = entries.find(e => e.id === srcId);
  return entries.filter(e => e.id !== srcId).map(e =>
    e.id === dstId && src ? {...e, actions: [...e.actions, ...src.actions]} : e);
}

export function promote(entry, p, impact){ return {...entry, kind: 'risk', p, impact}; }
export function promoteOpportunity(entry){
  return {...entry, kind: 'opportunity', tag: null, p: null, impact: null, essential: false};
}

const pctRange = p => p ? p[0] + '–' + p[1] + '%' : '—';
export function markdown(doc, exp, now = new Date()){
  if(modeOf(doc) === 'success') return successMarkdown(doc, now);
  const u = doc.unit ? ' ' + doc.unit : '';
  const risks = (doc.entries || []).filter(isRisk);   // export the register (risks), never board items
  const rows = ranked(risks, exp);
  const unscored = rows.filter(e => !isScoreable(e)).length;
  const out = ['# ' + (doc.title || 'Risk register'),
    doc.question ? '\n_' + doc.question + '_' : '', '',
    '| # | Risk | Likelihood | Impact' + u + ' | Exposure' + u + ' (average [P10–P90]) | Status | Age |',
    '|---|------|-----------|--------|--------------------------|--------|-----|'];
  rows.forEach((e, i) => {
    const x = isScoreable(e) ? exp.get(e.id) : null;
    out.push('| ' + (i + 1) + ' | ' + e.text + ' | ' + pctRange(e.p) + ' | ' +
      (e.impact ? e.impact[0] + '–' + e.impact[1] : '—') + ' | ' +
      (x ? fmt(x.mean) + ' [' + fmt(x.p10) + '–' + fmt(x.p90) + ']' : 'Unscored') + ' | ' + e.status + ' | ' + staleness(e, now) + ' |');
  });
  if(unscored) out.push('', (unscored === 1 ? '1 unscored risk is in the table. The portfolio exposure excludes it until it has a score.' : unscored + ' unscored risks are in the table. The portfolio exposure excludes them until they have a score.'));
  const acts = risks.flatMap(e => e.actions.map(a => ({...a, risk: e.text})))
    .sort((a, b) => (b.votes || 0) - (a.votes || 0));
  if(acts.length){
    out.push('', '## Actions', '');
    for(const a of acts) out.push('- ' + a.text + (a.owner ? '. Owner: ' + a.owner : '') + ' _(' + a.risk + ')_');
  }
  return out.join('\n') + '\n';
}

function successMarkdown(doc, now){
  const opportunities = (doc.entries || []).filter(isOpportunity).slice().sort((a, b) =>
    Number(b.essential) - Number(a.essential) ||
    b.actions.reduce((s, x) => s + (x.votes || 0), 0) - a.actions.reduce((s, x) => s + (x.votes || 0), 0));
  const out = ['# ' + (doc.title || 'Success register'),
    doc.question ? '\n_' + doc.question + '_' : '',
    '', '## Success register', '', 'This is a pre-parade. The conditions are commitments. They are not a forecast of success.',
    '', '| # | Opportunity | Commitment | Actions | Status | Review |',
    '|---|-------------|------------|---------|--------|--------|'];
  opportunities.forEach((e, i) => {
    const votes = e.actions.reduce((s, a) => s + (a.votes || 0), 0);
    out.push('| ' + (i + 1) + ' | ' + e.text + ' | ' + (e.essential ? 'Must make true' : 'Supporting') +
      ' | ' + e.actions.length + ' (' + votes + ' votes) | ' + e.status + ' | ' + staleness(e, now) + ' |');
  });
  const acts = opportunities.flatMap(e => e.actions.map(a => ({...a, opportunity: e.text})))
    .sort((a, b) => (b.votes || 0) - (a.votes || 0));
  if(acts.length){
    out.push('', '## Deliberate actions', '');
    for(const a of acts) out.push('- ' + a.text + (a.owner ? '. Owner: ' + a.owner : '') + ' _(' + a.opportunity + ')_');
  }
  return out.join('\n') + '\n';
}

export function serialise(doc){ return JSON.stringify({...doc, v: doc.v || 1}); }
export function deserialise(str){ try{ return JSON.parse(str); }catch(e){ return null; } }
