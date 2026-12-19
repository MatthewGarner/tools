// A horizon is a column, not necessarily a date. Open bars are provisional.
// Put the occupancy field below the words if names would force tiny columns.
import {article} from './article-drawing.js';
import {esc} from '../assets/svg.js';
import {chapterFacts,chapterDatePosition} from '../roadmap/chapter-layout.js';
import {roadmapVerdict,wipBreaches} from '../roadmap/parse.js';
import {resolveVerdict} from '../assets/verdict-core.js';

export function roadmapArticle(m,ctx,source){
 // Roadmap's parser fills in house even when the author left palette unset.
 const theme=/^\s*palette\s*:/im.test(source)?m:{...m,palette:'ocean'};
 const {p,span,small,ink,muted,accent,paper,rule,serif,sans,
  draw,block,header,measure,ruleAt,finish}=article(theme,ctx);
 const date=m.dateStr==='off'?'':m.dateStr||ctx.today;
 const title=m.headline||m.title||'Roadmap';
 let y=header(m.headline?m.title||'Roadmap':'Roadmap',title,date);
 const caption={size:13,fill:muted},column={size:small?12:14,weight:650,fill:muted,anchor:'middle'};
 const desc=[title,date],marks=new Map();
 // A projected plan is conditional on the answers and assumptions in Paths.
 if(m.basis){
  const source='Delivery projection from Paths · '+m.basis.source;
  desc.push(source);
  y=block(p,y,source,span,{...caption,fill:accent,weight:650});
  for(const [key,label] of [['answered','Known'],['assumed','Assumed']]){
   for(const entry of m.basis[key]){
    const line=label+' · '+entry.key+' = '+entry.direction+' ('+entry.date+')';
    desc.push(line);
    y=block(p,y,line,span,caption);
   }
  }
  y+=12;
 }
 const count=m.horizons.length;
 const minCell=Math.max(42,...m.horizons.flatMap(h=>h.split(/\s+/).map(s=>measure(s,column)+10)));
 const rail=Math.round(Math.min(330,span*(small?.515:.46)));
 const stacked=span-rail<count*minCell;
 const side=stacked?0:rail,cell=(span-side)/count,X=i=>p+side+i*cell;
 const named=cell>=minCell;
 const today=date&&chapterDatePosition(m,ctx.today);
 let bottom=y;
 if(named){
  for(const [i,label] of m.horizons.entries()){
   const opts=today?.index===i?{...column,fill:accent}:column;
   bottom=Math.max(bottom,block(X(i+.5),y,label,cell-4,opts));
  }
 }
 if(today){
  const x=X(today.index+today.fraction);
  const label={...caption,fill:accent,weight:600};
  const labelX=Math.max(p,Math.min(p+span-measure(today.label,label)-5,x-measure(today.label,label)/2));
  bottom=block(labelX,bottom+2,today.label,span,label)+4;
  draw(`<path d="M${x} ${bottom-2}v8" stroke="${accent}" stroke-width="2"/>`);
  desc.push(today.label);
 }
 y=bottom+6;
 const nameW=stacked?span:rail-12;
 // Keep a conditional decision legible through both words and geometry.
 function mark(item,mid){
  const inset=Math.min(12,cell*.14),x=X(item.h)+inset,end=X(item.h+item.span)-inset;
  marks.set(item,{x,end,mid});
  const dropped=item.worldState==='dropped',open=item.worldState==='cond';
  const tone=dropped||item.status==='done'||(m.fade&&item.h>0&&!open)?muted:accent;
  draw(`<g data-line="${item.srcLine}" stroke="${tone}">`);
  if(dropped)draw(`<path d="M${x} ${mid}H${end}" stroke-dasharray="2 4"/>`);
  else{
   draw(`<rect x="${x}" y="${mid-6}" width="${end-x}" height="12" stroke-width="1.6" fill="${open?paper:tone}" ${open?'stroke-dasharray="4 3"':''}/>`);
   if(item.bet){
    const cx=(x+end)/2;
    draw(`<path d="M${cx} ${mid-4}l4 4 -4 4 -4 -4Z" fill="${paper}" stroke="none"/>`);
   }
  }
  draw('</g>');
 }
 const groups=new Map();
 for(const it of m.items){
  if(!groups.has(it.lane))groups.set(it.lane,[]);
  groups.get(it.lane).push(it);
 }
 for(const [lane,items] of groups){
  ruleAt(y);
  if(lane){
   y=block(p,y+10,lane,span,{size:14,weight:650,fill:accent})+3;
   desc.push(lane);
  }
  const top=y;
  for(const item of items){
   const start=y;
   draw(`<g data-item-title="${esc(item.title)}">`);
   const dropped=item.worldState==='dropped';
   const detail=chapterFacts(m,item,{showLane:false,showRun:!named,showHorizon:!named&&item.span===1});
   const facts=[item.key,item.owner,...detail.map(f=>f.text)].filter(Boolean).join(' · ');
   y=block(p,y+8,item.title,nameW,{size:small?15:16,weight:600,fill:dropped?muted:ink,
    extra:dropped?'text-decoration="line-through"':''});
   if(facts)y=block(p,y+1,facts,nameW,{...caption,fill:item.worldState==='cond'?accent:muted});
   if(item.note)y=block(p,y+1,item.note,nameW,caption);
   desc.push([item.title,m.horizons[item.h],item.span>1&&m.horizons[item.h+item.span-1],facts,item.note].filter(Boolean).join(' · '));
   y=Math.max(start+36,y);
   if(stacked){
    for(let i=0;i<=count;i++)draw(`<path d="M${X(i)} ${y+5}v16" stroke="${rule}"/>`);
    mark(item,y+13);
    y+=24;
   }else mark(item,(start+y+8)/2);
   y+=8;
   draw(`<rect x="${p}" y="${start}" width="${span}" height="${y-start}" fill="transparent"/></g>`);
  }
  if(!stacked){
   for(let i=0;i<=count;i++)draw(`<path d="M${X(i)} ${top}V${y}" stroke="${rule}" pointer-events="none"/>`);
   // Join riders to a bet in their own lane. Across lanes the written
   // condition carries the link, so it cannot cross an unrelated bar.
   for(const item of items){
    if(item.worldState!=='cond'||!item.cond)continue;
    const bet=m.items[m.bets[item.cond.name.toLowerCase()]?.itemIndex];
    const a=marks.get(bet),b=marks.get(item);
    if(!a||bet.lane!==lane||a.end>=b.x||a.mid>=b.mid)continue;
    const joint=X(bet.h+bet.span);
    if(items.some(other=>{
     const c=marks.get(other);
     return c.mid>a.mid&&c.mid<b.mid&&c.x<joint&&c.end>joint;
    }))continue;
    const bend=Math.min(8,b.x-joint);
    draw(`<path d="M${a.end} ${a.mid}Q${joint} ${a.mid} ${joint} ${a.mid+7}V${b.mid-7}Q${joint} ${b.mid} ${joint+bend} ${b.mid}H${b.x}" stroke="${accent}" stroke-width="1.4" fill="none" pointer-events="none"/>`);
   }
  }
  y+=6;
 }
 const verdict=resolveVerdict(m.verdict,roadmapVerdict(m)||{line:''}).line;
 const warnings=wipBreaches(m).filter(s=>s!==verdict);
 if(warnings.length||verdict){ruleAt(y);y+=14}
 for(const warning of warnings)y=block(p,y,warning,span,caption)+6;
 if(verdict)y=block(p,y,verdict,span,{size:small?23:27,face:m.font==='DM Sans'?sans:serif,weight:400,fill:accent});
 return finish(y,[...desc,...warnings,verdict].filter(Boolean).join('. '),'roadmap');
}
