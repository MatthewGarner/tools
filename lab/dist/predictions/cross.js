/* Who shares a forecast, shown as people crossing over; the price line then settles into its new course. */
import {moves} from '/assets/change.js';
import {places,glide,count,lines,lean,showing} from '../shared/cards.js';

const SLIDE=480,STAGGER=14,LEAN=700,key=el=>el.dataset.dragId;
const numbers=root=>[...root.querySelectorAll('.metric strong')].map(el=>el.textContent);
export const read=root=>({agents:places(root,'.signal-board','.agent',key),lines:lines(root.querySelector('.chart')),numbers:numbers(root)});
export function parts(root,was,held){
  const board=root.querySelector('.signal-board'),now=read(root).agents,m=moves(),chart=moves(),sum=moves();
  let last=0,crossed=0;
  for(const el of board.querySelectorAll('.agent')){
    const id=key(el),from=was.agents.get(id),to=now.get(id);
    if(!from||id===held||Math.hypot(from.x-to.x,from.y-to.y)<1)continue;
    last=crossed++*STAGGER;glide(m,el,from,to,last,SLIDE);
  }
  const start=crossed&&showing(board)?last+SLIDE*.7:0,end=start+LEAN;
  root.querySelectorAll('.chart path').forEach((el,i)=>lean(chart,el,was.lines[i],start,LEAN));
  root.querySelectorAll('.metric strong').forEach((el,i)=>count(sum,el,was.numbers[i],start,LEAN));
  return [...m.part(board,last+SLIDE),...chart.part(root.querySelector('.chart'),end),...sum.part(root.querySelector('.metrics'),end)];
}
