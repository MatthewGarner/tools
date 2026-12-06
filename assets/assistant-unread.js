/* The line above a tool's warnings when most of the source was not read as that tool's syntax: a foreign document was
   pasted (a Markdown note into Case). It points at File > Copy syntax for an assistant. It is not a warning and is
   never inside the warnings list, so no warning count includes it. Loaded the first time the page lists a warning
   (assistant-items.js); the test itself is pure (unread-source.js).
   A page whose warnings list is out of sight on a phone (Gauge) shows the same warnings in a block marked
   data-warnings-mirror; the line goes there too, as the last thing in the block, so it can be seen where the warnings are. */
import {mostlyUnread, UNREAD, UNREAD_NOTE} from './unread-source.js';
import {assistantTarget} from './assistant-target.js';

export function syncUnreadNote({tool, warns, getText, unreadLines}){
  let note = warns.previousElementSibling?.matches('[data-unread-note]') ? warns.previousElementSibling : null;
  const warnings = [...warns.children].map(li => li.textContent), measure = unreadLines ?? UNREAD[tool];
  const unread = measure && (warnings.length || unreadLines) && mostlyUnread(getText(), warnings, measure);
  const mirrors = [...document.querySelectorAll('[data-warnings-mirror]')];
  if(!unread){ note?.remove(); mirrors.forEach(m => m.querySelector('[data-unread-mirror]')?.remove()); return; }
  const words = UNREAD_NOTE(assistantTarget(tool)?.name ?? '');
  if(!note){
    note = document.createElement('p');
    note.setAttribute('data-unread-note', '');
    warns.before(note);
  }
  note.textContent = words;
  for(const m of mirrors){
    let copy = m.querySelector('[data-unread-mirror]');
    if(!copy){ copy = document.createElement('p'); copy.setAttribute('data-unread-mirror', ''); m.append(copy); }
    copy.textContent = words;
  }
}
