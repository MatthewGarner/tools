/* Settling a quarter, or moving a request: the cards travel between lanes, new requests arrive after them, and the
   quarter's capacity is divided again. */
import {moves,along,mix} from '/assets/change.js';
import {places,glide,arrive,turn,count} from '../shared/cards.js';

const SLIDE=520,SHARE=600,key=el=>el.dataset.dragId;
const shares=root=>[...root.querySelectorAll('.capacity-bar span')],days=root=>[...root.querySelectorAll('.capacity-key b')],stats=root=>[...root.querySelectorAll('.stat strong')];
const text=list=>list.map(el=>el.textContent);
export const read=root=>({cards:places(root,'.board','.card',key),shares:shares(root).map(el=>parseFloat(el.style.flexGrow)),days:text(days(root)),stats:text(stats(root))});
export function parts(root,was,held){
  const board=root.querySelector('.board'),now=read(root).cards,m=moves(),bar=moves(),sum=moves();
  let slid=false;
  for(const el of board.querySelectorAll('.card')){
    const id=key(el),from=was.cards.get(id),to=now.get(id);
    if(!from||id===held||Math.hypot(from.x-to.x,from.y-to.y)<1)continue;
    slid=true;glide(m,el,from,to,0,SLIDE);turn(m,el,from.kind,SLIDE);
  }
  for(const el of board.querySelectorAll('.card'))if(!was.cards.has(key(el)))arrive(m,el,slid?SLIDE*.8:0);
  /* a lane scrolls, so it would cut off a card on its way in */
  if(slid)for(const lane of board.querySelectorAll('.lane-items'))if(lane.scrollHeight<=lane.clientHeight+1)m.add(()=>{lane.style.overflow='visible';},()=>lane.removeAttribute('style'));
  shares(root).forEach((el,i)=>{const from=was.shares[i],raw=el.getAttribute('style'),to=parseFloat(el.style.flexGrow);if(Number.isFinite(from)&&Math.abs(from-to)>.001)bar.add(t=>{el.style.flexGrow=mix(from,to,along(t,0,SHARE));},()=>el.setAttribute('style',raw));});
  days(root).forEach((el,i)=>count(bar,el,was.days[i],0,SHARE));
  stats(root).forEach((el,i)=>count(sum,el,was.stats[i],0,SHARE));
  return [...m.part(board,SLIDE*.8+320+100),...bar.part(root.querySelector('.capacity-bar')||board,SHARE),...sum.part(root.querySelector('.stats'),SHARE)];
}
