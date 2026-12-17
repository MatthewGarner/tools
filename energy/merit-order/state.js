import {WORLDS, CONDITIONS, DEFAULT_PARAMS} from './scenarios.js';
/* URL state codec for the GB merit-order tool (v2). State's source of truth is
   {condition, params, adv}: params drive buildStack(); adv is per-block hand-edits
   ({name:[cap,cost]}); condition names the active Conditions preset. A legacy v1
   hash (archetype names absent in v2) decodes to null → caller falls back to the
   GB-today default. No DOM here (node-testable).

   v2 URL schema: {v:2, w?:worldKey, c:conditionKey|null, params:{…}, adv?:{name→[cap,cost]}}.
   `w` absent → GB today (so Phase-1 v2 hashes still decode). The caller guards an unknown
   world key against WORLDS before use (a corrupt shared URL falls back to gbToday). */
export function encodeStateV2({world, condition, params, adv}){
  const obj = {v: 2, c: condition ?? null, params};
  if(world && world !== 'gbToday') obj.w = world;
  if(adv && Object.keys(adv).length) obj.adv = adv;
  return obj;
}
/* Ranges are the controls' own (index.html sliders, the edit stepper); imports, storageAvail and
   chargePrice have no control, so they take a sane physical range. A missing, null, empty or
   non-numeric value is dropped, so the world's own default applies at merge time. */
const RANGES = {gas: [20, 300], carbon: [20, 100], wind: [0, 1], solar: [0, 1], mustRunDepth: [0, 50],
  imports: [0, 30], storageAvail: [0, 1], chargePrice: [0, 300]};
const ADV_CAP = [0, 90], ADV_COST = [-200, 400];
const num = raw => (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) ? Number(raw) : NaN;
const clampTo = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

const own = (o, k) => Object.hasOwn(o, k);
/* Every field is checked against its own allowed set, own keys only: a link naming
   '__proto__', 'constructor' or 'toString' as a world or condition, or carrying a wrong
   type, is unreadable (null → the caller uses the default state and says so). */
export function decodeStateV2(obj){
  if(!obj || typeof obj !== 'object' || obj.v !== 2 || typeof obj.params !== 'object' || !obj.params || Array.isArray(obj.params)) return null;
  if(obj.w != null && !(typeof obj.w === 'string' && own(WORLDS, obj.w))) return null;
  /* 'custom' is the page's own mark for a hand-edited state (app.js markCustom) */
  if(obj.c != null && !(typeof obj.c === 'string' && (obj.c === 'custom' || own(CONDITIONS, obj.c)))) return null;
  const world = obj.w ?? 'gbToday';
  const params = {};
  for(const [k, range] of Object.entries({...RANGES, demand: [0, WORLDS[world].params.demandMax]})){
    const v = own(obj.params, k) ? num(obj.params[k]) : NaN;
    if(Number.isFinite(v)) params[k] = clampTo(v, range);
  }
  if(typeof obj.params.mustRunOn === 'boolean') params.mustRunOn = obj.params.mustRunOn;
  const adv = {};
  if(obj.adv && typeof obj.adv === 'object' && !Array.isArray(obj.adv)) for(const [name, row] of Object.entries(obj.adv)){
    if(!Array.isArray(row) || name === '__proto__') continue;
    const cap = num(row[0]), cost = num(row[1]);
    const c = Number.isFinite(cap) ? clampTo(cap, ADV_CAP) : null, k = Number.isFinite(cost) ? clampTo(cost, ADV_COST) : null;
    if(c !== null || k !== null) adv[name] = [c, k];
  }
  return {world, condition: obj.c ?? null, params, adv};
}

/* v3: the day instrument. {v:3, s:sceneKey, p:{only what differs from that scene}, h:hour}.
   Older links still open: a v2 snapshot becomes the nearest day (its fleet, fuel prices,
   weather and demand carried across as well as one picture of one instant can say), at 18:00. */
import {SCENES, DEFAULTS, RANGES as DAY_RANGES, normalise, sceneOf, DEMAND, WIND_CF, SUN_CF} from './day.js';
import {FES_EE, FES_HE} from './technologies.js';

const round = (v, step) => { const d = Math.max(0, -Math.floor(Math.log10(step))); return Number((Math.round(v / step) * step).toFixed(d)); };
export function encodeStateV3({scene, p, hour}){
  const base = sceneOf(scene).p, diff = {};
  for(const k of Object.keys(DEFAULTS)){ const v = round(p[k], DAY_RANGES[k][2]); if(v !== base[k]) diff[k] = v; }
  const out = {v: 3, s: sceneOf(scene).key};
  if(Object.keys(diff).length) out.p = diff;
  const h = Math.round(hour);
  if(h !== 18) out.h = h;
  return out;
}

