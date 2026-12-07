/* A page the reader has not touched writes nothing to the URL. Call this at every render, before scheduling the write:
   the first call records the booted state (false), and it turns true only once a state differs from it, then stays true
   so that changing a value back still updates the link. It must run at render time, not inside the debounced timer, or a
   change made within the debounce window of the first render would be taken for the booted state.
   Its own module (not series.js) so only the pages that use it carry it. */
export function stateChangedFromBoot(){
  let boot = null, dirty = false;
  return obj => {
    const key = JSON.stringify(obj);
    if(boot === null) boot = key;
    else if(key !== boot) dirty = true;
    return dirty;
  };
}

/* A link that carries a hash but decodes to nothing (damaged, cut short, or naming something the
   page does not have) opens the default state; say so once in the page's status line. */
export const UNREADABLE_LINK = 'The tool cannot read this link, so it shows the default.';
export function noteUnreadableLink(decoded){
  if(decoded !== null || typeof location === 'undefined' || location.hash.length <= 1) return;
  const status = document.querySelector('.tool-status');
  if(status) status.textContent = UNREADABLE_LINK;
}
