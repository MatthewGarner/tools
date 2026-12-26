/* A new reporting order, shown travelling: each report rearranges after the one it reads from, then the decision answers. */
import {moves} from '/assets/change.js';
import {places,glide,turn,reword,showing} from '../shared/cards.js';
import {project} from './model.js';

const STEP=260,SLIDE=460,key=el=>el.dataset.dragId;
const words=el=>[...el.querySelectorAll('div > span, div > small')];
export const read=root=>({cards:places(root,'.context-chain','.context-fact',key),words:new Map([...root.querySelectorAll('.context-fact')].map(el=>[key(el),words(el).map(w=>w.textContent)]))});
export function parts({root,was,before,after,held}){
  if(JSON.stringify(before.orders)===JSON.stringify(after.orders))return [];
  const chain=root.querySelector('.context-chain'),now=read(root).cards,m=moves();
  for(const el of chain.querySelectorAll('.context-fact')){
    const id=key(el),from=was.cards.get(id),start=el.dataset.layer*STEP;
    if(!from)continue;
    if(id!==held)glide(m,el,from,now.get(id),start,SLIDE);
    const at=start+SLIDE*.6;turn(m,el,from.kind,at);
    words(el).forEach((w,i)=>reword(m,w,was.words.get(id)[i],at));
  }
  const old=project(before),out=moves(),verdict=root.querySelector('.context-verdict'),at=showing(chain)?2*STEP+SLIDE:140;
  reword(out,verdict.querySelector('[data-context-choice]'),old.decision.choice,at);
  reword(out,verdict.querySelector('p'),old.decision.reasons.join(' '),at);
  return [...m.part(chain,2*STEP+SLIDE),...out.part(verdict,at+200)];
}
