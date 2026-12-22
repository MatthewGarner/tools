// Shared type, colour and measurement for the inline drawings. Each family
// owns its geometry and decides what the marks mean.
import {esc,wrapText} from '../assets/svg.js';
import {schemeRoles,guard} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {headlineLines} from './headlines.js';
import {faces,portableMeasure,isNumberLabel} from './typography.js';
import {svgVerdict} from '../assets/verdict-svg.js';

const round=n=>Math.round(n*10)/10;
// The method supplies its own answer token. Never scan authored prose
// for arbitrary digits or switch the entire sentence to a value face.
export function articleVerdict(draw,measure,serif,number,x,y,width,line,fig,size,colour){
 const verdict=svgVerdict({x,y:y+7+size*.18,width:width-3,line,fig,size,
  ink:colour,brandText:colour,font:serif,numberFont:number,measure});
 draw(verdict.svg);
 return y+verdict.height;
}
export function article(m,ctx){
 const {sans,serif,number,plain}=faces(ctx.type,m);
 const faceFor=(value,opts)=>opts?.face??(number!==sans&&isNumberLabel(value)?number:sans);
 const font=(value,opts)=> (opts?.weight??500)+' '+(opts?.size??15)+'px '+faceFor(value,opts);
 const w=Math.max(260,Math.floor(ctx.width)),small=w<510;
 const p=small?16:Math.round(Math.min(40,w*.045)),span=w-2*p;
 const s=schemeRoles(m,ctx.dark);
 const paper=s.paper,ink=guard(s.ink,[paper]),accent=guard(s.accent,[paper]);
 const muted=guard(mix(paper,ink,.63),[paper]),rule=mix(paper,ink,.22),wash=mix(paper,accent,.09);
 const marks=[],draw=raw=>{marks.push(raw)};
 const fit=portableMeasure(ctx.measure,ctx.type);
 const answer=(y,line,fig,size=small?23:27,colour=accent)=>articleVerdict(draw,fit,serif,number,p,y,span,line,fig,size,colour);
 const measure=(value,opts)=>fit(String(value),font(value,opts));
 const lines=(value,max=span,opts)=>(opts?.balance?headlineLines:wrapText)(String(value??''),font(value,opts),Math.max(1,max-3),fit);
 function text(x,y,value,{size=15,weight=500,face=faceFor(value),fill=ink,anchor='start',halo=false,extra=''}={}){
  const outline=halo?' paint-order="stroke" stroke="'+paper+'" stroke-width="5" stroke-linejoin="round"':'';
  draw(`<text x="${round(x)}" y="${round(y)}" font-family="${face}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}"${outline} ${extra}>${esc(String(value))}</text>`);
 }
 function block(x,y,value,max=span,opts={}){
  const {size=15,lh=size+5}=opts;
  // Resolve once before wrapping. An isolated digit at a line break in
  // an authored sentence belongs to the sentence's measured face.
  if(!opts.face&&number!==sans)opts={...opts,face:faceFor(value,opts)};
  for(const part of lines(value,max,opts)){
   text(x,y+size*.9,part,opts);
   y+=lh;
  }
  return y;
 }
 function header(kicker,title,right=''){
  let y=p;
  // The slide supplies its own title. A date still says when this was true.
  if(ctx.untitled)kicker=title='';
  const left={size:13,weight:650,fill:accent},side={size:12,fill:muted,face:/\d/.test(right)?number:sans};
  if(kicker||right){
   const together=right&&measure(right,side)+20+measure(kicker,left)<=span;
   if(together)text(w-p,y+12,right,{...side,anchor:'end'});
   y=block(p,y,kicker,span,left);
   if(right&&!together)y=block(p,y,right,span,side);
   y+=small?8:12;
  }
  const size=plain?(small?24:31):small?31:40;
  if(title)y=block(p,y,title,span,{size,weight:plain?650:400,face:serif,lh:size+5,balance:true});
  return y+(small?14:18);
 }
 const ruleAt=(y,x=p,end=w-p)=>draw(`<path d="M${round(x)} ${round(y)}H${round(end)}" stroke="${rule}"/>`);
 function finish(bottom,alt,tool){
  const h=Math.ceil(bottom+p);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(String(alt))}" data-volvelle-layout="article" data-tool="${esc(tool)}" data-ink="${ink}" data-accent="${accent}"><rect width="100%" height="100%" fill="${paper}"/>${marks.join('')}</svg>`;
 }
 return {w,p,span,small,ink,accent,muted,rule,paper,wash,sans,serif,number,plain,draw,text,lines,block,header,answer,ruleAt,finish,measure};
}
