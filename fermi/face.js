import {createFace} from '../assets/face.js';
export const {SANS, SERIF, MONO_FONT, FIG, txt, useFace, registerHouseFace, useHouseLive} = createFace({
  sans: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
  mono: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",   /* no double quotes: lands in SVG attrs */
});
