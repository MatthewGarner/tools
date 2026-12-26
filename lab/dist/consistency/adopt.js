/* A standard changes column, then each handoff it affects says whether it now fits. */
import {moves} from '/assets/change.js';
import {places,slide,count,turn,reword,showing} from '../shared/cards.js';

const SLIDE=480,COUNT=500,STEP=140,cards=root=>places(root,'.standards-board','.standard-token',el=>el.dataset.dragId);
const totals=root=>[...root.querySelectorAll('.consistency-verdict strong')],handoffs=root=>[...root.querySelectorAll('.handoff-outcome')];
export const read=root=>({cards:cards(root),totals:totals(root).map(el=>el.textContent),handoffs:handoffs(root).map(el=>[el.className,el.textContent])});
export function parts({root,was,before,after,held}){
  const board=root.querySelector('.standards-board'),m=moves(),sum=moves(),lines=moves();
  if(before.scenario!==after.scenario||!slide(m,board,'.standard-token',was.cards,cards(root),held,SLIDE))return [];
  const start=showing(board)?SLIDE:0;
  totals(root).forEach((el,i)=>count(sum,el,was.totals[i],start,COUNT));
  handoffs(root).forEach((el,i)=>{const at=start+160+i*STEP,[kind,said]=was.handoffs[i];turn(lines,el,kind,at);reword(lines,el,said,at);});
  return [...m.part(board,SLIDE),...sum.part(root.querySelector('.consistency-verdict'),start+COUNT),...lines.part(root.querySelector('.handoff-traces'),start+160+3*STEP+200)];
}
