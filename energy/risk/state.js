/* URL state for /risk. v2, the payoff instrument: {v:2, s:sceneKey, p:{only what differs from that
   scene}, r:the year's rank in hundredths (omitted at 10), pin:{a pinned contract's own inputs}}.
   The earlier Risk transfer wrote its source text ({t:'merchant: …', e:rail}); those links, saved
   copies, templates and drafts still open: its merchant range, its first contract and, pinned, its
   second, each read by the earlier tool's own parser. */
import {SCENES, DEFAULTS, RANGES, CONTRACT, normalise, sceneOf, pinOf} from './deal.js';
import {parse} from './parse.js';

const R_DEFAULT = 10;
export function encodeState({scene, p, rank, pin}){
  const base = sceneOf(scene).p, diff = {}, n = normalise(p);
  for(const k of Object.keys(DEFAULTS)) if(n[k] !== base[k]) diff[k] = n[k];
  const out = {v: 2, s: sceneOf(scene).key};
  if(Object.keys(diff).length) out.p = diff;
  const r = Math.max(1, Math.min(99, Math.round((rank ?? .1) * 100)));
  if(r !== R_DEFAULT) out.r = r;
  const pn = pinOf(pin);
  if(pn) out.pin = pn;
  return out;
}

/* one leg of the earlier tool → this tool's contract inputs */
function legOf(s){
  const q = s.params ?? {};
  if(s.kind === 'toll') return {kind: 'toll', T: q.fixed, tfee: q.fee ?? 0};
  if(s.kind === 'insure') return {kind: 'insure', A: q.attach, L: q.limit, prem: q.premium};
  if(s.kind === 'floor') return {kind: 'floor', F: q.level, keep: (q.share ?? 0) * 100, ffee: q.fee ?? 0};
  return null;
}
/* The earlier tool's source text → {p, pin, clamped, unit}, or null when it has no merchant range.
   unit: true when it priced in another unit than £k/MW/yr; its numbers are not read then. */
export function fromSource(text){
  if(typeof text !== 'string' || !text.trim()) return null;
  const m = parse(text);
  if(!m.merchant) return null;
  if(m.unit && !/^£k\s*\/\s*MW\s*\/\s*y(ea)?r$/i.test(m.unit.trim())) return {p: {...SCENES[0].p}, pin: null, clamped: false, unit: true};
  const legs = (m.structures ?? []).map(legOf).filter(Boolean);
  const raw = {...DEFAULTS, lo: m.merchant.lo, hi: m.merchant.hi, debt: 0, ...(legs[0] ?? {})};
  const p = normalise(raw), pin = legs[1] ? pinOf({...DEFAULTS, ...legs[1]}) : null;
  const out = (x, keys) => keys.some(k => typeof x[k] === 'number' && (x[k] < RANGES[k][0] - 1e-9 || x[k] > RANGES[k][1] + 1e-9));
  const clamped = out(raw, Object.keys(RANGES)) || (legs[1] ? out(legs[1], CONTRACT.slice(1)) : false);
  return {p, pin, clamped, unit: false};
}

/* Any state this page has ever written → {scene, p, rank, pin, upgraded?, clamped?, unit?}, or null. */
export function decodeState(obj){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if(typeof obj.t === 'string' && obj.v === undefined){
    const old = fromSource(obj.t);
    return old ? {scene: SCENES[0].key, p: old.p, rank: R_DEFAULT / 100, pin: old.pin, upgraded: 'source', clamped: old.clamped, unit: old.unit} : null;
  }
  if(obj.v !== 2) return null;
  if(obj.s != null && !(typeof obj.s === 'string' && SCENES.some(s => s.key === obj.s))) return null;
  if(obj.p != null && (typeof obj.p !== 'object' || Array.isArray(obj.p))) return null;
  if(obj.pin != null && (typeof obj.pin !== 'object' || Array.isArray(obj.pin))) return null;
  const scene = sceneOf(obj.s).key, p = normalise(obj.p ?? {}, sceneOf(scene).p);
  const rank = Number.isInteger(obj.r) && obj.r >= 1 && obj.r <= 99 ? obj.r / 100 : R_DEFAULT / 100;
  return {scene, p, rank, pin: obj.pin ? pinOf(obj.pin) : null};
}
