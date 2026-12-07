/* A title that fits where it is shown. On the artefact (and so in every export) it wraps inside the
   width, at most four lines, the last ending in an ellipsis if there is more; one unbroken word wider
   than a line is cut with an ellipsis rather than split across lines. On the page's metrics row the same
   cut is made by word length, and the row's CSS wraps the rest. No DOM. */
import {wrapText} from './svg.js';

export const TITLE_MAX_LINES = 4;
const ELLIPSIS = '…';

function cutToWidth(text, font, width, measure){
  if(measure(text, font) <= width) return text;
  let s = Array.from(text);
  while(s.length > 1 && measure(s.join('') + ELLIPSIS, font) > width) s.pop();
  return s.join('') + ELLIPSIS;
}

export function fitTitle(title, font, width, measure, maxLines = TITLE_MAX_LINES){
  const text = String(title);
  if(measure(text, font) <= width) return [text];
  const words = text.split(/\s+/).filter(Boolean).map(w => cutToWidth(w, font, width, measure));
  const lines = wrapText(words.join(' '), font, width, measure);
  if(lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = cutToWidth(kept[maxLines - 1] + ' ' + ELLIPSIS, font, width, measure);
  return kept;
}

/* the page's metrics row: any word over `max` characters is cut with an ellipsis (CSS wraps the rest, four lines at most) */
export function pageTitle(title, max = 40){
  return String(title).split(/(\s+)/).map(w => w.length > max ? w.slice(0, max - 1) + ELLIPSIS : w).join('');
}
