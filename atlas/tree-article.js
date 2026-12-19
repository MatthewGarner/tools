import {article} from './article-drawing.js';
import {fmtBig} from '../assets/big-number.js';
import {treeVerdictParts} from '../tree/render.js';
import {closeCall,unvalued} from '../tree/comparison.js';
import {sharedStep} from '../tree/format.js';

// Price each route on its own branch. The action before a sole chance
// event shares a span with that event, so even a phone can show two forks.
export function articleTree(m,results,ctx){
 const root=m.root;
 const {p,span,small,ink,accent,muted,paper,serif,draw,text,lines,block,header,ruleAt,finish}=article(m,ctx,'ember');
 const money=n=>(n<0?'−':'')+(m.currency||'£')+fmtBig(Math.abs(n));
 const amount=n=>n.noValue?'No value':!n.value?'':n.value.lo===n.value.hi?money(n.value.lo):
  money(n.value.lo)+' to '+money(n.value.hi);
 const chance=n=>{
  if(!n.p)return '';
  if(results.effectiveProbability.get(n)===0)return 'Excluded · 0%';
  if(n.p==='rest')return 'Remainder';
  const pct=x=>Number((x*100).toPrecision(5))+'%';
  return n.p.lo===n.p.hi?pct(n.p.lo):pct(n.p.lo)+'–'+pct(n.p.hi);
 };
 const verdict=treeVerdictParts(m,results).line;
 const neutral=unvalued(m)||!!closeCall(m,results);
 const description=[m.title,root.label,amount(root)];
 // The cost belongs to the decision branch, not to the chance event.
 function branch(node,active){
  const child=node.children[0];
  const end=node.kind==='decision'&&node.children.length===1&&child.kind==='chance'&&!child.value?child:node;
  description.push([node.label,chance(node),amount(node),end===node?'':end.label].filter(Boolean).join(' · '));
  const children=end.children.map(c=>branch(c,active&&(end.kind==='chance'||results.policy.get(end)===c)));
  return {node,end,children,active,depth:1+Math.max(0,...children.map(c=>c.depth))};
 }
 const branches=root.children.map(n=>branch(n,!neutral&&(root.kind==='chance'||results.policy.get(root)===n)));
 const depth=Math.max(1,...branches.map(b=>b.depth));
 const gap=Math.min(70,Math.max(23,span/(depth*5)));
 const column=(span-14)/depth-gap;
 // Deep decisions need the exhaustive, labelled narrow projection.
 if(column<80||results.noOutcome.size)return null;
 const name={size:small?14:17,weight:650},value={size:small?14:16,weight:600},sub={size:small?12:14,weight:550};
 const gapY=small?22:32;
 function pack(b){
  const max=column-5,above=[],below=[];
  function add(target,s,style){
   if(s)for(const str of lines(s,max,style))target.push({str,style});
  }
  add(above,chance(b.node),{...sub,fill:b.active?accent:muted});
  add(above,b.node.label,name);
  add(below,amount(b.node),{...value,fill:b.active?accent:ink});
  if(b.end!==b.node)add(below,b.end.label,{...sub,fill:muted});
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
 if(root.value)y=block(p,y,amount(root),span,{weight:600,fill:accent})+10;
 if(branches.length){
  const stack=packChildren(branches);
  const mid=y+stack.middle;
  plot(branches,p+7,mid,y);
  mark(root,p+7,mid,neutral?muted:accent);
  y+=stack.height;
 }
 if(verdict){
  y+=small?19:24;ruleAt(y);
  y=block(p,y+14,verdict,span,{size:small?24:29,weight:400,fill:accent,face:serif});
  description.push(verdict);
  const stats=results.stats.get(root);
  if(stats&&m.verdict==null&&root.kind==='decision'&&stats.p10!==stats.p90&&!unvalued(m)){
   const [a,b]=sharedStep(stats.p10,stats.p90);
   const range='Expected value across runs · P10 '+money(a)+' · P90 '+money(b);
   y=block(p,y+5,range,span,{size:13,fill:muted});description.push(range);
  }
 }
 return finish(y,description.filter(Boolean).join('. '),'tree');
}
