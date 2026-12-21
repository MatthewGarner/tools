/* One measured chronology for the Observatory's live views and complete decks.
   Starts are observations; only the P50–P90 whisker describes finish uncertainty. */
import {esc, wrapText, btnAttrs} from '../assets/svg.js';
import {mix} from '../assets/series.js';
import {schemeColors} from '../assets/chapter-schemes.js';
import {isNumberLabel, portableMeasure} from '../assets/typography.js';
import {resolveTypography,fontStack} from '../assets/chapter-fonts.js';
import {fmtDay, fmtItemDay, dayToISO} from './parse.js';
import {timingFacts} from './timing.js';
import {decisionLead, leadReceipt, leadDuration} from './lrm.js';
import {takesText} from './duration.js';
import {dueLines} from './deadline.js';

const DAY=86400000;
const e=v=>esc(String(v??''));
const n=v=>Math.round(v*100)/100;
const attrs=o=>Object.entries(o).filter(([,v])=>v!=null).map(([k,v])=>` ${k}="${e(k==='font-family'?fontStack(v):v)}"`).join('');
const rect=(x,y,w,h,fill,extra={})=>`<rect${attrs({...extra,x:n(x),y:n(y),width:n(w),height:n(h),fill})}/>`;
const line=(x,y,x2,y2,stroke,extra={})=>`<line${attrs({...extra,x1:n(x),y1:n(y),x2:n(x2),y2:n(y2),stroke,'stroke-width':extra['stroke-width']||1})}/>`;
const circle=(x,y,r,fill,extra={})=>`<circle${attrs({...extra,cx:n(x),cy:n(y),r,fill})}/>`;
const key=it=>it.identity||it.key||(it.lane+'|'+it.label).toLowerCase().replace(/\s+/g,' ').trim();
const font=(family,size,weight=400)=>`${weight} ${size}px ${fontStack(family)}`;
const fallback=(s,f)=>String(s).length*(Number(f.match(/([\d.]+)px/)?.[1])||16)*.55;
/* palette:, paper:, ink: or accent: draw the whole scheme (schemes.js); with none, the Chapter colours */
export const observatoryColors=(model,ctx={})=>{const c=schemeColors(model,ctx);return {...c,err:c.status.blocked,card:c.bg};};
const text=(x,y,value,size,fill,extra={})=>`<text${attrs({x:n(x),y:n(y),'font-size':size,fill,...extra})}>${e(value)}</text>`;
const date=(it,end='p50')=>it.unplaced?(end==='p50'?'not placed':''):it.startBy?(end==='p50'?'No forecast':''):fmtItemDay(it,end);
const finish=it=>it.unplaced?'not placed':it.status==='fixed'?`${date(it)} · Fixed`:it.status==='done'?`${date(it)} · Done`:it.single?`${date(it)} · Range needed`:date(it)===date(it,'p90')?`Finish ${date(it)}`:`Finish ${date(it)} – ${date(it,'p90')}`;
const afterNames=it=>(it.after||[]).map(a=>a.label).join(', ');
const startDay=it=>it.started!=null?it.started:it.derived&&it.startP50!=null?it.startP50:it.p50;
const signed=days=>`${days>0?'+':'−'}${Math.abs(days)} ${Math.abs(days)===1?'day':'days'}`;   // the exact movement receipt: stays in days, never rounded

// The register's two date columns; their wrapped height is part of the row.
const p90Label=it=>it.unplaced||it.startBy?'':it.single?it.status==='fixed'?'Fixed':it.status==='done'?'Done':'Range needed':date(it,'p90');
function state(it,today){return it.status==='fixed'&&it.p50<today?'OVERDUE':it.status==='risk'?'RISK':it.ghost?'DROPPED':'';}
function block(value,w,size,type,measure,{weight=400,family=isNumberLabel(value)?type.number:type.body,kind='text'}={}){
  const lines=wrapText(String(value||''),font(family,size,weight),Math.max(20,w),measure);
  return {lines,size,step:Math.ceil(size*1.25),weight,family,kind};
}
const dateDrop=(blocks,size)=>{const b=blocks.find(x=>x.kind==='label')||blocks[0];return b?b.y+b.size-size:18;};
function paintBlock(b,x,y,fill,extra={}){
  return b.lines.map((s,i)=>text(x,y+b.size+i*b.step,s,b.size,b.color||fill,{'font-family':b.family,'font-weight':b.weight,...extra})).join('');
}
function monthStart(d){const a=new Date(d*DAY);return Date.UTC(a.getUTCFullYear(),a.getUTCMonth(),1)/DAY;}
function addMonths(d,count){const a=new Date(d*DAY);return Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+count,1)/DAY;}
export function observatoryDomain(model,today,diff){
  const old=diff?[...diff.byKey.values()].flatMap(it=>[it.oldP50,it.oldP90,it.oldStarted]):[];
  const days=[today,...model.items.flatMap(it=>[it.p50,it.p90,it.started,it.startP50,decisionLead(it,today)?.day,it.deadline?.day,it.startBy?.p90Day]),
    ...(diff?.droppedItems||[]).flatMap(it=>[it.p50,it.p90,it.started]),...old].filter(Number.isFinite);
  const min=Math.min(...days),max=Math.max(...days);
  return {lo:monthStart(min),hi:Math.max(addMonths(monthStart(max),1),addMonths(monthStart(min),2))};
}
/* One uniform step for the whole axis (A1): the smallest of every month, two, a quarter, half a year, a
   year, then multiples of years whose widest label (month or year) clears its neighbour. Labels are never
   dropped one at a time. The year sits on its own line under the first tick and under each January (A2),
   so no month label has to carry it. */
