/* A tool's Appearance button: the palette menu loads the first time it opens, then follows every refresh.
   colors(model, dark) is what the tool paints with; configRe is its own set of setting keys. */
import {isDark} from './app-common.js';
import {setConfigLine} from './verdict-edit.js';
export function wireAppearance({editor, refresh, colors, configRe, getModel}){
  const box = document.getElementById('appearance');
  let sync = () => {}, load = null;
  box && box.addEventListener('toggle', () => {
    if(box.open && !load) load = import('./appearance-menu.js').then(({mountAppearance}) => {
      sync = mountAppearance(document.getElementById('palettemenu'), {editor, refresh, isDark, colors, pageDefault: true,
        setKey: (text, key, value) => setConfigLine(text, key, value, configRe)});
      sync(getModel());
    }).catch(() => { load = null; });
  });
  return model => sync(model);
}
