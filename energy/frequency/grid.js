/* /frequency: the page's model. The controls, their ranges, the four starting grids and the goals;
   runGrid() runs engine.simulate and splits what covers the lost power at each moment. Pure. */
import {simulate, F0, LIMIT_HZ, UFLS_STAGES, GFM_GVAS_PER_GW} from './engine.js';

// A demand cut is instantaneous. Keep every step for readings and thin only the paths we draw.
export const T_END = 30, STEP = .01;
export const sample = t => Math.round(Math.max(0, Math.min(T_END, t)) / STEP);
export const SHED_HZ = UFLS_STAGES[0].f;
/* the controls: [min, max, step] */
export const RANGES = {sync: [40, 300, 5], trip: [.2, 1.8, .1], dc: [0, 4.5, .1], dm: [0, 1.5, .1], dr: [0, 1.5, .1], gfm: [0, 40, 1]};
export const KEYS = Object.keys(RANGES);
/* Shared stressed-grid inertia for the three 2030 grids: low enough that the grid without batteries
   cuts demand, high enough that batteries can catch it above the line. */
const LOW = 80;
export const SCENES = [
  {key: 'g2010', label: 'A 2010 grid', p: {sync: 250, trip: 1.0, dc: 0, dm: 0, dr: 0, gfm: 0}},
  {key: 'g2030', label: 'A 2030 grid', p: {sync: LOW, trip: 1.8, dc: 0, dm: 0, dr: 0, gfm: 0}},
  {key: 'stack', label: '2030 with batteries', p: {sync: LOW, trip: 1.8, dc: 1.5, dm: .5, dr: .5, gfm: 20}},
  {key: 'x3', label: 'Three times the batteries', p: {sync: LOW, trip: 1.8, dc: 4.5, dm: 1.5, dr: 1.5, gfm: 40}},
];
export const START = 'g2030';
export const sceneOf = k => SCENES.find(s => s.key === k) ?? SCENES.find(s => s.key === START);
export const DEFAULTS = {...sceneOf(START).p};

/* each input onto its slider's grid and inside its range; anything unreadable takes the fallback */
export function normalise(p, fallback = DEFAULTS){
  const out = {};
  for(const k of KEYS){
    const [lo, hi, st] = RANGES[k], v = p?.[k];
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback[k];
    out[k] = +Math.min(hi, Math.max(lo, Math.round((n - lo) / st) * st + lo)).toFixed(2);
  }
  return out;
}
/* the battery services' total caps how much grid-forming inertia they can give */
export const battGW = p => Math.max(1, Math.round((p.dr + p.dm + p.dc) * 10) / 10);
export const gfmCap = p => Math.round(GFM_GVAS_PER_GW * battGW(p));

/* The parts that cover the lost power, in the order they stack up from zero, and their names. */
export const PARTS = ['damp', 'gov', 'dr', 'dm', 'dc', 'ufls', 'gfm', 'sync'];
export const NAMES = {sync: 'spinning inertia', gfm: 'grid-forming', dc: 'Containment', dm: 'Moderation', dr: 'Regulation', gov: 'generators', damp: 'demand easing', ufls: 'demand cut'};
export const SHORT = {sync: 'inertia', gfm: 'grid-forming', dc: 'DC', dm: 'DM', dr: 'DR', gov: 'generators', damp: 'demand', ufls: 'demand cut'};

export function runGrid(input){
  const p = normalise(input);
  const r = simulate({eSync: p.sync, trip: p.trip, drMw: p.dr, dmMw: p.dm, dcMw: p.dc, eGfm: p.gfm, battMW: battGW(p), load: 30, dt: STEP, tEnd: T_END, parts: true});
  const {f, t} = r, n = f.length, gfm = r.eEff - p.sync;
  /* the spinning mass's share of the power the inertia gives up; grid-forming takes the rest, in proportion */
  const parts = {damp: r.parts.damp, gov: r.parts.gov, dr: r.parts.dr, dm: r.parts.dm, dc: r.parts.dc, ufls: r.parts.ufls,
    gfm: r.parts.inertia.map(v => v * gfm / r.eEff), sync: r.parts.inertia.map(v => v * p.sync / r.eEff)};
  const present = PARTS.filter(k => parts[k].some(v => Math.abs(v) > .01));
  return {p, n, t, f, parts, present, E: r.eEff, gfm, rocof: r.rocof, nadir: r.nadir, settle: r.settle,
    shed: r.shedTotal, shedAt: r.shed, fAt: s => f[sample(s)]};
}

/* Things to try. Each is met by some setting and by none of the starting grids except as noted. */
export const TRIES = [
  {n: 'Lose 1.8 GW and stay above 49.2 Hz', ok: R => R.p.trip >= 1.8 && R.nadir.f >= LIMIT_HZ, w: '49.2 Hz is the limit the GB system is secured to.'},
  {n: 'Lose 1.8 GW at 80 GVA·s or less with no demand cut', ok: R => R.p.sync <= 80 && R.p.trip >= 1.8 && R.shed === 0, w: 'With little spinning mass, only fast response catches the fall before 48.8 Hz.'},
  {n: 'Lose 1.8 GW and fall slower than 0.5 Hz/s', ok: R => R.p.trip >= 1.8 && R.rocof < .5, w: 'Only inertia, spinning or grid-forming, slows the first fall. Nothing else acts in time.'},
  {n: 'Lose at least 1 GW and turn the fall within a second', ok: R => R.p.trip >= 1 && R.nadir.t < 1, w: 'Fast batteries can stop the fall while generators are still ramping up.'},
  {n: 'Lose 1.8 GW and reach 49.8 Hz by 10 s with no demand cut', ok: R => R.p.trip >= 1.8 && R.shed === 0 && R.fAt(10) >= 49.8, w: 'Fast services catch the fall. Slow ones hold the recovery.'},
  {n: 'Grid-forming takes a third of the first hit', ok: R => R.gfm / R.E >= 1 / 3 - 1e-9, w: 'Grid-forming batteries share the first hit with spinning mass. Nothing else can.'},
];
export {F0, LIMIT_HZ};
