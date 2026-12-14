import {renderChapter} from '../chapter-paint.js';
import {chapterHero,layoutChapter} from '../chapter-layout.js';
import {boardCapacityFor,resolveBoardWindow} from '../board-window.js';
import {roadmapDiff} from '../diff.js';
import {roadmapVerdict,parse} from '../parse.js';
import {measure,isDark} from '../../assets/app-common.js';
import {loadChapterFonts} from '../../assets/chapter-font-loader.js';
import {schemeColors} from '../../assets/chapter-schemes.js';
import {audienceModel,stamp,revise,applyWorld,frozen} from './model.js';
import {btn,ib,icon,esc,option,select} from './ui.js';
import {layouts,groups} from './settings.js';

const chosen=(id,label,options,active)=>select(id,label,Object.entries(options).map(([k,v])=>option(k,v,active)).join(''),'plain');
const symbols={plan:'branch',grid:'grid',board:'board',focus:'spot',register:'list'};
const previewing=s=>!s.present&&s.mode!=='inspect'&&!s.base;
const mode=(s,m)=>s.planner&&!s.present?'plan':m.style||'grid';
export function toolbar(s,m){
  const current=mode(s,m),views=s.present?layouts:{plan:'Planner',...layouts};
  const controls=Object.entries(views).map(([key,label])=>btn('view:'+key,icon(symbols[key],17)+label,'',`aria-pressed="${key===current}"`)).join('');
  return `<div class="compose split">
    <div class="views" aria-label="Roadmap view" role="group">${controls}</div>
    <div class="compactView">${chosen('view','Roadmap view',views,current)}</div>
    <div class="flow options">
      ${btn('audience',icon('users')+'<span>Audience</span>','', 'aria-label="Audience" title="Audience"')}
      ${s.present?'':btn('custom',icon('tune')+'<span>Customise</span>','','aria-label="Customise" title="Customise"')}
      ${btn('export',icon('download')+' Export','outline')}
    </div></div>`;
}
export function comparison(s,m){
  if(!s.compare)return undefined;
  const old=s.history[s.baseline];
  return roadmapDiff(parse(old.text),m,'revision '+(s.baseline+1)+' · '+old.at);
}
export function chapter(s,m){
  const style=m.style||'grid';
  const warnings=m.warnings.filter(w=>!w.startsWith('group: only affects'));
  const window=style==='board'?`<div class="flow" id="range"></div>`:'';
  const group=style==='register'?`<span>Group by</span>${chosen('group','Group by',groups,m.group)}`:'';
  const lens=style==='focus'?`<span>Spotlight</span>${chosen('lens','Spotlight horizon',Object.fromEntries(m.horizons.map(h=>[h,h])),m.horizons[chapterHero(m)])}`:'';
  const comparisonOptions=option('','Compare…',s.compare?s.baseline:'')+s.history.map((v,j)=>option(j,'Revision '+(j+1)+' · '+v.at,s.compare?s.baseline:'')).join('');
  const visible=s.present?'':`<div class="flow">
    ${s.mode!=='inspect'?`<div class="toggle">${btn('base','Current','',`aria-pressed="${s.base}"`)}${btn('preview','Preview','',`aria-pressed="${!s.base}"`)}</div>`:''}
    ${s.history.length>1?select('comparison','Compare with snapshot',comparisonOptions,'plain'):''}
    ${ib('source','code','Edit source')}${ib('add','plus','Add initiative','outline')}</div>`;
  return `<section class="paper calendar printArea">
    <div class="sheetTools split">
      <div class="flow">${window}${group}${lens}
        ${chosen('detail','Commentary',{full:'Full detail',titles:'Titles only'},s.titles?'titles':'full')}
        ${chosen('scale','Zoom',{fit:'Fit',100:'100%',125:'125%',150:'150%',200:'200%'},s.scale||'fit')}
      </div>${visible}
    </div>
    ${previewing(s)?'<div class="draftNote">Scenario preview · Present and Export use the current plan until you apply changes.</div>':''}
    <div class="chapter" id="chapter" tabindex="0" aria-label="${esc(layouts[style])}"></div>
    ${Object.keys(s.lensWorld||{}).length?btn('clearWorld','End bet preview','outline'):''}
    <div id="verdict"></div>
    ${!s.present&&warnings.length?`<p class="callout bad">${esc(warnings.join(' '))}</p>`:''}
  </section>`;
}
let observer;
export function observeChapter(scope,s,m,r){
  observer?.disconnect();
  const el=scope.getElementById('chapter');
  if(!el)return;
  let model=m;
  if(previewing(s)){
    try{model=parse(revise(s.p.text,r));}catch{el.textContent='This preview needs a valid schedule. Choose Current to see the plan.';return;}
  }
  const draft=model;
  if(!s.present&&Object.keys(s.lensWorld||{}).length)model=applyWorld(model,s.lensWorld);
  const interactive=model;
  model=audienceModel(model,s.p);
  if(s.titles)model={...model,items:model.items.map(i=>({...i,note:''}))};
  const dark=isDark(),diff=comparison(s,model),colors=schemeColors(model,{dark});
  const verdict=scope.getElementById('verdict');
  if(!s.present&&model.verdict?.toLowerCase()!=='off')verdict.textContent=model.verdict||roadmapVerdict(model)?.line||'';
  let paintedWidth;
  const paint=()=>{
    // Inserting the SVG changes the height. Repainting for that notification
    // replaces drag handles just as they receive focus or pointer capture.
    if(!el.isConnected||!el.clientWidth||el.clientWidth===paintedWidth)return;
    paintedWidth=el.clientWidth;
    const style=model.style||'grid',fit=el.clientWidth;
    const phone=fit<650||style==='register'&&fit<900;
    const span=phone?1:boardCapacityFor(fit,model.horizons.length);
    const boardWindow=resolveBoardWindow(model,s.start,span);
    const menu=scope.getElementById('range');
    if(menu){
      const w=boardWindow;
      menu.innerHTML=span>=model.horizons.length?'':ib('range:'+(w.start-1),'back','Previous horizons','',w.hasPrevious?'':'disabled')+
        select('jump','First visible horizon',model.horizons.slice(0,model.horizons.length-span+1).map((h,j)=>
          option(j,span===1?h:h+' – '+model.horizons[j+span-1],w.start)).join(''),'plain')+
        ib('range:'+(w.start+1),'arrow','Next horizons','',w.hasNext?'':'disabled');
    }
    const ctx={measure,today:stamp(),dark,diff,edit:true,coarse:true,textModel:audienceModel(draft,s.p),textBets:draft.bets,phone,
      width:fit,boardWindow:style==='board'?boardWindow:null};
    let layout=layoutChapter(model,ctx);
    if(!phone&&(layout.wordsBreak||layout.titleDrop>5)){
      ctx.width=Math.max(fit,style==='grid'?model.horizons.length*245+270:1350);
      layout=layoutChapter(model,ctx);
    }
    el.style.background=colors.bg;
    el.innerHTML=renderChapter(model,{...ctx,layout});
    const svg=el.querySelector('svg');
    svg.style.width=Math.round(ctx.width*(Number(s.scale)||100)/100)+'px';
    for(const hit of el.querySelectorAll('[data-add-control]'))hit.remove();
    const byLine=new Map(interactive.items.map(i=>[i.srcLine,i]));
    el.toggleAttribute('data-resize',!s.present&&!previewing(s)&&!phone);
    for(const edge of el.querySelectorAll('[data-span-edge]')){
      const item=byLine.get(Number(edge.dataset.line));
      if(!item||frozen(item,s.p.pins))edge.classList.add('pinnedEdge');
    }
    for(const g of el.querySelectorAll('g[data-item-title]')){
      const item=byLine.get(Number(g.dataset.line));
      if(item&&frozen(item,s.p.pins))g.dataset.locked='';
      if(item){g.dataset.initiative=item.key;g.setAttribute('aria-label',(s.present?'Show ':'Edit ')+item.title);}
    }
  };
  loadChapterFonts().then(()=>{
    if(!el.isConnected)return;
    paint();
    // Replacing the slide changes the observed height. Schedule width-driven
    // redraws outside ResizeObserver delivery so WebKit can settle layout.
    observer=new ResizeObserver(()=>{
      if(el.clientWidth!==paintedWidth)requestAnimationFrame(paint);
    });
    observer.observe(el);
  }).catch(e=>{el.textContent=e.message;});
}
