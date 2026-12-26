import {faces, portableMeasure} from '../../assets/typography.js';
import {fmtItemDay} from '../parse.js';
import {monthIndex,chance,dateAt,short,fmtDay,pc,delta,signed,scope,label,assumption} from './forecast.js';
import {esc,icon,button} from './ui.js';

export function windowFor(base,target,doc=base){
  const items=base===doc?base.model.items:base.model.items.concat(doc.model.items);
  const days=items.flatMap(i=>[i.p50,i.p90]).filter(Number.isFinite);
  const end=Math.max(...days,target,dateAt(base,99)??target,doc===base?target:dateAt(doc,99)??target,base.today+14);
  const start=Math.min(...days,target,base.today+Math.floor((end-base.today)*.22));
  const pad=Math.max(4,Math.ceil((end-start)*.055));
  return {start:start-pad,end:end+pad};
}
const ratio=({start,end},d)=>(d-start)/(end-start);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const pos=(span,d)=>clamp(100*ratio(span,d),0,100).toFixed(3)+'%';
function ticks(span,w){
  const {start,end}=span;
  const every=(end-start)/Math.max(2,Math.floor(w/80));
  if(every<=15){
    const step=[1,2,4,7,14].find(n=>n>=every)??14;
    const out=[];
    for(let d=start+((4-start)%7+7)%7;d<end;d+=step)out.push([d,short(d)]);
    return out;
  }
  const dt=new Date(start*864e5),out=[];
  dt.setUTCDate(1);
  const step=[1,2,3,6,12,24,60,120,240,600,1200,6000,12000].find(n=>n*30.4>=every)??24000;
  while(+dt/864e5<end){
    const d=+dt/864e5;
    if(d>=start)out.push([d,step>=12?String(dt.getUTCFullYear()):short(d).split(' ')[1]+(dt.getUTCMonth()===0?' ’'+String(dt.getUTCFullYear()).slice(-2):'')]);
    dt.setUTCMonth(dt.getUTCMonth()+step);
  }
  return out;
}

// Integrate the fitted curves over equally spaced time bins. A clip path
// moves over the current distribution without resampling on every drag.
const FLOOR=162;   // the y of the date axis
export function sample(doc,{start,end},w){
  const steps=Math.max(100,Math.ceil(w/3.6));
  let last=chance(doc,start)??0;
  return Array.from({length:steps},(_,j)=>{
    const next=chance(doc,start+(end-start)*(j+1)/steps)??0;
    const mass=next-last;last=next;return mass;
  });
}
export const scale=high=>v=>(FLOOR-(FLOOR-43)*v/high).toFixed(2);
export const curve=(data,dx,top)=>data.map((v,j)=>`${j?'L':'M'}${((j+.5)*dx).toFixed(2)} ${top(v)}`).join('');
export const hatch=(data,dx,top,high)=>data.map((v,j)=>v<high/1500?'':`M${((j+.5)*dx).toFixed(2)} ${FLOOR}V${top(v)}`).join('');
export function density(f,base,span,w,c){
  const h=195,y=FLOOR;
  const data=sample(f,span,w),old=f!==base&&base.valid?sample(base,span,w):[],dx=w/data.length;
  const high=Math.max(.000001,...data,...old);
  const top=scale(high),path=a=>curve(a,dx,top);
  const bars=hatch(data,dx,top,high);
  const grid=ticks(span,w).filter(([d])=>ratio(span,d)*w>24&&ratio(span,d)*w<w-24);
  const lineColor=c.border;
  const svg=`<g font-family="${esc(c.axisFont||'DM Sans,sans-serif')}" text-anchor="middle">
  ${grid.map(([d,l])=>`<path stroke="${lineColor}" opacity=".6" stroke-dasharray="2 4" d="M${ratio(span,d)*w} 33V${y}"/><text font-size="12" x="${ratio(span,d)*w}" y="${h-8}" fill="${c.muted}">${l}</text>`).join('')}
  </g><defs><clipPath id="mass"><rect id="filled" height="${y+1}" width="0"/></clipPath>
    <linearGradient id="fade" x2="0" y2="1"><stop stop-color="${c.accent}"/><stop offset="1" stop-color="${c.accent}" stop-opacity=".55"/></linearGradient></defs>
  <path stroke="${c.muted}" opacity=".32" stroke-width="${dx*.61}" d="${bars}"/>
  <path d="${path(data)}" fill="none" stroke="${c.muted}" opacity=".5" stroke-width="1.6"/>
  <g clip-path="url(#mass)"><path stroke="url(#fade)" stroke-width="${dx*.72}" d="${bars}"/>
    <path d="${path(data)}" fill="none" stroke="${c.accent}" stroke-width="2"/></g>
  ${old.length?`<path d="${path(old)}" fill="none" stroke="${c.ink}" stroke-width="1.6" stroke-dasharray="5 4"/>`:''}
  <path d="M0 ${y}H${w}" stroke="${lineColor}"/>`;
  return {svg,grid};
}

