import {markFigure} from '../assets/verdict-core.js';
import {observeReader} from './reader-size.js';
import {mapLayout,placeMapKeys} from './map-article.js';
import {faces,typography} from './typography.js';
import {parse} from '../map/parse.js';
import {resolve,zoneFor,effectiveBoundaries,labelAnchors} from '../map/zones.js';
import {readout} from '../map/readout.js';
import {sourceItems} from '../map/layout.js';
import {chartColors} from '../assets/accent.js';
import {esc} from '../assets/svg.js';

// A rehearsal projects a fresh model. Index by source line so even repeated
// labels are independent. The original remains available for comparison.
export function projection(source,moves=new Map()){
 const model=parse(source),zones=resolve(model),changes=[];
 for(const item of model.items){
  const to=moves.get(item.srcLine);
  if(!to||item.x===to.x&&item.y===to.y)continue;
  const from={...item};
  Object.assign(item,{x:to.x,y:to.y});
  changes.push({from,item});
 }
 const ro=readout(model,zones);
 const records=sourceItems(model,ro);
 const zone=item=>item.x==null?'Unplaced':zoneFor(zones,item.x,item.y).name;
 return {model,zones,ro,zone,records,changes};
}
const light={bg:'#fbfaf6',card:'#ffffff',border:'#cfcec5',ink:'#28262f',muted:'#626064',accent:'#23624d',err:'#ae3827'};
const night={bg:'#1d1d22',card:'#242429',border:'#52525b',ink:'#f9f8f2',muted:'#c3c2ce',accent:'#99dcb7',err:'#ffa89a'};
function style(model,ctx){
 const palette=chartColors(model,{...ctx,colors:{...(ctx.dark?night:light),...ctx.colors}});
 return Object.keys(light).map(k=>'--mp-'+k+':'+(k==='accent'?palette.accentInk||palette.accent:palette[k])).join(';');
}
const button=(cmd,label)=>`<button type="button" data-map="${cmd}">${esc(label)}</button>`;
const coords=t=>t.x==null?'Unplaced':t.x+', '+t.y;
const description=(r,t)=>t.x==null?'Unplaced':r.zone(t)+' · '+coords(t);
const point=(x,y)=>[x,100-y].join(',');
function plane(r,selected,width,measure,edit,baseline,sans){
 const font='600 13px '+sans;
 const {zones,records,changes}=r;
 const w=Math.max(140,width),h=Math.round(Math.min(520,Math.max(270,w*.56)));
 const X=x=>w*x/100,Y=y=>h*(1-y/100);
 const rules=effectiveBoundaries(zones).map(({from,to})=>`<path data-map-boundary="" d="M${point(...from)} L${point(...to)}"/>`).join('');
 const anchors=labelAnchors(zones),obstacles=[];
 const placed=records.filter(({item})=>item.x!=null);
 const travel=baseline?.ghosts.map(g=>({from:{x:g.from[0],y:g.from[1]},item:{x:g.to[0],y:g.to[1]}}))||changes;
 // Keep the start and path of a trial move legible at phone sizes.
 const origins=travel.filter(t=>t.from.x!=null);
 const names=zones.zones.map(z=>{
  const xy=anchors.get(z.id);
  if(!xy||z.anonymous)return '';
  const label=z.name.toUpperCase(),center=Y(xy[1]);
  const span=measure(label,'600 12px '+sans)+label.length+6;
  if(span>w)return '';
  const x=Math.max(span/2,Math.min(w-span/2,X(xy[0])));
  // A point can sit on the native zone anchor. Shift the zone name
  // within its winning region, never shifting the actual item.
  const y=[0,-23,23,-46,46,-69,69].map(offset=>center+offset).find(y=>y>9&&y<h-9&&
   [x-span/2,x,x+span/2].every(a=>zoneFor(zones,100*a/w,100-100*y/h).id===z.id)&&
   !origins.some(({from})=>Math.abs(Y(from.y)-y)<17&&Math.abs(X(from.x)-x)<span/2+8)&&
   !placed.some(({item:t})=>Math.abs(Y(t.y)-y)<21&&Math.abs(X(t.x)-x)<span/2+36)&&
   !obstacles.some(b=>Math.abs(y-b.y-9)<18&&x+span/2>b.x&&x-span/2<b.x+b.w));
  if(y==null)return '';
  obstacles.push({fixed:true,x:x-span/2,y:y-9,w:span,h:18});
  return `<text class="mp-zone${z.tone==='bad'?' mp-alert':''}" x="${x}" y="${y+3}">${esc(label)}</text>`;
 }).join('');
 const plan=mapLayout(placed,w<470,{planeX:0,planeY:0,planeW:w,planeH:h,measure,font,maxLabelW:Math.min(w*.45,185),zoneObstacles:obstacles,interactionHeight:44});
 const dense=plan.mode==='keyed'||plan.records.some(a=>
  Math.abs(a.y+a.h/2-a.cy)>24||plan.records.some(b=>a!==b&&(
   Math.abs(a.cy-b.cy)<44&&Math.abs(a.cx-b.cx)<44||
   Math.abs(a.y-b.y)<40&&a.x<b.x+b.w&&b.x<a.x+a.w)));
 const trails=origins.map(({from,item})=>`<g class="mp-trail">
  <line x1="${X(from.x)}" y1="${Y(from.y)}" x2="${X(item.x)}" y2="${Y(item.y)}"/><circle cx="${X(from.x)}" cy="${Y(from.y)}" r="5"/></g>`).join('');
 // Group only the printed keys. Every pin keeps its real coordinates,
 // independent focus target and source line, including coincident pins.
 const keys=dense?placeMapKeys(plan.records,{w,h,measure,font,obstacles}):null;
 const pins=plan.records.map(({cx,cy,id,item,lines,x,y,w:span,h:height,flagged})=>{
  const active=item===selected;
  const key=keys?.labels.get(id);
  const ty=key?.y??y+15,tx=key?.x??x+8;
  const parts=dense?(key?[key.key]:[]):lines;
  const label=parts.map((line,i)=>`<text x="${tx}" y="${ty+i*14}">${esc(line)}</text>`).join('');
  return `<g class="mp-pin${flagged?' mp-alert':''}" data-pin="${item.srcLine}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${esc(item.label+' · '+description(r,item)+'. Arrow keys move, Shift moves ten.')}">
   <rect x="${cx-22}" y="${cy-22}" width="44" height="44" fill="transparent"/>
   ${dense?'':`<rect x="${x}" y="${y+height/2-22}" width="${span}" height="44" fill="transparent"/>`}
   ${active?`<circle cx="${cx}" cy="${cy}" r="11"/>`:''}
   <path d="M${cx},${cy-6}l6,6 -6,6 -6,-6z"/>${label}</g>`;
 }).join('');
 const axis=k=>{
  const a=zones[k],tag=edit?'button':'div';
  return `<${tag} class="mp-axis mp-${k}"${edit?' type="button" data-map="axes"':''}>
   <span>${esc(a.low||'0')}</span><b>${esc(a.label)} ${k==='x'?'→':'<i>↑</i>'}</b><span>${esc(a.high||'100')}</span></${tag}>`;
 };
 return {near:keys?.near,html:`<div class="mp-chart">${axis('y')}
 <div class="mp-field" style="height:${h}px">
  <svg class="mp-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${rules}</svg>
  <svg class="mp-points${dense?' mp-dense':''}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Map positions">${trails+names+pins}</svg>
  <output hidden></output></div>${axis('x')}</div>`};
}
function inspector(r,selected,edit){
 if(!selected)return '<p>There are no items to place.</p>';
 const {zones,records,ro}=r;
 const flag=ro.flagged.find(f=>f.item===selected);
 const choices=records.map(({item,id})=>`<option value="${item.srcLine}" ${item===selected?'selected':''}>${esc(id+' · '+item.label)}</option>`).join('');
 const field=k=>`<label>${esc(zones[k].label)} <input name="${k}" type="number" min="0" max="100" step="any" inputmode="decimal" value="${selected[k]??''}" placeholder="–" required></label>`;
 return `<div class="mp-inspect">
  <div class="mp-row"><select aria-label="Select map item">${choices}</select>
  ${edit?button('item','Edit item'):''}</div>
  <form class="mp-move">${field('x')+field('y')}<button type="submit">${selected.x==null?'Place':edit?'Move':'Try move'}</button></form>
 </div>
 <div class="mp-note" role="status">${edit?button('rename',selected.label):''}<strong>${esc(r.zone(selected))}</strong>
 ${flag?'<span class="mp-alert">'+esc(flag.msg)+'</span>':''}
 ${selected.fields.map((f,i)=>edit?button('field-'+i,f.key+' · '+f.val):'<span><b>'+esc(f.key)+'</b> '+esc(f.val)+'</span>').join('')}
 ${edit?button('line','Source ↗'):''}</div>`;
}
function audit(r,open,edit,near){
 const {ro,records,changes}=r;
 const verdict=markFigure(ro.verdict,ro.verdictFig).map(run=>run.fig?'<em>'+esc(run.t)+'</em>':esc(run.t)).join('');
 return `<div class="mp-report">
 ${changes.length?`<div class="mp-row"><strong>${changes.length} trial move${changes.length===1?'':'s'}</strong></div>
 ${changes.map(({from,item})=>`<p>${esc(item.label+' · '+description(r,from)+' → '+description(r,item))}</p>`).join('')}`:''}
 <div class="mp-row mp-verdict">${verdict?`<h4>${changes.length&&r.model.verdict?'Author’s verdict · ':''}${verdict}</h4>`:''}
 ${edit?button('verdict',verdict?'Edit verdict':'Verdict hidden · Edit'):''}</div>
 <details ${open?'open':''}><summary>${esc(ro.counts.filter(Boolean).join(' · '))}</summary>
 ${ro.zones.map(({zone,items,advice})=>`<div class="mp-zone-row"><strong>${esc(zone.name)} · ${items.length}</strong>${advice?'<p>'+esc(advice)+'</p>':''}</div>`).join('')}
 ${records.map(({id,item,flagged})=>`<div class="mp-audit"><button type="button" data-map="pick-${item.srcLine}">${esc(id+' · '+item.label)}</button>
 <span class="${flagged?'mp-alert':''}">${esc([description(r,item),near?.get(id),flagged?'Flagged':''].filter(Boolean).join(' · '))}</span></div>`).join('')}
 </details></div>`;
}
const clamp=n=>Math.min(100,Math.max(0,Math.round(n)));
function wirePlane(ui,r,selected,pick,move){
 const field=ui.querySelector('.mp-field'),output=field.querySelector('output');
 const item=line=>r.model.items.find(t=>t.srcLine===Number(line));
 let drag=null;
 const at=e=>{
  const b=field.getBoundingClientRect();
  const x=(e.clientX-b.left)/b.width*100,y=100-(e.clientY-b.top)/b.height*100;
  return {x,y,width:b.width,height:b.height};
 };
 // Each diamond keeps its 44px target. In an overlap, SVG stacking
 // order would give even the centre of another pin to the last item.
 function nearest(p,fallback){
  let best=fallback,distance=Infinity;
  for(const {item} of r.records){
   if(item.x==null)continue;
   const dx=(item.x-p.x)*p.width/100,dy=(item.y-p.y)*p.height/100;
   if(Math.abs(dx)>22||Math.abs(dy)>22)continue;
   const d=dx*dx+dy*dy;
   if(d<distance||d===distance&&item===selected){best=item;distance=d}
  }
  return best;
 }
 // Touch-action on a child SVG group does not reliably suppress browser
 // panning. Capture touches on a pin only, keeping the rest scrollable.
 field.addEventListener('touchstart',e=>{
  if(e.touches.length===1&&e.target.closest('[data-pin]')&&e.cancelable)e.preventDefault();
 },{passive:false});
 field.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  const pin=e.target.closest('[data-pin]');
  let t=pin?item(pin.dataset.pin):selected?.x==null?selected:null;
  if(!t)return;
  const p=at(e);
  if(pin&&e.target.localName!=='text')t=nearest(p,t);
  drag={item:t,id:e.pointerId,x:e.clientX,y:e.clientY,dx:pin?t.x-p.x:0,dy:pin?t.y-p.y:0,active:false};
  field.setPointerCapture(e.pointerId);
 };
 field.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
  drag.active=true;
  const p=at(e),x=clamp(p.x+drag.dx),y=clamp(p.y+drag.dy);
  output.hidden=false;
  output.style.left=x+'%';output.style.bottom=y+'%';
  output.style.setProperty('--mp-offset',x<25?'0%':x>75?'-100%':'-50%');
  output.textContent=description(r,{x,y});
 };
 function cancel(){drag=null;output.hidden=true}
 field.onpointercancel=field.onlostpointercapture=cancel;
 field.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {item:t,dx,dy,active}=drag,p=at(e);
  cancel();
  if(t.x!=null&&!active)return pick(t);
  if(t.x==null&&(p.x<0||p.x>100||p.y<0||p.y>100))return;
  move(t,clamp(p.x+dx),clamp(p.y+dy));
 };
 field.onclick=e=>{
  const pin=e.target.closest('[data-pin]');
  if(pin&&e.detail===0)pick(item(pin.dataset.pin),true);
 };
 field.onkeydown=e=>{
  if(e.key==='Escape'&&drag){e.stopPropagation();return cancel()}
  const pin=e.target.closest('[data-pin]');
  if(!pin)return;
  const t=item(pin.dataset.pin);
  if(e.key==='Enter'||e.key===' '){e.preventDefault();return pick(t,true)}
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  const step=e.shiftKey?10:1;
  const nudge=(value,d)=>d?Math.min(100,Math.max(0,Number((value+d*step).toFixed(10)))):value;
  move(t,nudge(t.x,delta[0]),nudge(t.y,delta[1]),true);
 };
}

