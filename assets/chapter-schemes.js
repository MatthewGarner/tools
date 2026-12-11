/* Roadmap colour schemes: a palette is paper, ink and accent, each in a light and a dark form. Timeline and Case keep
   chapter-colors.js; Roadmap opts in with ctx.paint (roadmap/chapter-paint.js). */
import {mix} from './series.js';
import {SCHEME_NAMES} from './palette-names.js';
import {chapterPalette,chapterContrast as cc,luminance} from './chapter-colors.js';
const DARK_RAIL='deep'; // 'deep': a dark side panel is the paper mixed 30% towards the accent. 'bright': it is the accent itself.
/* "paper ink accent" in a light then a dark form, in SCHEME_NAMES order */
const TABLE=[
  ['FAF8F2 1D1A22 594278','24212C F3F0E8 D6EC79'],['F4F3EC 171914 2F5D4A','161A17 F1F2EA 8FC7A8'],
  ['F3F6FA 131A2A 1F4FD8','10141F EEF2FA 7C97FF'],['F4F4F6 1A1B26 5B5E9E','17181F EEEFF5 8489D6'],
  ['FBF4EC 24160F B04E1E','1C1512 F7EEE6 E06A2E'],['FAF3F6 24121D 9D3E78','1D141A F7ECF2 C06BA0'],
  ['F1F6F4 0F1F1D 0F766E','0F1917 E8F3F0 5EC4B6'],['FFFFFF 141414 141414','0E0E0E F5F5F5 F5F5F5']];
export const SCHEMES=Object.fromEntries(SCHEME_NAMES.map((n,i)=>[n,TABLE[i].map(f=>f.split(' ').map(h=>'#'+h))]));
const hex=v=>/^#[0-9a-f]{6}$/i.test(v);
/* The roles in effect. A lone accent gets a paper tinted to suit it; a custom paper picks the scheme's light or dark form by its own darkness. */
export function schemeRoles(model,dark){
  const own=hex(model.accent),S=(SCHEMES[model.palette]||SCHEMES.house)[hex(model.paper)?+(luminance(model.paper)<.18):+!!dark];
  const accent=own?model.accent:S[2],paper=hex(model.paper)?model.paper:own?mix(dark?'#17171A':'#FAF9F6',accent,dark?.08:.045):S[0],night=luminance(paper)<.18;
  return {paper,accent,ink:hex(model.ink)?model.ink:own?mix(night?'#F5F4F0':'#16161A',accent,night?.04:.12):S[1]};
}
/* a colour moved towards black or white until it holds 4.55:1 on every surface it sits on */
function guard(col,S){
  const worst=c=>Math.min(...S.map(b=>cc(c,b)));
  if(worst(col)>=4.55)return col;
  const to=worst('#000000')>worst('#ffffff')?'#000000':'#ffffff';
  for(let t=.02;t<=1;t+=.02){const c=mix(col,to,t);if(worst(c)>=4.55)return c;}
  return to;
}
export function schemeColors(model,ctx={}){
  const {paper:bg,accent,ink:chosen}=schemeRoles(model,!!ctx.dark),dark=luminance(bg)<.18;
  let tint=mix(bg,accent,dark?.14:.055),band=mix(bg,accent,dark?.18:.075);
  const clears=p=>[bg,tint,band].every(b=>cc(p,b)>=4.55);
  if(!clears('#000000')&&!clears('#ffffff'))tint=band=bg;   // a mid-grey paper can leave no text colour that clears all three
  const ink=guard(chosen,[bg,tint,band]);
  return chapterPalette({bg,ink,accent,rail:DARK_RAIL==='deep'&&dark?mix(bg,accent,.3):accent,tint,band,muted:mix(ink,bg,dark?.3:.4),dark},guard,'#000000');
}
