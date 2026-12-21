import {paintReadout} from '/assets/readout-faces.js';
import {loadChapterFonts, embedChapterFonts} from '/assets/chapter-font-loader.js';

// Only fetch the export resources when the user requests a download. The
// SVG and its rasterisation get exactly the same portable font fallbacks.
export async function readoutExport(svg, families){
  const doc = new DOMParser().parseFromString(svg,'image/svg+xml');
  if(doc.documentElement.localName!=='svg') throw new Error('The diagram could not be read for export.');
  paintReadout(doc, families);
  await loadChapterFonts();
  return embedChapterFonts(new XMLSerializer().serializeToString(doc));
}
