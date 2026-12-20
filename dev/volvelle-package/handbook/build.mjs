// A static handbook built solely from the installed Volvelle package.
// The original note remains the source of truth, including the prose.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {apiVersion,readBrief,fence,load} from '@tools-lab/volvelle/v1';

const source=fileURLToPath(new URL('saturday.md',import.meta.url));
const doc=readBrief(readFileSync(source,'utf8'));
if(apiVersion!==1||!doc)throw Error('Provide a v1 brief with a heading above each diagram.');
const out=resolve(process.argv[2]||'site');
mkdirSync(out,{recursive:true});
if(readdirSync(out).length)throw Error('Build into an empty directory.');
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

// Each picture selects one SVG, even with scripting disabled. Vary the
// layout at build time instead of shrinking desktop lettering on phones.
async function section(figure,i){
 const engine=await load(figure.tool);
 const sources=[];
 let image;
 for(const [max,width] of [[375,288],[520,350],[710,470],[null,680]]){
  for(const dark of [true,false]){
   const {svg,warnings}=engine.render(figure,{article:true,today:'2027-03-01',width,dark});
   if(warnings.length)throw Error(figure.heading+' · '+warnings.join('\n'));
   const file=`figure-${i}-${width}-${dark?'dark':'light'}.svg`;
   writeFileSync(join(out,file),svg);
   const media=[max&&`(max-width: ${max}px)`,dark&&'(prefers-color-scheme: dark)'].filter(Boolean).join(' and ');
   if(media)sources.push(`<source media="${media}" srcset="${file}">`);
   else{
    // Renderer labels are already XML-escaped for this attribute context.
    const label=svg.match(/^<svg[^>]*\baria-label="([^"]*)"/)?.[1]||escape(figure.heading);
    image=`<img alt="${label}" src="${file}">`;
   }
  }
 }
 return `<section>
  <h2 id="question-${i}">${escape(figure.heading)}</h2>
  <p>${escape(figure.body)}</p>
  <figure>
   <picture>${sources.join('')}${image}</picture>
   <figcaption>${escape(figure.caption)}</figcaption>
  </figure>
  <button type="button" hidden aria-haspopup="dialog" aria-describedby="question-${i}">Try changes</button>
  <details><summary aria-describedby="question-${i}">Figure source</summary><pre><code>${escape(fence(figure))}</code></pre></details>
 </section>`;
}

const {meta,figures}=doc;
const content=await Promise.all(figures.map(section));
copyFileSync(source,join(out,'source.md'));
for(const file of ['style.css','reader.js'])copyFileSync(new URL(file,import.meta.url),join(out,file));

// Keep split modules beside one another. Their chunk filenames can
// change on any build. Resolve public entries rather than guessing names.
const entry=key=>fileURLToPath(import.meta.resolve('@tools-lab/volvelle/'+key));
const dir=dirname(entry('markdown'));
mkdirSync(join(out,'lib'));
for(const file of readdirSync(dir)){
 if(file.endsWith('.js')||/^OFL-.+\.txt$/.test(file))copyFileSync(join(dir,file),join(out,'lib',file));
}
const local=key=>'./lib/'+basename(entry(key));
writeFileSync(join(out,'index.html'),`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(meta.title)}</title>
<link rel="stylesheet" href="style.css">
<script type="module" src="reader.js" data-parser="${local('v1')}" data-reader="${local('markdown')}"></script>
<main>
 <header>${escape(meta.subtitle)}</header>
 <h1>${escape(meta.title)}</h1>
 <p class="lead">${escape(meta.lead)}</p>
 ${content.join('\n')}
 ${meta.closing?'<p>'+escape(meta.closing)+'</p>':''}
 <footer><a href="source.md" download>Download the Markdown</a></footer>
</main>
<dialog aria-labelledby="question">
 <form method="dialog"><h2 id="question"></h2><button>Close</button></form>
 <p>This draft uses today’s date. Closing it discards your changes.</p>
 <div id="trial"></div>
</dialog>
</html>`);
console.log('Published',figures.length,'figures in',out);
