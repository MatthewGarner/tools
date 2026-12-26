import {article} from './article-drawing.js';
import {project,toolName} from '../case/review-model.js';
import {LABELS} from '../case/labels.js';

const sentence=value=>value.charAt(0).toUpperCase()+value.slice(1);

// The brief is synchronous. It can describe a reference, but it never
// treats a URL with a fragment as a verified capture of a model.
function claimRecord(claim){
 const ref=claim.reference;
 const origin=toolName(ref?.tool||claim.tool)||claim.lane;
 const source=!claim.url?'':ref?.kind==='external'?'External reference':
  ref?.kind==='invalid'?'Invalid link':ref?.capture==='missing'?'No saved model':
  ref?.capture==='unverified'?'Unverified model':'';
 const name=[sentence(claim.basis||'basis not stated'),origin,source].filter(Boolean).join('  ·  ');
 const notes=[claim.detail,claim.qualification,claim.captureQualification,
  claim.assumptions&&'Assumptions · '+claim.assumptions].filter(Boolean);
 return {name,title:claim.label,notes};
}

// A Case records the author's decision. In particular, a claim is never
// promoted to an observation by its position, its link or the chosen option.
export function caseArticle(input,ctx){
 const m=project(input);
 const {p,span,small,paper,accent,muted,serif,plain,draw,lines,block,header,ruleAt,finish}=article(m,ctx);
 const heading=plain?{size:18,weight:650,face:serif}:{size:small?23:26,face:serif,weight:400,lh:small?26:30};
 const label={size:13,weight:650,fill:accent},quiet={size:14,fill:muted};
 const title=m.headline||m.title||m.question||'Decision';
 const info=[m.status==='decided'&&m.decision?'':sentence(m.status||'open'),m.date].filter(Boolean).join('  ·  ');
 const kicker=m.title&&m.title!==title?m.title:'Decision brief';
 const question=m.question!==title?m.question:'';
 const description=[kicker,title,info,question];
 let y=header(kicker,title,info);
 if(question)y=block(p,y-6,question,span,{...quiet,size:15})+16;
 // The solid point is the recorded decision. The hollow point is still open.
 const steps=[[m.status==='decided'?'Decided':'Decision',m.decision,true],[LABELS.unresolved,m.unresolved,false]].filter(s=>s[1]);
 for(const [i,[tag,value,solid]] of steps.entries()){
  description.push(tag+' · '+value);
  const top=y;
  y=block(p+25,y,tag,span-25,{...label,fill:solid?accent:muted});
  y=block(p+25,y+2,value,span-25,{size:small?16:18,weight:solid?650:500})+14;
  if(i+1<steps.length)draw(`<path d="M${p+6} ${top+7}V${y+7}" stroke="${accent}" stroke-dasharray="3 4"/>`);
  draw(`<circle cx="${p+6}" cy="${top+7}" r="5" fill="${solid?accent:paper}" stroke="${accent}" stroke-width="2"/>`);
 }
 const claims=m.claims.map(claimRecord);
 const gap=26,half=(span-gap)/2;
 // Pair short claims. For detailed evidence, align the qualifications
 // beside each claim so one long record doesn't leave a half-empty page.
 const detailed=!small&&claims.some(c=>lines(c.title,half,heading).length>3||
  c.notes.reduce((n,note)=>n+lines(note,half,quiet).length,0)>4);
 const count=small||detailed?1:2;
 for(let i=0;i<claims.length;i+=count){
  const row=claims.slice(i,i+count);
  ruleAt(y);
  const top=y+15;
  for(const [j,claim] of row.entries()){
   description.push(claim.name,claim.title,...claim.notes);
   const separate=detailed&&claim.notes.length;
   const width=row.length===2||separate?half:span;
   const x=p+(half+gap)*j;
   const end=block(x,top,claim.name,width,label);
   const bottom=block(x,end+4,claim.title,width,heading);
   let t=separate?top-5:bottom;
   for(const note of claim.notes)t=block(separate?p+half+gap:x,t+5,note,width,quiet);
   y=Math.max(y,bottom,t);
  }
  y+=15;
 }
 if(m.options.length){
  ruleAt(y);
  y=block(p,y+15,'Options',span,label)+3;
  description.push('Options');
  for(const o of m.options){
   // Brief normally summarises the outcome. An option can instead have
   // only requirements or trade-offs. Don't erase those behind its name.
   const facts=o.value?[o.value]:[o.requires&&LABELS.requires+' · '+o.requires,o.downside&&LABELS.downside+' · '+o.downside,
    o.reconsider&&LABELS.reconsider+' · '+o.reconsider].filter(Boolean);
   description.push(o.label,...facts);
   const inset=small||!facts.length?0:Math.round(span*.36);
   const top=y+6;
   const end=block(p,top,o.label,inset?inset-12:span,{weight:650});
   let t=inset?top:end+2;
   for(const fact of facts)t=block(p+inset,t,fact,span-inset,quiet)+2;
   y=Math.max(end,t)+5;
  }
  y+=10;
 }
 for(const [key,value] of [[LABELS.constraints,m.constraints],[LABELS.reconsider,m.reconsider]]){
  if(!value)continue;
  description.push(key,value);
  ruleAt(y);
  y=block(p,y+14,key,span,label);
  y=block(p,y+2,value)+14;
 }
 const review=[m.owner,m.reviewBy&&LABELS['review-by']+' '+m.reviewBy].filter(Boolean).join('  ·  ');
 const verdict=m.verdict?.toLowerCase()==='off'?'':m.verdict;
 if(review||verdict){
  ruleAt(y);y+=14;
  if(review)y=block(p,y,review,span,{...label,fill:muted})+(verdict?6:0);
  if(verdict)y=block(p,y,verdict,span,{...heading,fill:accent});
 }
 return finish(y,[...description,review,verdict].filter(Boolean).join('. '),'case');
}
