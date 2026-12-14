/* The assistant round trip on a tool with a DSL.md section: what File > Copy syntax for an assistant and Paste source do,
   a fenced answer pasted over the whole document, and the unread-source line. See assistant-paste.js and
   assistant-unread.js. Tools with unreadLines return a render callback for
   the parsed revision. A paste preview still parses its own incoming text. */
import {offer} from './recent-ui.js';

export function mountAssistantItems({tool, editor, pasteHost, loadEditor = () => editor, warns = document.getElementById('warns'), reset, copyOnly = false, parse, unreadLines: linesFromModel, unreadWarnings}){
  if(copyOnly) return mountCopyOnly(tool);   // Rank: a table goes into the page's own paste box, so there is no source to paste into
  let copy, paste, unread;
  const unreadLines = linesFromModel && (source => linesFromModel(parse(source)));
  const loadCopy = () => (copy ||= import('./assistant-copy.js')), loadPaste = () => (paste ||= import('./assistant-paste.js'));
  const failed = () => { document.querySelector('.tool-status').textContent = 'The tool cannot load that. Reload and try again.'; };
  document.querySelector('[data-shell-file]').addEventListener('toggle', e => e.target.open && (loadCopy().catch(() => {}), loadPaste().catch(() => {})));
  offer({items: {
    'copy-syntax': () => loadCopy().then(m => m.copyBrief(tool), failed),
    'paste-source': () => {   // readText() is called inside the click and handed on
      const read = navigator.clipboard?.readText ? navigator.clipboard.readText() : Promise.reject();
      read.catch(() => {});
      Promise.all([loadPaste(), loadEditor()]).then(([m, active]) => m.pasteSource({tool, editor:active, read, reset, unreadLines, unreadWarnings}), failed);
    },
  }});
  (pasteHost || editor.view.dom).addEventListener('paste', e => {
    if(!editor.view) return;
    const text = e.clipboardData?.getData('text/plain'), {doc, selection: {main}} = editor.view.state;
    if(!/```|~~~/.test(text || '') || (doc.length && (main.from || main.to < doc.length))) return;
    e.preventDefault(); e.stopPropagation();
    loadPaste().then(m => m.pasteOverAll(editor, text, reset), () => editor.setText(text));
  }, true);
  if(!warns) return;
  let revision = 0;
  function update(source, model){
    const turn = ++revision;
    (unread ||= import('./assistant-unread.js')).then(m => {
      if(turn !== revision || source !== editor.getText()) return;
      m.syncUnreadNote({tool, warns, source, unreadWarnings,
        unreadLines: linesFromModel && (() => linesFromModel(model))});
    }, () => { unread = null; });
  }
  if(linesFromModel) return update;
  new MutationObserver(() => {
    if(unread || warns.children.length || unreadWarnings) update(editor.getText());
  }).observe(warns, {childList: true});
}

/* Copy syntax for an assistant and nothing else: the page has no text source (assistant-target.js TABLE_TOOLS). */
function mountCopyOnly(tool){
  let copy;
  const load = () => (copy ||= import('./assistant-copy.js'));
  document.querySelector('[data-shell-file]').addEventListener('toggle', e => e.target.open && load().catch(() => {}));
  offer({items: {'copy-syntax': () => load().then(m => m.copyBrief(tool), () => { document.querySelector('.tool-status').textContent = 'The tool cannot load that. Reload and try again.'; })}});
}
