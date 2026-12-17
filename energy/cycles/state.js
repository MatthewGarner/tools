/* URL state for /cycles. v2, the life instrument: {v:2, s:sceneKey, p:{only what differs from that
   scene}, y:year (0-based, omitted for year 1)}. The earlier Cycle budget wrote its source text
   ({t:'battery: …', e:rail}); those links, saved copies, templates and drafts still open: each
   range becomes its middle, read by the earlier tool's own parser, and the year is the first. */
import {SCENES, DEFAULTS, RANGES, normalise, sceneOf} from './life.js';
import {parse} from './parse.js';

export function encodeState({scene, p, year}){
  const base = sceneOf(scene).p, diff = {}, n = normalise(p);
  for(const k of Object.keys(DEFAULTS)) if(n[k] !== base[k]) diff[k] = n[k];
  const out = {v: 2, s: sceneOf(scene).key};
  if(Object.keys(diff).length) out.p = diff;
  const y = Math.max(0, Math.min(n.years - 1, Math.round(year) || 0));
  if(y) out.y = y;
  return out;
}

const mid = r => r ? (r.lo + r.hi) / 2 : null;
/* The earlier tool's source text → this tool's inputs, or null when it describes no battery.
   clamped: some value lay beyond a slider and moved to its nearest end. */
export function fromSource(text){
  if(typeof text !== 'string' || !text.trim()) return null;
  const m = parse(text);
  if(!m.spread && !m.battery && !m.cycles) return null;
  const raw = {...DEFAULTS, augAt: 0};
  if(m.spread){ raw.lo = m.spread.lo; raw.hi = m.spread.hi; }
  raw.second = m.second ? mid(m.second) * 100 : 0;
  if(m.charge) raw.charge = mid(m.charge);
  if(m.drift) raw.drift = mid(m.drift) * 100;
  if(m.rte) raw.rte = mid(m.rte) * 100;
  if(m.battery?.mwh) raw.mwh = m.battery.mwh;
  if(m.fade) raw.fade = mid(m.fade) * 100;
  if(m.calendar) raw.cal = mid(m.calendar) * 100;
  if(m.cycles){ raw.budget = m.cycles.budget; raw.years = m.cycles.years; }
  if(m.augment) raw.aug = mid(m.augment) / 1000;
  if(m.discount) raw.disc = mid(m.discount) * 100;
  const p = normalise(raw);
  const clamped = Object.keys(DEFAULTS).some(k => raw[k] < RANGES[k][0] - 1e-9 || raw[k] > RANGES[k][1] + 1e-9);
  return {p, clamped};
}

/* Any state this page has ever written → {scene, p, year, upgraded?, clamped?}, or null. */
export function decodeState(obj){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if(typeof obj.t === 'string' && obj.v === undefined){
    const old = fromSource(obj.t);
    return old ? {scene: SCENES[0].key, p: old.p, year: 0, upgraded: 'source', clamped: old.clamped} : null;
  }
  if(obj.v !== 2) return null;
  if(obj.s != null && !(typeof obj.s === 'string' && SCENES.some(s => s.key === obj.s))) return null;
  if(obj.p != null && (typeof obj.p !== 'object' || Array.isArray(obj.p))) return null;
  const scene = sceneOf(obj.s).key, p = normalise(obj.p ?? {}, sceneOf(scene).p);
  const year = Number.isInteger(obj.y) && obj.y >= 0 && obj.y < p.years ? obj.y : 0;
  return {scene, p, year};
}
