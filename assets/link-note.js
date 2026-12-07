/* A line in the shared status note, queued on the row for tool-shell.js to drain (the shell may load after the page). */
export function note(text){
  try{
    const row = document.querySelector('[data-shell-row]');
    if(!row) return false;
    (row.shellOffers ??= []).push({note: text});
    row.dispatchEvent(new Event('shell-offer'));
    return true;
  }catch(e){ return false; }
}
/* The fragment when it is meant as a link to a document, '' when it names a place on the page or is empty. */
export function linkFragment(hash = location.hash){
  const h = String(hash).replace(/^#/, '');
  if(!h || h === 'recent-work') return '';
  try{ if(document.getElementById(decodeURIComponent(h))) return ''; }catch(e){}
  return h;
}
/* A link that names no document the page can read: say so; the page shows the saved draft if any, else an example. */
export function unreadableLink(shownDraft){
  if(!linkFragment()) return false;
  note('This link could not be read, so ' + (shownDraft ? 'your saved draft is shown.' : 'an example is shown.'));
  return true;
}
