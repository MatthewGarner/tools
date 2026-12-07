/* Shared first-run helper: hash-safe auto-load of a default example, so every tool
   greets you with something rendered instead of a blank stage — on desktop and phone.
   One tool per page → a module singleton is correct. See
   docs/superpowers/specs/2026-07-08-mobile-experience-design.md §hash-safety. */

import {saveTrackedWork} from './work-metadata.js';
import {note, unreadableLink} from './link-note.js';

let _suppress = false;
let _example = null;   // the auto-loaded source text while it is still unedited, else null
let _read = null;
let _examples = [];   // the examples the tool offers, so a menu pick is adopted only when one of them was loaded
let _adopted = null;   // an example handed to the page (a link, a menu pick) and not yet changed by the reader
/* Tools guard their writeHashState writes with this so an auto-loaded example never
   rewrites a blank URL. Writes are debounced ~400ms; a one-shot flag cleared on the
   first genuine interaction is race-free (the guarded write is skipped until then). */
export const shouldPersist = () => !_suppress && !untouched();
let _chose = false;   // rail tab pressed: a chosen view is written
if(typeof addEventListener === 'function') addEventListener('click', e => { if(e.target.closest?.('#railtab')) _chose = true; }, true);
const untouched = () => { try{ return !_chose && _example !== null && _read !== null && _read() === _example; }catch(e){ return false; } };

/* Guards the source save to localStorage, which is stricter than shouldPersist: an
   interaction alone (a tap, a rotation) does not make the example the reader's work.
   It returns false while suppressed and while `text` is still exactly the auto-loaded
   example. The first time `text` differs, the example is forgotten and it returns true
   from then on, so editing and undoing back to the example still saves. Without a
   `read` function passed to autoloadExample it behaves as shouldPersist. */
export function shouldSaveSource(text){
  if(_suppress) return false;
  if(_adopted !== null && text === _adopted) return false;
  _adopted = null;
  if(_example !== null && text === _example) return false;
  _example = null;
  return true;
}

/* Render a default example (via `load`) on first run WITHOUT persisting to the URL or
   localStorage. The first real pointer/key interaction re-enables URL persistence; the
   source save additionally waits until the text differs from the example. `read`
   returns the current source text, read right after `load` to record the example.
   Always returns true (the caller then skips its normal empty render). */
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
   came from a link (`fromLink`) until the reader first changes it. It never suppresses URL writes. */
export function adoptExample(read, examples, fromLink = false){
  _read = _read || read;
  _examples = examples;
  try{ const now = read(); _adopted = fromLink || examples.includes(now) ? now : null; }catch(e){ _adopted = null; }
}

export {note, unreadableLink};
let _failed = false;
/* The save every text tool shares: unchanged examples and links are refused; a failed save is said once, and again only if it fails after working. */
export function rememberSource(key, text, storage){
  if(!shouldSaveSource(text)) return false;
  try{
    saveTrackedWork(storage || localStorage, key, text);
    _failed = false;
    return true;
  }catch(e){
    if(!_failed){ _failed = true; note('Could not keep this draft in this browser. Export the source to keep a copy.'); }
    return false;
  }
}
/* An example picked from File > Examples is adopted the same way (bubble phase: the menu has already loaded it). */
if(typeof addEventListener === 'function') addEventListener('click', e => {
  if(e.target.closest?.('[data-shell-examples-list] button') && _read) try{ const now = _read(); if(_examples.includes(now)) _adopted = now; }catch(err){}
});
