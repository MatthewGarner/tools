/* "Copy syntax for an assistant": fetch DSL.md, build the brief for one tool (assistant-brief.js) and put it on
   the clipboard. Loaded on first use, and again when the File menu opens so the module is ready by the click.
   clipboard.write is called inside the click and handed a promise for the text, so Safari keeps the click's
   activation while DSL.md loads (the Copy PNG pattern in exports.js). If the clipboard refuses, the text goes
   in a box to copy by hand (copyDialog, the same fallback as Share). */
import {assistantBrief} from './assistant-brief.js';
import {assistantTarget} from './assistant-target.js';
import {copyDialog} from './model-link.js';

/* `tool` is the tool's section in DSL.md; its name and address come from the suite catalogue (assistant-target.js).
   /DSL.md is served, and precached for offline use, on both origins. */
export function copyBrief(tool){
  const {name, url, table} = assistantTarget(tool);
  const status = document.querySelector('.tool-status'), button = document.querySelector('[data-shell-file] summary');
  const title = 'Copy syntax for an assistant';
  const text = (async () => {
    const response = await fetch('/DSL.md');
    if(!response.ok) throw new Error('DSL.md ' + response.status);
    const brief = assistantBrief(await response.text(), {tool, name, url, table});
    if(!brief) throw new Error('no section for ' + tool);
    return brief;
  })();
  text.catch(() => {});
  const done = () => { status.textContent = table
    ? `Syntax copied. Paste it into your assistant, then your material under it. Paste its table into ${name}'s Paste from spreadsheet box, in Pounds and weeks mode.`
    : 'Syntax copied. Paste it into your assistant, then your material under it. Its answer comes back with File > Paste source.'; };
  const blocked = async () => {
    let brief;
    try{ brief = await text; }
    catch{ status.textContent = 'The tool cannot load the syntax reference. Check your connection and try again.'; return; }
    status.textContent = 'Copy blocked. Select the text in the box and copy it.';
    copyDialog({title, label: 'Select and copy this text', text: brief, button});
  };
  status.textContent = '';
  try{
    if(navigator.clipboard?.write && window.ClipboardItem)
      navigator.clipboard.write([new ClipboardItem({'text/plain': text.then(t => new Blob([t], {type: 'text/plain'}))})]).then(done, blocked);
    else if(navigator.clipboard?.writeText) text.then(t => navigator.clipboard.writeText(t)).then(done, blocked);
    else blocked();
  }catch{ blocked(); }
}
