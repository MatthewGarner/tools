/* Pure Chapter paint. Live and deck use layoutChapter, never a screenshot or DOM clone. */
import {esc, btnAttrs} from '../assets/svg.js';
import {layoutChapter} from './chapter-layout.js';
import {exportPages, exportPageCoverage} from './export-pages.js';
import {previewableBet, ZONE_DASH, registerStatusGroups, registerOutcomeGroups, registerOwnerGroups} from './cond-parts.js';

const e = value => esc(String(value ?? ''));
const n = value => Math.round(value * 100) / 100;
const attrs = values => Object.entries(values).filter(([,v])=>v!=null).map(([k,v])=>` ${k}="${e(k==='font-family'?fontStack(v):v)}"`).join('');
const rect = (x,y,w,h,fill,more={}) => `<rect${attrs({x:n(x),y:n(y),width:n(w),height:n(h),fill,...more})}/>`;
// A hairline sits on n + .5 so it is one crisp pixel at 1x.
const snap = v => Math.floor(v) + .5;
const rule = (x,y,x2,y2,stroke) => {
  const vertical = x === x2, horizontal = y === y2;
  return `<line${attrs({x1:n(vertical?snap(x):x),y1:n(horizontal?snap(y):y),x2:n(vertical?snap(x2):x2),y2:n(horizontal?snap(y2):y2),stroke,'stroke-width':1})}/>`;
};
import {schemeColors as chapterColors} from '../assets/chapter-schemes.js';
import {fontStack} from '../assets/chapter-fonts.js';
export {chapterColors};
import {luminance,railRoles} from '../assets/chapter-colors.js';
import {mix} from '../assets/series.js';
export {chapterContrast} from '../assets/chapter-colors.js';
function blockSvg(block,x,y,fill,extra={}){
  return block.lines.map((line,index)=>`<text${attrs({x:n(x),y:n(y+block.size+index*block.step),'font-family':block.family,'font-size':block.size,'font-weight':block.weight,fill,...(index===0?extra:{})})}>${e(line)}</text>`).join('');
}
function editAttrs(kind,item,label,raw){
  return {'data-edit':kind,'data-line':item.srcLine,'data-raw':raw??item[kind]??'',role:'button',tabindex:0,'aria-label':label};
}
// A footer label is offered longest first; the first that fits the room is used, so nothing is cut.
function pickScope(options,room,measure,small){
  const list=[].concat(options||[]).filter(Boolean);
  const width=t=>(measure||((text,font)=>String(text).length*small.size*.53))(t,`${small.weight} ${small.size}px ${fontStack(small.family)}`);
  return list.find(t=>width(t)<=room)||list.at(-1)||'';
}
// The projection's provenance in words, for the picture's own description.
const basisSummary=basis=>basis?['Delivery projection from Conditional plan: '+basis.source,...['answered','assumed'].filter(k=>(basis[k]||[]).length).map(k=>(k==='answered'?'Known: ':'Assumed: ')+basis[k].map(x=>`${x.key} = ${x.direction} (${x.date})`).join('; '))].join('. '):'';
// A time-grid card is its span: a line as long as the work runs, dashed while it depends on something, grey once dropped.
const CARD_INSET=2;
const spanLine=(row,C)=>{
  const {cond,worldState}=row.item,x=row.x+CARD_INSET;
  return `<line data-span-line=""${attrs({x1:n(x),y1:n(row.y+1),x2:n(row.x+row.w-CARD_INSET),y2:n(row.y+1),stroke:worldState==='dropped'?C.border:C.accent,'stroke-width':2,'stroke-dasharray':cond?'5 5':null})}/>`;
};
export function renderChapter(model,ctx={}){
  const layout=ctx.layout || layoutChapter(model,ctx),C=(ctx.paint||chapterColors)(model,ctx);
  const {width:W,height:H,margin:M}=layout;
  // column: fills Spotlight's side column, with the accent or a colour of its own. Unset, a hairline divides it.
  const R=model.column&&layout.style==='focus'?(model.column==='accent'?C:railRoles(model.column,luminance(C.bg)<.18,'#000000')):null;
  const railRule=R&&mix(R.rail,R.railInk,.3);
  const slide=!!ctx.slide,scale=slide?4/3:1;
  const s=[`<svg xmlns="http://www.w3.org/2000/svg"${attrs({width:n(W*scale),height:n(H*scale),viewBox:`0 0 ${W} ${H}`,'font-family':layout.type.body,'data-chapter-layout':layout.style,'data-words-break':layout.wordsBreak?'':null,'data-min-readable-scale':layout.phone?1:.7,'data-board-layout':layout.style==='board'?(layout.phone?'phone':'wide'):null,'data-register-layout':layout.style==='register'?(layout.phone?'phone':'wide'):null,'data-focus-layout':layout.style==='focus'?(layout.phone?'phone':'wide'):null,
    'data-header-band':layout.headerBand&&!slide?`${n(layout.headerBand.y0)} ${n(layout.headerBand.y1)}`:null,'data-body-top':slide?n(layout.bodyTop):null,'data-content-bottom':slide?n(layout.inkBottom):null,'data-body-bottom':slide&&layout.bodyBottom!=null?n(layout.bodyBottom):null,'data-scale':slide?n(layout.scale):null,'data-slide-group':slide&&ctx.page?.groupId!=null?ctx.page.groupId:null})}>`,
    `<title>${e(model.title||'Roadmap')}</title>`,
    `<desc>${e([model.headline,model.story,basisSummary(model.basis)].filter(Boolean).join(' — ')||model.title||'Roadmap')}</desc>`,rect(0,0,W,H,C.bg)];
  for(const p of layout.panels)if(p.role==='rail')s.push(R?rect(p.x,p.y,p.w,p.h,R.rail,{'data-rail':''}):rule(p.x,p.y+28,p.x,p.y+p.h-28,C.border).replace('<line','<line data-rail=""'));
  for(const l of layout.lines)s.push(rule(l.x,l.y,l.x2,l.y2,C[l.role]||C.border));
  /* a zone rule: dashed open, solid on the side that happens, dashed grey on the side that does not */
  for(const z of layout.zoneRules||[]){
    const live=z.state==='live',x=Math.round(z.x)+(live?0:ZONE_DASH.dx);
    s.push(`<line${attrs({x1:x,y1:n(z.y),x2:x,y2:n(z.y2),stroke:z.state==='dropped'?C.border:C.accent,'stroke-width':live?2:ZONE_DASH.width,'stroke-dasharray':live?null:ZONE_DASH.dash,'data-zone-rule':z.state,'data-zone':z.key,'data-zone-h':z.h})}/>`);
  }
  if(ctx.edit)for(const z of layout.dropzones){
    const data=layout.style==='grid'?{'data-cell':`${z.horizon}|${z.lane||''}`}:{'data-hdrop':z.horizon};
    s.push(rect(z.x,z.y,z.w,z.h,'transparent',data));
  }
  for(const b of layout.header)s.push(blockSvg(b,b.x,b.y,C[b.role]||C.ink,ctx.edit&&b.edit?{'data-edit':b.edit,'data-line':-1,'data-raw':model.headline,role:'button',tabindex:0,'aria-label':'Edit the headline'}:{}));
  for(const section of layout.sections){
    const ink=R&&section.rail?R.railInk:C[section.role]||C.ink;
    const extra=ctx.edit&&section.lens?{'data-lens':section.name,role:'button',tabindex:0,'aria-label':'Focus on '+section.name}:{};
    if(extra['data-lens'])s.push(`<g${attrs(extra)}>${rect(section.x,section.y,section.w,Math.max(44,section.label.lines.length*section.label.step),'transparent')}`);
    // a lane's heading is marked so print can keep it with its first row and name the lane again where it continues on a later sheet
    if(section.lane)s.push(`<g data-lane-heading="${e(section.lane)}" data-lane-top="${Math.round((section.laneTop??section.y)*10)/10}">`);
    s.push(blockSvg(section.label,section.x,section.y,ink));
    /* the group label is the what-if target: a 44px rect centred on the text, 6px wider each side, never below the label box */
    const zoneBet=ctx.edit&&section.zone&&previewableBet(ctx.textBets||model.bets,{bet:{name:section.zone.bet}});
    if(zoneBet&&section.zone.cue){
      const textH=section.label.lines.length*section.label.step,hitH=Math.max(44,textH+16),zn=section.zone,cue=zn.cue;
      s.push(`<text${attrs({x:n(section.x+section.w),y:n(section.y+section.label.size),'text-anchor':'end','font-family':section.label.family,'font-size':section.label.size,'font-weight':600,fill:C.accent})}>${e(cue.text)}</text>`);
      s.push(rect(section.x-6,section.y+textH/2-hitH/2,section.w+12,hitH,'transparent',{'data-whatif':zoneBet,'data-zone':zn.key,'data-zone-h':zn.h,role:'button',tabindex:0,'aria-pressed':String(cue.pressed),'aria-label':cue.aria}));
    }
    if(extra['data-lens'])s.push('</g>');
    if(section.hint)s.push(blockSvg(section.hint,section.x,section.y+section.label.lines.length*section.label.step+4,ink));
    if(section.lane)s.push('</g>');
    if(!section.small && layout.style!=='grid')s.push(rule(section.x,section.y+section.h-12,section.x+section.w,section.y+section.h-12,R&&section.rail?railRule:C.border));
  }
  for(const row of layout.rows){
    const item=row.item, edit=ctx.edit&&!item.ghost, inset=layout.style==='grid'&&!layout.phone?CARD_INSET:row.pad;
    s.push(`<g${attrs({'data-key':item.title.toLowerCase().replace(/\s+/g,' ').trim(),'data-line':edit?item.srcLine:null,'data-edit':edit?'cardmenu':null,'data-menu':edit?'':null,'data-title-raw':edit?item.title:null,'data-note-raw':edit?item.note:null,'data-status-raw':edit?item.status:null,'data-lane-raw':edit?item.lane:null,'data-fixed-raw':edit&&item.fixed?item.fixed.iso:null,'data-owner-raw':edit&&item.owner?item.owner:null,'data-trackerkey-raw':edit&&item.key?item.key:null,'data-source-index':item.export?.sourceIndex,'data-fragment':item.export?.fragment?.total>1?`${item.export.fragment.index+1}/${item.export.fragment.total}`:null,'data-context':item.export?.repeatedContext?'repeated':null,'data-item-title':item.title,'data-world-state':item.worldState||'live'})}${edit?btnAttrs('More options: '+item.title):''}>`);
    // Dropped work stays editable. Transparent paint preserves the whole-card
    // hit area; fill="none" makes its padding invisible to pointer hit testing.
    if(layout.style==='grid'&&!layout.phone){
      // Work that runs across columns covers the column rules it crosses, so none runs through its words.
      const covers=item.span>1;
      s.push(rect(row.x+(covers?1:0),row.y,row.w-(covers?2:0),row.h,covers?C.bg:'transparent',{'data-hit':edit?'':null}),spanLine(row,C));
    }
    else s.push(rect(row.x,row.y,row.w,row.h,'transparent',{'data-hit':edit?'':null}));
    for(const b of row.blocks){
      const on=R&&row.rail,ink=on?R.railInk:C.ink,quiet=on?R.railInk:C.muted,status=on?R.railStatus:C.status;
      const colour=b.kind==='status'?status[b.status]||ink:b.kind==='title'||b.kind==='fixed'?(item.worldState==='dropped'?(on?R.railMuted:C.muted):ink):b.kind==='needs'&&b.status?status[b.status]||quiet:b.lit&&!row.rail?C.lit:quiet;
      const kinds=['title','note','status','lane'];
      const label=b.kind==='title'?'Rename: ':b.kind==='note'?'Edit note: ':b.kind==='lane'?'Edit lane: ':'Change status: ';
      const extra=edit&&!ctx.coarse&&kinds.includes(b.kind)?editAttrs(b.kind,item,label+item.title):{};
      if(b.kind==='title'&&(item.worldState==='dropped'||item.export?.dropped))extra['text-decoration']='line-through';
      /* the title links to an explicit -> url; the key links to the same address, or to the one links: makes for it */
      const href=b.kind==='title'?item.url:b.kind==='key'?item.link:null;
      if(href)s.push(`<a href="${e(href)}" target="_blank" rel="noopener">`);
      s.push(blockSvg(b,row.x+inset+(b.x||0),row.y+b.y,colour,extra));
      if(href)s.push('</a>');
    }
    if(layout.style!=='grid'||layout.phone)s.push(rule(row.x,row.y+row.h,row.x+row.w,row.y+row.h,R&&row.rail?railRule:C.border));
    s.push('</g>');
    if(edit&&layout.style==='grid'&&!layout.phone&&model.timeAxis&&!(Number.isInteger(model.datedCount)&&item.h>=model.datedCount)){
      for(const [side,x] of [['l',row.x],['r',row.x+row.w-10]])s.push(rect(x,row.y,10,row.h,'transparent',{'data-span-edge':side,'data-line':item.srcLine}));
    }
    const bet=edit&&previewableBet(ctx.textBets||model.bets,item);
    if(bet){
      const label=row.blocks.find(b=>b.kind==='condition');
      if(label)s.push(rect(row.x+inset+(label.x||0),row.y+label.y,Math.max(0,row.w-row.pad*2-(label.x||0)),label.lines.length*label.step,'transparent',{'data-whatif':bet,...(!ctx.coarse?{role:'button',tabindex:0,'aria-label':`what-if: ${bet} pays off or does not pay off. Click to switch.`}:{})}));
    }
  }
  if(ctx.edit){
    for(const z of layout.dropzones){
      const y=z.y+z.h;
      const label='Add item to '+(z.lane?z.lane+' ':'')+model.horizons[z.horizon];
      s.push(`<g data-add-control="" opacity="0"><rect${attrs({x:z.x,y,width:z.w,height:44,fill:'transparent',...editAttrs('additem',{srcLine:-1},label,''),'data-col':model.horizons[z.horizon],'data-lane':z.lane||''})}/><text${attrs({x:z.x+4,y:y+28,'font-size':14,fill:C.accent})}>Add item</text></g>`);
    }
  }
  const fy=layout.footerY;
  const rail=layout.panels.find(p=>p.role==='rail');
  const footerW=ctx.footerRight ?? (layout.railXFurniture ?? (rail?rail.x:W))-(layout.style==='register'&&!layout.phone?48:M);
  // Footer: left says which part of the plan this slide shows, right says "2 of 4". A single slide has neither.
  const small={family:layout.type.body,size:layout.phone?12:15,step:20,weight:400};
  const many=ctx.page?.total>1;
  const where=many?pickScope(ctx.page.scope,footerW-M-110,ctx.measure,small):'';
  const detail=[ctx.titlesOnly?'Titles only':'',where].filter(Boolean).join(' · ');
  if(detail)s.push(blockSvg({...small,lines:[detail]},M,fy-15,C.muted));
  // a slide with no rail ends its page number at the right content edge, where the rules end; with a rail it stays left of the rail
  const numberX=ctx.numberRight??(layout.railXFurniture!=null&&!rail?W-M:footerW);
  if(many)s.push(`<text${attrs({x:numberX,y:fy,'font-family':layout.type.number,'font-size':small.size,fill:C.muted,'text-anchor':'end'})}>${e(`${ctx.page.index+1} of ${ctx.page.total}`)}</text>`);
  s.push('</svg>');return s.join('');
}

