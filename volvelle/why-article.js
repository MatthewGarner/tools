import {article} from './article-drawing.js';
import {whyVerdict} from '../why/project.js';
import {resolveVerdict} from '../assets/verdict-core.js';
import {guard,schemeRoles} from '../assets/schemes.js';

// Keep a fan of opportunities visible at phone width. Beyond that width's
// capacity, use one continuous stem per parent, never an abbreviated tree.
export function articleWhy(m,projection,ctx){
 if(!m.outcomes.length)return null;
 const {p,span,small,ink,accent,muted,rule,paper,serif,draw,lines,measure,block,header,answer,ruleAt,finish}=article(m,ctx);
 const alert=guard(schemeRoles({palette:'ember'},ctx.dark).accent,[paper]);
 const description=[m.title];
 const {ost}=projection;
 const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
 const style=n=>n.kind==='assumption'?{size:small?14:15,weight:500}:{size:small?16:18,weight:650};
 // A chain of increasingly specific opportunities needs only one stem
 // until it forks. Preserve an inset wherever there are siblings.
 const step=n=>n.kind==='opportunity'&&n.children.length===1&&n.children[0].kind==='opportunity'?0:small?12:20;
 const room=n=>n.children.length?step(n)+Math.max(...n.children.map(room)):106;
 const size=n=>1+n.children.reduce((a,c)=>a+size(c),0);
 // A wide fan of short alternatives is useful. A column only a few
 // words wide with many empty neighbours is harder to follow than a stem.
 function fits(node,width){
  const available=width-18,font=style(node);
  if(node.label.split(/\s+/).some(word=>measure(word,font)>available-3))return false;
  return lines(node.label,available,font).length<=4&&node.children.every(child=>fits(child,width-step(node)));
 }
 const quiet=guard(rule,[paper],3);
 const wire=(d,colour=accent,width=1.5)=>draw(`<path d="${d}" stroke="${colour}" fill="none" stroke-width="${width}"/>`);
 const dot=(x,y,c=accent,r=5,fill=paper)=>draw(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="2"/>`);
 // The studio measures these groups to place its source-edit affordances.
 // Keep branches outside the groups so parents never cover their children.
 function label(node,parent,x,y,width,paint){
  const {srcLine,kind,status}=node;
  description.push([parent?'Under '+parent.label:'',cap(kind),node.label,status].filter(Boolean).join(' · '));
  draw(`<g data-causal-node="${srcLine}" data-causal-stage="${kind}"${parent?' data-causal-parent="'+parent.srcLine+'"':''}>`);
  const h=Math.max(44,paint()-y);
  draw(`<rect x="${x}" y="${y}" width="${width}" height="${h}" fill="none"/></g>`);
  return y+h;
 }
 // A lone sibling beside a large subtree can leave a whole column empty.
 // Keep that pair on one stem and spend the width on the next fork.
 function fan(node,x,y,width,parentPin){
  const count=node.children.length,gap=small?12:22;
  if(count<2)return null;
  const column=(width+gap)/count-gap;
  if(column<136||node.children.some(n=>column<room(n)||!fits(n,column)))return null;
  const loads=node.children.map(size);
  if(Math.max(...loads)>3*Math.min(...loads))return null;
  const cy=y+3,bottom=cy+(small?32:44);
  const mid=parentPin?.x??x+6+(column+gap)*(count-1)/2;
  if(parentPin)wire(`M${mid} ${parentPin.y+5}V${cy}`,quiet);
  let end=bottom;
  for(const [i,child] of node.children.entries()){
   const left=x+i*(column+gap),cx=left+6;
   wire(`M${mid} ${cy}C${mid} ${bottom-8} ${cx} ${cy+8} ${cx} ${bottom}`,accent,2);
   end=Math.max(end,branch(child,node,left,bottom-10,column));
  }
  if(!parentPin)dot(mid,cy,accent,4,accent);
  return end;
 }
 function branch(node,parent,x,y,width){
  const {kind,status,children}=node,assumption=kind==='assumption';
  const broken=ost.broken.has(node),active=status==='delivering'||status==='testing';
  const tone=broken?alert:active?accent:muted;
  const cx=x+6,cy=y+10;
  if(kind==='solution')draw(`<path d="M${cx} ${cy-6}l6 6 -6 6 -6 -6Z" fill="${active?accent:paper}" stroke="${tone}" stroke-width="1.7"/>`);
  else dot(cx,cy,assumption?tone:accent,assumption?3:5,broken||status==='holds'?tone:paper);
  let bottom=label(node,parent,x,y,width,()=>{
   const left=x+18,available=width-18;
   const detail={size:12,fill:tone,weight:650};
   const full=available>150||assumption&&status==='testing';
   let sub=status?cap(status):'Opportunity';
   if(full&&status){
    const title=cap(kind)+' · '+sub;
    sub=measure(title,detail)<=available-3?title:cap(kind)+' '+sub;
   }
   let top=block(left,y+1,sub,available,detail);
   top=block(left,top+2,node.label,available,{...style(node),fill:broken?alert:ost.dimmed.has(node)?muted:ink});
   return top+2;
  });
  if(!children.length)return bottom;
  const indent=step(node);
  if(kind==='opportunity'){
   const fork=fan(node,x+indent,bottom,width-indent,{x:cx,y:cy});
   if(fork!=null)return fork;
  }
  let end=cy+5;
  for(const child of children){
   const top=bottom+(child.kind==='assumption'?9:17);
   const r=indent/2;
   const committed=child.kind==='solution'&&['testing','delivering'].includes(child.status);
   wire(`M${cx} ${end}V${top+10-r}`+(r?`q0 ${r} ${r} ${r}h${r}`:''),committed?accent:quiet);
   end=top+10-r;
   bottom=branch(child,node,x+indent,top,width-indent);
  }
  return bottom;
 }
 let y=p;
 for(const [i,root] of m.outcomes.entries()){
  if(i){y+=22;ruleAt(y);y+=20}
  y=label(root,null,p,y,span,()=>i||ctx.untitled?block(p,y,root.label,span,{size:small?31:40,face:serif,weight:400})+16:header(m.title||'Outcome',root.label,m.title?'Outcome':''));
  const count=root.children.length;
  if(!count)continue;
  // Each generation needs its own stem, otherwise cousins look like siblings.
  if(root.children.some(n=>room(n)>span-22))return null;
  const fork=fan(root,p,y,span);
  if(fork!=null)y=fork;
  else{
   const x=p+6;
   dot(x,y,accent,4,accent);
   let end=y+4;
   for(const child of root.children){
    const top=y+14;
    wire(`M${x} ${end}V${top+2}q0 8 8 8h14`,accent);
    end=top+2;
    y=branch(child,root,p+22,top,span-22);
   }
  }
 }
 const {line:verdict,fig}=resolveVerdict(m.verdict,whyVerdict(m,projection)??{});
 if(verdict){
  y+=17;ruleAt(y);
  y=answer(y+14,verdict,fig,small?22:26,ost.broken.size?alert:accent);
  description.push(verdict);
 }
 return finish(y,description.filter(Boolean).join('. '),'why');
}
