// Shared type, colour and measurement for the inline drawings. Each family
// owns its geometry and decides what the marks mean.
import {esc,wrapText} from '../assets/svg.js';
import {schemeRoles,guard} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {headlineLines} from './headlines.js';

const sans="'DM Sans',Arial,sans-serif",serif="'Instrument Serif',Georgia,serif";
const font=({size=15,weight=500,face=sans}={})=>weight+' '+size+'px '+face;
const round=n=>Math.round(n*10)/10;
export function article(m,ctx,palette='house'){
 const w=Math.max(260,Math.floor(ctx.width)),small=w<510;
 const p=small?16:Math.round(Math.min(40,w*.045)),span=w-2*p;
 const s=schemeRoles({...m,palette:m.palette||palette},ctx.dark);
 const paper=s.paper,ink=guard(s.ink,[paper]),accent=guard(s.accent,[paper]);
 const muted=guard(mix(paper,ink,.63),[paper]),rule=mix(paper,ink,.22),wash=mix(paper,accent,.09);
 const marks=[],draw=raw=>{marks.push(raw)};
 const measure=(value,opts)=>ctx.measure(String(value),font(opts));
 const lines=(value,max=span,opts)=>(opts?.balance?headlineLines:wrapText)(String(value??''),font(opts),Math.max(1,max-3),ctx.measure);
 function text(x,y,value,{size=15,weight=500,face=sans,fill=ink,anchor='start',halo=false,extra=''}={}){
  const outline=halo?' paint-order="stroke" stroke="'+paper+'" stroke-width="5" stroke-linejoin="round"':'';
  draw(`<text x="${round(x)}" y="${round(y)}" font-family="${face}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}"${outline} ${extra}>${esc(String(value))}</text>`);
 }
 function block(x,y,value,max=span,opts={}){
  const {size=15,lh=size+5}=opts;
  for(const part of lines(value,max,opts)){
   text(x,y+size*.9,part,opts);
   y+=lh;
  }
  return y;
 }
 function header(kicker,title,right=''){
  let y=p;
  const left={size:13,weight:650,fill:accent},side={size:12,fill:muted};
  if(kicker||right){
   const together=right&&measure(right,side)+20+measure(kicker,left)<=span;
   if(together)text(w-p,y+12,right,{...side,anchor:'end'});
   y=block(p,y,kicker,span,left);
   if(right&&!together)y=block(p,y,right,span,side);
   y+=small?8:12;
  }
  const plain=m.font==='DM Sans'||m.font==='dm-sans';
  const size=plain?(small?24:31):small?31:40;
  if(title)y=block(p,y,title,span,{size,weight:plain?650:400,face:plain?sans:serif,lh:size+5,balance:true});
  return y+(small?14:18);
 }
 const ruleAt=(y,x=p,end=w-p)=>draw(`<path d="M${round(x)} ${round(y)}H${round(end)}" stroke="${rule}"/>`);
 function finish(bottom,alt,tool){
  const h=Math.ceil(bottom+p);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(String(alt))}" data-atlas-layout="article" data-tool="${esc(tool)}" data-ink="${ink}" data-accent="${accent}"><rect width="100%" height="100%" fill="${paper}"/>${marks.join('')}</svg>`;
 }
 return {w,p,span,small,ink,accent,muted,rule,paper,wash,sans,serif,draw,text,lines,block,header,ruleAt,finish,measure};
}
