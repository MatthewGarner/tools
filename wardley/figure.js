/* What leaves the page is Volvelle's figure, the same one a note or a document
   shows. The board on screen is for working on the map. */
import {engine} from '../volvelle/engine.js';
import adapter from '../volvelle/figures/wardley.js';
import {fitSlide, slideArea} from '../volvelle/slide.js';

const {render} = engine('wardley', adapter);
/* Wide enough for the board, which stands in when a component has no position
   yet, the dependencies loop or two versions are compared. */
export const WIDTH = 1200;

export const image = (source, ctx) =>
  render({tool:'wardley', source}, {width:WIDTH, article:true, ...ctx}).svg;

/* A slide carries the whole map or there is none: null when its smallest text
   would be too small to read. */
export function slide(source, ctx){
  const fitted = fitSlide(size => render({tool:'wardley', source}, {...ctx, ...size}), slideArea('wide'));
  return fitted.legible ? fitted.svg : null;
}
