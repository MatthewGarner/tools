/* The palette half of the Appearance menu: eight swatches, three custom colours, and a line that says when the contrast
   guard moved a custom ink or accent. Fetched the first time the menu opens. Every choice is a source edit (setText, then
   refresh), so undo and the share link treat it like any other setting. */
import {SCHEME_NAMES} from '../assets/palette-names.js';
import {SCHEMES, schemeColors, schemeRoles} from '../assets/chapter-schemes.js';
import {luminance} from '../assets/chapter-colors.js';
import {setConfigKey} from './edit-targets.js';

const CUSTOM = [['paper', 'Paper'], ['ink', 'Ink'], ['accent', 'Accent']];
const CSS = `
.pal-set{display:grid;gap:8px}
.pal-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pal-swatch{position:relative;display:block}
.pal-face{display:flex;align-items:center;gap:8px;min-height:44px;padding:6px 10px;border:1px solid var(--border);font:500 14px/1.2 var(--ui);cursor:pointer;box-sizing:border-box}
.pal-dot{flex:none;width:12px;height:12px}
.pal-swatch input:checked~.pal-face{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.pal-swatch input:checked~.pal-face::after{content:"\\2713";margin-left:auto}
.pal-swatch input:focus-visible~.pal-face{outline:2px solid var(--accent);outline-offset:2px}
.pal-custom .chapter-setting{min-height:44px}
.pal-custom input[type=color]{font-size:16px}
.pal-set>.action-menu-label{margin-inline:0}
.pal-custom{margin-top:6px}
.pal-custom .pal-back{justify-content:center;width:100%;min-height:44px;border:1px solid var(--border)}
.pal-custom .pal-back[hidden]{display:none}
.pal-note{margin:0;font-size:13px;line-height:1.4;color:var(--muted)}
.pal-note:empty{display:none}
`;
const title = name => name[0].toUpperCase() + name.slice(1);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for(const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
};

export function mountAppearance(root, {editor, refresh, isDark}){
  const getText = () => editor.getText(), write = text => { editor.setText(text); refresh(); };
  document.head.append(el('style', {id: 'palette-menu-css'}, CSS));
  const swatches = SCHEME_NAMES.map(name => {
    const input = el('input', {type: 'radio', name: 'roadmap-palette', value: name, class: 'sr-only'});
    const face = el('span', {class: 'pal-face'}, el('i', {class: 'pal-dot'}), title(name));
    input.addEventListener('change', () => {
      let text = getText();
      for(const [key] of CUSTOM) text = setConfigKey(text, key, '');
      write(setConfigKey(text, 'palette', name));
    });
    return {name, input, face, label: el('label', {class: 'pal-swatch'}, input, face)};
  });
  const inputs = CUSTOM.map(([key, label]) => {
    const input = el('input', {type: 'color', id: 'palette-' + key});
    input.addEventListener('change', () => write(setConfigKey(getText(), key, input.value)));
    return {key, input, row: el('label', {class: 'chapter-setting'}, label, input)};
  });
  const back = el('button', {type: 'button', class: 'btn pal-back', hidden: ''}, 'Back to palette');
  back.addEventListener('click', () => {
    let text = getText();
    for(const [key] of CUSTOM) text = setConfigKey(text, key, '');
    write(text);
  });
  const note = el('p', {class: 'pal-note', role: 'status', 'aria-live': 'polite'});
  root.replaceChildren(
    el('div', {class: 'pal-set'}, el('span', {class: 'action-menu-label', id: 'palette-label'}, 'Palette'),
      el('div', {class: 'pal-grid', role: 'radiogroup', 'aria-labelledby': 'palette-label'}, ...swatches.map(s => s.label))),
    el('div', {class: 'pal-set pal-custom'}, el('span', {class: 'action-menu-label'}, 'Custom'), ...inputs.map(i => i.row), back, note));

  /* what the guard changed, in words: a custom colour the page had to move to keep text readable on this paper */
  const moved = (name, was, now) => was && now.toLowerCase() !== was.toLowerCase()
    ? name + (luminance(now) < luminance(was) ? ' darkened' : ' lightened') : '';
  return function sync(model){
    const dark = isDark(), form = dark ? 1 : 0, custom = CUSTOM.some(([key]) => model[key]);
    for(const {name, input, face} of swatches){
      const [paper, ink, accent] = SCHEMES[name][form];
      input.checked = !custom && model.palette === name;
      face.style.background = paper; face.style.color = ink;
      face.firstChild.style.background = accent;
    }
    const roles = schemeRoles(model, dark), C = schemeColors(model, {dark});
    const shown = {paper: roles.paper, ink: C.ink, accent: roles.accent};
    for(const {key, input} of inputs) if(document.activeElement !== input) input.value = shown[key].toLowerCase();
    back.hidden = !custom;
    const said = [moved('Ink', model.ink, C.ink), moved('Accent', model.accent, C.accent)].filter(Boolean);
    note.textContent = said.length ? said.join(' and ') + ' to stay readable on this paper.' : '';
  };
}
