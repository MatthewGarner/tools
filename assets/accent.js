/* accent:, else palette:, else the page's accent; unset, the wash lies on the page's own paper so the chart sits in the page */
import {PALETTES, scheme, mix} from './series.js';
const X = /^#[0-9a-f]{6}$/i, w = h => /^#[0-9a-f]{3}$/i.test(h) ? '#' + [...h.slice(1)].map(x => x + x).join('') : h || '';
export const chartAccent = (m, c) => m && (m.accent || (PALETTES[m.palette] ? PALETTES[m.palette][c.dark ? 'dark' : 'light'] : c.colors && c.colors.accent));
export function chartColors(m, c){
  const h = w(chartAccent(m, c)), k = c.colors || {}, d = c.dark;
  if(!X.test(h)) return k;
  if(!m.accent && !PALETTES[m.palette] && [k.bg, k.card, k.border].every(x => X.test(w(x))))
    return {...k, accent: h, bg: mix(w(k.bg), h, d ? .06 : .05), card: mix(w(k.card), h, d ? .06 : .02), border: mix(w(k.border), h, d ? .14 : .16)};
  return {...k, ...scheme(h, !!d)};
}
