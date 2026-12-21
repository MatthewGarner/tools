/* Shared Chapter palette contract for Roadmap and Timeline. */
import {mix} from './series.js';
import {luminance, contrast as chapterContrast} from './schemes.js';
export {luminance, chapterContrast};
function readable(col,bg,pole='#111111'){
  if(chapterContrast(col,bg)>=4.5)return col;
  const to=chapterContrast(pole,bg)>chapterContrast('#ffffff',bg)?pole:'#ffffff';
  for(let t=.05;t<=1;t+=.05){const adjusted=mix(col,to,t);if(chapterContrast(adjusted,bg)>=4.5)return adjusted;}
  return to;
}
/* Every role a Chapter surface reads, from the few in R; fix lifts a colour to the floor, pole is a rail text's dark end */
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
