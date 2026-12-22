/* Hash-safe first-run example and the shared source save. One tool per page: a singleton.
   See docs/superpowers/specs/2026-07-08-mobile-experience-design.md §hash-safety. */

import {saveTrackedWork} from './work-metadata.js';
import {note, unreadableLink} from './link-note.js';

let _suppress = false;
let _example = null;   // the auto-loaded source text while it is still unedited, else null
let _read = null;
let _examples = [];   // the examples the tool offers, so a menu pick is adopted only when one of them was loaded
let _adopted = null;   // an example handed to the page (a link, a menu pick) and not yet changed by the reader
/* Guards writeHashState so an auto-loaded example never rewrites a blank URL (a one-shot flag: race-free). */
export const shouldPersist = () => !_suppress && !untouched();
let _chose = false;   // rail tab pressed: a chosen view is written
if(typeof addEventListener === 'function') addEventListener('click', e => { if(e.target.closest?.('#railtab')) _chose = true; }, true);
const untouched = () => { try{ return !_chose && _example !== null && _read !== null && _read() === _example; }catch(e){ return false; } };

/* The source save, stricter than shouldPersist: a tap is not work. False while suppressed or `text` is the untouched
   example; once `text` differs, true for good (undoing back still saves). Without a `read`, as shouldPersist. */
export function shouldSaveSource(text){
  if(_suppress) return false;
  if(_adopted !== null && text === _adopted) return false;
  _adopted = null;
  if(_example !== null && text === _example) return false;
  _example = null;
  return true;
}

/* Load a default example on first run WITHOUT persisting it. The first pointer/key interaction re-enables URL writes;
   the source save also waits until the text differs. `read` returns the source text. Returns true. */
export function autoloadExample(load, read, examples){
  _suppress = true;
  const clear = () => { _suppress = false; };
  addEventListener('pointerdown', clear, {once: true, capture: true});
  addEventListener('keydown', clear, {once: true, capture: true});
  load();
  _read = read || null;
  _examples = examples || [];
  _example = read ? read() : null;
  return true;
}

/* The load-from-URL twin of autoloadExample: an example is not the reader's work however it arrived, and neither is a document that
   came from a link (`fromLink`) until the reader first changes it. `own` work is saved at once. It never suppresses URL writes. */
export function adoptExample(read, examples, fromLink = false, own = false){
  _read = _read || read;
  _examples = examples;
  try{ const now = read(); _adopted = !own && (fromLink || examples.includes(now)) ? now : null; _link = fromLink ? now : null; }catch(e){ _adopted = null; }
  if(fromLink && !_keep) import('./keep-draft.js').then(m => m.keepDraft, () => () => !note('Your earlier draft stays saved here. Edits to this linked document are kept only in its link.')).then(k => { _keep = k; if(_retry) rememberSource(..._retry.splice(0)); });
}

let _link = null, _held = false, _keep = null, _retry = null;
/* A link's first save keeps the earlier draft in Your work first (assets/keep-draft.js, loaded when the link arrives). */
function keepEarlierDraft(key, storage, text){
  let old = null; try{ old = storage.getItem(key); }catch(e){}
  if(!old || old === _link || _examples.includes(old)) return !(_link = null);
  if(!_keep) return !(_retry = [key, text, storage]);
  _link = null;
  return !(_held = !_keep(key, storage, old));
}

export {note, unreadableLink};
let _failed = false;
/* The save every text tool shares: unchanged examples and links are refused; a failed save is said once, and again only if it fails after working. */
export function rememberSource(key, text, storage){
  if(_held || !shouldSaveSource(text)) return false;
  try{
    // Privacy settings can deny the getter before any storage method runs.
    storage = storage || localStorage;
    if(_link !== null && !keepEarlierDraft(key, storage, text)) return false;
    saveTrackedWork(storage, key, text);
    _failed = false;
    return true;
  }catch(e){
    if(!_failed){ _failed = true; note('This browser cannot keep the draft. Export the source to keep a copy.'); }
    return false;
  }
}
/* An example picked from File > Examples is adopted the same way (bubble phase: the menu has already loaded it). */
if(typeof addEventListener === 'function') addEventListener('click', e => {
  if(e.target.closest?.('[data-shell-examples-list] button') && _read) try{ const now = _read(); if(_examples.includes(now)) _adopted = now; }catch(err){}
});
