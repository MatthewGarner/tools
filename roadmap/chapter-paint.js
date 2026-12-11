/* The Roadmap page's painter: chapter-svg.js with the colour schemes on. The embed keeps chapter-svg's own colours. */
import {renderChapter as one,renderChapterPages as pages} from './chapter-svg.js';
import {schemeColors as paint} from '../assets/chapter-schemes.js';
export const renderChapter=(m,c)=>one(m,{paint,...c}),renderChapterPages=(m,c)=>pages(m,{paint,...c});
