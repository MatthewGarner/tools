/* fmt() for Tree and Bets: from 1e15 up a figure is drawn in powers of ten (1.23e24); fmt alone prints every digit. */
import {fmt} from './series.js';
export const fmtBig = v => v <= -1e15 ? '−' + fmtBig(-v) : v >= 1e15 ? Number(v.toPrecision(3)).toExponential().replace('e+', 'e') : fmt(v);
