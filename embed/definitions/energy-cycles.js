import {faces} from '../../assets/typography.js';
import {SCENES, DEFAULTS, RANGES, runLife, normalise, sceneOf} from '../../energy/cycles/life.js';
import {scene, restingView, toSVG, palette, summary} from '../../energy/cycles/instrument.js';
import {decodeState} from '../../energy/cycles/state.js';
import {base, object, num, int, choice, range, select, context, fullTool} from './classic-shared.js';

/* The article view is the page's own resting picture: one complete input set, one year of the life. */
const params = object(Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, num(RANGES[k][0], RANGES[k][1])])));
const full = ({s, p, y}) => ({v: 2, s, p: normalise(p, sceneOf(s).p), y});
const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
const knob = (label, key) => range(label, ['p', key], RANGES[key][0], RANGES[key][1], RANGES[key][2]);

export const definition = base('energy-cycles', 'Cycle budget', "See what one cycle of a battery costs over its life, and whether wear or the warranty sets that price.",
  {v: 2, s: SCENES[0].key, p: {...SCENES[0].p}, y: 0},
  object({v: choice([2]), s: choice(SCENES.map(s => s.key)), p: params, y: int(0, 24)}),
  {scene: select('Starting battery', ['s'], SCENES.map(s => s.key)), year: range('Year of the life (from 0)', ['y'], 0, 24),
   second: knob('Second cycle, % of the first', 'second'), budget: knob('Warranty cycles', 'budget'), years: knob('Warranty years', 'years'),
   fade: knob('Wear per cycle, % of capacity', 'fade'), aug: knob('Top-up cost, £/kWh', 'aug'), topup: knob('Top up in year (0: never)', 'augAt')},
  {life: {title: "A cycle's price over a battery's life", description: "This year's chances to cycle, best first, beside each year's cycle price on one axis. Illustrative.",
    controls: ['year', 'second', 'budget', 'years', 'fade', 'aug', 'topup'],
    render(state, ctx){
      const c = context(ctx), k = c.colors ?? {}, R = runLife(state.p), y = Math.min(state.y, R.p.years - 1);
      const C = {ink: k.ink, muted: k.muted, bg: k.bg || k.card, line: k.border, hair: mix(k.border, k.bg || k.card, .55), accent: k.accent, accentInk: k.accentInk || k.accent};
      const width = c.width, height = width < 560 ? 340 : Math.round(Math.min(500, Math.max(380, width * .44)));
      const sc = scene(R, restingView(R, y), {width, height, C, P: palette(c.dark), measure: c.measure, font: faces(c.type).sans, numberFont: faces(c.type).number});
      return {svg: toSVG(sc, {title: 'Cycle budget: ' + summary(R, y)}), summary: summary(R, y) + ' The model is illustrative: one value per input, linear wear and no market depth.'};
    }}});
definition.views.life.defaultControls = ['year', 'second', 'budget'];
definition.fullTool = fullTool('energy-cycles');
/* Older articles carry the earlier tool's source text ({t, e}): they open at the middle of each range. */
definition.upgrade = state => {
  if(state && typeof state === 'object' && typeof state.t === 'string' && state.v === undefined){ const d = decodeState(state); if(d) return full({s: d.scene, p: d.p, y: d.year}); }
  return state;
};
