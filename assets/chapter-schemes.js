/* The Chapter surfaces (Roadmap, Timeline, Case) in the palettes of schemes.js. Timeline and Case use chapter-colors.js when no colour is chosen. */
import {mix} from './series.js';
import {SCHEMES,schemeRoles,guard,luminance,contrast as cc} from './schemes.js';
import {chapterPalette} from './chapter-colors.js';
const DARK_RAIL='bright'; // a dark side panel: 'deep' the paper 30% towards the accent, 'bright' the accent itself
export {SCHEMES,schemeRoles};
export function schemeColors(model,ctx={}){
  const {paper:bg,accent,ink:chosen}=schemeRoles(model,!!ctx.dark),dark=luminance(bg)<.18;
  let tint=mix(bg,accent,dark?.14:.055),band=mix(bg,accent,dark?.18:.075);
  const clears=p=>[bg,tint,band].every(b=>cc(p,b)>=4.55);
  if(!clears('#000000')&&!clears('#ffffff'))tint=band=bg;   // mid-grey paper: nothing clears all three
  const ink=guard(chosen,[bg,tint,band]);
  return chapterPalette({bg,ink,accent,rail:DARK_RAIL==='deep'&&dark?mix(bg,accent,.3):accent,tint,band,muted:mix(ink,bg,dark?.3:.4),dark},guard,'#000000');
}
