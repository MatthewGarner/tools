import {article} from './article-drawing.js';
import {fmtBig} from '../assets/big-number.js';
import {treeVerdictParts} from '../tree/render.js';
import {closeCall,unvalued} from '../tree/comparison.js';
import {amountIn,spanIn,flipCopy,seamCopy,sharedStep} from '../tree/format.js';
import {evalDet} from '../tree/engine.js';

const pounds=m=>amountIn(m.currency,fmtBig);
export function flipPoints(m,results){
 const money=pounds(m);
 return {
  seam:seamCopy(evalDet(m).rec?.label,results.policy.get(m.root)?.label),
  flips:results.flips.map(f=>f.kind==='prob'?flipCopy(f):f.label+' changes the recommendation within '+spanIn(m.currency,fmtBig)(f.lo,f.hi,' to ')).filter(Boolean)
 };
}
export function outcomeRange(m,results){
 const stats=results.stats.get(m.root),money=pounds(m);
 if(m.root?.kind!=='decision'||!stats||stats.p10===stats.p90||unvalued(m))return '';
 const [a,b]=sharedStep(stats.p10,stats.p90);
 return 'Expected value across runs · P10 '+money(a)+' · P90 '+money(b);
}

// Price each route on its own branch. The action before a sole chance
// event shares a span with that event, so even a phone can show two forks.
export function articleTree(m,results,ctx){
 const root=m.root;
 const {p,span,small,ink,accent,muted,paper,answer,number,draw,text,lines,block,header,ruleAt,finish}=article(m,ctx);
 const money=pounds(m);
 const amount=n=>n.noValue?'No value':!n.value?'':n.value.lo===n.value.hi?money(n.value.lo):
  spanIn(m.currency,fmtBig)(n.value.lo,n.value.hi,' to ');
 const chance=(n,fixed)=>{
  if(!n.p)return '';
  const effective=results.effectiveProbability.get(n);
  if(effective===0)return 'Excluded · 0%';
  const pct=x=>Number((x*100).toPrecision(5))+'%';
  // For ranged siblings the simulation mean is not a fixed input.
  if(n.p==='rest')return fixed?'Remainder · '+pct(effective):'Remainder';
  if(fixed&&Math.abs(effective-n.p.lo)>1e-10)return pct(n.p.lo)+' entered · '+pct(effective)+' used';
  return n.p.lo===n.p.hi?pct(n.p.lo):pct(n.p.lo)+'–'+pct(n.p.hi);
 };
 function missing(n){
  const count=results.noOutcome.get(n);
  if(!count)return '';
  const total=results.worlds.toLocaleString('en-GB');
  return count===results.worlds?'None of '+total+' runs had an outcome':count.toLocaleString('en-GB')+' of '+total+' runs had no outcome';
 }
 const {line:verdict,fig}=treeVerdictParts(m,results);
 const noValues=unvalued(m),neutral=noValues||!!closeCall(m,results);
 const description=[m.title,root.label,amount(root),missing(root)];
 const follows=(parent,node)=>parent.kind==='chance'?results.effectiveProbability.get(node)>0:results.policy.get(parent)===node;
 function forks(parent,reachable){
  const fixed=parent.kind==='chance'&&parent.children.every(n=>n.p==='rest'||n.p.lo===n.p.hi);
  return parent.children.map(n=>branch(n,parent,reachable&&follows(parent,n),chance(n,fixed)));
 }
 // The cost belongs to the decision branch, not to the chance event.
 function branch(node,parent,active,odds){
  const child=node.children[0];
  const end=node.kind==='decision'&&node.children.length===1&&child.kind==='chance'&&!child.value?child:node;
  description.push([parent.label+' → '+node.label,odds,amount(node),end===node?'':end.label,missing(end)].filter(Boolean).join(' · '));
  const children=forks(end,active);
  return {node,end,children,active,odds,depth:1+Math.max(0,...children.map(c=>c.depth))};
 }
 const branches=forks(root,!neutral);
 const depth=Math.max(1,...branches.map(b=>b.depth));
 const gap=Math.min(70,Math.max(23,span/(depth*5)));
 const column=(span-14)/depth-gap;
 // Fold the forks down the page before their labels become a stack of
 // fragments. Keep separate stems for every open choice.
 let folded=column<(depth>2?112:80);
 const indent=Math.min(small?21:27,(span-130)/depth);
 if(folded&&indent<11)return null;
 const name={size:small?14:17,weight:650},value={face:number,size:small?14:16,weight:600},sub={size:small?12:14,weight:550};
 const gapY=small?22:32;
 function pack(b){
  const max=column-5,above=[],below=[];
  function add(target,s,style){
   if(s)for(const str of lines(s,max,style))target.push({str,style});
  }
  add(above,b.odds,{...sub,face:number,fill:b.active?accent:muted});
  const meta=above.length;
  add(above,b.node.label,name);
  if(above.length-meta>4)folded=true;
  add(below,amount(b.node),{...value,fill:b.active?accent:ink});
  if(b.end!==b.node)add(below,b.end.label,{...sub,fill:muted});
  add(below,missing(b.end),{...sub,fill:muted});
  const height=a=>a.reduce((total,l)=>total+l.style.size+4,0);
  const top=height(above)+6,bottom=height(below)+6;
  const stack=packChildren(b.children);
  b.above=above;b.below=below;b.top=top;
  b.y=Math.max(top,stack.middle);
  b.height=b.y+Math.max(bottom,stack.height-stack.middle);
  b.dy=b.y-stack.middle;
 }
 function packChildren(children){
  let y=0;
  for(const c of children){pack(c);c.offset=y;y+=c.height+gapY}
  if(!children.length)return {height:0,middle:0};
  const last=children.at(-1);
  return {height:y-gapY,middle:(children[0].y+last.offset+last.y)/2};
 }
 function mark(node,x,y,color){
  const open=`fill="${paper}" stroke="${color}" stroke-width="2"`;
  if(node.kind==='decision')draw(`<rect x="${x-5}" y="${y-5}" width="10" height="10" ${open}/>`);
  else if(node.kind==='chance')draw(`<circle cx="${x}" cy="${y}" r="5.5" ${open}/>`);
  else draw(`<path d="M${x} ${y-5}v10" stroke="${color}" stroke-width="2"/>`);
 }
 function outline(branches,x,from,y){
  const tx=x+indent+13,width=p+span-tx;
  const lastActive=branches.findLastIndex(b=>b.active);
  let stem=from+6;
  for(const [i,b] of branches.entries()){
   const {node,end,active}=b,at=y+10,c=active?accent:muted;
   const r=Math.min(9,indent/2);
   // A later chosen option still uses this fork's common trunk.
   if(!active&&i<lastActive){
    draw(`<path d="M${x} ${stem}V${at-r}" stroke="${accent}" stroke-width="2"/>`);
    stem=at-r;
   }
   const path=`M${x} ${stem}V${at-r}q0 ${r} ${r} ${r}H${x+indent}`;
   draw(`<g data-line="${node.srcLine}"><path d="${path}" fill="none" stroke="${c}" stroke-width="${active?2:1.4}"${!active&&!neutral?' stroke-dasharray="4 4"':''}/>`);
   mark(end,x+indent,at,c);
   y=block(tx,y,node.label,width,{size:small?15:17,weight:650});
   const ev=node.children.length&&!noValues?'EV '+money(results.stats.get(node).mean):'';
   const detail=[b.odds,amount(node),ev].filter(Boolean).join(' · ');
   if(detail)y=block(tx,y+1,detail,width,{size:small?13:14,weight:600,face:number,fill:c});
   if(node!==end)y=block(tx,y+1,end.label,width,{...sub,fill:muted});
   if(missing(end))y=block(tx,y+1,missing(end),width,{...sub,fill:muted});
   draw('</g>');
   y+=small?13:17;
   if(b.children.length)y=outline(b.children,x+indent,at,y)+5;
   stem=at-r;
  }
  return y;
 }
 function plot(branches,x,y,top){
  for(const b of branches){
   const start=x+gap,end=start+column,mid=top+b.offset+b.y,c=b.active?accent:muted;
   draw(`<g data-line="${b.node.srcLine}"><path d="M${x} ${y}C${x+gap*.48} ${y} ${x+gap*.52} ${mid} ${start} ${mid}H${end}" fill="none" stroke="${c}" stroke-width="${b.active?2.4:1.5}"${!b.active&&!neutral?' stroke-dasharray="5 4"':''}/>`);
   const stack=(items,y)=>{
    for(const {str,style} of items){
     text(start,y+style.size,str,style);y+=style.size+4;
    }
   };
   stack(b.above,mid-b.top);stack(b.below,mid+6);
   draw('</g>');
   plot(b.children,end,mid,top+b.offset+b.dy);
   mark(b.end,end,mid,c);
  }
 }
 let y=header(m.title||'Decision tree',root.label,ctx.today);
 if(root.value)y=block(p,y,amount(root),span,{weight:600,face:number,fill:accent})+10;
 if(missing(root))y=block(p,y,missing(root),span,{size:14,fill:muted})+10;
 const stack=folded?null:packChildren(branches);
 if(branches.length&&folded){
  mark(root,p+7,y+6,neutral?muted:accent);
  y=outline(branches,p+7,y+6,y+20);
 }else if(branches.length){
  const mid=y+stack.middle;
  plot(branches,p+7,mid,y);
  mark(root,p+7,mid,neutral?muted:accent);
  y+=stack.height;
 }
 if(verdict){
  y+=small?19:24;ruleAt(y);
  y=answer(y+14,verdict,fig,small?24:29);
  description.push(verdict);
  const range=m.verdict==null&&outcomeRange(m,results);
  if(range){
   y=block(p,y+5,range,span,{size:13,face:number,fill:muted});description.push(range);
  }
 }
 // These refer to average inputs, which can prefer a different option
 // from the mean. Keep them visible across layout changes.
 if(m.verdict==null&&!noValues){
  const {seam,flips}=flipPoints(m,results);
  if(flips.length){
   const title=seam?'Flip points at average values':'Flip points';
   y=block(p,y+14,title,span,{size:14,weight:650});
   for(const row of [seam,...flips].filter(Boolean))y=block(p,y+4,row,span,{size:13,fill:muted});
   description.push(title,seam,...flips);
  }
 }
 return finish(y,description.filter(Boolean).join('. '),'tree');
}
