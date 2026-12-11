/* Shared Chapter palette contract for Roadmap and Timeline. */
import {PALETTES, mix} from './series.js';
function luminance(hex){
  const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
export const chapterContrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
function readable(col,bg){
  if(chapterContrast(col,bg)>=4.5)return col;
  const to=chapterContrast('#111111',bg)>chapterContrast('#ffffff',bg)?'#111111':'#ffffff';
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
/* SPIKE (not for merge): a palette is a whole scheme, paper + ink + accent, in a light and a dark form.
   A lone accent derives its own paper; paper: and ink: override any role. */
export const SCHEMES={
  house:{light:['#FAF8F2','#1D1A22','#594278'],dark:['#24212C','#F3F0E8','#D6EC79']},
  sage:{light:['#F4F3EC','#171914','#2F5D4A'],dark:['#161A17','#F1F2EA','#8FC7A8']},
  ocean:{light:['#F3F6FA','#131A2A','#1F4FD8'],dark:['#10141F','#EEF2FA','#7C97FF']},
  slate:{light:['#F4F4F6','#1A1B26','#5B5E9E'],dark:['#17181F','#EEEFF5','#8489D6']},
  ember:{light:['#FBF4EC','#24160F','#B04E1E'],dark:['#1C1512','#F7EEE6','#E06A2E']},
  plum:{light:['#FAF3F6','#24121D','#9D3E78'],dark:['#1D141A','#F7ECF2','#C06BA0']},
  tide:{light:['#F1F6F4','#0F1F1D','#0F766E'],dark:['#0F1917','#E8F3F0','#5EC4B6']},
  plain:{light:['#FFFFFF','#141414','#141414'],dark:['#0E0E0E','#F5F5F5','#F5F5F5']},
};
const isHex=v=>/^#[0-9a-f]{6}$/i.test(v||'');
export function chapterColors(model,ctx={}){
  const S=(SCHEMES[model.palette]||SCHEMES.ocean)[ctx.dark?'dark':'light'];
  const own=isHex(model.accent),accent=own?model.accent:S[2];
  const bg=isHex(model.paper)?model.paper:own?mix(ctx.dark?'#17171A':'#FAF9F6',accent,ctx.dark?.08:.045):S[0];
  const dark=luminance(bg)<.18;
  const ink=readable(isHex(model.ink)?model.ink:(own||isHex(model.paper))?mix(dark?'#F5F4F0':'#16161A',accent,dark?.04:.12):S[1],bg);
  const rail=model.rail==='deep'&&dark?mix(bg,accent,.3):accent,railInk=chapterContrast('#ffffff',rail)>=4.5?'#ffffff':'#111111';
  const status=dark?{doing:'#93A8FF',risk:'#D2AE5B',blocked:'#EE9B94',done:'#80BD94'}:{doing:'#1A44C2',risk:'#8E6200',blocked:'#B3403A',done:'#1C753C'};
  const tint=mix(bg,accent,dark?.14:.055),band=mix(bg,accent,dark?.18:.075);
  const ink2=(col)=>dark?readable(col,bg):readableOn(readable(col,bg),[bg,tint,band]);
  return {bg,ink,muted:ink2(mix(ink,bg,dark?.3:.4)),accent:ink2(accent),lit:dark?ink:ink2(accent),rail,spine:rail,railInk,railMuted:readable(mix(rail,railInk,.72),rail),
    border:mix(bg,ink,.2),tint,band,
    status:Object.fromEntries(Object.entries(status).map(([k,v])=>[k,ink2(v)])),
    railStatus:Object.fromEntries(Object.entries(status).map(([k,v])=>[k,readable(v,rail)]))};
}