export function cursor(span,target,w,c){
  const x=w*ratio(span,target),at=clamp(x,39,w-39);
  return `<g fill="${c.ink}"><path d="M${x} 26V162" stroke="${c.ink}" stroke-width="1.5"/>
    <rect x="${at-38}" y="1" width="76" height="26" rx="4"/>
    <text x="${at}" y="19" font-size="13" text-anchor="middle" font-family="${esc(c.axisFont||'DM Sans,sans-serif')}" font-weight="650" fill="${c.bg}">${short(target)}</text>
    <circle cx="${x}" cy="162" r="7" stroke="${c.bg}" stroke-width="2"/></g>`;
}

export const pct=p=>p==null?'—':pc(p);
export function score(f,date){
  return (f.valid&&f.stats.sharedWork?'≥ ':'')+pct(chance(f,date));
}
export const gap=(base,doc,target)=>{
  const v=delta(chance(doc,target),chance(base,target));
  return v==null?'':signed(v)+' pts';
};
export const range=i=>i.startBy?'Start by '+short(i.startBy.p90Day):['p50',...(i.p90===i.p50?[]:['p90'])].map(k=>{
  const full=fmtItemDay(i,k);
  return i.month[k]||fmtDay(i.p50).slice(-4)!==fmtDay(i.p90).slice(-4)?full:full.slice(0,-5);
}).join(' – ');
const bar=(i,span,ghost=false)=>{
  if(i.startBy)return '';
  const a=i.p50,b=i.p90;
  if(b<span.start||a>span.end)return `<span class="off">${b<span.start?'←':'→'}</span>`;
  return `<span class="bar ${ghost?'ghost':''} ${i.status||''} ${i.single?'point':''}" style="left:${pos(span,a)};right:calc(100% - ${pos(span,b)})"></span>`;
};
export function rows(base,doc,span,selected){
  const before=new Map(base.model.items.map(i=>[i.srcLine,i]));
  return doc.model.items.map(i=>{
    const old=before.get(i.srcLine),moved=old&&(old.p50!==i.p50||old.p90!==i.p90);
    const when=range(i),meta=[i.lane,i.status==='fixed'?'Fixed':i.status==='risk'?'At risk':i.status==='done'?'Done':i.started!=null?'Started':'',when].filter(Boolean).join(' · ');
    const tooltip=[i.label,meta,i.note,i.after?.length?'After '+i.after.map(a=>a.label).join(', '):''].filter(Boolean).join(' / ');
    return `<div class="item ${i.srcLine===selected?'selected':''}" data-match="${esc((i.label+' '+meta+' '+(i.note??'')).toLowerCase())}">
      ${button('select:'+i.srcLine,`<span class="item-label"><strong>${esc(i.label)}${i.derived?icon('branch',14):''}</strong><small>${esc(meta.slice(0,meta.length-when.length))}<span class="item-range">${esc(when)}</span></small></span>
        <span class="track" aria-hidden="true">${moved?bar(old,span,true):''}${bar(i,span)}${moved?`<em style="left:${pos(span,i.p50)}">${i.month.p50?signed(monthIndex(i.p50)-monthIndex(old.p50))+'mo':signed(i.p50-old.p50)+'d'}</em>`:''}</span>`,'item-body',`title="${esc(tooltip)}"`)}
      ${button('edit:'+i.srcLine,icon('edit',16),'edit',`aria-label="Edit ${esc(label(doc,i))}"`)}
    </div>`;
  }).join('');
}

