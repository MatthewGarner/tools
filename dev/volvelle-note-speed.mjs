// Local comparison of built single-file plugins, not an Obsidian startup
// measurement. Pin the same fixture, viewport and measurement in both runs.
// File I/O is outside the clock. The browser parses and executes main.js.
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {example} from '../volvelle/launch-model.js';
import {specimen} from '../volvelle/catalog.js';
import {fence,tools} from '../volvelle/notation.js';
import {examples} from '../volvelle/diagrams/examples.js';
import {calculationsIn} from '../volvelle/metric-decision.js';

const target=fileURLToPath(new URL('./volvelle-markdown/dist/volvelle-figures/main.js',import.meta.url));
const mixed=process.env.MIXED==='1';
const runs=Number(process.env.RUNS||21),copies=Number(process.env.COPIES||(mixed?2:9));
if(!Number.isSafeInteger(runs)||runs<1||!Number.isSafeInteger(copies)||copies<1)
 throw Error('Use positive integer RUNS and COPIES.');
function fixture(){
 if(!mixed){
  const markdown=Array.from({length:copies},(_,i)=>example.replace(/(id: |#)([a-z]+)/g,(_,prefix,id)=>prefix+id+i)).join('\n\n');
  return {markdown,blocks:calculationsIn(markdown)};
 }
 const samples=tools.map(tool=>{
  const f=specimen(tool);
  return [fence(f).split('\n')[0].slice(3),f.source];
 });
 samples.push(...Object.entries(examples));
 const blocks=[],lines=[];
 for(let i=1;i<=copies;i++)for(const [info,original] of samples){
  const source=original.replace(/^title: /m,'title: '+i+' · ');
  const lineStart=lines.length;
  lines.push('```'+info,...source.split('\n'),'```','');
  blocks.push({info,source,lineStart,lineEnd:lines.length-2});
 }
 return {markdown:lines.join('\n'),blocks};
}
const {markdown,blocks}=fixture();

async function measure({script,markdown,blocks,mixed}){
 const handlers={},children=[],events={};
 window.module={exports:{}};
 window.require=id=>{
  if(id!=='obsidian')throw Error('Unexpected dependency '+id);
  return {
   Plugin:class{registerMarkdownCodeBlockProcessor(name,handler){handlers[name]=handler}},
   MarkdownRenderChild:class{register(fn){this.dispose=fn}},Notice:class{}
  };
 };
 const tag=document.createElement('script');
 tag.textContent=script;
 const file={path:'Note.md'};
 let source=markdown;
 const vault={
  getFileByPath:p=>p===file.path?file:null,cachedRead:async()=>source,
  on:(event,fn)=>{events[event]=fn},offref:()=>{}
 };
 const start=performance.now();
 document.body.append(tag);
 const plugin=new module.exports.default();
 plugin.app={vault};plugin.onload();
 const registered=performance.now();
 const hosts=blocks.map(({source,tool,info,lineStart,lineEnd})=>{
  const el=document.createElement('section');
  document.body.append(el);
  handlers[info?info.split(' ')[0]:'volvelle-'+(tool==='decision'?'tree':tool)](source,el,{
   sourcePath:file.path,addChild:c=>children.push(c),
   getSectionInfo:()=>info?{text:markdown,lineStart,lineEnd}:null
  });
  return el;
 });
 const root=i=>hosts[i].firstElementChild?.shadowRoot;
 const ready=async condition=>{
  const start=performance.now();
  while(!condition()){
   if(performance.now()-start>5000)throw Error('Expected figure did not appear within 5 s');
   await new Promise(r=>setTimeout(r,1));
  }
 };
 const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 if(mixed){
  const visual=i=>root(i)?.querySelector('img,svg');
  await ready(()=>visual(0));
  await visual(0).decode();
  const first=performance.now();
  await frame();
  const visible=performance.now();
  await ready(()=>hosts.every((_,i)=>visual(i)));
  await Promise.all(hosts.map((_,i)=>visual(i).decode?.()));
  const all=performance.now();
  // Follow one inline SVG through small consecutive pane changes.
  const index=blocks.findIndex(b=>b.info.startsWith('volvelle-'));
  const nodes=new Set([visual(index)]);
  for(let w=364;w>=330;w-=2){
   document.body.style.width=w+'px';
   await new Promise(r=>requestAnimationFrame(r));
   nodes.add(visual(index));
  }
  await ready(()=>visual(index).getAttribute('width')==='330');
  nodes.add(visual(index));
  const moved=performance.now();
  children.forEach(child=>child.dispose());
  return {registration:registered-start,firstDecoded:first-start,firstFrame:visible-start,
   allFigures:all-start,drag:moved-all,chartRedraws:nodes.size-1};
 }
 await ready(()=>root(5)?.querySelector('.choice')?.textContent==='Launch');
 const first=performance.now();
 await frame();
 const visible=performance.now();
 await ready(()=>root(blocks.length-1)?.querySelector('.choice'));
 const before=hosts.map((_,i)=>root(i).querySelector('article'));
 // Model a vault change reaching mounted views before section replacement.
 source=source.replace('Chance = 0.6','Chance = 0.2');
 const update=performance.now();events.modify(file);
 await ready(()=>root(5)?.querySelector('.choice')?.textContent==='Wait');
 const changed=performance.now();
 await frame();
 const painted=performance.now();
 const rebuilt=hosts.filter((_,i)=>root(i).querySelector('article')!==before[i]).length;
 children.forEach(child=>child.dispose());
 return {registration:registered-start,decision:first-registered,firstFrame:visible-start,
  update:changed-update,updateFrame:painted-update,rebuilt};
}

const paths=process.argv.slice(2);
const versions=(paths.length?paths:[target]).map(file=>({file,script:readFileSync(file,'utf8')}));
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 try{
  for(const version of versions)version.data=[];
  for(let i=0;i<runs;i++)for(const version of i%2?versions.toReversed():versions){
   const page=await browser.newPage({viewport:{width:390,height:844},offline:true});
   await page.setContent('<body class="theme-light" style="width:366px"></body>');
   version.data.push(await page.evaluate(measure,{script:version.script+'\n// trial '+i,markdown,blocks,mixed}));
   await page.close();
  }
  for(const {file,data} of versions){
   console.log(engine.name(),file,runs,'runs,',blocks.length,'figures. ms or count, median and p95');
   for(const key of Object.keys(data[0])){
    const a=data.map(d=>d[key]).sort((a,b)=>a-b);
    console.log(key,a[Math.floor(a.length/2)].toFixed(1),a[Math.ceil(a.length*.95)-1].toFixed(1));
   }
  }
 }finally{await browser.close()}
}
