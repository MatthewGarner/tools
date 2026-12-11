/* house face when live or leaving the page, else the tool's system stacks */
import {txt as svgTxt} from './svg.js';
export function createFace({sans, serif = sans, mono = "ui-monospace,'SF Mono',Menlo,Consolas,monospace"}){
  let H = null, live = false, on = false;
  return {
    registerHouseFace(f){ H = f; },
    useHouseLive(){ on = live = !!H; },
    useFace(x){ const i = typeof x === 'string' ? x : x && x.intent; on = !!H && (live || i === 'native' || i === 'presentation'); },
    SANS: {toString: () => on ? H : sans},
    SERIF: {toString: () => on ? H : serif},
    MONO_FONT: {toString: () => on ? H : mono},
    FIG: {toString: () => on ? ' style="font-variant-numeric:tabular-nums"' : ''},
    txt: (x, y, s, z, f, o = {}) => svgTxt(x, y, s, z, f, o.mono && on ? {...o, mono: H} : o),
  };
}
