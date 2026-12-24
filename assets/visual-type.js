/* A calculator, workshop or demonstration has no figure source to put
   directives into. Keep its local reading preference out of the model,
   shared URL and saved work. Each page in this tab has its own choice. */
import {typeKeys, setTypeface, typography, faces} from './typography.js';

export function styleVisuals(type, setFaces){
  const family = faces(type), root = document.documentElement;
  setFaces?.(family);
  root.style.setProperty('--visual-body', family.sans);
  root.style.setProperty('--visual-display', family.serif);
  root.style.setProperty('--visual-number', family.number);
  // A heading's number keeps the heading's face until someone picks one for numbers.
  root.style.setProperty('--visual-heading-number', type?.['number-font'] ? family.number : family.serif);
  root.style.setProperty('--visual-weight', family.plain ? '650' : '400');
}

export function visualType({setFaces, redraw, toolbar, analysis = false, identifyValues} = {}){
  const key = 'tools:visual-type:' + location.pathname;
  let type = {}, storage = true;
  try { type = typography(sessionStorage.getItem(key) || ''); }
  catch { storage = false; }
  const apply = () => {
    styleVisuals(type, setFaces);
    identifyValues?.(!!type['number-font']);
  };
  apply();
  let panel;
  if(toolbar){
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'visual-type-button';
    button.textContent = 'Fonts…';
    button.setAttribute('aria-label', analysis ? 'Analysis fonts' : 'Figure fonts');
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', open);
    toolbar.append(button);
  }
  return open;

  async function open(){
    if(!panel){
      panel = document.createElement('dialog');
      panel.className = 'visual-type-dialog';
      panel.setAttribute('aria-label', analysis ? 'Analysis fonts' : 'Figure fonts');
      const note = document.createElement('p');
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Done';
      close.addEventListener('click', () => panel.close());
      const scope = () => {
        note.textContent = storage ? analysis ? 'For analysis on this page in this tab. Use Style figure to change the fonts in Markdown.' :
          'For this tool in this tab. Shared links use the original fonts.' :
          'Storage is blocked. Changes last until you reload.';
      };
      scope();
      panel.append(note, close);
      document.body.append(panel);
      panel.showModal();
      try {
        const {mountTypefaces} = await import('./appearance-menu.js');
        const form = mountTypefaces({getType: () => type, setType: next => {
          const source = typeKeys.reduce((src, key) => setTypeface(src, key, next[key] || ''), '');
          type = typography(source);
          try {
            if(source) sessionStorage.setItem(key, source);
            else sessionStorage.removeItem(key);
          } catch { storage = false; scope(); }
          apply();
          redraw?.();
        }});
        panel.prepend(form.node);
        if(panel.open) form.node.querySelector('input')?.focus();
      } catch(error) {
        note.textContent = 'Figure type could not load. Reload to try again.';
        console.error(error);
      }
    } else panel.showModal();
  }
}
