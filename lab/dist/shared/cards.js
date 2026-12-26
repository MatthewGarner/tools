/* Cards that change places when a board is repainted. `places` reads where each card stood, against the board itself so
   a message that pushes the page about does not count; the rest are steps for `moves()` in assets/change.js. */
import {along,mix} from '/assets/change.js';

export function places(root,board,items,key){
  const box=root.querySelector(board)?.getBoundingClientRect(),found=new Map();
  if(box)for(const el of root.querySelectorAll(board+' '+items)){const r=el.getBoundingClientRect();found.set(key(el),{x:r.left-box.left,y:r.top-box.top,kind:el.className});}
  return found;
}
export const showing=el=>{const r=el?.getBoundingClientRect();return !!r&&r.bottom>0&&r.top<innerHeight*.8;};

const keep=el=>{const style=el.getAttribute('style');return()=>style===null?el.removeAttribute('style'):el.setAttribute('style',style);};
/* slide from an earlier place to where the card now is */
export function glide(m,el,was,now,from,ms){
  const dx=was.x-now.x,dy=was.y-now.y;
  if(Math.abs(dx)<1&&Math.abs(dy)<1)return;
  /* further than a screen is a journey no one can follow */
  if(Math.hypot(dx,dy)>innerHeight)return arrive(m,el,from,ms);
  /* cards pass over one another, the one on its way up on top, so neither's words show through */
  const clear=getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)',above=dy>0?'3':'2';
  m.add(t=>{const k=1-along(t,from,ms);el.style.position='relative';el.style.zIndex=k?above:'';if(clear)el.style.background=k?'var(--paper)':'';el.style.transform=`translate(${dx*k}px,${dy*k}px)`;},keep(el));
}
export function arrive(m,el,from,ms=320){
  m.add(t=>{const k=along(t,from,ms);el.style.opacity=k;el.style.transform=`translateY(${10*(1-k)}px)`;},keep(el));
}
/* hold the class a card had until `at` */
export function turn(m,el,was,at){
  const now=el.className;
  if(was!==undefined&&was!==now)m.add(t=>{const name=t<at?was:now;if(el.className!==name)el.className=name;},()=>{el.className=now;});
}
/* one phrase gives way to another at `at` */
export function reword(m,el,was,at){
  const now=el?.textContent;
  if(!el||was===undefined||was===now)return;
  m.text(el,t=>t<at?was:now);
  m.add(t=>{el.style.opacity=t<at?1-along(t,at-120,120):along(t,at,200);},keep(el));
}
/* the first number in a phrase counts to its new value */
export function count(m,el,was,from,ms){
  const now=el?.textContent,find=/[-−]?\d+(\.\d+)?/,a=was?.match(find),b=now?.match(find);
  if(!a||!b||was===now)return;
  const read=s=>Number(s.replace('−','-')),places=(b[1]||'').length-1;
  m.text(el,t=>now.replace(/[+]?[-−]?\d+(\.\d+)?/,()=>{const v=mix(read(a[0]),read(b[0]),along(t,from,ms));return (now.includes('+')&&v>=0?'+':'')+v.toFixed(Math.max(0,places));}));
}
/* a drawn line leans from its old course to its new one; both must have the same points */
export const lines=root=>root?[...root.querySelectorAll('path')].map(p=>p.getAttribute('d')):[];
export function lean(m,el,was,from,ms){
  const now=el.getAttribute('d'),find=/-?\d+(?:\.\d+)?(?:e-?\d+)?/g,a=was?.match(find)?.map(Number),b=now.match(find).map(Number);
  if(!a||was===now||a.length!==b.length)return;
  m.add(t=>{const k=along(t,from,ms);let i=0;el.setAttribute('d',now.replace(find,()=>{const v=mix(a[i],b[i],k);i++;return v.toFixed(2);}));},()=>el.setAttribute('d',now));
}
/* slide every card of a board that has changed place; false when none has */
export function slide(m,board,items,was,now,held,ms){
  /* a board that has shrunk would cut off the cards still coming up from below its new edge */
  const uncut=board.scrollWidth<=board.clientWidth+1,style=board.getAttribute('style');
  let any=false;
  for(const el of board.querySelectorAll(items)){
    const id=el.dataset.dragId,from=was.get(id),to=now.get(id);
    if(!from||Math.hypot(from.x-to.x,from.y-to.y)<1)continue;
    any=true;if(id!==held)glide(m,el,from,to,0,ms);
  }
  if(any&&uncut)m.add(()=>{board.style.overflow='visible';},()=>style===null?board.removeAttribute('style'):board.setAttribute('style',style));
  return any;
}