function fromV2(old){
  const {world, params: q} = old;
  const sceneKey = world === 'ht' || world === 'ee' || world === 'he' ? 'ht' : world === 'fb' ? 'fb' : 'jan';
  const p = {...sceneOf(sceneKey).p};
  const fleetFrom = cat => { const by = k => cat.find(t => t.key === k)?.installed ?? 0;
    return {windCap: by('wind'), solarCap: by('solar'), nuclear: by('nuclear'), biomass: by('biomass'), ccgt: by('gasCCGT'), ocgt: by('gasOCGT'), ccs: by('gasCCS'), h2: by('hydrogen'), fleet: by('bess')}; };
  if(world === 'ee') Object.assign(p, fleetFrom(FES_EE));
  if(world === 'he') Object.assign(p, fleetFrom(FES_HE));
  const typical = WORLDS[world].params.demand;
  if(q.gas != null) p.gas = q.gas;
  if(q.carbon != null) p.carbon = q.carbon;
  if(q.wind != null) p.wind = q.wind / DEFAULT_PARAMS.wind;
  if(q.solar != null) p.sun = q.solar / DEFAULT_PARAMS.solar;
  p.dem = (q.demand ?? typical) / DEFAULT_PARAMS.demand;
  if(q.imports != null) p.imp = q.imports;
  if(q.mustRunOn) p.windBid = -(q.mustRunDepth ?? DEFAULT_PARAMS.mustRunDepth);
  return {scene: sceneKey, p: normalise(p), hour: 18, upgraded: 'merit-order'};
}

/* Intraday ("A day through the stack", E5) folded into this page in December 2026. Its links carried
   {v: 1|2, c: preset|null, p: differences from its defaults}; v1 links were read against older defaults.
   Its day was a 0-to-1 shape between a trough and a peak, a flat wind availability, and a solar bell
   between sunrise and sunset. They open as the nearest day here: the trough and peak set Demand and
   Evening peak, the sun's hours set Daylight, and the storage fleet becomes the grid's batteries. */
const INTRADAY_DEFAULTS = {trough: 21, peak: 32, solarPeak: 9, sunrise: 5, sunset: 21, gas: 100, carbon: 50, wind: 0.32, fleetGW: 0, fleetH: 2, rte: 0.85};
const INTRADAY_DEFAULTS_V1 = {...INTRADAY_DEFAULTS, trough: 22, peak: 44, solarPeak: 6};
const INTRADAY_RANGES = {trough: [18, 40], peak: [30, 60], solarPeak: [0, 14], sunrise: [0, 12], sunset: [12, 24],
  gas: [40, 300], carbon: [0, 150], wind: [0, 1], fleetGW: [0, 12], fleetH: [1, 6], rte: [0.5, 1]};
const INTRADAY_PRESETS = ['winter', 'summerSun', 'gasSpike', 'bigFleet'];
const mean = a => a.reduce((x, y) => x + y) / a.length;

export function isIntradayState(obj){
  /* Merit order's own v1 ({v:1, p:{name:[cap, cost, …]}, d}) and v2 ({v:2, w, params}) are not Intraday's */
  return !!obj && typeof obj === 'object' && (obj.v === 1 || obj.v === 2) && !('params' in obj) && !('w' in obj) && !('d' in obj)
    && typeof obj.p === 'object' && obj.p !== null && !Array.isArray(obj.p) && !Object.values(obj.p).some(v => Array.isArray(v));
}
export function fromIntraday(obj){
  if(!isIntradayState(obj)) return null;
  if(obj.c != null && !(typeof obj.c === 'string' && INTRADAY_PRESETS.includes(obj.c))) return null;
  const q = {...(obj.v === 1 ? INTRADAY_DEFAULTS_V1 : INTRADAY_DEFAULTS)};
  for(const k of Object.keys(INTRADAY_DEFAULTS)){
    const raw = Object.hasOwn(obj.p, k) ? obj.p[k] : undefined;
    const v = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
    if(Number.isFinite(v)) q[k] = Math.min(INTRADAY_RANGES[k][1], Math.max(INTRADAY_RANGES[k][0], v));
  }
  q.trough = Math.min(q.trough, q.peak);
  if(q.sunset <= q.sunrise) q.sunset = q.sunrise + 1;
  const light = q.sunset - q.sunrise, scene = light >= 12 ? 'may' : 'jan';
  /* demand here is dem × (mean + swing × (January's shape − mean)); match its lowest and highest hours */
  const M = mean(DEMAND), lo = Math.min(...DEMAND), hi = Math.max(...DEMAND);
  const b = (q.peak - q.trough) / (hi - lo), a = (q.trough + q.peak - b * (lo + hi - 2 * M)) / (2 * M);
  const p = {...sceneOf(scene).p, dem: a, swing: a > 0 ? b / a : 1, light,
    sun: q.solarPeak / (sceneOf(scene).p.solarCap * Math.max(...SUN_CF)), wind: q.wind / mean(WIND_CF),
    gas: q.gas, carbon: q.carbon, fleet: q.fleetGW, fleetH: Math.round(q.fleetH)};
  return {scene, p: normalise(p, sceneOf(scene).p), hour: 18, upgraded: 'intraday'};
}

/* Any link this page has ever written → {scene, p, hour} (upgraded: true for an older link), or null. */
export function decodeState(obj){
  if(isIntradayState(obj)) return fromIntraday(obj);
  if(obj && typeof obj === 'object' && obj.v === 2){ const old = decodeStateV2(obj); return old ? fromV2(old) : null; }
  if(!obj || typeof obj !== 'object' || obj.v !== 3) return null;
  if(obj.s != null && !(typeof obj.s === 'string' && SCENES.some(s => s.key === obj.s))) return null;
  if(obj.p != null && (typeof obj.p !== 'object' || Array.isArray(obj.p))) return null;
  const scene = sceneOf(obj.s).key;
  const hour = Number.isInteger(obj.h) && obj.h >= 0 && obj.h <= 23 ? obj.h : 18;
  return {scene, p: normalise(obj.p ?? {}, sceneOf(scene).p), hour};
}
