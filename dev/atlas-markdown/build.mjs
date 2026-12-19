import {build} from 'esbuild';
import {copyFileSync,mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {fontFaceCSS} from '../../assets/chapter-fonts.js';

const dir=fileURLToPath(new URL('.',import.meta.url));
const fonts=new URL('../../assets/fonts/',import.meta.url);
const css=fontFaceCSS(({file})=>'data:font/woff2;base64,'+readFileSync(new URL(file,fonts),'base64'));
for(const [name,entry,out] of [['atlas-figures','plugin.js','main.js'],['browser','figure.js','atlas-markdown.mjs']]){
 const plugin=name==='atlas-figures';
 const dest=dir+'dist/'+name+'/';
 mkdirSync(dest,{recursive:true});
 await build({
  absWorkingDir:dir,entryPoints:[entry],outfile:dest+out,platform:'browser',bundle:true,
  format:plugin?'cjs':'esm',external:plugin?['obsidian']:[],loader:{'.css':'text'},
  target:'es2022',define:{ATLAS_FONT_CSS:JSON.stringify(css)},minify:true
 });
 if(plugin)copyFileSync(dir+'manifest.json',dest+'manifest.json');
 for(const file of ['OFL-DM-Sans.txt','OFL-Instrument-Serif.txt'])copyFileSync(new URL(file,fonts),dest+file);
}
