/* Who knows, decides and bears the result, shown as cards changing hands; the results answer once they land. */
import {moves} from '/assets/change.js';
import {places,slide,count,showing} from '../shared/cards.js';

const SLIDE=480,COUNT=500,cards=root=>places(root,'.authority-board','.authority-card',el=>el.dataset.dragId);
const results=root=>[...root.querySelectorAll('.authority-metrics strong')];
export const read=root=>({cards:cards(root),results:results(root).map(el=>el.textContent)});
export function parts({root,was,held}){
  const board=root.querySelector('.authority-board'),m=moves(),sum=moves();
  if(!slide(m,board,'.authority-card',was.cards,cards(root),held,SLIDE))return [];
  const start=showing(board)?SLIDE:0;
  results(root).forEach((el,i)=>count(sum,el,was.results[i],start,COUNT));
  return [...m.part(board,SLIDE),...sum.part(root.querySelector('.authority-metrics'),start+COUNT)];
}
