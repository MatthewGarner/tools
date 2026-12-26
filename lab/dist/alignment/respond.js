/* New evidence, followed through: the reading reaches a person, their checks run from the top, and only then does their
   proposal change. The joint result comes last. */
import {moves} from '/assets/change.js';
import {places,slide,turn,reword,arrive} from '../shared/cards.js';

const SLIDE=420,READ=160,CHECK=420,STEP=190,tokens=root=>places(root,'.evidence-board','.evidence-token',el=>el.dataset.dragId);
const said=el=>el.textContent,facts=el=>[...el.querySelectorAll('.person-evidence dd > *')],checks=el=>[...el.querySelectorAll('.decision-path li')];
export const read=root=>({tokens:tokens(root),verdict:said(root.querySelector('.alignment-verdict')),people:[...root.querySelectorAll('.response-path')].map(el=>({
  facts:facts(el).map(said),checks:checks(el).map(li=>[li.className,...[...li.children].map(said)]),action:said(el.querySelector('.response-action')),order:said(el.querySelector('.rule-order'))}))});
export function parts({root,was,before,after,held}){
  if(before.scenario!==after.scenario)return [];
  const board=root.querySelector('.evidence-board'),m=moves(),paths=root.querySelector('.response-paths'),out=moves();
  slide(m,board,'.evidence-token',was.tokens,tokens(root),held,SLIDE);
  let end=0;
  root.querySelectorAll('.response-path').forEach((el,i)=>{
    const old=was.people[i],now=checks(el);
    facts(el).forEach((f,j)=>reword(out,f,old.facts[j],READ));
    now.forEach((li,j)=>{const at=CHECK+j*STEP,from=old.checks[j];
      if(!from)return arrive(out,li,at,200);
      turn(out,li,from[0],at);[...li.children].forEach((part,n)=>reword(out,part,from[n+1],at));});
    const at=CHECK+now.length*STEP;
    reword(out,el.querySelector('.rule-order'),old.order,READ);
    if(old.action!==said(el.querySelector('.response-action')))reword(out,el.querySelector('.response-action'),old.action,at);
    end=Math.max(end,at);
  });
  /* a longer result takes its room at once, so it does not push the page down when it is said */
  const verdict=root.querySelector('.alignment-verdict'),room=verdict.offsetHeight+'px';
  if(was.verdict!==said(verdict))out.add(()=>{verdict.style.minHeight=room;});
  reword(out,verdict,was.verdict,end+STEP);
  return [...m.part(board,SLIDE),...out.part(paths,end+STEP+220)];
}
