import {ensureHorizonHeader,setSpan,setSpanStart} from '../edit-targets.js';
import {frozen,itemBy} from './model.js';

// Use the same drop geometry as the authored Chapter. A move opens the
// negotiation with the original plan intact. A resize edits one duration.
export function wireChapterDrag(root,context){
  let drag;
  function stop(){
    if(!drag)return;
    drag.zone?.classList.remove('dropZone');
    drag.tip.remove();drag=null;
  }
  root.addEventListener('pointerdown',e=>{
    stop();
    if(e.button!==0||e.pointerType==='touch'||e.target.closest('a,[data-whatif]'))return;
    const stage=e.target.closest('#chapter');
    const hit=e.target.closest('[data-initiative],[data-span-edge]');
    if(!stage||!hit)return;
    const {s,m}=context();
    if(s.present)return;
    const edge=hit.dataset.spanEdge;
    if(edge&&s.mode!=='inspect'&&!s.base)return;
    const item=edge?m.items.find(i=>i.srcLine===Number(hit.dataset.line)):itemBy(m,hit.dataset.initiative);
    if(!item||frozen(item,s.p.pins))return;
    const zones=Array.from(stage.querySelectorAll('[data-cell],[data-hdrop]'));
    if(!zones.length)return;
    drag={stage,edge,item,zones,x:e.clientX,y:e.clientY,id:e.pointerId,tip:document.createElement('div')};
  });
  root.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const {stage,tip,id,item,edge,zones}=drag,{m}=context();
    if(!tip.isConnected){
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
      stage.setPointerCapture(id);
      tip.className='dragNote';stage.append(tip);
    }
    drag.zone?.classList.remove('dropZone');
    drag.zone=zones.find(z=>{
      const box=z.getBoundingClientRect();
      return e.clientX>=box.left&&e.clientX<=box.right&&(edge||e.clientY>=box.top&&e.clientY<=box.bottom);
    });
    const data=drag.zone?.dataset;
    const h=data?Number(data.hdrop??data.cell.split('|')[0]):-1;
    const end=item.h+item.span-1;
    drag.h=h<0||edge&&(h>=m.datedCount||(edge==='r'?h<item.h:h>end))?-1:h;
    if(drag.h>=0)drag.zone.classList.add('dropZone');
    tip.textContent=drag.h<0?'Release to cancel':(edge==='l'?'Start in ':edge==='r'?'Finish in ':'Explore a move to ')+m.horizons[h];
    tip.style.left=Math.min(e.clientX+6,window.innerWidth-tip.offsetWidth-12)+'px';
    tip.style.top=Math.max(12,e.clientY-54)+'px';
  });
  root.addEventListener('pointercancel',stop);
  root.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {item,edge,h,tip}=drag;
    const moved=tip.isConnected;
    stop();
    if(!moved||!(h>=0))return;
    const {s,m,showScenario,commit,fail}=context();
    if(!edge){if(h!==item.h)showScenario('move',item.key,h);return;}
    if(h===(edge==='l'?item.h:item.h+item.span-1))return;
    const source=s.p.text;
    const text=edge==='l'?setSpanStart(ensureHorizonHeader(source,m,h),item.srcLine,h,m):
      setSpan(source,item.srcLine,h-item.h+1);
    if(text!==source){
      try{commit({...s.p,text},'Changed duration for '+item.title);}
      catch(error){fail(error);}
    }
  });
}
