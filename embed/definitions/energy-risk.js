import {faces} from '../../assets/typography.js';
import {SCENES, DEFAULTS, RANGES, KINDS, runDeal, normalise, sceneOf} from '../../energy/risk/deal.js';
import {scene, restingView, toSVG, palette, summary} from '../../energy/risk/instrument.js';
import {decodeState} from '../../energy/risk/state.js';
import {base, object, num, int, choice, range, select, context, fullTool} from './classic-shared.js';

/* The article view is the page's own resting picture: one market, one contract, one year's rank.
   r is the rank in hundredths (1 to 99). A pinned contract stays on the page; an article shows one. */
const params = object({kind: choice(Object.keys(KINDS)), ...Object.fromEntries(Object.keys(RANGES).map(k => [k, num(RANGES[k][0], RANGES[k][1])]))});
const full = ({s, p, r}) => ({v: 2, s, p: normalise(p, sceneOf(s).p), r});
const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
const knob = (label, key) => range(label, ['p', key], RANGES[key][0], RANGES[key][1], RANGES[key][2]);

export const definition = base('energy-risk', 'Risk transfer', 'See what a floor, a toll or revenue insurance does to a battery\'s bad years and good, and what it costs on average.',
  {v: 2, s: SCENES[0].key, p: {...DEFAULTS}, r: 10},
  object({v: choice([2]), s: choice(SCENES.map(s => s.key)), p: params, r: int(1, 99)}),
  {scene: select('Starting contract', ['s'], SCENES.map(s => s.key)), year: range('The year, by rank in 100 (worst first)', ['r'], 1, 99),
   kind: select('Contract', ['p', 'kind'], Object.keys(KINDS)), debt: knob('Debt service, £k/MW a year', 'debt'),
   low: knob('Merchant, low end (5th in 100), £k/MW', 'lo'), high: knob('Merchant, high end (95th in 100), £k/MW', 'hi'),
   floor: knob('Floor, £k/MW', 'F'), keep: knob('Kept above the floor, %', 'keep'), toll: knob('Toll, £k/MW', 'T'),
   cover: knob('Insurance pays below, £k/MW', 'A'), limit: knob('Insurance pays at most, £k/MW', 'L')},
  {deal: {title: 'A contract against the merchant year', description: 'What the contract pays for each merchant year, beside every year from worst to best, on one axis. Illustrative.',
    controls: ['year', 'kind', 'debt', 'low', 'high', 'floor', 'keep', 'toll', 'cover', 'limit'],
    render(state, ctx){
      const c = context(ctx), k = c.colors ?? {}, R = runDeal(state.p), r = state.r / 100;
      const C = {ink: k.ink, muted: k.muted, bg: k.bg || k.card, line: k.border, hair: mix(k.border, k.bg || k.card, .55), accent: k.accent, accentInk: k.accentInk || k.accent};
      const width = c.width, height = width < 560 ? 340 : Math.round(Math.min(500, Math.max(380, width * .44)));
      const sc = scene(R, restingView(R, r), {width, height, C, P: palette(c.dark), measure: c.measure, font: faces(c.type).sans, numberFont: faces(c.type).number});
      return {svg: toSVG(sc, {title: 'Risk transfer: ' + summary(R, r)}), summary: summary(R, r) + ' The model is illustrative: one representative year on a lognormal range, and no counterparty credit.'};
    }}});
definition.views.deal.defaultControls = ['year', 'kind', 'debt'];
definition.fullTool = fullTool('energy-risk');
/* Older articles carry the earlier tool's source text ({t, e}): they open with its merchant range and first contract. */
definition.upgrade = state => {
  if(state && typeof state === 'object' && typeof state.t === 'string' && state.v === undefined){ const d = decodeState(state); if(d) return full({s: d.scene, p: d.p, r: Math.round(d.rank * 100)}); }
  return state;
};
