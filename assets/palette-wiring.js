/* A tool's Appearance button: the palette menu loads when it first opens, then follows every refresh. */
import {isDark, themeColors} from './app-common.js';
import {setConfigLine} from './config-line.js';
import {faces} from './typography.js';
import {chartColors} from './accent.js';
export const chartPaint = (m, dark = isDark()) => chartColors(m, {dark, colors: themeColors()});
// Secondary HTML charts share the selected document type with the main SVG.
// Scope the variables to the result, leaving navigation and the editor alone.
export function applyFigureType(surface, model){
  const {sans,serif,number} = faces(model?.type,model);
  for(const [token,value] of Object.entries({ui:sans,'mg-serif':serif,'mg-display':serif,'figure-number':number}))
    surface.style.setProperty('--'+token,value);
  surface.style.fontFamily = sans;
}

export function wireAppearance({editor, refresh, configRe, getModel, pageDefault = true, dark = isDark, colors = chartPaint,
  setKey = (text, key, value) => setConfigLine(text, key, value, configRe)}){
  const box = document.getElementById('appearance');
  // A native disclosure may already be open when the editor arrives. Check
  // on the first model paint too, without loading a menu for a closed panel.
  let sync, load;
  function update(model){
    if(!model) return;
    if(sync) return sync(model);
    if(!box?.open || load) return;
    load = import('./appearance-menu.js').then(({mountAppearance}) => {
      sync = mountAppearance(document.getElementById('palettemenu'), {editor, refresh, isDark: dark, pageDefault, colors, setKey});
      sync(getModel());
    }).catch(() => { load = null; });
  }
  box?.addEventListener('toggle', () => { if(box.open && !sync) update(getModel()); });
  return update;
}
