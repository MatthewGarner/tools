import {article} from './article-drawing.js';
import {project} from '../case/review-model.js';

const sentence=value=>value.charAt(0).toUpperCase()+value.slice(1);

// A Case records the author's decision. In particular, a claim is never
// promoted to an observation by its position, its link or the chosen option.
export function caseArticle(input,ctx){
 const m=project(input);
 const {p,span,small,paper,accent,muted,serif,draw,block,header,ruleAt,finish}=article(m,ctx,'sage');
 const plain=m.font==='dm-sans';
 const heading=plain?{size:18,weight:650}:{size:small?23:26,face:serif,weight:400,lh:small?26:30};
 const label={size:13,weight:650,fill:accent},quiet={size:14,fill:muted};
 const title=m.headline||m.title||m.question||'Decision';
 const info=[m.status==='decided'&&m.decision?'':sentence(m.status||'open'),m.date].filter(Boolean).join('  ·  ');
 let y=header(m.title&&m.title!==title?m.title:'Decision brief',title,info);
 if(m.question&&m.question!==title)y=block(p,y-6,m.question,span,{...quiet,size:15})+16;
 // The solid point is the recorded decision. The hollow point is still open.
 const steps=[[m.status==='decided'?'Decided':'Decision',m.decision,true],['Still open',m.unresolved,false]].filter(s=>s[1]);
 for(const [i,[tag,value,solid]] of steps.entries()){
  const top=y;
  y=block(p+25,y,tag,span-25,{...label,fill:solid?accent:muted});
  y=block(p+25,y+2,value,span-25,{size:small?16:18,weight:solid?650:500})+14;
  if(i+1<steps.length)draw(`<path d="M${p+6} ${top+7}V${y+7}" stroke="${accent}" stroke-dasharray="3 4"/>`);
  draw(`<circle cx="${p+6}" cy="${top+7}" r="5" fill="${solid?accent:paper}" stroke="${accent}" stroke-width="2"/>`);
 }
 function pair(rows,paint){
  const count=small||rows.length<2?1:2,gap=26;
  for(let i=0;i<rows.length;i+=count){
   const items=rows.slice(i,i+count),width=(span+gap)/items.length-gap;
   ruleAt(y);
   y=Math.max(...items.map((row,n)=>paint(row,p+(width+gap)*n,y+15,width)))+15;
  }
 }
 pair(m.claims,(claim,x,top,width)=>{
  const origin=claim.reference?.tool||claim.tool||claim.lane;
  const name=[sentence(claim.basis||'basis not stated'),origin].filter(Boolean).join('  ·  ');
  let t=block(x,top,name,width,label);
  t=block(x,t+4,claim.label,width,heading);
  for(const note of [claim.detail,claim.qualification,claim.captureQualification,claim.assumptions&&'Assumes '+claim.assumptions]){
   if(note)t=block(x,t+5,note,width,quiet);
  }
  return t;
 });
 if(m.options.length){
  ruleAt(y);
  y=block(p,y+15,'Options',span,label)+3;
  for(const o of m.options){
   const inset=small?0:Math.round(span*.36);
   const top=y+6;
   const end=block(p,top,o.label,inset?inset-12:span,{weight:650});
   y=Math.max(end,block(p+inset,inset?top:end+2,o.value,span-inset,quiet))+5;
  }
  y+=10;
 }
 for(const [key,value] of [['Constraints',m.constraints],['Reconsider if',m.reconsider]]){
  if(!value)continue;
  ruleAt(y);
  y=block(p,y+14,key,span,label);
  y=block(p,y+2,value)+14;
 }
 const review=[m.owner,m.reviewBy&&'Review by '+m.reviewBy].filter(Boolean).join('  ·  ');
 const verdict=m.verdict?.toLowerCase()==='off'?'':m.verdict;
 if(review||verdict){
  ruleAt(y);y+=14;
  if(review)y=block(p,y,review,span,{...label,fill:muted})+(verdict?6:0);
  if(verdict)y=block(p,y,verdict,span,{...heading,fill:accent});
 }
 const description=[title,m.status,m.date,m.decision,m.unresolved&&'Still open — '+m.unresolved,
  ...m.claims.map(c=>[c.basis,c.label,c.qualification].filter(Boolean).join(' · ')),review,verdict].filter(Boolean);
 return finish(y,description.join('. '),'case');
}
