// An inline map needs its own measured field. Shrinking the wide plate
// makes the labels unreadable, while panning hides the opposing positions.
import {layoutPlaced,measuredLines,sourceItems} from '../map/layout.js';
import {zoneFor,labelAnchors,effectiveBoundaries} from '../map/zones.js';
import {schemeRoles,guard} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {esc} from '../assets/svg.js';

const sans="'DM Sans',Arial,sans-serif",serif="'Instrument Serif',Georgia,serif";
const font=(size,weight=500,face=sans)=>weight+' '+size+'px '+face;
const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const num=n=>Math.round(n*10)/10;

export function articleMap(model,zones,ro,{width,dark,measure}){
 const W=Math.max(260,Math.round(width)),small=W<510,p=small?16:Math.round(Math.min(40,W*.045)),span=W-2*p;
 const scheme=schemeRoles({...model,palette:model.palette||'sage'},dark);
 const paper=scheme.paper,ink=guard(scheme.ink,[paper]),accent=guard(scheme.accent,[paper]);
 const muted=guard(mix(paper,ink,.63),[paper]),rule=mix(paper,ink,.23);
 const alert=guard(schemeRoles({palette:'ember'},dark).accent,[paper]);
 const marks=[],records=sourceItems(model,ro);
 const say=(x,y,value,size,fill=ink,weight=500,anchor='start',face=sans,extra='')=>
  marks.push(`<text x="${num(x)}" y="${num(y)}" text-anchor="${anchor}" font-family="${face}" font-weight="${weight}" font-size="${size}" fill="${fill}" ${extra}>${esc(String(value))}</text>`);
 const line=(x,y,u,v,color=rule,attrs='')=>marks.push(`<path d="M${num(x)} ${num(y)}L${num(u)} ${num(v)}" stroke="${color}" ${attrs}/>`);
 const lines=(value,size,weight,face,max=span)=>measuredLines(value,font(size,weight,face),max-3,measure);
 let top=p;
 const title=model.title||'Map',display=small?30:38;
 for(const part of lines(title,display,400,serif)){
  say(p,top+display*.84,part,display,ink,400,'start',serif);top+=display+3;
 }
 top+=small?14:19;
 const axes=(axis,arrow)=>[axis.label+' '+arrow,[axis.low,axis.high].filter(Boolean).join(' – ')].filter(Boolean).join('   ·   ');
 function caption(axis,arrow){
  for(const part of lines(axes(axis,arrow),13,550,sans)){
   say(p,top+13,part,13,muted,550);top+=18;
  }
 }
 caption(zones.y,'↑');
 top+=10;
 const w=span,h=Math.round(Math.max(168,Math.min(420,w*(small?.61:.52))));
 const X=x=>p+w*x/100,Y=y=>top+h*(1-y/100);
 // Use only the visible borders between winning rules. Some zones overlap.
 marks.push(`<rect x="${p}" y="${top}" width="${w}" height="${h}" fill="none" stroke="${rule}"/>`);
 for(const {from,to} of effectiveBoundaries(zones))line(X(from[0]),Y(from[1]),X(to[0]),Y(to[1]),muted,'stroke-dasharray="4 5" opacity=".65"');
 for(let i=1;i<10;i++){
  line(X(i*10),Y(0),X(i*10),Y(0)-4);
  line(X(0),Y(i*10),X(0)+4,Y(i*10));
 }
 const labelSize=small?13:15;
 // Keep boundary lines visible between labels, never through the lettering.
 const halo=`paint-order="stroke" stroke="${paper}" stroke-width="5" stroke-linejoin="round"`;
 const plan=layoutPlaced(records,{planeX:p,planeY:top,planeW:w,planeH:h,measure,
  font:font(labelSize,600),maxLabelW:Math.min(202,w*.38),scale:labelSize/12,forceKeyed:small});
 const points=plan.records;
 const pins=points.map(({cx,cy})=>({x:cx-9,y:cy-9,w:18,h:18}));
 const keyed=plan.mode==='keyed'||points.some((a,i)=>Math.abs(a.y+a.h/2-a.cy)>16||
  pins.some((b,j)=>i!==j&&(overlaps(b,pins[i])||overlaps(a,b)||overlaps(a,points[j])))||
  a.x>a.cx+20||a.x+a.w<a.cx-20||a.x<a.cx&&a.x+a.w>a.cx);
 const occupied=pins.slice();
 for(const [i,r] of points.entries()){
  const zone=zoneFor(zones,r.item.x,r.item.y),hot=r.flagged||zone.tone==='bad',color=hot?alert:accent;
  const {cx,cy,id}=r;
  if(hot)marks.push(`<circle cx="${num(cx)}" cy="${num(cy)}" r="11" fill="${color}" opacity=".13"/>`);
  marks.push(`<path data-line="${r.item.srcLine}" d="M${num(cx)} ${num(cy-6)}l6 6 -6 6 -6 -6Z" fill="${color}"><title>${esc(r.item.label)}</title></path>`);
  if(!keyed){
   occupied.push(r);
   r.lines.forEach((part,j)=>say(r.x+8*labelSize/12,r.y+labelSize+3+j*(labelSize+2),part,labelSize,ink,600,'start',sans,halo));
  }else{
   const tw=measure(id,font(12,650))+4;
   const y=Math.max(top+2,Math.min(cy-9,top+h-20));
   const box=[cx+12,cx-12-tw].map(x=>({x,y,w:tw,h:18})).find(b=>b.x>=p&&b.x+tw<=p+w&&!occupied.some(a=>overlaps(a,b)));
   if(box){occupied.push(box);say(box.x+2,y+13,id,12,ink,650,'start',sans,halo)}
  }
 }
 const anchors=labelAnchors(zones);
 for(const zone of zones.zones){
  const at=anchors.get(zone.id);
  if(!at||zone.anonymous||zone.kind==='unzoned')continue;
  const name=zone.name.toUpperCase(),tw=measure(name,font(12,650))+name.length+8;
  const x=Math.max(p+6,Math.min(X(at[0])-tw/2,W-p-tw-6));
  const box=[0,26,-26,52,-52].map(dy=>({x,y:Y(at[1])+dy-10,w:tw,h:20})).find(b=>
    b.y>top&&b.y+b.h<top+h&&b.x+b.w<W-p&&!occupied.some(a=>overlaps(a,b))&&
    [b.x,b.x+tw/2,b.x+tw].every(u=>[b.y,b.y+b.h].every(v=>zoneFor(zones,100*(u-p)/w,100-100*(v-top)/h).id===zone.id)));
  if(box){
   occupied.push(box);
   say(x+tw/2,box.y+14,name,12,zone.tone==='bad'?alert:muted,650,'middle',sans,'letter-spacing=".9"');
  }
 }
 top+=h+12;
 caption(zones.x,'→');
 top+=14;
 const audit=records.filter(r=>keyed||r.item.x==null||r.flagged);
 for(const {item,id,flagged} of audit){
  line(p,top,W-p,top);
  const zone=item.x==null?null:zoneFor(zones,item.x,item.y);
  const color=flagged||zone?.tone==='bad'?alert:accent;
  const indent=Math.max(45,measure(id,font(12,650))+12);
  say(p,top+24,id,12,color,650);
  top+=11;
  for(const part of lines(item.label,15,600,sans,span-indent)){
   say(p+indent,top+14,part,15,ink,600);top+=20;
  }
  const detail=zone?[zone.name,item.x+', '+item.y,flagged?'Flagged':''].filter(Boolean).join('  ·  '):'Unplaced';
  for(const part of lines(detail,13,500,sans,span-indent)){
   say(p+indent,top+13,part,13,muted);top+=18;
  }
  top+=12;
 }
 if(ro.verdict){
  line(p,top,W-p,top);top+=16;
  const size=small?23:27;
  for(const part of lines(ro.verdict,size,400,serif)){
   say(p,top+size*.82,part,size,accent,400,'start',serif);top+=size+4;
  }
 }
 const H=top+p;
 const description=[title,ro.verdict,...records.map(({item:t})=>t.label+' · '+(t.x==null?'Unplaced':zoneFor(zones,t.x,t.y).name))].filter(Boolean).join('. ');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(description)}" data-map-layout="article" data-ink="${ink}" data-accent="${accent}"><rect width="100%" height="100%" fill="${paper}"/>${marks.join('')}</svg>`;
}