const MONTH_NAMES=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const AXIS_STEPS=[1,2,3,6,12,24,60,120,240,600,1200,2400,6000,12000,24000,60000,120000];   // months; past a decade, 20 years, 50, a century... so a span of any length thins to labels that clear each other
function axisTicks(domain,width,measure,type,size){
  const f=font(type.number,size),span=domain.hi-domain.lo;
  let result=null;
  for(const step of AXIS_STEPS){
    const list=[];
    for(let d=monthStart(domain.lo);d<domain.hi;d=addMonths(d,1)){
      const dt=new Date(d*DAY),m=dt.getUTCMonth(),year=dt.getUTCFullYear(),index=year*12+m;
      if(step>=12?(m!==0||year%(step/12)!==0):index%step!==0)continue;
      const label=step>=12?String(year):step===3?'Q'+(Math.floor(m/3)+1):MONTH_NAMES[m];
      list.push({day:d,label,year,month:m,x:(d-domain.lo)/span*width});
    }
    list.forEach((t,i)=>{t.yearLabel=step<12&&(i===0||t.month===0)?String(t.year):'';});
    const widest=Math.max(0,...list.map(t=>Math.max(measure(t.label,f),t.yearLabel?measure(t.yearLabel,f):0)));
    const gap=list.length>1?Math.min(...list.slice(1).map((t,i)=>t.x-list[i].x)):Infinity;
    result={step,ticks:list};
    if(gap>=widest+12)break;
  }
  return result;
}
const NOT_PLACED='Not placed';
function entryList(model,diff,style){
  const items=model.items.map(it=>({...it}));
  if(diff?.droppedItems?.length)items.push(...diff.droppedItems.map(it=>({...it,identity:it.key,ghost:true,lane:it.lane||''})));
  /* the Register is the artefact people read as a table: a milestone that could not be placed stays a row there, with
     "not placed" where its dates would be, so a missing line is visible without reading the warnings */
  if(style==='register'&&model.unplaced?.length)items.push(...model.unplaced.map(u=>({lane:u.lane,label:u.label,srcLine:u.srcLine,unplaced:true,single:false,status:null,note:null,month:{},
    identity:'unplaced|'+u.srcLine,p50:NaN,p90:NaN})));
  const placedItems=items.filter(it=>!it.unplaced),unplacedItems=items.filter(it=>it.unplaced);
  const lanes=[...new Set([...model.lanes,...placedItems.map(it=>it.lane)])];
  // the milestones that could not be placed close the Register under their own band, so they never read as the last lane's
  const ordered=[...lanes.flatMap(l=>placedItems.filter(it=>it.lane===l)),...unplacedItems.map(it=>({...it,lane:NOT_PLACED}))];
  if(style!=='decisions')return ordered;
  // Decision clocks get the first reading surface; the remaining forecasts stay visible.
  return [...ordered.filter(it=>decisionLead(it)),...ordered.filter(it=>!decisionLead(it))];
}
export function layoutObservatory(model,ctx={},diff=null,{intent,edit=false,entries,domain}={}){
  intent=intent||ctx.intent||(ctx.width&&ctx.width<520?'live-narrow':'live-wide');
  const slide=intent==='presentation',phone=!slide&&intent!=='native'&&(intent==='live-narrow'||ctx.width<520);
  const W=slide?1920:phone?Math.max(260,ctx.width||390):intent==='native'?1442:Math.max(760,ctx.width||1442);
  const M=slide?64:phone?20:32,type=resolveTypography(model,ctx.type),measure=portableMeasure(ctx.measure||fallback,ctx.type??model.type);
  const style=model.style||'field',today=model.today??ctx.today??Math.floor(Date.now()/DAY);
  // One scale per slide set: the rows' type and spacing scale, the title block, axis and footer keep their size.
  const k=slide?ctx.scale||1:1,q=v=>slide?Math.round(v*k*4)/4:v,sp=v=>slide?Math.round(v*k):v;
  // Everything in the slide body scales together: row text, axis and Today labels, the date columns and the label column.
  // The title block, legend and footer are furniture and keep their size.
  const size=slide?q(22):phone?17:17,noteSize=slide?q(22):14,metaBase=slide?22:14,meta=slide?q(22):14;
  const titleSize=slide?52:phone?38:W<1000?48:60;
  const inner=W-M*2,register=style==='register'&&!phone;
  const hasDetail=it=>it.after?.length||it.derived||it.deadline;
  const extras=register&&(model.items.some(hasDetail)||(diff?.droppedItems||[]).some(hasDetail));
  let rail=phone?inner:register?Math.min(slide?Math.round(470*k):470,inner*(slide?.4:.34)):Math.min(slide?Math.round(530*k):340,inner*(slide?.42:.36));
  // A date column is as wide as its widest date at this size, so a date never wraps (a P50/P90 column, F6).
  let dateW=register?(slide?sp(172):136):0;
  if(register){
    const f=font(type.number,noteSize),allItems=[...model.items,...(diff?.droppedItems||[])];
    const widest=Math.max(0,...allItems.flatMap(it=>[date(it),p90Label(it)]).map(t=>measure(t,f)),...(model.unplaced?.length?[measure('not placed',f)]:[]));
    if(extras){
      /* After, Takes and the deadline are quiet lines under the label, in the Milestone column: whole lines need about
         330px, which no separate column can have while the plot keeps 42% of the width. The date columns take what they
         measure and the label column the rest. */
      dateW=Math.ceil(widest+18);
      rail=Math.max(slide?sp(200):190,W-M*2-28-Math.ceil(W*.42)-dateW*2);
    }else dateW=Math.max(dateW,Math.ceil(widest+18));
  }
  /* a deadline's lines need room to stay whole: widen the label column to the longest, but never past 42% of the width */
  if(!phone&&!slide&&!register&&model.items.some(it=>it.deadline)){
    const f=font(type.number,noteSize),need=Math.max(...model.items.flatMap(it=>dueLines(it,today)).map(t=>measure(t,f)))+64;
    rail=Math.max(rail,Math.min(need,inner*.42));
  }
  const plotX=M+rail+dateW*2+ (phone?0:28),plotW=phone?inner:W-M-plotX;
  const title=block(model.title||'Milestone timeline',inner,titleSize,type,measure,{family:type.display,weight:type.displayWeight,kind:'title'});
  let y=M+(slide?16:27)+title.lines.length*title.step+(slide?12:24);
  const header=[{...title,x:M,y:M+22}];
  if(diff){const b=block('Compared with '+diff.since,inner,metaBase,type,measure,{kind:'comparison'});header.push({...b,x:M,y});y+=b.lines.length*b.step+18;}
  /* The empty-state instruction belongs to the page: an export and a slide leave it out. (Review's own hint is the page's HTML "No snapshot to compare yet" row.) */
  if(edit&&style==='decisions'&&!model.items.some(it=>decisionLead(it))){const b=block('Add a decision lead to a fixed event to see its decide-by date.',inner,metaBase,type,measure,{kind:'empty-decisions'});header.push({...b,x:M,y});y+=b.lines.length*b.step+18;}
  // Axis furniture: month line, year line, then the Today label on a line of its own, all clear of one another (A3).
  const axisStep=meta+8,rulerY=y+meta,yearY=rulerY+axisStep,todayY=yearY+axisStep,top=todayY+16,rows=[],sections=[];
  y=top;let previous=null;
  let overwraps=0;
  const source=entries||entryList(model,diff,style);
  const labelW=phone?inner-48:rail-48;
  for(const it of source){
    const lane=style==='decisions'&&decisionLead(it)?'Decision windows':it.ghost?`${it.lane||'Milestones'} · Removed`:it.lane;
    // Lane names wrap inside the label column, so a long name never runs over a gridline (A5).
    if(lane!==previous){
      if(previous!==null)y+=8;
      if(lane){const b=block(lane.toUpperCase(),phone?inner-60:rail-36,meta,type,measure,{weight:600});const h=Math.max(44,b.lines.length*b.step+18);sections.push({lane:it.unplaced?'':it.lane,label:lane,b,y,h,notPlaced:!!it.unplaced});y+=h;}
      previous=lane;
    }
    const blocks=[],push=(value,kind,fs=noteSize,opts={})=>{
      if(!value)return;
      const family=['dates','takes','deadline','started','clock','change'].includes(kind)?type.number:type.body;
      const b=block(value,labelW,fs,type,measure,{kind,family,...opts});blocks.push(b);
      // A line that is one line in the picture is one line on the slide, or the scale comes down.
      if(slide){
        const native=wrapText(String(value),font(b.family,kind==='label'?17:14,opts.weight||400),register?420:292,measure).length;
        if(b.lines.length>native)overwraps++;
      }
    };
    push(it.label+(it.single&&!it.startBy&&!['fixed','done'].includes(it.status)?' ±?':''),'label',size,{weight:500});
    if(!register&&!it.startBy)push(finish(it),'dates');
    if(it.derived&&!register&&!it.startBy)push('Takes '+takesText(it.takes),'takes');
    if(it.startBy&&!register)push('Takes '+takesText(it.takes),'takes');
    if(it.after?.length&&(phone||(slide&&!register)))push('after '+afterNames(it),'after');
    if(register&&it.after?.length)push('After '+afterNames(it),'after');
    if(register&&it.derived)push('Takes '+takesText(it.takes),'takes');
    for(const t of dueLines(it,today))push(t,'deadline');
    if(it.started!=null&&(slide||phone||register))push('Started '+fmtDay(it.started),'started');
    if(it.note)push(it.note,'note');
    if(state(it,today))push(state(it,today),'state');
    const clock=decisionLead(it,today);
    if(clock)push(`Decide by ${fmtDay(clock.day)} · ${leadDuration(clock.leadDays)} lead`,'clock');
    const historic=diff?.byKey.get(key(it));
    if(historic){
      if(historic.slipDays)push('P50 '+signed(historic.slipDays),'change');
      if(historic.oldP90!==it.p90)push('P90 '+signed(it.p90-historic.oldP90),'change');
      if(historic.history?.includes('started'))push(historic.oldStarted==null?'Start recorded':it.started==null?'Start removed':'Start changed from '+fmtDay(historic.oldStarted),'change');
      if(historic.oldStatus!==(it.status||''))push(`Previously ${historic.oldStatus||'forecast'}`,'change');
      if(historic.history?.includes('deadline'))push(historic.oldDeadline==null?'Deadline added':it.deadline==null?'Deadline removed':'Deadline changed from '+fmtDay(historic.oldDeadline),'change');
    }
    if(diff?.newKeys?.has(key(it)))push('NEW','change');
    // Pagination fragments repeat the intact interval; only measured copy continues.
    const actual=it._blocks||blocks;
    let by=sp(slide?6:14);
    for(const b of actual){b.y=by;by+=b.lines.length*b.step+(slide?sp(2):b.kind==='label'?5:3);}
    const graph=phone?42:0;
    let regH=0;
    const dateOff=dateDrop(actual,noteSize);
    if(register)for(const [v,w] of [[date(it),dateW],[p90Label(it),dateW]]){if(!v||!w)continue;const b=block(v,w-14,noteSize,type,measure);regH=Math.max(regH,dateOff+b.lines.length*b.step+sp(slide?6:14));}
    const h=Math.max(slide?sp(48):72,by+sp(slide?6:14)+graph,regH);
    const row={it,blocks:actual,x:M,y,w:inner,h,cy:phone?y+h-24:y+h/2,clock};rows.push(row);y+=h;
  }
  if(!source.length){const b=block('Add your first milestone to begin.',inner,size,type,measure);header.push({...b,x:M,y});y+=70;}
  const bodyBottom=y;
  let verdict=null;
  if(model.verdict&&model.verdict.toLowerCase()!=='off'){
    verdict=block(model.verdict,inner,slide?26:20,type,measure,{kind:'verdict'});
    if(!slide){verdict.y=y+24;y=verdict.y+verdict.lines.length*verdict.step+12;}
  }
  if(diff?.dropped?.length&&!diff.droppedItems?.length){const b=block('Dropped: '+diff.dropped.join(' · '),inner,metaBase,type,measure);header.push({...b,x:M,y:y+16});y+=b.lines.length*b.step+32;}
  // A slide's furniture is pinned to the canvas: footer, then the legend, then the verdict, then the body limit.
  const slideH=1080,footerY=slideH-28;
  let legendY=y+32,bodyLimit=null;
  if(slide){
    legendY=footerY-42;bodyLimit=legendY-34;
    if(verdict){verdict.y=bodyLimit-verdict.lines.length*verdict.step;bodyLimit=verdict.y-20;}
  }
  const contentBottom=legendY+28+(edit?44:0),H=slide?slideH:Math.max(phone?0:620,contentBottom+M);
  return {W,H,M,inner,type,measure,style,today,slide,phone,register,rail,dateW,plotX:phone?M:plotX,plotW,meta,metaBase,size,noteSize,header,rulerY,yearY,todayY,top,rows,sections,bodyBottom,verdict,legendY,contentBottom,edit,
    nextKey:key(model.items.filter(it=>!it.startBy&&it.status!=='done'&&it.p50>=today).sort((a,b)=>a.p50-b.p50)[0]||model.items[0]||{lane:'',label:''}),domain:domain||observatoryDomain(model,today,diff),overwraps,fits:slide?y<=bodyLimit:contentBottom<=H-M,entries:source,footerY,bodyLimit,bodyEnd:y,scale:k};
}
/* A mark that a dependency link passes under gets a thin halo in the page colour, so the link reads as running behind it. */
const touches=(segs,x1,y1,x2,y2,m=3)=>segs.some(g=>Math.min(g.x1,g.x2)<=x2+m&&Math.max(g.x1,g.x2)>=x1-m&&Math.min(g.y1,g.y2)<=y2+m&&Math.max(g.y1,g.y2)>=y1-m);
function drawMarks(it,row,L,C,diff,segs=[]){
  if(it.unplaced)return '';
  const X=d=>L.plotX+(d-L.domain.lo)/(L.domain.hi-L.domain.lo)*L.plotW;
  const y=row.cy,x50=X(it.p50),x90=X(it.p90),s=[],r=L.slide?5:4.5;
  const ink=it.ghost?C.muted:it.status==='done'?C.status.done:it.status==='fixed'&&it.p50<L.today?C.err:C.accent;
  const old=diff?.byKey.get(key(it));
  // put(): the halo (only where a link passes under the mark's box) and then the mark itself
  const put=(box,halo,shape)=>{if(!it.ghost&&touches(segs,...box))s.push(halo);s.push(shape);};
  const hLine=(x1,y1,x2,y2,w)=>line(x1,y1,x2,y2,C.bg,{'stroke-width':w+4,'stroke-linecap':'round'});
  if(old){
    const oy=y-(L.style==='review'?17:12),ox=X(old.oldP50),op=X(old.oldP90);
    const history=(kind,draw)=>`<g data-field-history="${kind}" data-field-history-inert="" pointer-events="none">${draw}</g>`;
    if(old.history?.includes('p50')||old.history?.includes('forecast'))s.push(history('p50',circle(ox,oy,r,C.bg,{stroke:C.muted,'data-ms':'ghost'})));
    if(old.history?.includes('p90')||old.history?.includes('forecast'))s.push(history('p90',line(ox,oy,op,oy,C.muted,{'stroke-dasharray':'3 4','data-ms':'ghost'})+line(op,oy-5,op,oy+5,C.muted,{'data-ms':'ghost'})));
    if(old.history?.includes('fixed'))s.push(history('fixed',line(ox,oy-8,ox,oy+8,C.muted,{'stroke-dasharray':'2 3','data-ms':'ghost'})));
    if(old.history?.includes('started')&&old.oldStarted!=null)s.push(history('started',rect(X(old.oldStarted)-r,oy-r,r*2,r*2,C.bg,{stroke:C.muted,'stroke-dasharray':'2 2'})));
  }
  if(it.started!=null){
    const xs=X(it.started);
    if(timingFacts(it,L.today).valid)put([Math.min(xs,x50),y-1,Math.max(xs,x50),y+1],hLine(xs,y,x50,y,1),line(xs,y,x50,y,C.muted,{'data-ms':'start-span','stroke-dasharray':'2 4'}));
    put([xs-r,y-r,xs+r,y+r],rect(xs-r-2,y-r-2,r*2+4,r*2+4,C.bg),rect(xs-r,y-r,r*2,r*2,C.bg,{stroke:C.muted,'stroke-width':1.5,'data-ms':'started','aria-label':'Started '+fmtDay(it.started)}));
  }
  if(it.derived&&it.started==null&&it.startP50!=null&&!it.ghost&&!it.startBy){
    // An EXPECTED start (the median start the arithmetic gives) is a dashed outline; an actual start is a solid one.
    const xs=X(it.startP50);
    put([Math.min(xs,x50),y-1,Math.max(xs,x50),y+1],hLine(xs,y,x50,y,1),line(xs,y,x50,y,C.muted,{'data-ms':'expected-start-span','stroke-dasharray':'2 4'}));
    put([xs-r,y-r,xs+r,y+r],rect(xs-r-2,y-r-2,r*2+4,r*2+4,C.bg),rect(xs-r,y-r,r*2,r*2,C.bg,{stroke:C.muted,'stroke-width':1.5,'stroke-dasharray':'2 2','data-ms':'expected-start','aria-label':'Expected start '+fmtDay(it.startP50)}));
  }
  if(it.startBy){
    // No finish forecast: only where the work must start, and a quiet dashed span to the deadline. Ink, never the accent of a P50/P90.
    const xs=X(it.startBy.p90Day),xd=X(it.deadline.day);
    put([Math.min(xs,xd),y-1,Math.max(xs,xd),y+1],hLine(xs,y,xd,y,1),line(xs,y,xd,y,C.ink,{'data-ms':'start-by-span','stroke-dasharray':'6 4','stroke-width':1}));
    put([xs-2,y-8,xs+6,y+8],rect(xs-3,y-9,10,18,C.bg),`<path data-ms="start-by" d="M ${n(xs+5)} ${n(y-7)} H ${n(xs)} V ${n(y+7)} H ${n(xs+5)}" fill="none" stroke="${C.ink}" stroke-width="2" aria-label="Start by ${e(fmtDay(it.startBy.p90Day))}"/>`);
  }
  if(!it.single){
    put([Math.min(x50,x90),y-1,Math.max(x50,x90),y+1],hLine(x50,y,x90,y,2),line(x50,y,x90,y,ink,{'data-ms':'whisker','stroke-width':2,width:n(x90-x50)}));
    put([x90-1,y-7,x90+1,y+7],hLine(x90,y-7,x90,y+7,1.5),line(x90,y-7,x90,y+7,ink,{'data-ms':'p90','stroke-width':1.5}));
  }
  const mark={'data-ms':'p50','data-mskey':key(it),'data-next':key(it)===L.nextKey?'':null};
  if(it.startBy){/* no P50 mark: there is no finish forecast */}
  else if(it.status==='fixed'){
    put([x50-6,y-12,x50+6,y+12],hLine(x50,y-12,x50,y+12,1.5),line(x50,y-12,x50,y+12,ink,{...mark,'stroke-width':1.5}));
    s.push(`<path d="M ${n(x50)} ${n(y-6)} l 6 6 -6 6 -6 -6 Z" fill="${C.bg}" stroke="${ink}"/>`);
  }else put([x50-r,y-r,x50+r,y+r],circle(x50,y,r+2,C.bg),circle(x50,y,r,ink,mark));
  if(it.deadline){
    // The deadline: a hollow ink triangle pointing down at the row, on the deadline date. Not a P50, not a P90 cap, and not
    // the up-pointing Decide-by mark above a fixed event.
    const dx=X(it.deadline.day);
    put([dx-6,y-15,dx+6,y-2],`<path d="M ${n(dx-7)} ${n(y-16)} h 14 l -7 14 Z" fill="${C.bg}" stroke="${C.bg}" stroke-width="3"/>`,
      `<g data-deadline="" aria-label="${e('Due '+fmtDay(it.deadline.day))}"><path data-ms="deadline" d="M ${n(dx-5)} ${n(y-14)} h 10 l -5 11 Z" fill="${C.bg}" stroke="${C.ink}" stroke-width="1.5"/></g>`);
  }
  if(row.clock){
    const cx=X(row.clock.day),cy=y-16;
    s.push(`<g data-lrm="" aria-label="${e(leadReceipt(it,L.today).text)}">`+line(cx,cy,x50,cy,C.muted,{'stroke-dasharray':'7 3'})+`<path data-ms="lrm" d="M ${n(cx)} ${n(cy-5)} l 5 10 -10 0 Z" fill="${C.bg}" stroke="${C.ink}"/></g>`);
  }
  return s.join('');
}
/* A dependency: a hairline from the predecessor's P50 point, straight down (or up) to the dependent's row, then across to its
   start mark. Links are drawn BEHIND every mark; the plot holds no text, so they never cross a label or a date. The narrow
   layout has no such guarantee, so it prints "after X" under the label instead and draws nothing. */
