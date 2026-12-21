import {chartColors} from './accent.js';
import {isDark, themeColors} from './app-common.js';

// These charts draw directly on the figure paper, including in exports.
// Keep status and series colours from the host.
export function visualPaint(){
  const c = chartColors({}, {dark:isDark(), colors:themeColors()});
  return {...c, card:c.bg};
}
