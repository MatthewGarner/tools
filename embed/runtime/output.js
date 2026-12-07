/* The string-level rules every illustration passes before the host parses it. Node tests run the same rules. */
export const MAX_MARKUP = 2000000;
export function outputMarkup(result){
  if(!result || typeof result.summary!=='string' || !result.summary.trim() ||
    (typeof result.svg!=='string' && typeof result.html!=='string')) throw Error('The tool did not produce an accessible illustration.');
  const markup=result.svg ?? result.html;
  if(markup.length>MAX_MARKUP) throw Error('This illustration is too large. Use a smaller example.');
  return markup;
}