const SCALE_MIN=.88,SCALE_MAX=1.35,SCALE_STEP=.01;
const andList=names=>{const l=names.filter(Boolean);return l.length<2?(l[0]||''):l.slice(0,-1).join(', ')+' and '+l.at(-1);};
const range=names=>names.length>1?`${names[0]} to ${names.at(-1)}`:(names[0]||'');

// The footer's own words for which part of the plan a slide shows, longest form first. A name is marked
// "(continued)" only when it began on an earlier slide of the same time window, and the mark sits on the name.
function scopeOptions(page,pages,style){
  if(pages.length<2)return [];
  const names=p=>{
    if(style==='grid')return (p.lanes||[]).filter(l=>l&&p.model.items.some(i=>i.lane===l));
    if(style==='focus')return p.horizons;
    /* a register grouped by status or outcome is read by its sections, so the footer names those */
    if(style==='register'&&(p.model.group==='status'||p.model.group==='outcome'||p.model.group==='owner'))return ({status:registerStatusGroups,outcome:registerOutcomeGroups,owner:registerOwnerGroups}[p.model.group])(p.model,p.model.items).map(g=>g.label);
    const idx=[...new Set(p.model.items.map(i=>i.h))].sort((x,y)=>x-y);
    return idx.map(h=>p.horizons[h]);
  };
  const windowKey=p=>p.start+'-'+p.end;
  const here=names(page).length?names(page):page.horizons;
  const earlier=pages.filter(p=>p.index<page.index&&(style==='focus'||windowKey(p)===windowKey(page)));
  const marked=here.map(n=>(style==='focus'?(page.continuedHorizons||[]).includes(n):earlier.some(p=>names(p).includes(n)))?n+' (continued)':n);
  const windowKeys=new Set(pages.map(windowKey));
  const time=style==='grid'&&windowKeys.size>1?range(page.horizons):'';   // elsewhere the names are the horizons themselves
  const join=(who)=>[who,time].filter(Boolean).join(' · ');
  const out=[join(andList(marked))];
  if(marked.length>1)out.push(join(marked[0]+' and '+(marked.length-1)+' more'));
  if(time)out.push(time);
  return [...new Set(out.filter(Boolean))];
}

