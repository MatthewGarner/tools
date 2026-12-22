// The picture a tool copies for a deck: Volvelle's figure, reflowed to a slide.
import {engine,published} from './engine.js';
import {fitSlide,slideArea} from './slide.js';

// Below this the figure is refused and the SVG has the detail. The dialog in
// Obsidian warns at 8 points. A single Copy button has nowhere to offer that
// choice, so it keeps going until the text is past reading.
export const smallestCopied=6;

// compare(model) draws the tool's own comparison, which has no reading layout.
export function slideImage(tool,adapter){
 const {render}=engine(tool,adapter);
 return ({source,view,model,compare},ctx)=>{
  const figure={tool,source,...(view?{view}:{})};
  const own=compare&&{svg:compare(published({m:model}).m)};
  const slide=fitSlide(own?()=>own:size=>render(figure,{...ctx,...size}),slideArea('wide'));
  return slide.points>=smallestCopied?slide.svg:null;
 };
}
