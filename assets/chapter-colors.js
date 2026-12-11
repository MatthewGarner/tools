/* Shared Chapter palette contract for Roadmap and Timeline. */
import {PALETTES, mix} from './series.js';
export function luminance(hex){
  const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
export const chapterContrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
function readable(col,bg,pole='#111111'){
  if(chapterContrast(col,bg)>=4.5)return col;
  const to=chapterContrast(pole,bg)>chapterContrast('#ffffff',bg)?pole:'#ffffff';
  for(let t=.05;t<=1;t+=.05){const adjusted=mix(col,to,t);if(chapterContrast(adjusted,bg)>=4.5)return adjusted;}
  return to;
}
/* Light theme only: small text also sits on the card band and the column tint, which are darker than the page.
   Raise an ink just far enough that it reaches 4.6:1 on every surface it can sit on (dark already passes). */
function readableOn(col,surfaces,min=4.6){
  const worst=c=>Math.min(...surfaces.map(b=>chapterContrast(c,b)));
  if(worst(col)>=min)return col;
  const to=surfaces.every(b=>chapterContrast('#111111',b)>chapterContrast('#ffffff',b))?'#111111':'#ffffff';
  for(let t=.02;t<=1;t+=.02){const adjusted=mix(col,to,t);if(worst(adjusted)>=min)return adjusted;}
  return to;
}
/* The roles every Chapter surface reads, from the few an engine settles (R). fix(colour, surfaces) lifts a colour to the engine's
   floor; pole is the dark end a rail's text may move to. Shared with the Roadmap schemes. */
export function chapterPalette(R,fix,pole='#111111'){
  const {bg,ink,accent,rail,tint,band,dark}=R,S=[bg,tint,band],f=c=>fix(c,S);
  const railInk=chapterContrast('#ffffff',rail)>=4.5?'#ffffff':pole;
  const status=dark?{doing:'#93A8FF',risk:'#D2AE5B',blocked:'#EE9B94',done:'#80BD94'}:{doing:'#1A44C2',risk:'#8E6200',blocked:'#B3403A',done:'#1C753C'};
  /* railMuted: a dropped rail title, at 4.5:1. lit: a tag a preview makes live (dark accents are dim) */
  return {bg,ink,muted:f(R.muted),accent:f(accent),lit:dark?ink:f(accent),rail,spine:rail,railInk,railMuted:readable(mix(rail,railInk,.72),rail,pole),
    border:mix(bg,ink,.2),tint,band,
    status:Object.fromEntries(Object.entries(status).map(([k,v])=>[k,f(v)])),
    railStatus:Object.fromEntries(Object.entries(status).map(([k,v])=>[k,readable(v,rail,pole)]))};
}
export function chapterColors(model,ctx={}){
  const dark=!!ctx.dark;
  const accent=/^#[0-9a-f]{6}$/i.test(model.accent||'') ? model.accent : (PALETTES[model.palette] || PALETTES.ocean)[dark?'dark':'light'];
  const bg=dark?'#171A18':'#F6F3ED',ink=dark?'#F6F3ED':'#171914';
  const tint=mix(bg,accent,dark?.14:.055),band=mix(bg,accent,dark?.18:.075);
  return chapterPalette({bg,ink,accent,rail:accent,tint,band,muted:dark?'#B8BDB8':'#686B65',dark},
    (col,S)=>dark?readable(col,bg):readableOn(readable(col,bg),S));
}
