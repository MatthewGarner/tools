import {copyFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {bundle,licences} from './bundle.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const output=resolve(process.argv[2]||dir+'dist');
for(const [name,entry,out] of [['volvelle-figures','plugin.js','main.js'],['browser','figure.js','volvelle-markdown.mjs']]){
 const plugin=name==='volvelle-figures';
 const dest=output+'/'+name+'/';
 mkdirSync(dest,{recursive:true});
 await bundle({
  absWorkingDir:dir,entryPoints:[entry],outfile:dest+out,
  // Both readers load UTF-8. Keep figure labels and glyphs as text
  // instead of expanding them to ASCII escape sequences.
  charset:'utf8',format:plugin?'cjs':'esm',external:plugin?['obsidian']:[]
 });
 if(plugin)copyFileSync(dir+'manifest.json',dest+'manifest.json');
 licences(dest);
}
