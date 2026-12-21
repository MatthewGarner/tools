/* One source edit per typeface or palette change. House is the shared default.
   A tool may choose whether to spell out palette: house when switching back. */
import {fitDisclosure} from './popover-focus.js';
import {typography, typeKeys, setTypeface} from './typography.js';
import {SCHEME_NAMES} from './palette-names.js';
import {SCHEMES, luminance, chosen, schemeRoles} from './schemes.js';

const CUSTOM = [['paper', 'Paper'], ['ink', 'Ink'], ['accent', 'Accent']];
const CSS = `
#appearance>:is(.action-menu,.appearance-menu){box-sizing:border-box;width:min(320px,calc(100vw - 28px));min-width:0;max-height:min(65dvh,650px);overflow-y:auto;overscroll-behavior:contain;padding:14px;gap:12px}
.pal-type{display:grid;gap:6px;margin-bottom:14px}
.pal-type .pal-type-row{display:grid;grid-template-columns:68px minmax(0,1fr);align-items:center;gap:6px;margin:0;color:var(--ink);font:500 14px/1.2 var(--ui)}
.pal-type .pal-type-row input{box-sizing:border-box;color:var(--ink);background:var(--bg);border:1px solid var(--border);font:400 16px/1.3 var(--ui);border-radius:0;margin:0;padding:8px;min-height:44px;width:100%;min-width:0}
.pal-type input::placeholder{opacity:1;color:var(--muted)}
.pal-type button.pal-reset{min-height:44px;color:var(--accent);border:0;background:transparent;text-align:start;cursor:pointer;padding:0;font:600 14px/1.3 var(--ui)}
.pal-type button.pal-reset[hidden]{display:none}
.pal-type [aria-invalid=true]{outline:2px solid var(--err)}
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
.pal-note,.pal-type-note{margin:0;font-size:13px;line-height:1.4;color:var(--muted)}
.pal-note:empty,.pal-type-note:empty{display:none}
`;
const title = name => name[0].toUpperCase() + name.slice(1);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for(const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
};

const ensureCSS = (root = document) => {
  if(!root.getElementById('palette-menu-css')) (root.head || root).append(el('style', {id: 'palette-menu-css'}, CSS));
};
let listId = 0;

// The host owns state and undo. One committed field is one change, and
// resetting all three is one change too. No font discovery or network requests.
export function mountTypefaces({getType, setType, styleRoot}){
  ensureCSS(styleRoot);
  const options = el('datalist', {id: 'local-families-' + ++listId},
    ...['Instrument Serif', 'DM Sans', 'Georgia', 'Arial', 'Verdana', 'Courier New', 'system-ui', 'monospace'].map(value => el('option', {value})));
  const error = el('p', {class:'pal-type-note', role:'status'});
  const reset = el('button', {type:'button', class:'pal-reset'}, 'Reset typefaces');
  const labels = {'display-font':'Display', 'body-font':'Body', 'number-font':'Numbers'};
  const fields = typeKeys.map(key => {
    const input = el('input', {type:'text', 'data-typeface':key, name:key, autocomplete:'off', spellcheck:'false', list:options.id});
    input.addEventListener('input', () => input.setCustomValidity(''));
    input.addEventListener('keydown', e => {
      if(e.key === 'Enter' && !e.isComposing){ e.preventDefault(); input.blur(); }
      if(e.key === 'Escape'){ input.value = getType()?.[key] || ''; }
    });
    input.addEventListener('change', () => {
      const value = input.value.trim(), next = {...getType()};
      try { setTypeface('',key,value); }
      catch(e){ input.setCustomValidity(e.message); input.setAttribute('aria-invalid','true'); error.textContent = e.message; return; }
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      error.textContent = '';
      if(value) next[key] = value;
      else delete next[key];
      setType(next,key);
      sync();
    });
    return {key, input, row:el('label', {class:'pal-type-row'}, labels[key],input)};
  });
  const node = el('div', {class:'pal-type'}, el('span', {class:'pal-label'}, 'Typefaces'),
    ...fields.map(f=>f.row), options, el('p',{class:'pal-type-note'},'Enter a font installed on this device. Other devices use a fallback if it’s missing.'), error, reset);
  reset.addEventListener('click', () => {
    setType({});
    sync();
    fields[0].input.focus();
  });
  function sync(){
    const type = getType() || {};
    const names = {'display-font':'Instrument Serif', 'body-font':'DM Sans', 'number-font':type['body-font'] || 'DM Sans'};
    reset.hidden = !typeKeys.some(key => type[key]) && !type.warnings?.length;
    error.textContent = type.warnings?.[0] || '';
    for(const {key,input} of fields){
      input.placeholder = names[key];
      if(!input.matches(':focus')){
        input.setCustomValidity('');
        input.removeAttribute('aria-invalid');
        input.value = type[key] || '';
      }
    }
  }
  sync();
  return {node,sync};
}

