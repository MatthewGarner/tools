/* chapter-svg.js with Roadmap's palettes; the embed keeps its own colours */
import {renderChapter as one,renderChapterPages as pages} from './chapter-svg.js';
import {schemeColors as paint} from '../assets/chapter-schemes.js';
export const renderChapter=(m,c)=>one(m,{paint,...c}),renderChapterPages=(m,c)=>pages(m,{paint,...c});