export function renderChapterPages(model,ctx={}){
  // Candidate plans repeatedly measure the same authored text at the same type
  // sizes. Keep the cache local to this render, so font loads and edits cannot
  // reuse stale geometry or make theme grouping block the UI on native metrics.
  if(ctx.measure){
    const measure=ctx.measure, widths=new Map();
    ctx={...ctx,measure:(text,font)=>{
      const key=JSON.stringify([font,text]);
      if(!widths.has(key))widths.set(key,measure(text,font));
      return widths.get(key);
    }};
  }
  const style=model.style||'grid';
  const content=ctx.titlesOnly ? {...model,items:model.items.map(item=>({...item,note:''}))} : model;
  const built=new Map();
  const buildAt=index=>{
    if(!built.has(index))built.set(index,buildPlan(model,content,style,ctx,Math.round((SCALE_MIN+index*SCALE_STEP)*100)/100));
    return built.get(index);
  };
  // One scale per set. Take the fewest slides reachable inside the range, then the largest type that keeps them.
  const steps=Math.round((SCALE_MAX-SCALE_MIN)/SCALE_STEP);
  const unit=Math.round((1-SCALE_MIN)/SCALE_STEP);
  const count=r=>r.complete?r.plan.pages.length:Infinity;
  let target=count(buildAt(unit));
  if(target>1&&count(buildAt(0))<target)target=count(buildAt(0));
  let lo=target===count(buildAt(unit))?unit:0,hi=steps;
  if(!Number.isFinite(target)){lo=unit;hi=unit;}
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    if(count(buildAt(mid))<=target)lo=mid;else hi=mid-1;
  }
  // S3 by scale: if the largest scale leaves a slide thin, step the type down (never below 0.88) to the first scale that keeps the
  // slide count and leaves none.
  const orphans=r=>r.plan.pages.filter(p=>p.orphan).length;
  let pick=lo;
  if(orphans(buildAt(lo))>0)for(let i=lo-1;i>=Math.max(0,lo-16);i--)if(count(buildAt(i))<=target&&orphans(buildAt(i))===0){pick=i;break;}
  return buildAt(pick);
}

