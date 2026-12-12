/* The palette half of a tool's Appearance menu: eight swatches, three custom colours, and a note when the contrast guard
   moved a custom colour. Fetched when the menu first opens. Each choice is a source edit (setText, then refresh).
   setKey writes one setting line; colors(model, dark) is what the tool paints with. pageDefault true: unset shows as House,
   and House clears the colours. A name instead (Timeline, Case: 'Chapter') is a first swatch for the tool's own colours. */
import {SCHEME_NAMES} from './palette-names.js';
import {SCHEMES, luminance, chosen, schemeRoles} from './schemes.js';

const CUSTOM = [['paper', 'Paper'], ['ink', 'Ink'], ['accent', 'Accent']];
const CSS = `
#appearance>.action-menu{min-width:260px;padding:12px;gap:12px}
.pal-set{display:grid;gap:8px}
.pal-label{font:600 12px/1.3 var(--ui);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:0 0 6px;margin:2px 0 5px;border-bottom:1px solid var(--border)}
.pal-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pal-grid>.pal-swatch{position:relative;display:block;margin:0}
.pal-face{display:flex;align-items:center;gap:8px;min-height:44px;padding:6px 10px;border:1px solid var(--border);font:500 14px/1.2 var(--ui);cursor:pointer;box-sizing:border-box}
.pal-dot{flex:none;width:12px;height:12px}
.pal-swatch input:checked~.pal-face{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.pal-swatch input:checked~.pal-face::after{content:"\\2713";margin-left:auto}
.pal-swatch input:focus-visible~.pal-face{outline:2px solid var(--accent);outline-offset:2px}
.pal-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;font-size:14px;color:var(--muted)}
.pal-row input[type=color]{width:44px;height:44px;padding:3px;border:1px solid var(--border);background:transparent;cursor:pointer;font-size:16px}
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

export function mountAppearance(root, {editor, refresh, isDark, setKey, colors, pageDefault = false}){
  const getText = () => editor.getText(), write = text => { editor.setText(text); refresh(); };
  const clear = (text, keys) => keys.reduce((t, key) => setKey(t, key, ''), text);
  if(!document.getElementById('palette-menu-css')) document.head.append(el('style', {id: 'palette-menu-css'}, CSS));
  const own = typeof pageDefault == 'string' && pageDefault;
  const swatches = (own ? ['', ...SCHEME_NAMES] : SCHEME_NAMES).map(name => {
    const input = el('input', {type: 'radio', name: 'tool-palette', value: name, class: 'sr-only'});
    const face = el('span', {class: 'pal-face'}, el('i', {class: 'pal-dot'}), name ? title(name) : own);
    input.addEventListener('change', () => {
      const text = clear(getText(), CUSTOM.map(([key]) => key));
      write(setKey(text, 'palette', pageDefault === true && name === 'house' ? '' : name));
    });
    return {name, input, face, label: el('label', {class: 'pal-swatch'}, input, face)};
  });
  const inputs = CUSTOM.map(([key, label]) => {
    const input = el('input', {type: 'color', id: 'palette-' + key});
    input.addEventListener('change', () => write(setKey(getText(), key, input.value)));
    return {key, input, row: el('label', {class: 'pal-row'}, label, input)};
  });
  const back = el('button', {type: 'button', class: 'btn pal-back', hidden: ''}, 'Back to palette');
  back.addEventListener('click', () => write(clear(getText(), CUSTOM.map(([key]) => key))));
  const note = el('p', {class: 'pal-note', role: 'status', 'aria-live': 'polite'});
  root.replaceChildren(
    el('div', {class: 'pal-set'}, el('span', {class: 'pal-label', id: 'palette-label'}, 'Palette'),
      el('div', {class: 'pal-grid', role: 'radiogroup', 'aria-labelledby': 'palette-label'}, ...swatches.map(s => s.label))),
    el('div', {class: 'pal-set pal-custom'}, el('span', {class: 'pal-label'}, 'Custom'), ...inputs.map(i => i.row), back, note));

  /* what the guard changed, in words: a custom colour the page had to move to keep text readable on this paper */
  const moved = (name, was, now) => was && now.toLowerCase() !== was.toLowerCase()
    ? name + (luminance(now) < luminance(was) ? ' darkened' : ' lightened') : '';
  return function sync(model){
    const dark = isDark(), form = dark ? 1 : 0, custom = CUSTOM.some(([key]) => model[key]);
    const current = !chosen(model) ? (pageDefault === true ? 'house' : '') : SCHEMES[model.palette] ? model.palette : null, mine = own && colors({}, dark);
    for(const {name, input, face} of swatches){
      const [paper, ink, accent] = name ? SCHEMES[name][form] : [mine.bg, mine.ink, mine.accent];
      input.checked = !custom && current === name;
      face.style.background = paper; face.style.color = ink;
      face.firstChild.style.background = accent;
    }
    const C = colors(model, dark), R = chosen(model) ? schemeRoles(model, dark) : {paper: C.bg, accent: C.accent};
    const shown = {paper: R.paper, ink: C.ink, accent: R.accent};
    for(const {key, input} of inputs) if(document.activeElement !== input && /^#[0-9a-f]{6}$/i.test(shown[key] || '')) input.value = shown[key].toLowerCase();
    back.hidden = !custom;
    const said = [moved('Ink', model.ink, C.ink), moved('Accent', model.accent, C.accent)].filter(Boolean);
    note.textContent = said.length ? said.join(' and ') + ' to stay readable on this paper.' : '';
  };
}
