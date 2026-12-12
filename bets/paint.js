/* What a Bets picture paints with. palette:, paper:, ink: or accent: repaint every role (assets/accent.js), in the
   page, its exports and embeds alike; with none, the board keeps the colours it was handed. Quadrant lanes start from
   the palette's accent, then three other palettes' accents, each held at 3:1 on the paper. */
import {chartColors} from '../assets/accent.js';
import {chosen, SCHEMES, guard, luminance} from '../assets/schemes.js';
export const paintCtx = (model, ctx) => chosen(model) && ctx.colors ? {...ctx, colors: chartColors(model, ctx)} : ctx;
export function schemeLanes(model, c){
  const form = luminance(c.bg) < .18 ? 1 : 0;
  return [c.accent, ...['ember', 'ocean', 'plum', 'sage'].filter(n => n !== model.palette).slice(0, 3).map(n => guard(SCHEMES[n][form][2], [c.bg, c.card], 3))]
    .map(h => ({light: h, dark: h}));
}
