import {build} from 'esbuild';
import {copyFileSync,readFileSync} from 'node:fs';
import {fontFaceCSS} from '../../assets/chapter-fonts.js';

const fonts=new URL('../../assets/fonts/',import.meta.url);
const css=fontFaceCSS(({file})=>'data:font/woff2;base64,'+readFileSync(new URL(file,fonts),'base64'));

// Both the single-file Markdown adapter and the installable package use the
// same local renderer, CSS and embedded font data.
export function bundle(options){
 return build({
  platform:'browser',bundle:true,format:'esm',loader:{'.css':'text'},target:'es2022',
  define:{VOLVELLE_FONT_CSS:JSON.stringify(css)},minify:true,...options
 });
}
export function licences(dest){
 for(const file of ['OFL-DM-Sans.txt','OFL-Instrument-Serif.txt'])copyFileSync(new URL(file,fonts),dest+file);
}
