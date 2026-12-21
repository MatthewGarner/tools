// An inline map needs its own measured field. Shrinking the wide plate
// makes the labels unreadable, while panning hides the opposing positions.
import {layoutPlaced,MAP_DIRECT_CAPACITY,measuredLines,sourceItems} from '../map/layout.js';
import {zoneFor,labelAnchors,effectiveBoundaries} from '../map/zones.js';
import {schemeRoles,guard} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {esc} from '../assets/svg.js';
import {headlineLines} from './headlines.js';
import {faces,portableMeasure} from './typography.js';
import {articleVerdict} from './article-drawing.js';
const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const num=n=>Math.round(n*10)/10;

// Combine keys, never coordinates. Bound the entire group so a chain of
// neighbours cannot turn into a single label spanning the field.
function keyGroups(points,reach){
 const groups=[];
 for(const r of points){
  const {cx,cy}=r;
  let group=groups.find(g=>cx>=g.right-reach&&cx<=g.left+reach&&cy>=g.bottom-reach&&cy<=g.top+reach);
  if(!group){
   group={left:cx,right:cx,top:cy,bottom:cy,items:[]};
   groups.push(group);
  }
  group.items.push(r);
  group.left=Math.min(group.left,cx);group.right=Math.max(group.right,cx);
  group.top=Math.min(group.top,cy);group.bottom=Math.max(group.bottom,cy);
 }
 return groups.sort((a,b)=>b.items.length-a.items.length);
}

const pinBoxes=points=>points.map(({cx,cy})=>({x:cx-9,y:cy-9,w:18,h:18}));

// Points are in source order. A label belongs to the first ID in a group.
// Coordinates are the text baseline, ready to use in both SVG surfaces.
export function placeMapKeys(points,{w,h,measure,font,obstacles=[],x:p=0,y:top=0}){
 const occupied=[...pinBoxes(points),...obstacles],labels=new Map(),near=new Map();
 for(const g of keyGroups(points,Math.min(44,w*.09))){
  const first=g.items[0],last=g.items.at(-1),extra=g.items.length-1;
  const consecutive=last.sourceOrder-first.sourceOrder===extra;
  const key=first.id+(!extra?'':consecutive?'–'+last.id:' +'+extra);
  const tw=measure(key,font)+6;
  const x=Math.max(p+2,Math.min((g.left+g.right-tw)/2,p+w-tw-2));
  // The 18 px label box already includes breathing room around the ink.
  // Keep the last band available beside a corner pin on a short phone field.
  const y=Math.max(top,Math.min((g.top+g.bottom)/2-9,top+h-18));
  const candidates=[[g.right+12,y],[g.left-tw-12,y],[x,g.bottom+12],[x,g.top-30]]
   .map(([x,y])=>({x,y,w:tw,h:18})).filter(b=>b.x>=p&&b.x+tw<=p+w&&b.y>=top&&b.y+18<=top+h&&!occupied.some(a=>overlaps(a,b)));
  // An ID between two diamonds can read as belonging to the wrong one.
  const box=candidates.find(b=>!points.some(r=>r.cx>b.x-18&&r.cx<b.x+tw+18&&r.cy>b.y-18&&r.cy<b.y+36&&!g.items.includes(r)))||candidates[0];
  if(!box)continue;
  occupied.push(box);labels.set(first.id,{x:box.x+3,y:box.y+13,key});
  if(!consecutive)for(const {id,cx,cy} of g.items.slice(1))near.set(id,(cx===first.cx&&cy===first.cy?'with ':'near ')+first.id);
 }
 return {labels,near,occupied};
}

// The printed and interactive maps both use a separate source index in
// narrow or crowded fields. Never wrap every name just to discard it.
export function mapLayout(placed,small,options){
 if(!small&&placed.length<=MAP_DIRECT_CAPACITY)return layoutPlaced(placed,options);
 const {planeX,planeY,planeW,planeH}=options;
 return {mode:'keyed',records:placed.map(r=>({...r,
  cx:planeX+planeW*r.item.x/100,cy:planeY+planeH*(1-r.item.y/100)}))};
}

