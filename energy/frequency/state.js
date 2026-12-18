/* URL state for /frequency: {i, tr, dr, dm, dc, g} as every earlier link wrote it (inertia, power
   lost, the three battery services and grid-forming), plus s, the starting grid, and at, the moment
   in hundredths of a second when the reader moved it off the lowest point. Earlier links have
   neither: they open at their own settings, at the lowest point. */
import {SCENES, START, normalise, sceneOf} from './grid.js';

const FIELDS = {i: 'sync', tr: 'trip', dr: 'dr', dm: 'dm', dc: 'dc', g: 'gfm'};
export function encodeState({scene, p, at = null}){
  const n = normalise(p), out = {};
  for(const [k, q] of Object.entries(FIELDS)) out[k] = n[q];
  // An edited grid can match a different preset. Keep its original reset point in that case too.
  const key = sceneOf(scene).key;
  if(key !== START || !same(n, sceneOf(START).p)) out.s = key;
  if(at != null) out.at = Math.max(0, Math.min(3000, Math.round(at * 100)));
  return out;
}
const same = (a, b) => Object.values(FIELDS).every(k => a[k] === b[k]);
/* Any state this page has ever written → {scene, p, at}, or null when it cannot be read. Values
   outside the sliders move to their nearest end; dr and dm are optional, as links from before
   those services existed omit them. */
export function decodeState(s){
  if(!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const raw = {};
  for(const [k, q] of Object.entries(FIELDS)){
    const v = s[k];
    if(v == null){ if(k === 'dr' || k === 'dm'){ raw[q] = 0; continue; } return null; }
    if(typeof v !== 'number' || !Number.isFinite(v)) return null;
    raw[q] = v;
  }
  if(s.s != null && !(typeof s.s === 'string' && SCENES.some(x => x.key === s.s))) return null;
  if(s.at != null && !(Number.isInteger(s.at) && s.at >= 0 && s.at <= 3000)) return null;
  const p = normalise(raw);
  const scene = s.s ?? SCENES.find(x => same(x.p, p))?.key ?? START;
  return {scene, p, at: s.at != null ? s.at / 100 : null};
}
