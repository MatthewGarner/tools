/* One calm surface for the Conditional plan drawings: a hairline opens an entry, a short coloured
   bar marks the one that is selected or needs attention. A closed box is left for the tree's nodes. */
import {line, rect} from '../assets/svg-shapes.js';

export function entryRule(x, y, width, height, fill, {stroke, sw = 1, dash} = {}){
  const wash = sw > 1 && /^#[0-9a-f]{8}$/i.test(fill) ? rect(x, y, width, height, fill) : '';
  return wash + (dash ? '<path d="M' + x + ' ' + y + 'H' + (x + width) + '" stroke="' + stroke + '" stroke-dasharray="' + dash + '"/>'
    : line(x, y, x + width, y, stroke, 1));
}

export const marker = (x, y, width, height, stroke, C) => stroke === C.border ? '' : rect(x, y, Math.min(width, 3), height, stroke);

/* Work inside a period × lane grid: an edge on the left, solid when it moves, dashed when it is set aside. */
export function itemEdge(x, y, height, C, {related = false, aside = false} = {}){
  return '<path d="M' + (x + 1) + ' ' + (y + 6) + 'V' + (y + height - 6) + '" stroke="' + (related ? C.accent : C.border) +
    '" stroke-width="2"' + (aside ? ' stroke-dasharray="4 3"' : '') + '/>';
}