function buildPlan(model,content,style,ctx,scale){
  const layoutFor=(pageModel,windowSize)=>layoutChapter(pageModel,{...ctx,slide:true,width:1440,sourceModel:model,scale,windowSize,compactItems:model.items.length});
  // Up to five horizons stay on one slide. (Grid was capped at four, which windowed five quarters 3 + 2.)
  let horizonsPerPage=['grid','board'].includes(style)?5:style==='register'?model.horizons.length:3;
  // Equal temporal windows avoid a narrow final page that exaggerates duration:
  // six quarters become two three-quarter windows, rather than four then two.
  if(style==='board'||style==='grid')horizonsPerPage=Math.ceil(model.horizons.length/Math.ceil(model.horizons.length/horizonsPerPage));
  const splitCaches=new Map();
  const planFor = (count,stableThemes=true) => {
    if(!splitCaches.has(count))splitCaches.set(count,new Map());
    // An undefined `lanes` must not overwrite the model's own: that once emptied the grid and made every item "fit".
    const lf=(items,horizons,options={})=>layoutFor({...model,horizons,items,...(options.lanes?{lanes:options.lanes,exportLanes:options.lanes}:{}),...(options.focus?{focus:options.focus}:{})},count);
    const plan=exportPages(content,{style,horizonsPerPage:count,stableThemes,splitCache:splitCaches.get(count),groupThemes:['board','grid'].includes(style),
      pageGeometryFits:(items,_,horizons,options={})=>lf(items,horizons,options).fits,
      pageGeometryHeight:(items,_,horizons,options={})=>{const l=lf(items,horizons,options);return {bottom:l.inkBottom,top:l.bodyTop,limit:l.bodyBottom};}});
    return {...plan,windowSize:count,stable:stableThemes};
  };
  let base=planFor(horizonsPerPage);
  if(['board','grid'].includes(style) && base.pages.length>1 && model.horizons.length>5){
    // Compare whole, balanced time-window plans. A narrower window can fit more
    // themes without reducing type or forcing arbitrary item slices.
    const sizes=[...new Set([horizonsPerPage,3,2,1].map(n=>Math.ceil(model.horizons.length/Math.ceil(model.horizons.length/n))))];
    const score=plan=>[exportPageCoverage(plan).complete?0:1,plan.pages.length,plan.pages.filter(p=>!p.model.items.length).length,plan.pages.filter(p=>p.orphan).length,plan.stable?0:1,
      plan.pages.reduce((sum,p)=>sum+p.model.items.length,0),new Set(plan.pages.map(p=>p.start)).size];
    const better=(a,b)=>{const left=score(a),right=score(b);for(let i=0;i<left.length;i++)if(left[i]!==right[i])return left[i]<right[i];return false;};
    for(const stableThemes of [true,false])for(const size of sizes){
      const candidate=planFor(size,stableThemes);
      if(better(candidate,base))base=candidate;
    }
  }
  // Compare dropped work is explicit content, not an omission from the current plan.
  const dropped=ctx.diff?.dropped||[];
  let pages=base.pages;
  if(dropped.length){
    const dm={...model,style:'board',horizons:['Changed work'],lanes:[''],items:dropped.map((title,index)=>({title,lane:'',h:0,span:1,status:null,note:'',srcLine:-1-index,export:{dropped:true}}))};
    const dp=exportPages(dm,{pageUnits:1000000,style:'board',pageGeometryFits:(items)=>layoutChapter({...dm,items},{...ctx,slide:true,width:1440,sourceModel:dm,scale,compactItems:model.items.length}).fits});
    pages=[...pages,...dp.pages.map(p=>({...p,dropped:true,comparisonItemIndices:p.sourceItemIndices,sourceItemIndices:[]}))];
  }
  const plan={...base,scale,comparisonSourceItemCount:dropped.length,pages:pages.map((p,index)=>({...p,index,total:pages.length}))};
  plan.pages=plan.pages.map(p=>({...p,scope:scopeOptions(p,plan.pages.filter(q=>!q.dropped),style)}));
  // Furniture agrees across the set: a comparison's dropped-work slides are laid out as a board, but their footer sits where the set's own slides put it.
  const first=plan.pages.find(p=>!p.dropped);
  const ref=first&&layoutFor(first.model,plan.windowSize),refRail=ref?.panels.find(p=>p.role==='rail');
  const footerRight=ref?(ref.railXFurniture ?? (refRail?refRail.x:1440))-48:undefined;
  const numberRight=ref&&(!refRail||plan.pages.some(p=>p.dropped))?1440-48:undefined;   // a dropped-work slide has no rail: its number ends at the content edge
  const rendered=plan.pages.map(page=>renderChapter(page.model,{...ctx,sourceModel:page.dropped?page.model:model,slide:true,width:1440,page,scale,windowSize:plan.windowSize,compactItems:model.items.length,...(page.dropped?{footerRight,numberRight}:{})}));
  return {plan,pages:rendered,complete:exportPageCoverage(plan).complete,scale};
}
