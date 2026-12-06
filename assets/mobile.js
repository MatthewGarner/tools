/* Shared first-run helper: hash-safe auto-load of a default example, so every tool
   greets you with something rendered instead of a blank stage — on desktop and phone.
   One tool per page → a module singleton is correct. See
   docs/superpowers/specs/2026-07-08-mobile-experience-design.md §hash-safety. */

let _suppress = false;
let _example = null;   // the auto-loaded source text while it is still unedited, else null
let _read = null;      // the page's reader of its current source (or state), as passed to autoloadExample
/* Tools guard their writeHashState writes with this so an auto-loaded example never
   rewrites a blank URL. Writes are debounced ~400ms; a one-shot flag cleared on the
   first genuine interaction is race-free (the guarded write is skipped until then). */
export const shouldPersist = () => !_suppress && !untouched();
/* True while the source is still the auto-loaded example: a tap that only re-renders must not write a URL that a reload would save as work. No reader: interaction-only. */
const untouched = () => { try{ return _example !== null && _read !== null && _read() === _example; }catch(e){ return false; } };

/* Guards the source save to localStorage, which is stricter than shouldPersist: an
   interaction alone (a tap, a rotation) does not make the example the reader's work.
   It returns false while suppressed and while `text` is still exactly the auto-loaded
   example. The first time `text` differs, the example is forgotten and it returns true
   from then on, so editing and undoing back to the example still saves. Without a
   `read` function passed to autoloadExample it behaves as shouldPersist. */
export function shouldSaveSource(text){
  if(_suppress) return false;
  if(_example !== null && text === _example) return false;
  _example = null;
  return true;
}

/* Render a default example (via `load`) on first run WITHOUT persisting to the URL or
   localStorage. The first real pointer/key interaction re-enables URL persistence; the
   source save additionally waits until the text differs from the example. `read`
   returns the current source text, read right after `load` to record the example.
   Always returns true (the caller then skips its normal empty render). */
export function autoloadExample(load, read){
  _suppress = true;
  const clear = () => { _suppress = false; };
  addEventListener('pointerdown', clear, {once: true, capture: true});
  addEventListener('keydown', clear, {once: true, capture: true});
  load();
  _read = read || null;
  _example = read ? read() : null;
  return true;
}
