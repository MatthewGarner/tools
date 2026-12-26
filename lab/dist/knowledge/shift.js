/* A new coaching plan: periods slide and stretch to their new weeks, added ones arrive, then the waiting work follows. */
import {moves,along,mix} from '/assets/change.js';
import {arrive,count,lines,lean,showing} from '../shared/cards.js';

const SLIDE=450,LEAN=650,NUMBERS=['#delivered','#backlog','#coaching'];
const blocks=root=>[...root.querySelectorAll('#schedule .training-block')];
export const read=root=>({blocks:blocks(root).map(el=>[parseFloat(el.style.left),parseFloat(el.style.width)]),lines:lines(root.querySelector('#chart')),numbers:NUMBERS.map(id=>root.querySelector(id).textContent)});
export function parts(root,was){
  const board=root.querySelector('#schedule'),m=moves(),chart=moves(),sum=moves();
  let end=0;
  blocks(root).forEach((el,i)=>{
    const from=was.blocks[i],left=el.style.left,width=el.style.width,to=[parseFloat(left),parseFloat(width)];
    if(!from){const row=el.closest('.session-track');for(const part of [row.previousElementSibling,el])arrive(m,part,SLIDE*.6);end=SLIDE;return;}
    if(Math.abs(from[0]-to[0])<.01&&Math.abs(from[1]-to[1])<.01)return;
    m.add(t=>{const k=along(t,0,SLIDE);el.style.left=mix(from[0],to[0],k)+'%';el.style.width=mix(from[1],to[1],k)+'%';},()=>{el.style.left=left;el.style.width=width;});end=SLIDE;
  });
  const start=end&&showing(board)?end*.7:0,after=root.querySelectorAll('#chart path');
  /* with a pinned plan its dashed line is drawn first; pinning or unpinning is not a move */
  if(after.length===was.lines.length)after.forEach((el,i)=>lean(chart,el,was.lines[i],start,LEAN));
  NUMBERS.forEach((id,i)=>count(sum,root.querySelector(id),was.numbers[i],start,LEAN));
  return [...m.part(board,Math.max(end,SLIDE*.6+320)),...chart.part(root.querySelector('#chart'),start+LEAN),...sum.part(root.querySelector('#delivered').closest('.metrics'),start+LEAN)];
}