// Studio injects author operations. An optional Markdown draft can listen
// for actual moves without turning a resize or a selection into an edit.
export function mount(host,source,state,ctx,author){
 const edit=!!author;
 const type=typography(source),{sans,serif}=faces(type);
 if(source!==state.source||edit!==state.edit)Object.assign(state,{source,edit,moves:new Map()});
 const measure=ctx.measure||((canvas)=>(text,font)=>{canvas.font=font;return canvas.measureText(text).width})(document.createElement('canvas').getContext('2d'));
 const draw=()=>{
  const r=projection(source,state.moves),{model,records,ro,zones}=r;
  const selected=records[state.index]?.item||records[0]?.item;
  const warnings=[...model.warnings,...zones.warnings];
  const baseline=author?.baseline(r);
  host.innerHTML=`<div class="map-ui" style="${style(model,ctx)};--mp-body:${sans};--mp-title:${type['display-font']?serif:sans}">
   <div class="mp-top"><h3>${esc(model.title||'Assumption map')}</h3>
   <div class="mp-row">${edit?button('axes','Axes & preset')+button('zones','Zones')+button('add','+ Item'):
    (state.moves.size?button('reset','Reset positions'):'<small>Try moving a point</small>')}</div></div>
   ${warnings.length?`<details><summary>${warnings.length} map warning${warnings.length===1?'':'s'}</summary>${warnings.map(s=>'<p>'+esc(s)+'</p>').join('')}</details>`:''}
   <div class="mp-body"></div>
   ${ro.unplaced.length?`<div class="mp-row mp-tray"><strong>Unplaced</strong>${ro.unplaced.map(t=>button('pick-'+t.srcLine,t.label)).join('')}</div>`:''}
   <p class="mp-hint">${selected?.x==null&&selected?'Tap the map or enter both coordinates to place the selected item.':'Drag a diamond or select it and use the arrow keys.'}
   ${edit?'':ctx.onPositions?'Moves stay in your draft until you copy or apply them.':'Trial moves stay in this view.'}</p>
   ${inspector(r,selected,edit)}<template class="mp-report"></template>${author?.footer(r)||''}${baseline?.html||''}
  </div>`;
  const ui=host.firstElementChild,body=ui.querySelector('.mp-body');
  const width=body.clientWidth-2*parseFloat(getComputedStyle(body).paddingLeft)-46;
  const field=plane(r,selected,width,measure,edit,baseline,sans);
  body.innerHTML=field.html;
  ui.querySelector('.mp-report').outerHTML=audit(r,state.audit,edit,field.near);
  baseline?.wire(ui,draw);
  const select=ui.querySelector('.mp-inspect select'),form=ui.querySelector('form');
  const focus=t=>host.querySelector(`[data-pin="${t.srcLine}"]`)?.focus({preventScroll:true});
  const choose=t=>state.index=model.items.indexOf(t);
  function pick(t,keyboard){
   choose(t);draw();
   if(keyboard)focus(t);
  }
  function move(t,x,y,keyboard){
   choose(t);
   if(edit){
    state.focusLine=keyboard?t.srcLine:null;
    author.move(t,x,y);
    if(keyboard&&state.focusLine!=null)focus(t);
    return;
   }
   const moves=new Map(state.moves);
   moves.set(t.srcLine,{x,y});
   const base=r.changes.find(c=>c.item===t)?.from||t;
   if(base.x===x&&base.y===y)moves.delete(t.srcLine);
   if(ctx.onPositions?.(moves,t.srcLine)===false)return;
   state.moves=moves;
   draw();
   if(keyboard)focus(t);
  }
  wirePlane(ui,r,selected,pick,move);
  if(form){
   form.onsubmit=e=>{e.preventDefault();move(selected,form.elements.x.valueAsNumber,form.elements.y.valueAsNumber)};
   select.onchange=()=>{pick(model.items.find(t=>t.srcLine===Number(select.value)));host.querySelector('select')?.focus({preventScroll:true})};
  }
  const details=ui.querySelector('.mp-report details');
  if(state.audit==null&&ui.querySelector('.mp-dense'))details.open=true;
  details.ontoggle=()=>{if(details.isConnected)state.audit=details.open};
  ui.onclick=e=>{
   const cmd=e.target.closest('[data-map]')?.dataset.map;
   if(!cmd)return;
   if(cmd.startsWith('pick-')){
    pick(model.items.find(t=>t.srcLine===Number(cmd.slice(5))));
    host.querySelector('.mp-chart').scrollIntoView({block:'nearest'});
   }else if(cmd==='reset'){
    state.moves=new Map();
    ctx.onPositions?.(state.moves);
    draw();
   }
   else author?.action(cmd,r,selected,e.target.closest('[data-map]'));
  };
  if(state.focusLine!=null){focus({srcLine:state.focusLine});state.focusLine=null}
 };
 draw();
}

export function reader(host,source,day){
 const state={};
 return observeReader(host,(width,dark)=>mount(host,source,state,{width,dark,today:day}));
}
