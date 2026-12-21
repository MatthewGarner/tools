/* The same local faces load before text layout and travel in detached SVGs.
   Reuse one loader so a tool and its portable figure share files and metrics. */
import {loadChapterFonts as loadHouseFont} from './chapter-font-loader.js';
export {loadHouseFont};
export {chapterFontsReady as houseFontReady, embedChapterFonts as embedHouseFont} from './chapter-font-loader.js';
export const houseFontOrTimeout = (ms = 300) => Promise.race([loadHouseFont().catch(() => {}), new Promise(r => setTimeout(r, ms))]);