function linkGeoms(L){
  if(L.phone)return [];
  const X=d=>L.plotX+(d-L.domain.lo)/(L.domain.hi-L.domain.lo)*L.plotW,r=L.slide?5:4.5;
  const by=new Map(L.rows.filter(w=>!w.it.ghost).map(w=>[w.it.srcLine,w]));
  const out=[];
  for(const row of L.rows){
    const it=row.it;if(it.ghost||!it.after?.length)continue;
    for(const a of it.after){
      const pr=by.get(a.srcLine);if(!pr)continue;
      const xp=X(pr.it.p50),yp=pr.cy,xs=X(startDay(it)),ys=row.cy,dir=ys>yp?1:-1;
      const off=w=>w.it.status==='fixed'?13:r+2,ahead=r+4;
      const y0=yp+dir*off(pr),sign=xs>xp?1:-1,close=Math.abs(xs-xp)<=r+4;
      let d,head,segs;
      if(close){d=`M ${n(xp)} ${n(y0)} V ${n(ys-dir*ahead)}`;head=`M ${n(xp)} ${n(ys-dir*(ahead-5))} l -3 ${-dir*5} 6 0 Z`;segs=[{x1:xp,y1:y0,x2:xp,y2:ys-dir*ahead}];}
      else{d=`M ${n(xp)} ${n(y0)} V ${n(ys)} H ${n(xs-sign*ahead)}`;head=`M ${n(xs-sign*(ahead-5))} ${n(ys)} l ${-sign*5} -3 0 6 Z`;segs=[{x1:xp,y1:y0,x2:xp,y2:ys},{x1:xp,y1:ys,x2:xs-sign*ahead,y2:ys}];}
      out.push({d,head,segs,id:key(pr.it)+'>'+key(it)});
    }
  }
  return out;
}
function drawLinks(links,C){
  const out=links.map(g=>`<g data-ms="link" data-link="${e(g.id)}"><path${attrs({d:g.d,fill:'none',stroke:C.muted,'stroke-width':1})}/><path${attrs({d:g.head,fill:C.muted})}/></g>`);
  return out.length?`<g data-links="" pointer-events="none" aria-hidden="true">${out.join('')}</g>`:'';
}
function editTarget(kind,it,x,y,raw,label){return `<rect${attrs({'data-edit':kind,'data-line':it.srcLine,'data-raw':raw,'pointer-events':'none',x,y,width:1,height:1,fill:'none'})}${btnAttrs(label)}/>`;}
function addRoute(lane,L,C,y){return `<g data-add-control="" data-edit="additem" data-line="-1" data-raw="" data-lane="${e(lane)}"${btnAttrs(lane?'Add milestone into '+lane:'Add unlaned milestone')}>${rect(L.W-L.M-48,y,44,44,'transparent',{'data-hit':''})}${text(L.W-L.M-26,y+28,'+',22,C.muted,{'text-anchor':'middle'})}</g>`;}
function paint(model,L,ctx,diff,page){
  const C=observatoryColors(model,ctx),s=[];
  const root={'data-field':'timeline','data-direction':L.style,'data-header-band':L.slide?null:`${n(L.rulerY-L.meta-2)} ${n(L.top)}`,'data-body-top':L.slide?n(L.top):null,'data-body-bottom':L.slide?n(L.bodyLimit):null,'data-content-bottom':L.slide?n(L.bodyEnd):null,'data-scale':L.slide?n(L.scale):null,'data-intent':L.slide?'presentation':L.phone?'live-narrow':ctx.intent||'live-wide','data-field-palette':model.palette||null,'data-field-accent':model.accent,'data-font':model.font||'Chapter','data-font-floor':L.slide?22:14,'data-min-readable-scale':1,'data-narrow':L.phone?'':null,'data-native':ctx.intent==='native'?'':null,'data-copy-field':L.slide?'complete':null,'data-plot':`${n(L.plotX)} ${n(L.plotW)}`,'data-domain-lo':L.domain.lo,'data-domain-hi':L.domain.hi};
  s.push(`<svg xmlns="http://www.w3.org/2000/svg"${attrs({...root,width:L.W,height:L.H,viewBox:`0 0 ${L.W} ${L.H}`,'font-family':L.type.body})}><title>${e(model.title||'Timeline')}</title><desc>${e(model.verdict&&model.verdict.toLowerCase()!=='off'?model.verdict:model.title||'Timeline')}</desc>`,rect(0,0,L.W,L.H,C.bg));
  s.push(text(L.M,L.M+4,'Timeline / '+L.style[0].toUpperCase()+L.style.slice(1),L.metaBase,C.muted));
  for(const b of L.header)s.push(paintBlock(b,b.x,b.y,b.kind==='title'?C.ink:C.muted));
  const X=d=>L.plotX+(d-L.domain.lo)/(L.domain.hi-L.domain.lo)*L.plotW;
  const axis=axisTicks(L.domain,L.plotW,L.measure,L.type,L.meta);
  for(const t of axis.ticks){const x=X(t.day);s.push(text(x,L.rulerY,t.label,L.meta,C.muted,{'data-axis':'tick','font-family':L.type.number}));if(t.yearLabel)s.push(text(x,L.yearY,t.yearLabel,L.meta,C.muted,{'data-axis':'year','font-family':L.type.number}));if(!L.phone)s.push(line(x,L.top,x,L.bodyBottom,C.border,{'stroke-dasharray':'2 4'}));}
  if(L.register){s.push(text(L.M,L.rulerY,'Milestone',L.meta,C.muted),text(L.M+L.rail,L.rulerY,'P50',L.meta,C.muted),text(L.M+L.rail+L.dateW,L.rulerY,'P90',L.meta,C.muted));}
  const todayX=X(L.today);s.push(line(todayX,L.todayY+6,todayX,L.phone?L.top-2:L.bodyBottom,C.accent,{'data-today':''}));
  /* the axis names the year under its months; once it counts in whole years there is no such line, so Today says its own */
  const todayLabel='Today · '+(axis.step>=12?fmtDay(L.today):fmtDay(L.today).replace(/ \d{4}$/,''));
  s.push(text(Math.max(L.plotX,Math.min(L.W-L.M-L.measure(todayLabel,font(L.type.number,L.meta)),todayX+6)),L.todayY,todayLabel,L.meta,C.accent,{'data-axis':'today','font-family':L.type.number}));
  for(const g of L.sections){s.push(`<g data-lane-heading="${e(g.lane)}">`,rect(L.M,g.y,L.inner,g.h,C.band,{'data-lane':g.lane}),line(L.M,g.y,L.W-L.M,g.y,C.border),line(L.M,g.y+g.h,L.W-L.M,g.y+g.h,C.border),paintBlock(g.b,L.M+12,g.y+10,C.muted),'</g>');if(L.edit&&!g.notPlaced)s.push(addRoute(g.lane,L,C,g.y));}
  // Draw order: lane bands, the selected row's tint, then the links, then each row's text, halos and marks.
  for(const row of L.rows)if(ctx.selectedKey===key(row.it)&&!row.it.ghost)s.push(rect(row.x,row.y,row.w,row.h,C.tint,{'data-selection-tint':''}));
  const links=linkGeoms(L),linkSegs=links.flatMap(g=>g.segs);
  s.push(drawLinks(links,C));                              // behind every row's marks
  for(const row of L.rows){
    const it=row.it,k=key(it),selected=ctx.selectedKey===k&&!it.ghost;
    const timing=it.status==='fixed'?'fixed':it.status==='done'?'completed':'forecast';
    s.push(`<g${attrs({'data-field-item':k,'data-field-timing':timing,'data-field-state':state(it,L.today).toLowerCase()||it.status||'forecast','data-field-p50-day':it.unplaced?null:dayToISO(it.p50),'data-field-p90-day':it.unplaced?null:dayToISO(it.p90),'data-field-unplaced':it.unplaced?'':null,'data-field-started-day':it.started!=null?dayToISO(it.started):null,'data-field-derived':it.derived?'':null,'data-field-expected-start-day':it.derived&&it.started==null&&it.startP50!=null?dayToISO(it.startP50):null,'data-field-after':it.after?.length?it.after.map(a=>a.identity||a.label).join('|'):null,'data-source-line':it.srcLine,'data-source-index':it._src,'data-fragment':it._frag?`${it._frag.index+1}/${it._frag.total}`:null,'data-dropped':it.ghost?'':null})}>`);
    s.push(rect(row.x,row.y,row.w,row.h,'transparent',{'data-selection':selected?'':null,stroke:selected?C.accent:'none'}));
    if(L.edit&&!it.ghost&&!it.unplaced)s.push(`<g data-inspect="${e(k)}" data-line="${it.srcLine}"${btnAttrs('Inspect milestone: '+it.label)}>${rect(row.x,row.y,row.w,row.h,'transparent',{'data-inspect-hit':''})}</g>`);
    // Visible facts belong to row inspection; editing has its own explicit menu.
    for(const b of row.blocks){
      const extra={'pointer-events':'none',...(b.kind==='note'?{'data-field-note':'','aria-label':'Note: '+it.note}:{}),...(it.ghost&&b.kind==='label'?{'text-decoration':'line-through'}:{})};
      s.push(paintBlock(b,row.x+8,row.y+b.y,b.kind==='label'?C.ink:C.muted,extra));
    }
    if(L.register){
      const x=L.M+L.rail,dy=row.y+dateDrop(row.blocks,L.noteSize);
      const value=block(date(it),L.dateW-14,L.noteSize,L.type,L.measure);
      s.push(paintBlock(value,x,dy,C.muted));
      s.push(paintBlock(block(p90Label(it),L.dateW-14,L.noteSize,L.type,L.measure),x+L.dateW,dy,C.muted));
    }
    if(L.phone)s.push(line(todayX,row.cy-12,todayX,row.cy+12,C.accent));
    s.push(`<g pointer-events="none">${drawMarks(it,row,L,C,diff,linkSegs)}</g>`);
    
    if(L.edit&&!it.ghost){
      // Separate menu has a real 44px target; hidden edit anchors resolve its input routes.
      s.push(`<g data-edit="cardmenu" data-line="${it.srcLine}" data-menu=""${btnAttrs('More options: '+it.label)}>${rect(L.W-L.M-44,row.y,44,44,'transparent',{'data-hit':''})}${text(L.W-L.M-22,row.y+27,'⋯',22,C.muted,{'text-anchor':'middle','data-empty-control':''})}</g>`);
      for(const [kind,raw,label] of ([['label',it.label,'Edit label'],[it.derived?'takes':'dates',it.rawDates,it.derived?'Edit duration':'Edit dates'],['status',it.status||'','Status'],['setlane',it.lane,'Lane'],['note',it.note||'','Note'],['started',it.started!=null?dayToISO(it.started):'','Started'],['removeitem','','Remove']]).filter(([kind])=>!it.unplaced||['label','note','removeitem'].includes(kind)))s.push(editTarget(kind,it,row.x,row.y,raw,label+': '+it.label));
    }
    s.push(line(row.x,row.y+row.h,row.x+row.w,row.y+row.h,C.border),'</g>');
  }
  if(L.verdict)s.push(paintBlock(L.verdict,L.M,L.verdict.y,C.ink,L.edit?{'data-edit':'verdict','data-raw':model.verdict,role:'button',tabindex:0,'aria-label':'Edit verdict'}:{}));
  const legend=[['started','Started',model.items.some(it=>it.started!=null)],['expected','Expected start',model.items.some(it=>it.derived&&it.started==null)],['p50','P50 finish',true],['p90','P90 finish',true],['fixed','Fixed',model.items.some(it=>it.status==='fixed')],['link','Comes after',!L.phone&&L.rows.some(w=>w.it.after?.length&&!w.it.ghost)],['decide','Decide by',model.items.some(it=>decisionLead(it,L.today))],['due','Due by',model.items.some(it=>it.deadline&&!it.ghost)],['startby','Start by',model.items.some(it=>it.startBy&&!it.ghost)],['previous','Previous forecast',!!diff&&[...diff.byKey.values()].some(h=>h.history?.length)]].filter(([, ,show])=>show);   // exactly the marks this set draws
  let lx=L.M,ly=L.legendY;
  for(const [kind,label] of legend){const w=L.measure(label,font(L.type.body,L.metaBase))+38;if(lx+w>L.W-L.M){lx=L.M;ly+=26;}
    if(kind==='started')s.push(rect(lx,ly-9,8,8,C.bg,{stroke:C.muted}));
    if(kind==='expected')s.push(rect(lx,ly-9,8,8,C.bg,{stroke:C.muted,'stroke-dasharray':'2 2'}));
    if(kind==='link')s.push(line(lx,ly-5,lx+11,ly-5,C.muted),`<path d="M ${lx+14} ${ly-5} l -5 -3 0 6 Z" fill="${C.muted}"/>`);
    if(kind==='p50')s.push(circle(lx+4,ly-5,4,C.accent));
    if(kind==='p90')s.push(line(lx,ly-5,lx+13,ly-5,C.accent),line(lx+13,ly-11,lx+13,ly+1,C.accent));
    if(kind==='fixed')s.push(`<path d="M ${lx+4} ${ly-11} l 5 6 -5 6 -5 -6 Z" fill="${C.bg}" stroke="${C.accent}"/>`);
    if(kind==='decide')s.push(`<path d="M ${lx+4} ${ly-11} l 5 10 -10 0 Z" fill="${C.bg}" stroke="${C.ink}"/>`);
    if(kind==='due')s.push(`<path d="M ${lx} ${ly-10} h 9 l -4.5 9 Z" fill="${C.bg}" stroke="${C.ink}" stroke-width="1.5"/>`);
    if(kind==='startby')s.push(`<path d="M ${lx+6} ${ly-11} H ${lx+1} V ${ly+1} H ${lx+6}" fill="none" stroke="${C.ink}" stroke-width="2"/>`,line(lx+6,ly-5,lx+13,ly-5,C.ink,{'stroke-dasharray':'4 3'}));
    if(kind==='previous')s.push(circle(lx+4,ly-5,4,C.bg,{stroke:C.muted}));
    s.push(text(lx+22,ly,label,L.metaBase,C.muted));lx+=w;
  }
  if(L.edit)s.push(addRoute('',L,C,Math.max(ly+12,L.legendY+24)));
  if(page?.total>1){
    const room=L.W-L.M*2-150,label=[].concat(page.scope||[]).filter(Boolean).find(t=>L.measure(t,font(L.type.body,L.metaBase))<=room)||[].concat(page.scope||[]).filter(Boolean).at(-1)||'';
    if(label)s.push(text(L.M,L.footerY,label,L.metaBase,C.muted,{'data-axis':'scope'}));
    s.push(text(L.W-L.M,L.footerY,`${page.index+1} of ${page.total}`,L.metaBase,C.muted,{'text-anchor':'end'}));
  }
  s.push('</svg>');return s.join('');
}
function refusal(model,ctx,reason='This forecast needs more than one slide. Export the complete deck or native SVG.'){
  const C=observatoryColors(model,ctx),type=resolveTypography(model);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" data-field="timeline" data-intent="presentation" data-copy-field="unavailable" font-family="${e(fontStack(type.body))}">${rect(0,0,1920,1080,C.bg)}${text(64,100,'Copy PNG needs a complete single slide',38,C.ink)}${text(64,160,reason,24,C.muted)}</svg>`;
}
export function renderObservatory(model,ctx={},diff=null,{edit=false,intent}={}){
  const L=layoutObservatory(model,ctx,diff,{edit,intent});
  if(L.slide&&!L.fits)return refusal(model,ctx);
  return paint(model,L,{...ctx,intent:intent||ctx.intent},diff);
}
const SCALE_MIN=.88,SCALE_MAX=1.35,SCALE_STEP=.01;
const andList=names=>{const l=names.filter(Boolean);return l.length<2?(l[0]||''):l.slice(0,-1).join(', ')+' and '+l.at(-1);};