export function mountAppearance(root, {editor, refresh, isDark, setKey, colors, pageDefault = false}){
  const getText = () => editor.getText(), write = text => { editor.setText(text); refresh(); };
  const clear = (text, keys) => keys.reduce((t, key) => setKey(t, key, ''), text);
  let currentModel;
  // Keep the original Chapter/DM Sans DSL setting working through the same
  // Display field as portable type. A role directive overrides the preset.
  const plain = () => ['DM Sans','dm-sans'].includes(currentModel?.font);
  const typefaces = mountTypefaces({
    getType: () => {
      const type = typography(getText());
      if(plain()) type['display-font'] ||= 'DM Sans';
      return type;
    },
    setType: (type, key) => {
      const text = getText();
      const next = (key ? [key] : typeKeys).reduce((s,k) => {
        const value = type[k] || '';
        if(k === 'display-font' && currentModel?.font){
          if(!value && plain()) s = setKey(s,'font',currentModel.font==='dm-sans'?'chapter':'Chapter');
          if(value === 'DM Sans' && !typography(s)[k]) return setKey(s,'font',currentModel.font==='chapter'?'dm-sans':'DM Sans');
        }
        return setTypeface(s,k,value);
      }, text);
      if(next !== text) write(next);
    },
  });
  const swatches = SCHEME_NAMES.map(name => {
    const input = el('input', {type: 'radio', name: 'tool-palette', value: name, class: 'sr-only'});
    const face = el('span', {class: 'pal-face'}, el('i', {class: 'pal-dot'}), title(name));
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
  root.replaceChildren(typefaces.node,
    el('div', {class: 'pal-set'}, el('span', {class: 'pal-label', id: 'palette-label'}, 'Palette'),
      el('div', {class: 'pal-grid', role: 'radiogroup', 'aria-labelledby': 'palette-label'}, ...swatches.map(s => s.label))),
    el('div', {class: 'pal-set pal-custom'}, el('span', {class: 'pal-label'}, 'Custom'), ...inputs.map(i => i.row), back, note));

  const menu = root.parentElement, disclosure = root.closest('details');
  if(disclosure){
    const fit = () => {
      if(!disclosure.open) return;
      const button = disclosure.getBoundingClientRect();
      const below = innerHeight - button.bottom - 18, above = button.top - 18;
      const up = below < 280 && above > below;
      menu.style.top = up ? 'auto' : 'calc(100% + 6px)';
      menu.style.bottom = up ? 'calc(100% + 6px)' : 'auto';
      menu.style.maxHeight = Math.max(160, Math.min(650, up ? above : below)) + 'px';
      fitDisclosure(menu);
    };
    disclosure.addEventListener('toggle',fit);
    window.addEventListener('resize',fit);
    fit();
  }

  /* what the guard changed, in words: a custom colour the page had to move to keep text readable on this paper */
  const moved = (name, was, now) => was && now.toLowerCase() !== was.toLowerCase()
    ? name + (luminance(now) < luminance(was) ? ' darkened' : ' lightened') : '';
  return function sync(model){
    currentModel = model;
    typefaces.sync();
    const dark = isDark(), form = dark ? 1 : 0, custom = CUSTOM.some(([key]) => model[key]);
    const current = !chosen(model) ? 'house' : SCHEMES[model.palette] ? model.palette : null;
    for(const {name, input, face} of swatches){
      const [paper, ink, accent] = SCHEMES[name][form];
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
