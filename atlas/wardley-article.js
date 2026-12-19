import {article} from './article-drawing.js';
import {STAGES} from '../wardley/parse.js';
import {mapReadout} from '../wardley/render.js';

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
   // Terminals have no outgoing dependencies. Put their names below
   // the pin so a neighbouring branch can still reach a shared stage.
   if(!node.anchor&&!branches.has(node.name.toLowerCase())){
    const width=Math.min(205,Math.max(80,span*.22));
    const name=lines(node.name,width,label),sub=claim?lines(claim,width,note):[];
    const half=Math.max(...name.map(v=>measure(v,label)),...sub.map(v=>measure(v,note)))/2;
    const tx=Math.max(p+half,Math.min(w-p-half,x));
    const height=18+name.length*(label.size+4)+sub.length*16;
    options.push({node,x,a:tx-half,b:tx+half,tx,anchor:'middle',name,sub,height,score:0});
   }else for(const direction of [-1,1]){
    const tx=x+direction*12;
    const available=direction===1?w-p-tx:tx-p;
    if(available<Math.min(76,span*.32))continue;
    const width=Math.min(available,small?149:210);
    const name=lines(node.name,width,label),sub=claim?lines(claim,width,note):[];
    const length=Math.max(...name.map(v=>measure(v,label)),...sub.map(v=>measure(v,note)));
    const a=Math.min(x-6,tx+direction*length),b=Math.max(x+6,tx+direction*length);
    const height=name.length*(label.size+4)+sub.length*16;
    const inward=x<w/2?direction>0:direction<0;
    options.push({node,x,a,b,tx,anchor:direction===1?'start':'end',name,sub,height,score:height+(inward?24:0)});
   }
   for(const option of options){
    let level=0;
    while(levels[level]?.some(box=>box.a<option.b+10&&option.a<box.b+10))level++;
    option.level=level;
   }
   const item=options.sort((a,b)=>a.level-b.level||a.score-b.score)[0];
   if(!item)return null;
   (levels[item.level]??=[]).push(item);
  }
  if(depth)y+=small?29:42;
  for(const [i,level] of levels.entries()){
   if(i)y+=24;
   const h=Math.max(...level.map(item=>item.height));
   for(const item of level)placed.set(item.node.name.toLowerCase(),{...item,y:y+(item.anchor==='middle'?6:h/2)});
   y+=h;
  }
 }
 const bottom=y+20;
 for(const stage of STAGES.slice(1)){
  draw(`<path d="M${xAt(stage.lo)} ${top}V${bottom}" stroke="${rule}" stroke-dasharray="3 5"/>`);
 }
 // A straight link can pass through a third pin, especially when two
 // components share an authored stage. Name those direct links explicitly.
 const crowded=new Set();
 for(const edge of layout.links){
  const a=placed.get(edge.from),b=placed.get(edge.to);
  for(const n of placed.values()){
   if(n.y<=a.y||n.y>=b.y)continue;
   const x=a.x+(b.x-a.x)*(n.y-a.y)/(b.y-a.y);
   if(Math.abs(n.x-x)<7){
    crowded.add(a.node.name+' needs '+b.node.name+' directly.');
    break;
   }
  }
  draw(`<path data-dependency="" d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${accent}" stroke-width="1.8"/>`);
  description.push(a.node.name+' needs '+b.node.name);
 }
 for(const {node,x,y,tx,anchor,name,sub,height} of placed.values()){
  const active=node.anchor||layout.needs.get(node.name.toLowerCase())>1;
  const fill=active?accent:ink;
  let baseline=anchor==='middle'?y+12:y-height/2;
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
 const stagger=STAGES.some(s=>measure(s.name,axis)>(right-left)/4-4)&&span<270;
 for(const [i,{name,lo,mid}] of STAGES.entries()){
  const caption=name.charAt(0).toUpperCase()+name.slice(1);
  const length=measure(caption,axis);
  const x=Math.max(p+length/2,Math.min(xAt(mid),w-p-length/2));
  draw(`<path d="M${xAt(lo)} ${bottom}v5" stroke="${muted}"/>`);
  const line=bottom+22+(stagger&&i%2?16:0);
  text(x,line,caption,{...axis,anchor:'middle'});y=Math.max(line,y);
 }
 draw(`<path d="M${right} ${bottom}v5" stroke="${muted}"/>`);
 text(p,y+23,'Evolution →',{size:13,fill:accent,weight:650});y+=26;
 for(const fact of crowded)y=block(p,y+8,fact,span,{size:14});
 if(verdict){
  y+=14;ruleAt(y);
  y=block(p,y+14,verdict,span,{size:small?22:26,face:serif,weight:400,fill:accent});
  description.push(verdict);
 }
 return finish(y,description.join('. '),'wardley');
}