export function articleMap(model,zones,ro,{width,dark,measure:metric,type}){
 const measure=portableMeasure(metric,type);
 const {sans,serif,number,plain}=faces(type,model);
 const font=(size,weight=500,face=sans)=>weight+' '+size+'px '+face;
 const W=Math.max(260,Math.round(width)),small=W<510,p=small?16:Math.round(Math.min(40,W*.045)),span=W-2*p;
 const scheme=schemeRoles(model,dark);
 const paper=scheme.paper,ink=guard(scheme.ink,[paper]),accent=guard(scheme.accent,[paper]);
 const muted=guard(mix(paper,ink,.63),[paper]),rule=mix(paper,ink,.23);
 const alert=guard(schemeRoles({palette:'ember'},dark).accent,[paper]);
 const marks=[],records=sourceItems(model,ro).map(r=>({...r,
  zone:r.item.x==null?null:zoneFor(zones,r.item.x,r.item.y)
 }));
 const say=(x,y,value,size,fill=ink,weight=500,anchor='start',face=sans,extra='')=>
  marks.push(`<text x="${num(x)}" y="${num(y)}" text-anchor="${anchor}" font-family="${face}" font-weight="${weight}" font-size="${size}" fill="${fill}" ${extra}>${esc(String(value))}</text>`);
 const line=(x,y,u,v,color=rule,attrs='')=>marks.push(`<path d="M${num(x)} ${num(y)}L${num(u)} ${num(v)}" stroke="${color}" ${attrs}/>`);
 const lines=(value,size,weight,face,max=span)=>measuredLines(value,font(size,weight,face),max-3,measure);
 let top=p;
 const title=model.title||'Assumption map',display=plain?(small?24:31):small?30:38,weight=plain?650:400;
 for(const part of headlineLines(title,font(display,weight,serif),span-3,measure)){
  say(p,top+display*.84,part,display,ink,weight,'start',serif);top+=display+4;
 }
 top+=small?14:19;
 const axes=(axis,arrow)=>[axis.label+' '+arrow,[axis.low,axis.high].filter(Boolean).join(' – ')].filter(Boolean).join('   ·   ');
 function caption(axis,arrow){
  for(const part of lines(axes(axis,arrow),13,550,sans)){
   say(p,top+13,part,13,muted,550);top+=18;
  }
 }
 caption(zones.y,'↑');
 top+=14;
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
 const placed=records.filter(r=>r.zone);
 const plan=mapLayout(placed,small,{planeX:p,planeY:top,planeW:w,planeH:h,measure,
  font:font(labelSize,600),maxLabelW:Math.min(202,w*.38),scale:labelSize/12});
 const points=plan.records;
 const pins=plan.mode==='keyed'?null:pinBoxes(points);
 const keyed=plan.mode==='keyed'||points.some((a,i)=>Math.abs(a.y+a.h/2-a.cy)>16||
  pins.some((b,j)=>i!==j&&(overlaps(b,pins[i])||overlaps(a,b)||overlaps(a,points[j])))||
  a.x>a.cx+20||a.x+a.w<a.cx-20||a.x<a.cx&&a.x+a.w>a.cx);
 const hotspots=new Map();
 for(const r of points){
  const {item,cx,cy}=r;
  if(r.flagged||r.zone.tone==='bad')hotspots.set(item.x+','+item.y,{cx,cy});
 }
 for(const {cx,cy} of hotspots.values())marks.push(`<circle cx="${num(cx)}" cy="${num(cy)}" r="11" fill="${alert}" opacity=".13"/>`);
 for(const r of points){
  const {item,cx,cy}=r;
  const color=hotspots.has(item.x+','+item.y)?alert:accent;
  marks.push(`<path data-line="${item.srcLine}" d="M${num(cx)} ${num(cy-6)}l6 6 -6 6 -6 -6Z" fill="${color}" stroke="${paper}" stroke-width="1.2"><title>${esc(item.label)}</title></path>`);
  if(!keyed){
   r.lines.forEach((part,j)=>say(r.x+8*labelSize/12,r.y+labelSize+3+j*(labelSize+2),part,labelSize,ink,600,'start',sans,halo));
  }
 }
 const keys=keyed?placeMapKeys(points,{w,h,x:p,y:top,measure,font:font(12,650,number)}):null;
 if(keys)for(const {x,y,key} of keys.labels.values())say(x,y,key,12,ink,650,'start',number,halo);
 const occupied=keys?keys.occupied:[...pins,...points];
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
 top+=h+14;
 caption(zones.x,'→');
 top+=14;
 const audit=records.filter(r=>keyed||r.item.x==null||r.flagged);
 const flags=new Map(ro.flagged.map(({item,msg})=>[item,msg.split('. ')[0]]));
 const position=({item,id,zone})=>{
  if(!zone)return 'Unplaced';
  const reason=flags.get(item),named=reason?.startsWith(zone.name+' ');
  return [named?reason:zone.name,item.x+', '+item.y,named?'':reason,keys?.near.get(id)].filter(Boolean).join(' · ');
 };
 for(const record of audit){
  const {item,id,flagged,zone}=record;
  line(p,top,W-p,top);
  const color=flagged||zone?.tone==='bad'?alert:accent;
  const indent=Math.max(45,measure(id,font(12,650,number))+12);
  say(p,top+24,id,12,color,650,'start',number);
  top+=11;
  const detail=position(record),detailW=small?0:span*.49;
  const start=top;
  for(const part of lines(item.label,15,600,sans,span-indent-(small?0:detailW+18))){
   say(p+indent,top+14,part,15,ink,600);top+=20;
  }
  let row=small?top:start+1;
  const detailFace=zone?number:sans;
  for(const part of lines(detail,13,500,detailFace,detailW||span-indent)){
   say(small?p+indent:W-p,row+13,part,13,muted,500,small?'start':'end',detailFace);row+=18;
  }
  top=Math.max(top,row)+12;
 }
 if(ro.verdict){
  line(p,top,W-p,top);top+=16;
  top=articleVerdict(mark=>marks.push(mark),measure,serif,number,p,top,span,ro.verdict,ro.verdictFig,small?23:27,accent);
 }
 const H=top+p;
 const description=[title,ro.verdict,axes(zones.x,'→'),axes(zones.y,'↑'),
  ...records.map(r=>[r.id,r.item.label,position(r)].join(' · '))].filter(Boolean).join('. ');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(description)}" data-map-layout="article" data-ink="${ink}" data-accent="${accent}"><rect width="100%" height="100%" fill="${paper}"/>${marks.join('')}</svg>`;
}
