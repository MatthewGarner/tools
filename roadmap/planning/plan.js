import {itemBy,month,period,active,counts,cut,related,requires,frozen,parse,revise} from './model.js';
import {solve,check} from './planner.js';
import {btn,ib,icon,esc,option,select,smallTitle,plural} from './ui.js';

export const modes={move:'Move work',back:'Plan backwards',remove:'Remove work',minimum:'Smallest plan'};
export const itemList=(m,key)=>m.items.map(i=>option(i.key,i.title,key)).join('');
export const months=(m,h)=>m.horizons.map((a,n)=>option(n,a,h)).join('');
const label=(m,h)=>esc(month(m,h));
const isCut=s=>['remove','minimum'].includes(s.mode);
const name=(m,k)=>esc(itemBy(m,k)?.title||k);

export function scenario(s,m){
  const i=itemBy(m,s.key)||m.items[0], pins=s.p.pins;
  if(s.mode==='inspect')return {i,counts:counts(m),moves:{},remove:[]};
  if(isCut(s)){
    const minimum=s.mode==='minimum';
    const result=cut(m,pins,minimum?s.goals:[i.key],minimum);
    const reduced=parse(revise(s.p.text,result));
    const problems=result.blocked.map(i=>i.title+' is protected.');
    if(minimum&&!s.goals.length)problems.push('Choose a goal to retain.');
    if(!reduced.items.length)problems.push('Keep at least one item.');
    if(!result.remove.length)problems.push('Every item is already required.');
    const advisories=reduced.warnings.filter(w=>w.endsWith('has no items that depend on it')||m.warnings.includes(w));
    problems.push(...reduced.warnings.filter(w=>!advisories.includes(w)));
    return {i,...result,advisories,moves:{},counts:counts(reduced),problems,valid:!problems.length};
  }
  const targets=s.mode==='bundle'?s.targets:{[i.key]:s.h-(s.mode==='back'?i.span-1:0)};
  const raw=check(m,targets,pins);
  const result=solve(m,targets,pins);
  const picked=result.options[s.choice] || (result.options.length===1?result.options[0]:null);
  const moves=picked?.moves||Object.fromEntries(Object.entries(targets).filter(([key,h])=>itemBy(m,key)?.h!==h&&h>=0));
  return {i,...result,raw,targets,picked,moves,remove:[],counts:picked?.counts||raw.counts,
    valid:!!picked&&Object.keys(moves).length>0};
}

function timelineRow(s,m,i,r,group){
  const key=i.key, locked=frozen(i,s.p.pins), dropped=!active(i), shown=!s.base;
  const from=r.origins?.[key]??i.h,h=shown?r.moves[key]??i.h:i.h,changed=h!==from,cutHere=shown&&r.remove.includes(key);
  const high=shown&&(key===s.key&&s.mode!=='bundle'||r.targets&&Object.hasOwn(r.targets,key));
  const start=(a,span=i.span)=>`left:calc(${a} * var(--col) + 5px);width:calc(${Math.min(span,m.horizons.length-a)} * var(--col) - 10px)`;
  const rowLabel=esc(i.title)+', '+esc(m.horizons[h])+(locked?', protected':'');
  const mark=locked?icon(s.p.pins.includes(key)?'pin':'lock',14):i.cond?icon('branch',15):'';
  const shift=changed?`<div class="ghost" style="${start(from,Math.min(i.span,m.horizons.length-from))}"></div>
    <div class="trail ${h<from?'left':''}" style="left:calc(${Math.min(from,h)+.5} * var(--col));width:calc(${Math.abs(h-from)} * var(--col))"></div>`:'';
  const inside=changed ? `${label(m,from)} ${icon('arrow',13)} ${label(m,h)}` : i.status==='doing'?'In progress':i.fixed?icon('flag',14):i.cond?esc(i.cond.when==='if'?'If won':'If lost'):i.bet?icon('branch',15):'';
  const rowName=btn('inspect:'+key,`<span>${esc(i.title)}</span>${mark}`,'rowName',`title="${rowLabel}"`);
  const bar=btn('inspect:'+key,inside,'bar '+(i.status==='doing'?'doing ':'')+(changed?'moving ':'')+(i.cond?'conditional':''),
    `style="${start(h)}" aria-label="${rowLabel}. View details" draggable="${!locked&&!s.present}" data-drag="${key}" title="${rowLabel}${locked?'':' · Drag to move'}"`);
  return `<div class="task tone${group%4} ${high?'hot':''} ${cutHere||dropped?'cut':''} ${s.highlight?.includes(key)?'lit':''}">${rowName}<div class="time">${shift}${bar}</div></div>`;
}
export function board(s,m,r){
  const totals=s.base?counts(m):r.counts;
  // Preserve reading order and lane colours when a move rewrites the source order.
  const rank=new Map(s.order.map((k,n)=>[k,n]));
  const rows=m.items.slice().sort((a,b)=>rank.get(a.key)-rank.get(b.key));
  const lanes=[...new Set(rows.map(i=>i.lane))];
  const headers=m.horizons.map((v,h)=>{
    const n=totals[h],full=m.wip>0&&n>m.wip;
    const slots=Math.min(12,Math.max(n,m.wip));
    const fill=Math.ceil(n*slots/Math.max(1,n,m.wip));
    const ticks=Array.from({length:slots},(_,j)=>`<i class="${j<fill?'on':''}"></i>`).join('');
    return `<div class="mo ${full?'over':''}"><b>${esc(month(m,h))}</b><span>${n}${m.wip?'/'+m.wip:''}</span><div class="ticks">${ticks}</div></div>`;
  }).join('');
  return `<div class="chartScroll"><div class="chart" style="--n:${m.horizons.length}">
    <div class="chartHead"><div class="rowName"><strong>Initiative</strong><small>${m.wip?'Work in progress · limit '+m.wip:'Work in progress'}</small></div><div class="months">${headers}</div></div>
    ${lanes.map((lane,g)=>`<div class="lane tone${g%4}"><span class="dot"></span>${esc(lane||'Work')}<span class="rule"></span></div>
      ${rows.filter(i=>i.lane===lane).map(i=>timelineRow(s,m,i,r,g)).join('')}`).join('')}
  </div></div>`;
}

