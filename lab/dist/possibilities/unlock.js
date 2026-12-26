/* A new order of work, shown as one: the steps change places, then the sequence runs from the top, and each finished
   step opens the tasks that were waiting for it. */
import {moves} from '/assets/change.js';
import {places,glide,arrive,turn,reword,count,showing} from '../shared/cards.js';
import {DEMANDS,simulate} from './model.js';

const SLIDE=420,STEP=170,key=el=>el.dataset.dragId;
export const read=root=>places(root,'.poss-plan','.poss-step',key);
export function parts({root,was,before,after,held}){
  if(JSON.stringify(before.plan)===JSON.stringify(after.plan))return [];
  const old=simulate(before),next=simulate(after),plan=root.querySelector('.poss-plan'),now=read(root);
  const turnOf=id=>{const i=next.trace.findIndex(t=>t.id===id);return i<0?SLIDE:SLIDE+i*STEP;},end=SLIDE+next.trace.length*STEP+200;
  const m=moves(),land=moves(),sum=moves();
  for(const el of plan.querySelectorAll('.poss-step')){
    const id=key(el),from=was.get(id),step=old.trace.find(t=>t.id===id);
    if(!from){if(id!==held)arrive(m,el,120);continue;}
    if(id!==held)glide(m,el,from,now.get(id),0,SLIDE);
    turn(m,el,'poss-step '+step.status,turnOf(id));
    reword(m,el.querySelector('p strong'),step.status,turnOf(id));
  }
  for(const task of next.landscape){
    const earlier=old.landscape.find(t=>t.id===task.id);
    if(earlier.status===task.status)continue;
    const el=root.querySelector(`.poss-task[data-drag-id="${task.id}"]`),at=task.status==='completed'?turnOf(task.id):Math.max(SLIDE,...task.needs.map(turnOf));
    turn(land,el,'poss-task '+earlier.status,at);
    reword(land,el.querySelector('.poss-state'),earlier.status+(earlier.wanted?' · needed':''),at);
  }
  const verdict=root.querySelector('.poss-verdict'),from=showing(plan)?SLIDE:0,wanted=DEMANDS[before.demand].wanted.length;
  count(sum,verdict.querySelector('strong'),`${old.served.length} / ${wanted}`,from,end-from);
  return [...m.part(plan,end),...land.part(root.querySelector('.poss-landscape'),end),...sum.part(verdict,end)];
}
