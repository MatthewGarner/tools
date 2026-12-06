/* The assistant round trip on a tool with a DSL.md section: what File > Copy syntax for an assistant and Paste source do,
   a fenced answer pasted over the whole document, and the unread-source line. See assistant-paste.js and
   assistant-unread.js. `tool` is the DSL.md section; `reset` is the page's "new document" step, where it has one; `unreadLines` is, for a tool whose
   parser reads prose as something (Bets, Map), the function from source to the numbers of the lines it made nothing of: such a page
   also tells `warns` 'warnings-rendered' each time it draws, because with no warning in the list nothing else moves. */
import {offer} from './recent-ui.js';

export function mountAssistantItems({tool, editor, warns = document.getElementById('warns'), reset, copyOnly = false, unreadLines}){
  if(copyOnly) return mountCopyOnly(tool);   // Rank: a table goes into the page's own paste box, so there is no source to paste into
  let copy, paste, unread;
  const loadCopy = () => (copy ||= import('./assistant-copy.js')), loadPaste = () => (paste ||= import('./assistant-paste.js'));
  const failed = () => { document.querySelector('.tool-status').textContent = 'Could not load that. Reload and try again.'; };
  document.querySelector('[data-shell-file]').addEventListener('toggle', e => e.target.open && (loadCopy().catch(() => {}), loadPaste().catch(() => {})));
  offer({items: {
    'copy-syntax': () => loadCopy().then(m => m.copyBrief(tool), failed),
    'paste-source': () => {   // readText() is called inside the click and handed on
      const read = navigator.clipboard?.readText ? navigator.clipboard.readText() : Promise.reject();
      read.catch(() => {});
      loadPaste().then(m => m.pasteSource({tool, editor, read, reset, unreadLines}), failed);
    },
  }});
  editor.view.dom.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text/plain'), {doc, selection: {main}} = editor.view.state;
    if(!/```|~~~/.test(text || '') || (doc.length && (main.from || main.to < doc.length))) return;
    e.preventDefault(); e.stopPropagation();
    loadPaste().then(m => m.pasteOverAll(editor, text, reset), () => editor.setText(text));
  }, true);
  const note = () => unread.then(m => m.syncUnreadNote({tool, warns, getText: editor.getText, unreadLines}), () => { unread = null; });
  const wake = () => { if(unread) note(); else if(warns.children.length || unreadLines){ unread = import('./assistant-unread.js'); note(); } };
  if(warns) new MutationObserver(wake).observe(warns, {childList: true});
  if(warns && unreadLines) warns.addEventListener('warnings-rendered', wake);
}

/* Copy syntax for an assistant and nothing else: the page has no text source (assistant-target.js TABLE_TOOLS). */
function mountCopyOnly(tool){
  let copy;
  const load = () => (copy ||= import('./assistant-copy.js'));
  document.querySelector('[data-shell-file]').addEventListener('toggle', e => e.target.open && load().catch(() => {}));
  offer({items: {'copy-syntax': () => load().then(m => m.copyBrief(tool), () => { document.querySelector('.tool-status').textContent = 'Could not load that. Reload and try again.'; })}});
}
