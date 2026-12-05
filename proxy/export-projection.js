/* Export scope is a semantic choice, not just renderer chrome. A full hunt with
   several theories must not silently inherit whichever scoped receipt happened
   to be selected in the live app. The verdict is the hunt's one verdict (project.js),
   so a full export reads exactly as the page does; only the scope note is added. */
import {project} from './project.js';

export function fullHuntProjection(model){
  const hunt = project(model);
  return {...hunt, selectedTheoryId:null, selectedReceipt:null,
    scopeNote:'No scoped receipt is selected in this full-hunt view.'};
}
