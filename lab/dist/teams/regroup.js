/* Capabilities move to their new teams, and the traced route is redrawn between them as they go. */
import {moves} from '/assets/change.js';
import {places,slide} from '../shared/cards.js';

const SLIDE=520;
export const read=root=>places(root,'#team-map','.capability-card',el=>el.dataset.dragId);
export function parts(root,was,held,drawRoute){
  const map=root.querySelector('#team-map'),m=moves();
  if(!slide(m,map,'.capability-card',was,read(root),held,SLIDE))return [];
  m.add(drawRoute,drawRoute);
  return m.part(map,SLIDE);
}
