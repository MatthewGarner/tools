import {SCENES, DEFAULTS, RANGES, runDay, normalise, sceneOf} from '../../energy/merit-order/day.js';
import {scene, restingView, toSVG, palette, summary} from '../../energy/merit-order/instrument.js';
import {decodeState} from '../../energy/merit-order/state.js';
import {base, object, num, int, choice, range, select, context} from './classic-shared.js';

/* The article view is the page's own resting picture: one complete parameter set, one hour. */
const params = object(Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, num(RANGES[k][0], RANGES[k][1])])));
const full = ({s, p, h}) => ({v: 3, s, p: normalise(p, sceneOf(s).p), h});
const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
const knob = (label, key) => range(label, ['p', key], RANGES[key][0], RANGES[key][1], RANGES[key][2]);

const v1 = base('energy-merit-order', 'Merit order', "See the plant that sets each hour's price, and what a battery earns from the gap.",
  {v: 3, s: 'jan', p: {...SCENES[0].p}, h: 18},
  object({v: choice([3]), s: choice(SCENES.map(s => s.key)), p: params, h: int(0, 23)}),
  {scene: select('Starting day', ['s'], SCENES.map(s => s.key)), hour: range('Hour', ['h'], 0, 23),
   wind: knob('Wind (× the January day)', 'wind'), dem: knob('Demand (× the January day)', 'dem'), gas: knob('Gas price, p/therm', 'gas'),
   carbon: knob('Carbon price, £/t', 'carbon'), fleet: knob('Grid batteries, GW', 'fleet')},
  {day: {title: 'A day through the merit order', description: "The hour's offers, cheapest first, beside each hour's price on one axis. Illustrative.",
    controls: ['hour', 'wind', 'dem', 'gas', 'carbon', 'fleet'],
    render(state, ctx){
      const c = context(ctx), k = c.colors ?? {}, day = runDay(state.p);
      const C = {ink: k.ink, muted: k.muted, bg: k.bg || k.card, line: k.border, hair: mix(k.border, k.bg || k.card, .55), accent: k.accent, accentInk: k.accentInk || k.accent};
      const width = c.width, height = width < 560 ? 320 : Math.round(Math.min(480, Math.max(340, width * .42)));
      const sc = scene(day, restingView(day, state.h), {width, height, C, P: palette(c.dark), measure: c.measure, font: 'system-ui,sans-serif'});
      return {svg: toSVG(sc, {title: 'Merit order: ' + summary(day, state.h)}), summary: summary(day, state.h) + ' The model is illustrative: one day, a uniform price and perfect foresight, with no network constraints or strategic bidding.'};
    }}});
v1.views.day.defaultControls = ['hour', 'wind', 'gas'];
/* Older articles carry the one-moment state (v2): they open as the nearest day at 18:00. */
v1.upgrade = state => {
  if(state && typeof state === 'object' && state.v === 2){ const d = decodeState(state); if(d) return full({s: d.scene, p: d.p, h: d.hour}); }
  return state;
};
export const definition = v1;
