/* "Paste source": File > Paste source puts an assistant's answer into the editor, and a paste over the whole document
   does the same cleaning for a fenced answer. Loaded on first use, and again when the File menu opens so the module
   is ready by the click (assistant-items.js).
   The clipboard is read inside the click: assistant-items.js starts readText() there and hands the promise over, so
   Safari keeps the click's activation while this module loads. If reading is refused or unsupported (Firefox, a
   denied permission) the text goes in a box to paste into by hand, the sibling of Share's copy box (copyDialog). */
import {cleanSource, stripFence, INDENTED} from './source-clean.js';

const NOTHING = 'Nothing to paste. Copy the source first.';
const lineCount = text => text.replace(/\n$/, '').split('\n').length;

/* One undoable change that replaces the whole document. Sets the status line, which names the warnings once the
   page has re-read the new source (the page lists them in #warns, so the count is what the person sees). */
function replaceAll(editor, cleaned, reset){
  const status = document.querySelector('.tool-status'), warns = document.getElementById('warns');
  const {view} = editor, n = lineCount(cleaned);
  reset?.();
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: cleaned}, userEvent: 'input.complete'});
  const message = `Source replaced (${n} line${n === 1 ? '' : 's'}). Undo brings the last one back.`;
  status.textContent = message;
  if(!warns) return;
  /* the page re-reads the source after a short pause, and some pages solve in a worker afterwards: wait for the list
     to stop changing (a quiet quarter of a second, three seconds at most), then say how many warnings are left */
  let quiet, cap;
  const finish = () => {
    clearTimeout(quiet); clearTimeout(cap); observer.disconnect();
    const count = warns.children.length;
    if(count && status.textContent === message)
      status.textContent = `${message} ${count} warning${count === 1 ? '' : 's'} below the editor.`;
  };
  const observer = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(finish, 250); });
  observer.observe(warns, {childList: true});
  quiet = setTimeout(finish, 700); cap = setTimeout(finish, 3000);
}

/* the text from the clipboard (or the box), cleaned for this tool, into the editor; false when there was nothing */
function apply(editor, tool, text, reset){
  const cleaned = cleanSource(text, {tabs: INDENTED.has(tool)});
  if(!cleaned.trim()){ document.querySelector('.tool-status').textContent = NOTHING; return false; }
  replaceAll(editor, cleaned, reset);
  return true;
}

function pasteDialog({tool, editor, button, reset}){
  const d = document.createElement('dialog'), h = document.createElement('h2'), f = document.createElement('label'),
    t = document.createElement('textarea'), row = document.createElement('div'), go = document.createElement('button'), no = document.createElement('button');
  d.className = 'model-link-dialog'; d.setAttribute('aria-label', 'Paste source');
  h.textContent = 'Paste source'; f.textContent = 'Paste the source here'; t.rows = 8;
  go.type = no.type = 'button'; go.className = no.className = 'btn'; go.textContent = 'Replace source'; no.textContent = 'Cancel';
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  f.append(t); row.append(go, no); d.append(h, f, row); document.body.append(d);
  no.addEventListener('click', () => d.close());
  go.addEventListener('click', () => { apply(editor, tool, t.value, reset); d.close(); });
  d.addEventListener('close', () => { d.remove(); button.focus(); });
  d.showModal(); t.focus();
}

/* `read` is the clipboard.readText() promise the click started (rejected when reading is not possible); `reset` is the
   page's own "a new document" step (drop a selection that no longer exists), the one Examples and New run */
export async function pasteSource({tool, editor, read, reset}){
  const status = document.querySelector('.tool-status'), button = document.querySelector('[data-shell-file] summary');
  status.textContent = '';
  let text;
  try{ text = await read; }
  catch{ pasteDialog({tool, editor, button, reset}); return; }
  if(typeof text !== 'string' || !text.trim()){ status.textContent = NOTHING; return; }
  apply(editor, tool, text, reset);
}

/* a paste over the whole document (or into an empty one): a fenced answer arrives as its source. Anywhere else the
   text goes in exactly as typed. Called by assistant-items.js, which has already decided the paste covers it all. */
export function pasteOverAll(editor, text, reset){
  const {view} = editor;
  reset?.();
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: stripFence(text.replace(/\r\n?/g, '\n'))},
    userEvent: 'input.paste', scrollIntoView: true});
}
