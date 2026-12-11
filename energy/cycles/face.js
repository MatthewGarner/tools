import {createFace} from '../../assets/face.js';
/* the pills are measured in the generic stack and drawn in the Helvetica one; the house face replaces both */
const F = createFace({sans: '"Helvetica Neue",Helvetica,"Segoe UI",Roboto,sans-serif', serif: 'sans-serif', mono: '-apple-system,sans-serif'});
export const {SANS, MONO_FONT, FIG, txt, useFace, registerHouseFace, useHouseLive} = F;
export const GENERIC = F.SERIF;   /* the receipt's measuring stack */