export function scopeFits(f,text,measure){
  const body=faces(f.model.type,f.model).sans;
  return portableMeasure(measure,f.model.type)(text,'28px '+body)<=1736;
}
export function brief(f,base,span,target,level,c,measure){
  const {sans,serif,number}=faces(f.model.type,f.model);
  c={...c,axisFont:number};
  const measured=portableMeasure(measure,f.model.type);
  const w=930,{svg}=density(f,base,span,w,c);
  const fit=(s,max,size,family=sans)=>{const font=size+'px '+family;if(measured(s,font)<=max)return esc(s);let a=s;while(a.length>1&&measured(a+'…',font)>max)a=a.slice(0,-1);return esc(a+'…');};
  const value=score(f,target), size=f.stats.sharedWork?122:158;
  const fitSize=Math.min(size, Math.floor(size*552/Math.max(1,measured(value,size+'px '+number))));
  const day=dateAt(f,level),sc=scope(f),whole=leftLine(sc);
  const left=!whole?'':scopeFits(f,whole,measure)?whole:'Left out: '+leftCount(f,sc)+', listed after this summary';
  const whose=sc.modelled*2<sc.total?'chance modelled work finishes':'chance of finishing';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${c.bg}"/>
  <g font-family="${esc(sans)}" fill="${c.ink}">
    <text x="92" y="105" font-size="38" font-family="${esc(serif)}">${fit(f.model.title||'Timeline',1190,38,serif)}</text>
    <text x="1828" y="105" text-anchor="end" font-size="30">Forecast as of <tspan font-family="${esc(number)}">${fmtDay(f.today)}</tspan></text>
    <path d="M92 153H1828 M92 815H1828" stroke="${c.border}" stroke-width="2"/>
    <text x="88" y="442" font-size="${fitSize}" font-family="${esc(number)}" fill="${c.accent}" letter-spacing="-6">${esc(value)}</text>
    <text x="92" y="534" font-size="39">${whose}</text>
    <text x="92" y="601" font-size="49" font-weight="600" font-family="${esc(number)}">by ${fmtDay(target)}</text>
    <g transform="translate(686 325) scale(1.22)">${svg.replaceAll('"mass"','"slide-mass"').replaceAll('#mass)','#slide-mass)').replaceAll('"fade"','"slide-fade"').replaceAll('#fade)','#slide-fade)').replace('id="filled" height','height').replace('width="0"',`width="${w*ratio(span,target)}"`)}${cursor(span,target,w,c)}</g>
    <text x="92" y="896" font-size="44"><tspan font-family="${esc(number)}">${level}%</tspan> confidence by <tspan font-family="${esc(number)}">${day!=null?fmtDay(day):'—'}</tspan>${f!==base?'    ·    '+gap(base,f,target)+' vs dashed original':''}</text>
    <text x="92" y="958" font-size="28" fill="${c.muted}">${esc(sc.line)} · ${assumption(f)} · Individual deadlines assessed separately</text>
    ${left?`<text x="92" y="1002" font-size="28" fill="${c.ink}">${fit(left,1736,28)}</text>`:''}
  </g></svg>`;
}

export const leftLine=sc=>sc.names.length?'Left out: '+sc.names.join(', '):'';
export const leftCount=(f,sc)=>{
  const k=f.stats.excluded?.length||0,m=sc.names.length-k,n=(v,w)=>v+' '+w+(v===1?'':'s');
  return [k?n(k,'workstream'):'',m?n(m,'milestone'):''].filter(Boolean).join(' and ');
};

