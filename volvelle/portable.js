import {esc} from './text.js';
import {load as loadTool,tools} from './v1.js';
import {today} from './notation.js';
import {FONT_FACES} from '../assets/chapter-fonts.js';
import {readingPlan,contentsList,sectionNav} from './brief.js';
import {briefAppearance} from './brief-style.js';

const url=path=>new URL(path,import.meta.url);
const decode=b=>new TextDecoder().decode(b);
function base64(bytes){
 let data='';
 for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(data);
}
async function fetchBytes(path){
 const response=await fetch(path);
 if(!response.ok)throw Error('Could not read '+path.pathname);
 return new Uint8Array(await response.arrayBuffer());
}

// Bundle only trusted, relative source modules. Allocate names before walking
// dependencies so shared modules and cycles are included exactly once.
async function bundle(entries,load){
 const imports={},names=new Map();
 const add=u=>{
  if(!names.has(u.href))names.set(u.href,'volvelle/'+names.size);
  return names.get(u.href);
 };
 const roots=entries.map(path=>add(url(path)));
 for(let i=0;i<names.size;){
  const layer=[...names.entries()].slice(i);
  i+=layer.length;
  const files=await Promise.all(layer.map(([path])=>load(new URL(path))));
  layer.forEach(([path,id],k)=>{
   const js=decode(files[k]).replace(/(\b(?:from|import)\s*['"])(\.[^'"]+\.js)(['"])/g,(_,left,rel,right)=>left+add(new URL(rel,path))+right);
   imports[id]='data:text/javascript;base64,'+base64(new TextEncoder().encode(js));
  });
 }
 return {roots,imports};
}

export async function fontCSS(load=fetchBytes){
 const faces=await Promise.all(FONT_FACES.map(async f=>{
  const bytes=await load(url('../assets/fonts/'+f.file));
  return `@font-face{font-family:'${f.family}';src:url(data:font/woff2;base64,${base64(bytes)});font-weight:${f.weight};unicode-range:${f.unicodeRange}}`;
 }));
 return faces.join('\n');
}
export async function publish(input,options={},load=fetchBytes){
 const day=options.today||today(),figures=input.figures||[input],brief=!!input.brief;
 if(!figures.length)throw Error('Add a figure first.');
 const paths=figures.some(f=>f.tool==='paths'),map=figures.some(f=>f.tool==='map');
 // Only known family names can become import paths or JS bindings. A
 // Ripple or Map interaction has its own reader and needs no native engine.
 if(figures.some(f=>!tools.includes(f.tool)))throw Error('Unknown diagram type.');
 const native=tools.filter(tool=>tool!=='map'&&figures.some(f=>f.tool===tool&&(tool!=='paths'||f.view!=='ripple')));
 const entries=[],bindings=[];
 if(paths){entries.push('./path-reader.js');bindings.push('reader as paths')}
 if(map){entries.push('./map-reader.js');bindings.push('reader as map')}
 if(native.length){
  entries.push('./figure-reader.js');bindings.push('createReader');
  for(const tool of native){entries.push('./figures/'+tool+'.js');bindings.push('default as draw_'+tool)}
  if(native.includes('roadmap')){entries.push('../roadmap/parse.js');bindings.push('applyWorld')}
 }
 if(brief){entries.push('./brief-reader.js');bindings.push('mountBrief')}
 const sheet=async path=>decode(await load(url(path)));
 const [{roots,imports},fonts,css,engines]=await Promise.all([
  bundle(entries,load),fontCSS(load),Promise.all([sheet('./article.css'),paths?sheet('./paths.css'):'',map?sheet('./map.css'):'',brief?sheet('./brief.css'):'']),
  Promise.all(figures.map(f=>loadTool(f.tool)))
 ]);
 const title=brief?input.title:figures[0].source.match(/^title\s*:\s*(.+)$/im)?.[1]||'Volvelle figure';
 const snapshots=figures.map((f,i)=>engines[i].render(f,{article:true,...options,width:options.width||900,today:day,prefix:'volvelle'+i}).svg);
 const prose=(tag,s)=>s?'<' +tag+'>'+esc(s)+'</'+tag+'>':'';
 const plan=brief?readingPlan(input):null;
 const article=brief?prose('small',input.subtitle)+prose('h1',title)+prose('p',input.lead)+contentsList(plan,options.review)+
  figures.map((f,i)=>`<section id="section${i}" tabindex="-1">${prose('h2',f.heading)+prose('p',f.body)}
   <figure><div data-figure>${snapshots[i]}</div>${prose('figcaption',f.caption)}</figure>${sectionNav(plan,i,options.review)}</section>`).join('')+prose('p',input.closing):snapshots[0];
 // All prose is escaped. Figure content is data, never substituted into code.
 const data=JSON.stringify({day,...(brief?{figures,plan}:figures[0])}).replaceAll('<','\\u003c');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${fonts}
${css.join('\n')}</style></head><body${brief?briefAppearance(figures):''}>
<main>${article}</main>
<script type="application/json" id="model">${data}</script>
<script type="importmap">${JSON.stringify({imports})}</script>
<script type="module">
${roots.map((root,i)=>"import {"+bindings[i]+"} from '"+root+"';").join('\n')}
${native.length?'const {figure,render}=createReader({'+native.map(t=>t+':draw_'+t).join(',')+'}'+(native.includes('roadmap')?',applyWorld':'')+');':''}
const model=JSON.parse(document.getElementById('model').textContent);
if(model.plan)mountBrief(document.querySelector('main'),model.plan);
const hosts=model.figures?document.querySelectorAll('[data-figure]'):[document.querySelector('main')];
(model.figures||[model]).forEach((f,i)=>{
 const host=hosts[i],day=model.day,prefix='volvelle'+i;
 if(f.tool==='paths')paths(host,f.source,day,f.view==='ripple'?null:ctx=>render(f,{...ctx,today:day,prefix}).svg);
 else if(f.tool==='map')map(host,f.source,day);
 else figure(host,f,day,prefix);
});
</script></body></html>`;
}
export function portable(source,day,load){
 return publish({tool:'paths',source,view:'ripple'},{today:day},load);
}
export function embed(html,title){
 return `<iframe title="${esc(title)}" loading="lazy" width="100%" height="840" sandbox="allow-scripts" style="border:0" srcdoc="${esc(html)}"></iframe>`;
}
