/* A tool's Appearance button: the palette menu loads when it first opens, then follows every refresh. */
import {isDark, themeColors} from './app-common.js';
import {setConfigLine} from './config-line.js';
import {chartColors} from './accent.js';
import {chosen} from './schemes.js';
/* what a chart paints with: a chosen palette, else the page's colours (plain: unwashed) */
export const chartPaint = (m, dark = isDark(), plain = false) => plain && !chosen(m) ? themeColors() : chartColors(m, {dark, colors: themeColors()});
export function wireAppearance({editor, refresh, configRe, getModel, plain = false, pageDefault = true, dark = isDark, colors = (m, d) => chartPaint(m, d, plain),
  setKey = (text, key, value) => setConfigLine(text, key, value, configRe)}){
  const box = document.getElementById('appearance');
  let sync = () => {}, load = null;
  box && box.addEventListener('toggle', () => {
    if(box.open && !load) load = import('./appearance-menu.js').then(({mountAppearance}) => {
      sync = mountAppearance(document.getElementById('palettemenu'), {editor, refresh, isDark: dark, pageDefault, colors, setKey});
      sync(getModel());
    }).catch(() => { load = null; });
  });
  return model => sync(model);
}
