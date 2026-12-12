/* Link safety Phase B: the first save of a linked document would replace the reader's earlier draft. assets/mobile.js
   loads this when a link arrives and calls it first: the earlier draft becomes a saved copy in Your work (the legacy
   link form, so this stays synchronous), said once. False when it cannot be kept (Your work is full, storage refuses):
   the earlier draft then stays saved and the linked document's edits live only in its link. */
import {recentStore, snapshotName, RECENT_TOOLS} from './recent-store.js';
import {note} from './link-note.js';
export const HELD = 'Your earlier draft stays saved here. Edits to this linked document are kept only in its link.';
export function keepDraft(key, storage, old){
  const tool = key.slice(0, -4), d = document.documentElement.dataset, scope = d.recentScope || d.mgSection;
  try{
    const shelf = recentStore(storage, scope, 'in Your work'), hash = btoa(unescape(encodeURIComponent(JSON.stringify({t: old}))));
    const name = snapshotName({t: old}, RECENT_TOOLS[scope][tool]);
    if(!shelf.list().some(copy => copy.tool === tool && copy.hash === hash)) shelf.add({id: crypto.randomUUID(), tool, name, hash, savedAt: Date.now()});
    note('Your earlier draft is kept in Your work as “' + name + '”.');
    return true;
  }catch(e){
    note(/^Your work holds/.test(e?.message) ? HELD.replace('. ', '. ' + e.message + ' ') : HELD);
    return false;
  }
}
