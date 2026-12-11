/* accent:, else palette:, else the page's accent (a 3-digit hex is widened so it can be washed) */
import {PALETTES, scheme} from './series.js';
export const chartAccent = (m, c) => m && (m.accent || (PALETTES[m.palette] ? PALETTES[m.palette][c.dark ? 'dark' : 'light'] : c.colors && c.colors.accent));
export const chartColors = (m, c) => { let h = chartAccent(m, c) || ''; if(/^#[0-9a-f]{3}$/i.test(h)) h = '#' + [...h.slice(1)].map(x => x + x).join(''); return /^#[0-9a-f]{6}$/i.test(h) ? {...c.colors, ...scheme(h, !!c.dark)} : c.colors || {}; };
