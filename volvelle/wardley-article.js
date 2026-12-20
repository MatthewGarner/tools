import {article} from './article-drawing.js';
import {STAGES} from '../wardley/parse.js';
import {mapReadout} from '../wardley/render.js';

const overlaps=(a,b)=>a.l<b.r+8&&b.l<a.r+8&&a.t<b.b+7&&b.t<a.b+7;
// Clip a straight dependency to the vertical extent of the label. Its
// horizontal extent over that interval tells us whether any ink crosses it.
function crosses({a,b},box,gap=0){
 if(a.y>b.y)[a,b]=[b,a];
 if(a.y>box.b+gap||b.y<box.t-gap)return false;
 const xAt=y=>a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
 const x=a.y===b.y?a.x:xAt(Math.max(box.t-gap,a.y));
 const u=a.y===b.y?b.x:xAt(Math.min(box.b+gap,b.y));
 return Math.min(x,u)<box.r+gap&&Math.max(x,u)>box.l-gap;
}

// Horizontal positions and graph depth come from the native field. When
// several labels want the same space, only their vertical level can change.
export function articleWardley(m,layout,ctx){
 if(layout.droppedEdges.length||layout.nodes.some(n=>n.ghost))return null;
 const {w,p,span,small,ink,accent,muted,paper,rule,serif,lines,measure,draw,text,block,header,ruleAt,finish}=article(m,ctx,'tide');
 const {verdict}=mapReadout(m,layout);
 const title=m.title||'Wardley map';
 const left=p+6,right=w-p-6,xAt=x=>left+x*(right-left);
 const label={size:small?14:16,weight:600,halo:true};
 const note={size:12,weight:550,fill:muted,halo:true};
 const rows=new Map(),placed=new Map(),description=[title];
 for(const node of layout.nodes){
  const x=xAt(node.anchor?(node.px-layout.pad)/(layout.w-2*layout.pad):node.x);
  const row=rows.get(node.row)||[];
  row.push({node,x});rows.set(node.row,row);
 }
 const top=header('Value chain',title);
 // Equal x at the same depth needs staggered attachment points. Bring the
 // shorter horizontal reach up first to avoid reversing the incoming fan.
 const reach=new Map(),branches=new Set();
 for(const {from,to,x1,x2} of layout.links){
  branches.add(from);
  reach.set(to,Math.min(reach.get(to)??Infinity,Math.abs(x2-x1)));
 }
 const order=item=>reach.get(item.node.name.toLowerCase())||0;
 let y=top+2;
 for(const [depth,row] of [...rows].sort(([a],[b])=>a-b)){
  const levels=[];
  for(const {node,x} of row.sort((a,b)=>a.x-b.x||order(a)-order(b))){
   const claim=node.anchor?'User need':node.positionRaw;
   description.push([node.name,claim||node.stage].join(' · '));
   const options=[];
   const longest=Math.max(...node.name.split(/\s+/).map(word=>measure(word,label)))+3;
   const sideWidth=small?149:210;
   // Name the need above its first fork, and terminals below the last one.
   if(node.anchor||!branches.has(node.name.toLowerCase())){
    const width=Math.min(205,Math.max(node.anchor?112:80,span*.22,longest));
    const name=lines(node.name,width,label),sub=claim?lines(claim,width,note):[];
    const half=Math.max(...name.map(v=>measure(v,label)),...sub.map(v=>measure(v,note)))/2;
    const height=name.length*(label.size+4)+sub.length*16;
    const shift=Math.max(0,Math.min(20,half-7));
    const centre=u=>Math.max(p+half,Math.min(w-p-half,u));
    for(const tx of new Set([centre(x),centre(x+shift),centre(x-shift)])){
     options.push({l:tx-half,r:tx+half,tx,anchor:'middle',name,sub,height,score:Math.abs(tx-x)});
    }
   }
   if(!node.anchor)for(const direction of [-1,1]){
    const tx=x+direction*12;
    const available=direction===1?w-p-tx:tx-p;
    if(available<Math.min(72,span*.32))continue;
    const max=Math.min(available,sideWidth),other=Math.min(sideWidth,span-available-24);
    if(max<longest&&other>=longest)continue;
    for(const width of new Set([max,Math.min(max,Math.max(82,longest))])){
     const name=lines(node.name,width,label),sub=claim?lines(claim,width,note):[];
     const length=Math.max(...name.map(v=>measure(v,label)),...sub.map(v=>measure(v,note)));
     const l=Math.min(tx,tx+direction*length),r=Math.max(tx,tx+direction*length);
     const height=name.length*(label.size+4)+sub.length*16;
     const inward=x<w/2?direction>0:direction<0;
     const score=height+(inward?16:0);
     options.push({l,r,tx,anchor:direction===1?'start':'end',name,sub,height,score});
    }
   }
   for(const option of options){
    option.a=Math.min(x-7,option.l);option.b=Math.max(x+7,option.r);
    let level=0;
    while(levels[level]?.some(box=>box.a<option.b+10&&option.a<box.b+10))level++;
    option.level=level;
   }
   const item=options.sort((a,b)=>a.level-b.level||a.score-b.score)[0];
   if(!item)return null;
   (levels[item.level]??=[]).push({...item,node,x,options});
  }
  if(depth)y+=small?29:42;
  for(const [i,level] of levels.entries()){
   // Stacked pins in a narrow stage need a longer diagonal so the lower
   // dependency can clear the upper caption.
   if(i)y+=span<270?54:32;
   const h=Math.max(...level.map(v=>v.height+(v.anchor==='middle'?19:0)));
   for(const item of level){
    const {node,x}=item;
    const cy=y+(node.anchor?h-7:item.anchor==='middle'?7:h/2);
    const t=cy+(node.anchor?-item.height-12:item.anchor==='middle'?12:-item.height/2);
    const box={l:item.l,r:item.r,t,b:t+item.height};
    placed.set(node.name.toLowerCase(),{node,x,y:cy,box,pin:{l:x-7,r:x+7,t:cy-7,b:cy+7},item});
   }
   y+=h;
  }
 }
 const bottom=y+20;
 for(const stage of STAGES.slice(1)){
  draw(`<path d="M${xAt(stage.lo)} ${top}V${bottom}" stroke="${rule}" stroke-dasharray="3 5"/>`);
 }
 const edges=layout.links.map(({from,to})=>({a:placed.get(from),b:placed.get(to)}));
 const pins=[...placed.values()];
 // Once the true segments exist, try the other side of each pin before
 // masking an edge. Neither the stage nor the dependency can move.
 for(const point of pins){
  let cuts=edges.filter(e=>crosses(e,point.box,3));
  if(!cuts.length)continue;
  for(const option of point.item.options){
   if(!cuts.length)break;
   const {l,r,height}=option;
   const offsets=option.anchor==='middle'?[point.node.anchor?height+12:-12]:[height/2,height,0,height+6,-6];
   for(const offset of offsets){
    const t=point.y-offset,box={l,r,t,b:t+height};
    if(t<top||box.b>bottom-8||pins.some(n=>n!==point&&(overlaps(box,n.box)||overlaps(box,n.pin))))continue;
    const next=edges.filter(e=>crosses(e,box,3));
    if(next.length>=cuts.length)continue;
    cuts=next;point.item=option;point.box=box;
    if(!cuts.length)break;
   }
  }
  point.cover=cuts.length>0;
  for(const edge of cuts)edge.obscured=true;
 }
 const crowded=[];
 for(const edge of edges){
  const {a,b}=edge;
  if(edge.obscured||pins.some(n=>n!==a&&n!==b&&crosses(edge,n.pin))){
   crowded.push(edge);
  }
  draw(`<path data-dependency="" d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${accent}" stroke-width="1.8"/>`);
  description.push(a.node.name+' needs '+b.node.name);
 }
 for(const {node,x,y,item,box,cover} of pins){
  const {tx,anchor,name,sub}=item;
  const active=node.anchor||layout.needs.get(node.name.toLowerCase())>1;
  const fill=active?accent:ink;
  let baseline=box.t;
  if(cover)draw(`<rect x="${box.l-3}" y="${box.t-2}" width="${box.r-box.l+6}" height="${box.b-box.t+4}" fill="${paper}"/>`);
  for(const str of name){
   text(tx,baseline+label.size*.88,str,{...label,anchor,fill});
   baseline+=label.size+4;
  }
  for(const str of sub){
   text(tx,baseline+11,str,{...note,anchor});baseline+=16;
  }
  if(node.anchor)draw(`<path d="M${x} ${y-7}l7 7 -7 7 -7 -7Z" fill="${accent}"/>`);
  else draw(`<circle data-line="${node.srcLine}" cx="${x}" cy="${y}" r="5" stroke="${fill}" stroke-width="2" fill="${active?accent:paper}"/>`);
 }
 ruleAt(bottom,left,right);
 y=bottom;
 const axis=small?note:{...note,size:13};
 const ticks=STAGES.map(({name,lo,mid})=>{
  const caption=name.charAt(0).toUpperCase()+name.slice(1);
  const length=measure(caption,axis);
  const x=Math.max(p+length/2,Math.min(xAt(mid),w-p-length/2));
  return {caption,lo,x,l:x-length/2,r:x+length/2};
 });
 const stagger=ticks.some((t,i)=>i&&ticks[i-1].r+6>t.l);
 for(const [i,{caption,lo,x}] of ticks.entries()){
  draw(`<path d="M${xAt(lo)} ${bottom}v5" stroke="${muted}"/>`);
  const line=bottom+22+(stagger&&i%2?16:0);
  text(x,line,caption,{...axis,anchor:'middle'});y=Math.max(line,y);
 }
 draw(`<path d="M${right} ${bottom}v5" stroke="${muted}"/>`);
 text(p,y+23,'Evolution →',{size:13,fill:accent,weight:650});y+=26;
 // Collinear dependencies can look like a chain. Keep a direct reading
 // of any link hidden by another pin or an unavoidable label.
 if(crowded.length===1){
  const [{a,b}]=crowded;
  y=block(p,y+8,a.node.name+' needs '+b.node.name+' directly.',span,{size:14});
 }else if(crowded.length){
  const list=new Map();
  for(const {a,b} of edges){
   if(!list.has(a))list.set(a,new Set());
   list.get(a).add(b.node.name);
  }
  y+=14;ruleAt(y);
  y=block(p,y+11,'Direct dependencies',span,{size:13,weight:650,fill:accent});
  for(const [a,targets] of list)y=block(p,y+6,a.node.name+' → '+[...targets].join(', '),span,{size:14});
 }
 if(verdict){
  y+=14;ruleAt(y);
  y=block(p,y+14,verdict,span,{size:small?22:26,face:serif,weight:400,fill:accent});
  description.push(verdict);
 }
 return finish(y,description.join('. '),'wardley');
}