export function moveList(m,moves,remove=[]){
  return `<div class="moves">${Object.entries(moves).map(([k,h])=>{
    const i=itemBy(m,k);
    return `<div><span>${esc(i.title)}</span><b>${label(m,i.h)} ${i.h===h?'· keep':icon('arrow',14)+' '+label(m,h)}</b></div>`;
  }).join('')}${remove.map(k=>`<div><span>${name(m,k)}</span><b>Remove</b></div>`).join('')}</div>`;
}
export const message=(text,bad=false)=>`<div class="callout ${bad?'bad':''}">${icon(bad?'alert':'check',18)}<span>${text}</span></div>`;
function tradeoffs(s,m,r){
  const options=r.options.map((op,j)=>{
    const extra=Object.entries(op.moves).filter(([k])=>!Object.hasOwn(r.targets,k));
    const delay=changes=>Math.max(0,...Object.entries(changes).filter(([k])=>!Object.hasOwn(r.targets,k)).map(([k,h])=>h-itemBy(m,k).h));
    const label=r.options.length===1?'Changes to the plan':j===0?'Fewest changes':
      j===1&&delay(op.moves)<delay(r.options[0].moves)?'Shortest delays':'Alternative '+(j+1);
    return btn('choose:'+j,`<span class="radio"></span><span class="choiceText"><strong>${label}</strong>${moveList(m,extra.length?Object.fromEntries(extra):op.moves)}</span>`,
      'choice',`aria-pressed="${op===r.picked}"`);
  }).join('');
  const raw=r.raw.problems, failed=!r.options.length;
  const detail=r.picked&&raw.length?message('Fits the plan. Review the changes below.'):
    raw.length?message(esc(raw[0]),true):message(m.wip?'Within the work limit.':'Fits the plan. Work limit is off.');
  return detail+(failed?`<p>${esc(r.problems.filter(p=>!raw.includes(p)).join(' '))||'No valid schedule with these protections. Change the request or unpin work.'}</p>`:
    !Object.keys(r.moves).length&&r.picked?'<p>These dates already match the current plan.</p>':
    `<div class="choices">${r.options.length>1?smallTitle('Choose a trade-off'):''}${options}</div>`)
    +(r.limited?'<p class="muted">Search budget reached. Other arrangements may exist.</p>':'');
}
function inspect(s,m,i){
  const f=s.p.facts[i.key],locked=frozen(i),pinned=s.p.pins.includes(i.key);
  const deps=requires(m,i),waiting=related(m,[i.key],true).filter(j=>i!==j);
  const lines=(keys)=>keys.map(k=>btn('inspect:'+k,name(m,k),'link')).join(', ')||'None';
  return `<div class="split">${smallTitle(i.lane||'Work')}${s.last?ib('resume','close','Back to scenario'):ib('source','code','Edit roadmap source')}</div>
    <h2>${esc(i.title)}</h2><p class="muted">${esc(i.owner||'No owner')} · ${esc(m.horizons[i.h])}${i.span>1?' – '+esc(m.horizons[i.h+i.span-1]):''}${i.fixed?' · Fixed '+esc(i.fixed.label):''}</p>
    <p>${esc(f.why||i.note||'No purpose recorded.')}</p><p class="muted">${esc(f.evidence||'No evidence recorded.')}</p>
    <div class="fact"><b>Requires</b> ${lines(deps)}</div><div class="fact"><b>Downstream</b> ${lines(waiting.map(j=>j.key))}</div>
    <div class="flow">${locked?'<span class="hint">Protected by status or date</span>':btn('pin:'+i.key,icon('pin')+(pinned?'Unpin':'Pin here'),'outline')}
    ${btn('facts:'+i.key,'Edit details','outline')}${btn('trail:'+i.key,'Item history','outline')}</div>
    <div class="mode">${icon('branch')}${select('mode','Scenario type',option('inspect','Explore a scenario','inspect')+Object.entries(modes).map(([k,v])=>option(k,v,'inspect')).join(''),'plain')}</div>${!locked&&!pinned?`<div class="flow">${btn('mode:move','Move','solid')}${btn('mode:back','Plan backwards','outline')}${btn('mode:remove','Remove','outline')}</div>`:''}`;
}
function sidebar(s,m,r){
  if(s.mode==='inspect')return inspect(s,m,r.i);
  const mode=select('mode','Scenario type',Object.entries(modes).map(([k,v])=>option(k,v,s.mode)).join('')+(s.mode==='bundle'?option('bundle','Proposal','bundle'):''),'plain');
  const titles={move:'What has to give?',back:'Plan backwards',remove:'What falls away?',minimum:'Smallest viable plan',bundle:'Review proposals'};
  const pick=select('pick','Initiative · '+month(m,r.i.h),itemList(m,r.i.key));
  const minimum=s.mode==='minimum';
  let content;
  if(isCut(s)){
    const goals=m.items.filter(i=>!frozen(i,s.p.pins)).map(i=>`<label class="tick"><input type="checkbox" value="${i.key}" name="goal" ${s.goals.includes(i.key)?'checked':''}>${esc(i.title)}</label>`).join('');
    content=(minimum?`<p>Choose the deliveries to keep. Their prerequisites and protected work stay.</p><div class="goals">${goals}</div>`:pick+'<p>Removing this item would also remove work that requires it or depends on its bet.</p>')+
      (r.valid?message(plural(r.remove.length,'initiative')+' would leave the plan.'):message(esc(r.problems[0]),true))+moveList(m,{},r.remove)+(r.advisories.length?'<small>'+esc(r.advisories.join(' '))+'</small>':'');
  }else{
    const prereqs=related(m,[s.key]).filter(j=>j!==r.i);
    content=(s.mode==='bundle'?`<p>${esc(s.authors.join(' + '))}</p>${moveList(m,r.targets)}`:
      `<div class="fields">${pick}${select('target',s.mode==='back'?'Finish by':'Move to',months(m,s.h))}</div>`)+
      (s.mode==='back'?`<p>To finish by ${esc(m.horizons[s.h])}, start ${m.horizons[s.h-r.i.span+1]?'in '+esc(m.horizons[s.h-r.i.span+1]):'before this plan'}. ${prereqs.length?'Required work in the same horizon or earlier includes '+prereqs.map(j=>esc(j.title)).join(', ')+'.':'No earlier work is specified.'}</p>`:'')+tradeoffs(s,m,r);
  }
  return `<div class="split"><div class="mode">${icon('branch')}${mode}</div>${ib('protect','pin','Protect work')}</div>
    <h2>${titles[s.mode]}</h2>${content}
    <div class="buttons">${btn('accept','Review changes '+icon('arrow'),'solid wide',r.valid?'':'disabled')}
    ${btn('protect',icon('lock',15)+' Protected work · '+m.items.filter(i=>frozen(i,s.p.pins)).length,'mutedButton wide')}</div>`;
}
export function planning(s,m,r){
  const preview=s.mode!=='inspect';
  const warnings=m.warnings.filter(w=>!w.startsWith('group: only affects'));
  return `<div class="workbench">
    <section class="paper calendar">
      <div class="tools split">
        <div class="flow">${icon('board',20)}<h3>${esc(m.horizons[0])} – ${esc(m.horizons.at(-1))}</h3></div>
        <div class="flow">${preview?`<div class="toggle">${btn('base','Current','',`aria-pressed="${s.base}"`)}${btn('preview','Preview','',`aria-pressed="${!s.base}"`)}</div>`:''}
        ${ib('source','code','Edit source')}${ib('add','plus','Add initiative','outline')}</div>
      </div>
      ${board(s,m,r)}
      ${warnings.length?message(esc(warnings.join(' ')),true):''}
      <div class="legend">${icon('lock',14)} Protected <i class="hatch"></i> In progress ${preview?'<i class="outlineMark"></i> Original '+period(m):''}
      <span>Drag a bar or select a row</span></div>
    </section>
    <aside id="inspector" class="paper" tabindex="-1">${sidebar(s,m,r)}</aside>
  </div>`;
}
