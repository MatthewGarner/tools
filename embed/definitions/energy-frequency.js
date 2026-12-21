import {faces} from '../../assets/typography.js';
import {runGrid} from '../../energy/frequency/grid.js';
import {scene, restingView, toSVG, palette, summary, outcome} from '../../energy/frequency/instrument.js';
import {decodeState} from '../../energy/frequency/state.js';
import {base, object, num, range, context} from './classic-shared.js';

/* The article view is the page's own resting picture: the trip, what covers the lost power, and the
   moment at the lowest point. The state is the page's link state, as every earlier article wrote it. */
const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };

export const definition = base('energy-frequency', 'Frequency & inertia', 'See how a loss of generation changes the frequency, and what covers the lost power at each moment.',
  {i: 80, tr: 1.8, dr: .5, dm: .5, dc: 1.5, g: 20},
  object({i: num(40, 300, 5), tr: num(.2, 1.8, .1), dr: num(0, 1.5, .1), dm: num(0, 1.5, .1), dc: num(0, 4.5, .1), g: num(0, 40, 1)}),
  {inertia: range('Spinning inertia, GVA·s', ['i'], 40, 300, 5), trip: range('Power lost, GW', ['tr'], .2, 1.8, .1),
   containment: range('Dynamic Containment, GW', ['dc'], 0, 4.5, .1), moderation: range('Dynamic Moderation, GW', ['dm'], 0, 1.5, .1),
   regulation: range('Dynamic Regulation, GW', ['dr'], 0, 1.5, .1), 'grid-forming': range('Grid-forming inertia, GVA·s', ['g'], 0, 40, 1)},
  {trace: {title: 'What holds the frequency up', description: 'The frequency after a generation trip, and what covers the lost power at each moment. Illustrative.',
    controls: ['inertia', 'trip', 'containment', 'moderation', 'regulation', 'grid-forming'],
    render(state, ctx){
      const c = context(ctx), k = c.colors ?? {}, d = decodeState(state), R = runGrid(d.p);
      const C = {ink: k.ink, muted: k.muted, bg: k.bg || k.card, line: k.border, hair: mix(k.border, k.bg || k.card, .55), accent: k.accent, accentInk: k.accentInk || k.accent};
      // An article's padding can leave less than the classic 320px minimum on a portrait phone.
      const width = Math.max(240, Math.min(c.width, ctx.width || c.width)), height = width < 560 ? 420 : Math.round(Math.min(600, Math.max(460, width * .5)));
      const sc = scene(R, restingView(R), {width, height, C, P: palette(c.dark), measure: c.measure, font: faces(c.type).sans, numberFont: faces(c.type).number});
      return {svg: toSVG(sc, {title: 'Frequency & inertia: ' + outcome(R)}), summary: outcome(R) + ' ' + summary(R) + ' The model is an illustrative aggregate grid model, not an operational forecast.'};
    }}});
definition.views.trace.defaultControls = ['inertia', 'containment'];
