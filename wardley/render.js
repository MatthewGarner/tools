/* The Tools board: Volvelle's drawing, plus the controls for editing it. */
import {renderMap as draw} from '../volvelle/wardley/render.js';
import {controls} from './controls.js';
export {comparisonSafety, toMarkdown, mapReadout, GEOM, NARROW} from '../volvelle/wardley/render.js';

export const renderMap = (model, layout, ctx, {edit, ...opts} = {}) =>
  draw(model, layout, ctx, edit ? {...opts, controls} : opts);
