/* A figure owns its colours wherever it is drawn. The host supplies additional
   semantic roles, never the default paper, ink or accent. */
import {mix} from './series.js';
import {schemeRoles, guard, luminance} from './schemes.js';
const X = /^#[0-9a-f]{6}$/i, w = h => /^#[0-9a-f]{3}$/i.test(h) ? '#' + [...h.slice(1)].map(x => x + x).join('') : h || '';
export const chartAccent = (m, c) => chartColors(m, c).accent;
export function chartColors(m, c){
  const k = c.colors || {};
  if(!m)return k;
  const R = schemeRoles(m, !!c.dark), bg = R.paper, dark = luminance(bg) < .18, card = mix(bg, R.accent, dark ? .09 : .05), S = [bg, card];
  const ink = guard(R.ink, S), on = v => {
    if(!X.test(w(v)))return v;
    const safe = guard(w(v), S);
    return safe === w(v) ? v : safe;
  }, each = o => o && Object.fromEntries(Object.entries(o).map(([n, v]) => [n, on(v)]));
  return {...k, bg, card, ink, border: mix(bg, ink, dark ? .3 : .2), track: mix(bg, ink, dark ? .14 : .08), muted: guard(mix(ink, bg, dark ? .3 : .4), S),
    accent: guard(R.accent, S, 3), accentInk: guard(R.accent, S), brand: guard(R.accent, S, 3), brandText: guard(R.accent, S), err: on(k.err), status: each(k.status), statusInk: each(k.statusInk)};
}

// Portable readers and article hosts have no page palette to inherit.
export function houseColors(dark){
  const [done,risk,blocked] = dark ? ['#78c18d','#e0b34e','#f1948d'] : ['#216e3c','#825b00','#a23431'];
  const c = chartColors({}, {dark,colors:{err:blocked,grid:'transparent'}});
  const status = {done,doing:c.accentInk,risk,blocked};
  return {...c,status,statusInk:status};
}
