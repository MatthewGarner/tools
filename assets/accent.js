/* A chart's colours. With palette:, paper:, ink: or accent: set, every role comes from that palette (schemes.js), held
   readable on its paper; unset, the page's own colours, washed with its accent so the chart sits in the page. */
import {mix} from './series.js';
import {chosen, schemeRoles, guard, luminance} from './schemes.js';
const X = /^#[0-9a-f]{6}$/i, w = h => /^#[0-9a-f]{3}$/i.test(h) ? '#' + [...h.slice(1)].map(x => x + x).join('') : h || '';
export const chartAccent = (m, c) => chartColors(m, c).accent;
export function chartColors(m, c){
  const k = c.colors || {};
  if(!chosen(m)){
    const h = w(k.accent), d = c.dark;
    if(!m || !X.test(h) || ![k.bg, k.card, k.border].every(x => X.test(w(x)))) return k;
    return {...k, accent: h, bg: mix(w(k.bg), h, d ? .06 : .05), card: mix(w(k.card), h, d ? .06 : .02), border: mix(w(k.border), h, d ? .14 : .16)};
  }
  const R = schemeRoles(m, !!c.dark), bg = R.paper, dark = luminance(bg) < .18, card = mix(bg, R.accent, dark ? .09 : .05), S = [bg, card];
  const ink = guard(R.ink, S), on = v => X.test(w(v)) ? guard(w(v), S) : v, each = o => o && Object.fromEntries(Object.entries(o).map(([n, v]) => [n, on(v)]));
  return {...k, bg, card, ink, border: mix(bg, ink, dark ? .3 : .2), track: mix(bg, ink, dark ? .14 : .08), muted: guard(mix(ink, bg, dark ? .3 : .4), S),
    accent: guard(R.accent, S, 3), accentInk: guard(R.accent, S), brand: guard(R.accent, S, 3), brandText: guard(R.accent, S), err: on(k.err), status: each(k.status), statusInk: each(k.statusInk)};
}
