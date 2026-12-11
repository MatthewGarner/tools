/* accent:, else palette:, else the page's accent */
import {PALETTES, scheme} from './series.js';
export const chartAccent = (m, c) => m && (m.accent || (PALETTES[m.palette] ? PALETTES[m.palette][c.dark ? 'dark' : 'light'] : c.colors && c.colors.accent));
export const chartColors = (m, c) => { const h = chartAccent(m, c); return /^#[0-9a-f]{6}$/i.test(h || '') ? {...c.colors, ...scheme(h, !!c.dark)} : c.colors || {}; };
