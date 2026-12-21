// Same calculation and SVG for the editor, reading edition, static export and offline figure.
import {parse} from '../paths/parse.js';
import {project} from '../paths/project.js';
import {rehearse,needsRepair,solve} from '../paths/explore.js';
import {projectLearningCloseOut} from '../paths/learning-closeout.js';
import {SCHEMES,schemeRoles,guard} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {wrapText} from '../assets/svg.js';
import {headlineLines} from './headlines.js';
import {faces,typography,portableMeasure} from './typography.js';

import {esc,number} from './text.js';
export {esc,number};
export const name=d=>d.question||d.name;
export const canTry=d=>d?.availability==='active'&&!d.answer?.direction&&!d.cycle;
export const tags={'in-plan':'In plan',waiting:'Waiting',limbo:'By assumption','set-aside':'Set aside','not-needed':'Not needed'};
export const status=t=>t.status==='done'?'Completed':needsRepair(t)?'Repair condition':tags[t.itemState]||t.itemState;
export function plan(source,day){
 const m=parse(source),p=project(m,day);
 const warnings=[...p.warnings,...p.decisions.flatMap(d=>projectLearningCloseOut(d,p.today)?.warnings||[])];
 return {m,p,day,warnings,type:typography(source)};
}
export function ink(m,dark){
 const s=schemeRoles(Object.hasOwn(SCHEMES,m.palette)?m:{...m,palette:'house'},!!dark);
 const paper=s.paper,text=guard(s.ink,[paper]),accent=guard(s.accent,[paper]);
 return {paper,text,accent,muted:guard(mix(paper,text,.63),[paper]),rule:mix(paper,text,.2),wash:mix(paper,accent,.08)};
}
export function questionState(d,active){
 if(d.cycle)return 'Repair dependency';
 if(d.availability!=='active')return d.availability==='moot'?'Does not apply':'Waiting for a prerequisite';
 if(d.answer?.direction)return 'Recorded '+d.answer.direction;
 if(active.has(d.key))return 'Trying '+active.get(d.key);
 if(d.assumption?.inForce)return 'Assumed '+d.assumption.direction;
 return d.overdue?'Overdue':'Open';
}
export function ripple(model,choices=new Map(),focus){
 const {m,p,day}=model;
 const {result,active}=rehearse(m,day,choices);
 const decisions=result.decisions;
 let index=decisions.findIndex(d=>d.key===focus);
 if(index<0)index=decisions.findIndex(q=>canTry(q)&&!active.has(q.key));
 if(index<0)index=Math.max(0,decisions.findLastIndex(canTry));
 const d=decisions[index],arms=[];
 if(canTry(d)){
  const options=['yes','no'];
  const worlds=options.map(v=>rehearse(m,day,new Map(active).set(d.key,v)).result);
  for(const [j,world] of worlds.entries()){
   const other=worlds[1-j];
   const opens=world.decisions.filter((q,i)=>q.availability==='active'&&other.decisions[i].availability!=='active'&&!q.cycle);
   const enters=world.items.filter((t,i)=>t.status!=='done'&&t.itemState==='in-plan'&&other.items[i].itemState!=='in-plan');
   const pending=world.items.filter((t,i)=>t.itemState==='waiting'&&other.items[i].itemState==='not-needed');
   const lines=[...opens.map(q=>'Ask · '+name(q)),...enters.map(t=>t.title)];
   if(!lines.length&&pending.length)lines.push(...pending.map(t=>'Still open · '+t.title));
   if(!lines.length)lines.push('No additional work');
   arms.push({value:options[j],lines,opens:opens.map(name),enters:enters.map(t=>t.title)});
  }
 }
 const rows=result.items.map((item,i)=>({item,i,before:status(p.items[i]),after:status(item)}));
 return {...model,result,active,index,d,arms,rows,delta:rows.filter(r=>r.before!==r.after).length};
}
export function backwards(model,requests){
 const s=solve(model.p,requests);
 if(s.error)return s;
 // Omit duplicate descriptions only when the *effective* answers coincide.
 // The raw binary assignment for a moot child is irrelevant in both worlds.
 const matches=s.fits.flatMap((group,i)=>{
  const seen=new Set(),out=[];
  for(const a of group.assignments){
   const {active}=rehearse(model.m,model.day,new Map(Object.entries(a.answers)));
   const key=JSON.stringify([...active]);
   if(seen.has(key))continue;
   seen.add(key);out.push({...a,group:i,active});
  }
  return out;
 });
 return {...s,matches};
}
export function itemNote(item){
 return [item.lane,item.status&&item.status!=='done'?item.status:'',item.condition?.original,item.note].filter(Boolean).join(' · ');
}
export function rippleSvg(r,{width=940,dark=false,measure,controls=false,edit=false,ledger=true,article=false,type=r.type}={}){
 const {p,m,d,active,index,arms}=r;
 const w=Math.max(260,Math.floor(width)),narrow=w<610,g=narrow?16:Math.round(w*.043),span=w-2*g;
 const {paper,text,accent,muted,rule,wash}=ink(m,dark);
 const {sans,serif,number:digits,plain}=faces(type,m);
 const metric=measure&&portableMeasure(measure,type);
 const heading=plain?(narrow?24:31):article?(narrow?31:40):narrow?26:Math.max(30,Math.min(43,Math.round(w*.044)));
 const size=narrow?15:Math.max(15,Math.min(21,Math.round(w*.023)));
 const parts=[];
 let height=g;
 // Portable output has no layout engine. Use conservative widths and split
 // unbroken identifiers too. Live figures measure the actual loaded faces.
 function wrap(t,max,px,family=sans,weight=500,balance=false){
  const fit=metric||((v)=>Array.from(v).reduce((sum,c)=>sum+px*(/[MW@]/.test(c)?.96:/[^\x00-\xff]/.test(c)?1.04:/[A-Z]/.test(c)?.74:.59),0));
  const flow=balance||px===heading?headlineLines:wrapText;
  return flow(String(t).trim(),weight+' '+px+'px '+family,max-3,fit);
 }
 const draw=(x,y,str,px,fill=text,weight=500,face=sans,extra='')=>`<text x="${x}" y="${y}" font-family="${face}" font-size="${px}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(str)}</text>`;
 const block=(x,y,lines,px,fill=text,weight=500,face=sans,lh=px+6)=>lines.map((line,i)=>draw(x,y+i*lh,line,px,fill,weight,face)).join('');
 const line=(y)=>`<path d="M${g} ${y}H${w-g}" stroke="${rule}"/>`;
 function target(action,label,visual,x,y,b,h,pressed){
  if(!action||!controls)return visual;
  return `<g role="button" tabindex="0" data-path="${action}" aria-label="${esc(label)}" ${pressed==null?'':'aria-pressed="'+pressed+'"'}><rect x="${x}" y="${y}" width="${b}" height="${Math.max(h,44)}" fill="transparent" stroke="transparent"/>${visual}</g>`;
 }
 const date=m.dateStr==='off'?'':m.dateStr||p.today;
 const dateWidth=date?(metric?.(date,'500 12px '+digits)??date.length*8)+12:0;
 const together=dateWidth<=span-100;
 const top=wrap(m.title||'Conditional plan',span-(together?dateWidth:0),13,sans,650);
 parts.push(block(g,height+11,top,13,accent,650));
 if(date&&together)parts.push(draw(w-g,height+11,date,12,muted,500,digits,'text-anchor="end"'));
 if(date&&!together){
  const rows=wrap(date,span,12,digits);
  parts.push(block(g,height+11+top.length*19,rows,12,muted,500,digits));
  height+=rows.length*18;
 }
 height+=top.length*19+12;
 if(d){
  const topY=height,weight=plain?650:400,labels=wrap(name(d),span,heading,serif,weight);
  const headline=block(g,height+heading,labels,heading,text,weight,serif,heading+6);
  height+=labels.length*(heading+6)+9;
  parts.push(target(edit?'rename:'+index:null,'Edit '+name(d),headline,g,topY,span,height-topY));
  const facts=[d.owner,d.answerBy&&'Due '+d.answerBy,questionState(d,active),d.when?.source&&'When '+d.when.source].filter(Boolean);
  const info=wrap(facts.join(' · '),span,13);
  if(info.length>1&&d.owner&&d.answerBy){
   info.splice(0,info.length,...wrap(d.owner,span,13),...wrap(facts.slice(1).join(' · '),span,13));
  }
  parts.push(block(g,height+11,info,13,muted));height+=info.length*19+10;
  if(arms.length){
   const armX=narrow?g+65:Math.round(w*.48),rootX=narrow?g+6:g+9;
   const forkX=narrow?rootX+21:Math.round(w*.265),endX=armX-15;
   const content=arms.map(a=>a.lines.map(t=>wrap(t,w-g-armX,size,sans,600)));
   const lh=size+6,gap=12;
   const armHeights=content.map(groups=>Math.max(72,groups.reduce((h,lines)=>h+lines.length*lh+gap,39-gap)));
   const testWidth=narrow?span:forkX-g-5;
   const test=article&&!narrow&&d.signal&&d.enough?
    [d.signal,d.enough].flatMap(t=>wrap(t,testWidth,14,sans,500,true)):
    wrap([d.signal,d.enough].filter(Boolean).join(' · ')||d.learn||'Compare both answers',testWidth,14);
   if(narrow){parts.push(block(g,height+12,test,14));height+=test.length*20+10}
   const total=Math.max(armHeights[0]+armHeights[1]+10,narrow?0:armHeights[1]+test.length*20+54);
   const joint=height+armHeights[0]+(total-armHeights[0]-armHeights[1])/2;
   const origin=narrow?joint:Math.min(height+total-armHeights[1]-10,Math.max(joint,height+test.length*20+28));
   const chosen=active.get(d.key);
   if(!narrow)parts.push(block(g,origin-test.length*20-3,test,14));
   parts.push(`<path d="M${rootX} ${origin}H${forkX}" stroke="${accent}" stroke-width="2.4"/><circle cx="${rootX}" cy="${origin}" r="5.5" fill="${accent}"/>`);
   for(const [j,arm] of arms.entries()){
    const y=j?height+total-armHeights[1]:height;
    const yMid=y+armHeights[j]/2;
    const on=chosen===arm.value,dim=chosen&&!on;
    const color=on||!chosen&&!j?accent:muted;
    const bend=(forkX+endX)/2;
    const wire=`<path d="M${forkX} ${origin}C${bend} ${origin} ${bend} ${yMid} ${endX} ${yMid}" stroke="${color}" stroke-width="${on?3:2}" fill="none" ${j&&!on||dim?'stroke-dasharray="5 5"':''}/><circle cx="${endX}" cy="${yMid}" r="5" stroke="${color}" stroke-width="2" fill="${on?color:paper}"/>`;
    let words=draw(armX,y+20,(on?'TRYING ':'IF ')+arm.value.toUpperCase(),12,color,700,sans,'letter-spacing="1"');
    let cursor=y+25+size;
    // A wrapped consequence and two distinct pieces of work must look different.
    for(const [i,group] of content[j].entries()){
     if(i)words+=`<path d="M${armX} ${cursor-size-9}h${Math.min(36,span/6)}" stroke="${rule}"/>`;
     words+=`<g data-consequence="${i}">${block(armX,cursor,group,size,dim?muted:text,600,sans,lh)}</g>`;
     cursor+=group.length*lh+gap;
    }
    const emphasis=on?`<rect x="${endX+5}" y="${y}" width="${w-g-endX+3}" height="${armHeights[j]}" rx="5" fill="${wash}"/>`:'';
    parts.push(wire+emphasis+target('try:'+arm.value,'Try '+arm.value,words,endX-6,y,w-g-endX+12,armHeights[j],on));
   }
   parts.push(`<path d="M${forkX} ${origin-7}l7 7 -7 7 -7 -7Z" fill="${accent}"/>`);
   height+=total+13;
  }else{
   const info=wrap(d.answer?.raw||d.mootReason?.message||d.when?.source||'Review the source for this question.',span,15);
   parts.push(block(g,height+15,info,15));height+=info.length*21+15;
  }
 }
 if(m.verdict&&m.verdict!=='off'){
  const lines=wrap(m.verdict,span,16);
  parts.push(block(g,height+16,lines,16,accent));height+=lines.length*22+14;
 }
 if(ledger){
  for(const {item,after} of r.rows){
   const title=wrap(item.title,narrow?span:span-144,16,sans,600);
   const sub=wrap([item.period,itemNote(item)].filter(Boolean).join(' · '),narrow?span:span-144,13);
   parts.push(line(height),block(g,height+25,title,16,text,600),block(g,height+23+title.length*22,sub,13,muted));
   if(!narrow)parts.push(draw(w-g,height+25,after,14,accent,600,sans,'text-anchor="end"'));
   height+=title.length*22+sub.length*19+20;
   if(narrow){parts.push(draw(g,height+3,after,13,accent,600));height+=18}
  }
 }
 height+=Math.max(8,g/2);
 const tones=article?` data-ink="${text}" data-accent="${accent}"`:'';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" role="${controls?'group':'img'}" aria-label="${esc(d?name(d):m.title||'Decision plan')}"${tones}><rect width="100%" height="100%" fill="${paper}"/>${parts.join('')}</svg>`;
}
