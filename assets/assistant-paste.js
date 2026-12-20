/* "Paste source": File > Paste source puts an assistant's answer into the editor, and a paste over the whole document
   does the same cleaning for a fenced answer. Loaded on first use, and again when the File menu opens so the module
   is ready by the click (assistant-items.js).
   The clipboard is read inside the click: assistant-items.js starts readText() there and hands the promise over, so
   Safari keeps the click's activation while this module loads. If reading is refused or unsupported (Firefox, a
   denied permission) the text goes in a box to paste into by hand, the sibling of Share's copy box (copyDialog). */
import {cleanSource, stripFence, INDENTED, noteFigure} from './source-clean.js';
import {pasteStatus} from './paste-status.js';
import {mostlyUnread, UNREAD, unreadMeasure} from './unread-source.js';
import {assistantTarget} from './assistant-target.js';

const NOTHING = 'Nothing to paste. Copy the source first.';
const lineCount = text => text.replace(/\n$/, '').split('\n').length;

const onScreen = el => {
  const r = el.getBoundingClientRect();
  return getComputedStyle(el).visibility !== 'hidden' && (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0) && r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth;
};
/* a page whose own list cannot be reached (Gauge on a phone: the source rail is collapsed and has no tab) may show the same
   warnings elsewhere and mark that block data-warnings-mirror; when it is on screen the list is visible for the status */
const listOnScreen = warns => onScreen(warns) || [...document.querySelectorAll('[data-warnings-mirror]')].some(onScreen);
/* a control the page calls for the source ("Edit source"), visible now; the
   chevron named "Toggle the editor panel" does not say "source", so a page with only that gets the plain wording */
const canOpenSource = () => [...document.querySelectorAll('#railtab, #editsource')].some(b => /source/i.test((b.getAttribute('aria-label') || '') + ' ' + b.textContent) && getComputedStyle(b).visibility !== 'hidden' && b.checkVisibility?.() !== false);

/* One undoable change that replaces the whole document. Sets the status line at once, then, when the page has re-read
   the new source (it lists its warnings in #warns, so the count is what the person sees), says how many warnings there
   are, whether the list is on screen, and whether most of the document was not read as this tool's syntax. */
function replaceAll(editor, tool, cleaned, unreadLines, unreadWarnings){
  const status = document.querySelector('.tool-status'), warns = document.getElementById('warns');
  const {view} = editor, lines = lineCount(cleaned);
  view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: cleaned}, userEvent: 'input.complete'});
  const first = pasteStatus({lines});
  status.textContent = first;
  if(!warns) return;
  /* some pages solve in a worker after the re-read: wait for the list to stop changing (a quiet quarter of a second,
     three seconds at most) */
  let quiet, cap;
  const finish = () => {
    clearTimeout(quiet); clearTimeout(cap); observer.disconnect();
    const texts = [...warns.children].map(li => li.textContent);
    const message = pasteStatus({lines, warnings: texts.length, listVisible: listOnScreen(warns), canOpen: canOpenSource(),
      unread: mostlyUnread(cleaned, texts, unreadMeasure(tool, unreadLines, unreadWarnings) ?? UNREAD[tool]), name: assistantTarget(tool)?.name ?? ''});
    if(status.textContent === first) status.textContent = message;
  };
  const observer = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(finish, 250); });
  observer.observe(warns, {childList: true});
  quiet = setTimeout(finish, 700); cap = setTimeout(finish, 3000);
}

/* the text from the clipboard (or the box), cleaned for this tool, into the editor; false when there was nothing */
async function apply(editor, tool, text, reset, unreadLines, unreadWarnings, overAll = false){
  const {view} = editor, before = view.state.doc;
  const status = document.querySelector('.tool-status');
  let figure;
  try{ figure = await noteFigure(text,tool); }
  catch(error){ status.textContent = error.message; return false; }
  if(view.state.doc !== before){ status.textContent = 'The source changed. Paste again to replace it.'; return false; }
  let cleaned = figure?.source ?? (overAll ? stripFence(text.replace(/\r\n?/g,'\n')) : cleanSource(text, {tabs: INDENTED.has(tool)}));
  if(!cleaned.trim()){ document.querySelector('.tool-status').textContent = NOTHING; return false; }
  // Only the receiving editor knows how to turn a fence view into a
  // body setting. Keep the whole paste, including that setting, undoable.
  const authored = reset?.(figure);
  if(figure?.view && typeof authored === 'string')cleaned = authored;
  if(overAll) view.dispatch({changes: {from: 0, to: before.length, insert: cleaned}, userEvent: 'input.paste', scrollIntoView: true});
  else replaceAll(editor, tool, cleaned, unreadLines, unreadWarnings);
  return true;
}

function pasteDialog({tool, editor, button, reset, unreadLines, unreadWarnings}){
  const d = document.createElement('dialog'), h = document.createElement('h2'), f = document.createElement('label'),
    t = document.createElement('textarea'), row = document.createElement('div'), go = document.createElement('button'), no = document.createElement('button');
  d.className = 'model-link-dialog'; d.setAttribute('aria-label', 'Paste source');
  h.textContent = 'Paste source'; f.textContent = 'Paste the source here'; t.rows = 8;
  go.type = no.type = 'button'; go.className = no.className = 'btn'; go.textContent = 'Replace source'; no.textContent = 'Cancel';
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  f.append(t); row.append(go, no); d.append(h, f, row); document.body.append(d);
  no.addEventListener('click', () => d.close());
  go.addEventListener('click', () => { apply(editor, tool, t.value, reset, unreadLines, unreadWarnings); d.close(); });
  d.addEventListener('close', () => { d.remove(); button.focus(); });
  d.showModal(); t.focus();
}

/* `read` is the clipboard.readText() promise the click started (rejected when reading is not possible); `reset` is the
   page's own "a new document" step (drop a selection that no longer exists), the one Examples and New run */
export async function pasteSource({tool, editor, read, reset, unreadLines, unreadWarnings}){
  const status = document.querySelector('.tool-status'), button = document.querySelector('[data-shell-file] summary');
  status.textContent = '';
  let text;
  try{ text = await read; }
  catch{ pasteDialog({tool, editor, button, reset, unreadLines, unreadWarnings}); return; }
  if(typeof text !== 'string' || !text.trim()){ status.textContent = NOTHING; return; }
  return apply(editor, tool, text, reset, unreadLines, unreadWarnings);
}

/* a paste over the whole document (or into an empty one): a fenced answer arrives as its source. Anywhere else the
   text goes in exactly as typed. Called by assistant-items.js, which has already decided the paste covers it all. */
export function pasteOverAll(editor, text, reset, tool){
  return apply(editor, tool, text, reset, null, null, true);
}
