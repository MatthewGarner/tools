import {createFace} from '../../assets/face.js';
/* the footer and the label planner measure in the generic stack; the house face replaces both */
const F = createFace({sans: "'Helvetica Neue',Helvetica,'Segoe UI',Roboto,sans-serif", serif: 'sans-serif'});
export const {SANS, FIG, txt, useFace, registerHouseFace, useHouseLive} = F;
export const GENERIC = F.SERIF;
