/* The line above a tool's warnings when most of the source was not read as that tool's syntax: a foreign document was
   pasted (a Markdown note into Case). It points at File > Copy syntax for an assistant. It is not a warning and is
   never inside the warnings list, so no warning count includes it. Loaded the first time the page lists a warning
   (assistant-items.js); the test itself is pure (unread-source.js). */
import {mostlyUnread, UNREAD, UNREAD_NOTE} from './unread-source.js';
import {assistantTarget} from './assistant-target.js';

export function syncUnreadNote({tool, warns, getText}){
  let note = warns.previousElementSibling?.matches('[data-unread-note]') ? warns.previousElementSibling : null;
  const warnings = [...warns.children].map(li => li.textContent);
  const unread = UNREAD[tool] && warnings.length && mostlyUnread(getText(), warnings, UNREAD[tool]);
  if(!unread){ note?.remove(); return; }
  if(!note){
    note = document.createElement('p');
    note.setAttribute('data-unread-note', '');
    note.style.cssText = 'margin:8px 0 0;font-size:12.5px;color:var(--ink)';
    warns.before(note);
  }
  note.textContent = UNREAD_NOTE(assistantTarget(tool)?.name ?? '');
}
