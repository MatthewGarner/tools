// Local comparison of built single-file plugins, not an Obsidian startup
// measurement. Pin the same fixture, viewport and measurement in both runs.
// File I/O is outside the clock. The browser parses and executes main.js.
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {example} from '../volvelle/launch-model.js';
import {calculationsIn} from '../volvelle/metric-decision.js';

const target=fileURLToPath(new URL('./volvelle-markdown/dist/volvelle-figures/main.js',import.meta.url));
const runs=Number(process.env.RUNS||21),copies=Number(process.env.COPIES||9);
if(!Number.isSafeInteger(runs)||runs<1||!Number.isSafeInteger(copies)||copies<1)
 throw Error('Use positive integer RUNS and COPIES.');
const markdown=Array.from({length:copies},(_,i)=>example.replace(/(id: |#)([a-z]+)/g,(_,prefix,id)=>prefix+id+i)).join('\n\n');
const blocks=calculationsIn(markdown);

async function measure({script,markdown,blocks}){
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
 const hosts=blocks.map(({source,tool})=>{
  const el=document.createElement('section');
  document.body.append(el);
  handlers['volvelle-'+tool](source,el,{sourcePath:file.path,addChild:c=>children.push(c),getSectionInfo:()=>null});
  return el;
 });
 const root=i=>hosts[i].firstElementChild?.shadowRoot;
 const ready=async condition=>{
  const start=performance.now();
  while(!condition()){
   if(performance.now()-start>5000)throw Error('No expected decision within 5 s');
   await new Promise(r=>setTimeout(r,1));
  }
 };
 const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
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
   version.data.push(await page.evaluate(measure,{script:version.script+'\n// trial '+i,markdown,blocks}));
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