// The footer's own words for which part of the plan a slide shows: its lanes, longest form first. A lane is
// "Name (continued)" only when it began on an earlier slide, and the mark sits on the name.
function scopeFor(items,earlier,total){
  if(total<2)return [];
  const lanes=[...new Set(items.map(it=>it.lane).filter(Boolean))];
  const seen=new Set(earlier.flat().map(it=>it.lane).filter(Boolean));
  const marked=lanes.map(l=>seen.has(l)?l+' (continued)':l);
  const forms=[andList(marked),marked.length>1?marked[0]+' and '+(marked.length-1)+' more':''].filter(Boolean);
  return forms.length?[...new Set(forms)]:[];
}

export function observatoryPages(model,ctx={},diff=null){
  const source=entryList(model,diff,model.style||'field').map((it,i)=>({...it,_src:i}));
  const domain=observatoryDomain(model,model.today??ctx.today??Math.floor(Date.now()/DAY),diff);
  const build=scale=>{
    const layout=items=>layoutObservatory(model,{...ctx,selectedKey:null,scale},diff,{intent:'presentation',entries:items,domain});
    const thin=items=>{const L=layout(items);return items.length<3&&(L.bodyEnd-L.top)<(L.bodyLimit-L.top)/2-.5;};
    const drafts=[];let current=[];
    for(const it of source){
      if(layout([...current,it]).fits){current.push(it);continue;}
      if(current.length){drafts.push(current);current=[];}
      if(layout([it]).fits){current=[it];continue;}
      // Only an item too big for one slide is continued. Its label repeats on every part with the shared
      // scale; the rest is cut at a wrapped line, and each part says in words that it continues.
      const original=layout([it]).rows[0],fixed=original.blocks.filter(b=>b.kind==='label'),queue=original.blocks.filter(b=>b.kind!=='label').flatMap(b=>b.lines.map(value=>({...b,lines:[value]})));
      const mark=text=>({...(queue[0]||fixed[0]),lines:[text],kind:'continuation',weight:400});
      const probe=chunk=>layout([{...it,_blocks:[...fixed,...chunk,mark('Continued'),mark('Continues on the next slide')]}]).fits;
      const chunks=[];let chunk=[];
      for(const b of queue){
        if(!probe([...chunk,b])){
          if(!chunk.length)return {drafts:[],complete:false,reason:'The title or authored verdict leaves no room for a complete milestone. Download native SVG.'};
          chunks.push(chunk);chunk=[];
        }
        chunk.push(b);
      }
      chunks.push(chunk);
      chunks.forEach((c,index)=>{
        const tail=[...(index>0?[mark('Continued')]:[]),...(index<chunks.length-1?[mark('Continues on the next slide')]:[])];
        drafts.push([{...it,_blocks:[...fixed,...c,...tail],_frag:chunks.length>1?{index,total:chunks.length}:null}]);
      });
    }
    if(current.length||!drafts.length)drafts.push(current);
    // F5: a split lane leaves at least two rows on each side, and a lane boundary is preferred whenever it keeps the slide count.
    const laneOf=it=>model.style==='decisions'&&decisionLead(it)?'Decision windows':it.ghost?(it.lane||'Milestones')+' · Removed':it.lane||'';   // the section the row sits in
    const fixSplits=()=>{
      for(let pass=0;pass<8;pass++){
        let changed=false;
        for(let i=0;i<drafts.length-1;i++){
          const A=drafts[i],B=drafts[i+1],la=A.at(-1),lb=B[0];
          if(!la||!lb||la._frag||lb._frag||laneOf(la)!==laneOf(lb))continue;
          const lane=laneOf(la);
          let a=0;for(let k=A.length-1;k>=0&&laneOf(A[k])===lane&&!A[k]._frag;k--)a++;
          let b=0;for(let k=0;k<B.length&&laneOf(B[k])===lane&&!B[k]._frag;k++)b++;
          const tryMove=(na,nb,keepFull=false)=>{if(na.length&&nb.length&&layout(na).fits&&layout(nb).fits&&(!keepFull||(!thin(na)&&!thin(nb)))){drafts[i]=na;drafts[i+1]=nb;return true;}return false;};
          if(a<A.length&&tryMove(A.slice(0,A.length-a),[...A.slice(A.length-a),...B],true)){changed=true;continue;}
          if(b<B.length&&tryMove([...A,...B.slice(0,b)],B.slice(b),true)){changed=true;continue;}
          if(a<2&&b>2&&tryMove([...A,B[0]],B.slice(1))){changed=true;continue;}
          if(b<2&&a>2&&tryMove(A.slice(0,-1),[A.at(-1),...B])){changed=true;continue;}
        }
        if(!changed)break;
      }
    };
    fixSplits();
    // S3: the last slide must not be an orphan; take rows from the end of the slide before it while both fit.
    const last=drafts.length-1;
    while(drafts.length>1&&thin(drafts[last])&&drafts[last-1].length>1&&!drafts[last-1].some(it=>it._frag)&&!drafts[last].some(it=>it._frag)){
      const left=drafts[last-1].slice(0,-1),right=[drafts[last-1].at(-1),...drafts[last]];
      if(!layout(left).fits||!layout(right).fits)break;
      drafts[last-1]=left;drafts[last]=right;
    }
    fixSplits();
    const total=drafts.length;
    const pages=drafts.map((items,index)=>{
      const L=layout(items),page={index,total,scope:scopeFor(items,drafts.slice(0,index),total)};
      return {index,total,complete:L.fits,svg:L.fits?paint(model,L,{...ctx,intent:'presentation',selectedKey:null},diff,page):refusal(model,ctx),sourceKeys:items.map(key)};
    });
    // Soft issues the scale can cure: a lane split leaving fewer than two rows on a side, and a slide left thin.
    let issues=0;
    for(let i=0;i<drafts.length-1;i++){
      const A=drafts[i],B=drafts[i+1],la=A.at(-1),lb=B[0];
      if(!la||!lb||la._frag||lb._frag||laneOf(la)!==laneOf(lb))continue;
      let a=0;for(let k=A.length-1;k>=0&&laneOf(A[k])===laneOf(la);k--)a++;
      let b=0;for(let k=0;k<B.length&&laneOf(B[k])===laneOf(lb);k++)b++;
      if(a<2||b<2)issues++;
    }
    let soft=0;
    drafts.forEach(items=>{if(drafts.length>1&&thin(items))issues++;soft+=layout(items).overwraps;});
    return {pages,complete:pages.every(p=>p.complete),scale,issues:issues+soft,hard:issues};
  };
  // One scale per set: the fewest slides reachable in 0.88 to 1.35, then the largest type that keeps them.
  const cache=new Map(),at=i=>{if(!cache.has(i))cache.set(i,build(Math.round((SCALE_MIN+i*SCALE_STEP)*100)/100));return cache.get(i);};
  const steps=Math.round((SCALE_MAX-SCALE_MIN)/SCALE_STEP),unit=Math.round((1-SCALE_MIN)/SCALE_STEP);
  const count=r=>r.pages&&r.complete?r.pages.length:Infinity;
  let target=count(at(unit));
  if(!Number.isFinite(target))return at(unit).pages?.length?at(unit):{pages:[],complete:false,reason:at(unit).reason};
  let lo=unit;
  if(target>1&&count(at(0))<target){target=count(at(0));lo=0;}
  let hi=steps;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(count(at(mid))<=target)lo=mid;else hi=mid-1;}
  // Scale is chosen after the lane and slide rules: the largest scale that keeps the slide count and leaves no issue.
  if(at(lo).issues>0){
    for(let i=lo-1;i>=0;i--)if(count(at(i))<=target&&at(i).issues===0)return at(i);
    // a lane split or thin slide (hard) is worse than a soft rewrap
    if(at(lo).hard>0)for(let i=lo-1;i>=0;i--)if(count(at(i))<=target&&at(i).hard===0)return at(i);
    // No scale cures it in that many slides: one more slide is better than a broken lane (F5), at the largest clean scale.
    for(let i=steps;i>=0;i--)if(count(at(i))<=target+1&&at(i).issues===0)return at(i);
  }
  return at(lo);
}
