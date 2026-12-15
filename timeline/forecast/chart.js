import {fmtItemDay} from '../parse.js';
import {monthIndex,chance,dateAt,short,fmtDay,pc,delta,signed,scope,label} from './forecast.js';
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
export function density(f,base,span,w,c){
  const h=195,y=h-33,steps=Math.max(100,Math.ceil(w/3.6)),dx=w/steps;
  const {start,end}=span;
  const sample=doc=>{
    let last=chance(doc,start)??0;
    return Array.from({length:steps},(_,j)=>{
      const next=chance(doc,start+(end-start)*(j+1)/steps)??0;
      const mass=next-last;last=next;return mass;
    });
  };
  const data=sample(f),old=f!==base&&base.valid?sample(base):[];
  const high=Math.max(.000001,...data,...old);
  const top=v=>(y-(y-43)*v/high).toFixed(2);
  const path=a=>a.map((v,j)=>`${j?'L':'M'}${((j+.5)*dx).toFixed(2)} ${top(v)}`).join('');
  const bars=data.map((v,j)=>v<high/1500?'':`M${((j+.5)*dx).toFixed(2)} ${y}V${top(v)}`).join('');
  const grid=ticks(span,w).filter(([d])=>ratio(span,d)*w>24&&ratio(span,d)*w<w-24);
  const lineColor=c.border;
  const svg=`<g font-family="DM Sans,sans-serif" text-anchor="middle">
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
    <text x="${at}" y="19" font-size="13" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="650" fill="${c.bg}">${short(target)}</text>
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
    const meta=[i.lane,i.status==='fixed'?'Fixed':i.status==='risk'?'At risk':i.status==='done'?'Done':i.started!=null?'Started':'',range(i)].filter(Boolean).join(' · ');
    const tooltip=[i.label,meta,i.note,i.after?.length?'After '+i.after.map(a=>a.label).join(', '):''].filter(Boolean).join(' / ');
    return `<div class="item ${i.srcLine===selected?'selected':''}" data-match="${esc((i.label+' '+meta+' '+(i.note??'')).toLowerCase())}">
      ${button('select:'+i.srcLine,`<span class="item-label"><strong>${esc(i.label)}${i.derived?icon('branch',14):''}</strong><small>${esc(meta)}</small></span>
        <span class="track" aria-hidden="true">${moved?bar(old,span,true):''}${bar(i,span)}${moved?`<em style="left:${pos(span,i.p50)}">${i.month.p50?signed(monthIndex(i.p50)-monthIndex(old.p50))+'mo':signed(i.p50-old.p50)+'d'}</em>`:''}</span>`,'item-body',`title="${esc(tooltip)}"`)}
      ${button('edit:'+i.srcLine,icon('edit',16),'edit',`aria-label="Edit ${esc(label(doc,i))}"`)}
    </div>`;
  }).join('');
}

export function brief(f,base,span,target,level,c,measure){
  const w=930,{svg}=density(f,base,span,w,c);
  const fit=(s,max,size)=>{let a=s;while(a.length>1&&measure(a+'…',size+'px DM Sans')>max)a=a.slice(0,-1);return esc(a===s?s:a+'…');};
  const day=dateAt(f,level),sc=scope(f);
  // Name what is left out on the cover itself; a long list keeps its count here and continues on scopePage().
  const left=sc.names.length?'Left out: '+sc.names.join(', '):'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${c.bg}"/>
  <g font-family="DM Sans,sans-serif" fill="${c.ink}">
    <text x="92" y="105" font-size="31" font-weight="600">${fit(f.model.title||'Timeline',1190,31)}</text>
    <text x="1828" y="105" text-anchor="end" font-size="30">Forecast as of ${fmtDay(f.today)}</text>
    <path d="M92 153H1828 M92 815H1828" stroke="${c.border}" stroke-width="2"/>
    <text x="88" y="442" font-size="${f.stats.sharedWork?122:158}" fill="${c.accent}" letter-spacing="-6">${esc(score(f,target))}</text>
    <text x="92" y="534" font-size="39">chance of finishing</text>
    <text x="92" y="601" font-size="49" font-weight="600">by ${fmtDay(target)}</text>
    <g transform="translate(686 325) scale(1.22)">${svg.replaceAll('"mass"','"slide-mass"').replaceAll('#mass)','#slide-mass)').replaceAll('"fade"','"slide-fade"').replaceAll('#fade)','#slide-fade)').replace('id="filled" height','height').replace('width="0"',`width="${w*ratio(span,target)}"`)}${cursor(span,target,w,c)}</g>
    <text x="92" y="912" font-size="44">${level}% confidence by ${day!=null?fmtDay(day):'—'}${f!==base?'    ·    '+gap(base,f,target)+' vs dashed original':''}</text>
    <text x="92" y="987" font-size="28" fill="${c.muted}">${esc(sc.line)} · ${f.stats.sharedWork?'Lower bound with shared work':'Assumes independent workstreams'} · Individual deadlines assessed separately</text>
    ${left?`<text x="92" y="1035" font-size="28" fill="${c.ink}">${fit(left,1736,28)}</text>`:''}
  </g></svg>`;
}

// The cover names left-out work; when the names do not fit, the whole list continues here.
export function scopePage(f,c,measure){
  const sc=scope(f),items=[...sc.left,...sc.through];
  if(!sc.names.length||measure('Left out: '+sc.names.join(', '),'28px DM Sans')<=1736)return null;
  const lines=items.slice(0,22),more=items.length-lines.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${c.bg}"/>
  <g font-family="DM Sans,sans-serif" fill="${c.ink}">
    <text x="92" y="105" font-size="31" font-weight="600">What the forecast leaves out</text>
    <text x="1828" y="105" text-anchor="end" font-size="30">${esc(sc.line)}</text>
    <path d="M92 153H1828" stroke="${c.border}" stroke-width="2"/>
    ${lines.map((t,k)=>{let a=t;while(a.length>1&&measure(a+'…','28px DM Sans')>1736)a=a.slice(0,-1);return `<text x="92" y="${222+k*38}" font-size="28">${esc(a===t?t:a+'…')}</text>`;}).join('')}
    ${more?`<text x="92" y="${222+lines.length*38}" font-size="28" fill="${c.muted}">and ${more} more. See Register.</text>`:''}
  </g></svg>`;
}
