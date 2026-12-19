import {article} from './article-drawing.js';
import {whyVerdict} from '../why/project.js';
import {guard,schemeRoles} from '../assets/schemes.js';

// Keep a fan of opportunities visible at phone width. Beyond that width's
// capacity, use one continuous stem per parent, never an abbreviated tree.
export function articleWhy(m,projection,ctx){
 if(!m.outcomes.length)return null;
 const {p,span,small,ink,accent,muted,rule,paper,serif,draw,block,header,ruleAt,finish}=article(m,ctx);
 const alert=guard(schemeRoles({palette:'ember'},ctx.dark).accent,[paper]);
 const description=[m.title];
 const {ost}=projection;
 const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
 const depth=n=>1+Math.max(0,...n.children.map(depth));
 const quiet=guard(rule,[paper],3);
 const wire=(d,colour=accent,width=1.5)=>draw(`<path d="${d}" stroke="${colour}" fill="none" stroke-width="${width}"/>`);
 const dot=(x,y,c=accent,r=5,fill=paper)=>draw(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="2"/>`);
 // The studio measures these groups to place its source-edit affordances.
 // Keep branches outside the groups so parents never cover their children.
 function label(node,parent,x,y,width,paint){
  const {srcLine,kind,status}=node;
  description.push([cap(kind),node.label,status].filter(Boolean).join(' · '));
  draw(`<g data-causal-node="${srcLine}" data-causal-stage="${kind}"${parent?' data-causal-parent="'+parent.srcLine+'"':''}>`);
  const h=Math.max(44,paint()-y);
  draw(`<rect x="${x}" y="${y}" width="${width}" height="${h}" fill="none"/></g>`);
  return y+h;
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
   const sub=status?available>150?cap(kind)+' · '+cap(status):cap(status):'Opportunity';
   let top=block(left,y+1,sub,available,{size:12,fill:tone,weight:650});
   const size=assumption?(small?14:15):(small?16:18);
   top=block(left,top+2,node.label,available,{size,weight:assumption?500:650,fill:broken?alert:ost.dimmed.has(node)?muted:ink});
   return top+2;
  });
  if(!children.length)return bottom;
  const step=small?12:20;
  let end=cy+5;
  for(const child of children){
   const top=bottom+(child.kind==='assumption'?9:17);
   const r=step/2;
   const committed=child.kind==='solution'&&['testing','delivering'].includes(child.status);
   wire(`M${cx} ${end}V${top+10-r}q0 ${r} ${r} ${r}h${r}`,committed?accent:quiet);
   end=top+10-r;
   bottom=branch(child,node,x+step,top,width-step);
  }
  return bottom;
 }
 let y=p;
 for(const [i,root] of m.outcomes.entries()){
  if(i){y+=22;ruleAt(y);y+=20}
  y=label(root,null,p,y,span,()=>i?block(p,y,root.label,span,{size:small?31:40,face:serif,weight:400})+16:header(m.title||'Outcome',root.label,m.title?'Outcome':''));
  const count=root.children.length;
  if(!count)continue;
  const gap=small?12:22;
  // Each generation needs its own stem, otherwise cousins look like siblings.
  const required=106+(depth(root)-2)*(small?12:20);
  if(required>span-22)return null;
  if(count>=2&&count<=4&&(span+gap)/count-gap>=Math.max(required,136)){
   const column=(span+gap)/count-gap,cy=y+3;
   const bottom=cy+(small?32:44),mid=p+6+(column+gap)*(count-1)/2;
   let end=bottom;
   for(const [j,child] of root.children.entries()){
    const x=p+j*(column+gap),cx=x+6;
    wire(`M${mid} ${cy}C${mid} ${bottom-8} ${cx} ${cy+8} ${cx} ${bottom}`,accent,2);
    end=Math.max(end,branch(child,root,x,bottom-10,column));
   }
   dot(mid,cy,accent,4,accent);
   y=end;
  }else{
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
 const verdict=whyVerdict(m,projection)?.line;
 if(verdict){
  y+=17;ruleAt(y);
  y=block(p,y+14,verdict,span,{size:small?22:26,face:serif,weight:400,fill:ost.broken.size?alert:accent});
  description.push(verdict);
 }
 return finish(y,description.filter(Boolean).join('. '),'why');
}
