// Time the explicit handoff once the selected lesson has loaded. Fresh
// contexts, no service worker or hover. Optional JS delay models dependency
// depth, not packet loss, device speed or a particular connection.
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {startServer} from './pw/session.mjs';
import {strict as assert} from 'node:assert';
import {specimen} from '../volvelle/catalog.js';
import {decodeHash} from '../assets/series.js';
import {toolState} from '../volvelle/notation.js';

const runs=Number(process.env.RUNS||9);
const delay=Number(process.env.MODULE_DELAY||0);
const engine=process.env.ENGINE==='webkit'?webkit:chromium;
const width=Number(process.env.WIDTH||390);
if(!Number.isSafeInteger(runs)||runs<1||!Number.isFinite(delay)||delay<0)throw Error('Check RUNS and MODULE_DELAY');
const server=await startServer();
let browser;
try{
 browser=await engine.launch();
 const names=process.argv.slice(2);
 for(const name of names.length?names:['roadmap','tree']){
  const rows=[];
  for(let i=0;i<runs;i++){
   const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
   const errors=[];
   const context=p.context();
   context.on('weberror',e=>errors.push(e.error().message));
   if(delay)await context.route('**/*.js',async r=>{
    await new Promise(done=>setTimeout(done,delay));
    await r.continue();
   });
   await context.addInitScript(()=>{
    // Observe the drawing itself. The first SVG on the page can be an icon.
    const observer=new MutationObserver(()=>{
     const svg=document.querySelector('#preview svg');
     if(!svg?.querySelector('text')||!svg.getBoundingClientRect().width)return;
     observer.disconnect();
     const drawn=performance.now();
     window.paintTime=new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>
      done({drawn,frame:performance.now(),zero:performance.timeOrigin}))));
    });
    observer.observe(document,{subtree:true,childList:true});
   });
   await p.goto(server.base+'/volvelle/');
   await p.locator('a.sample[href="./guide.html#'+name+'"]').click();
   await p.waitForURL(server.base+'/volvelle/guide.html#'+name);
   await p.locator('#plot img').evaluate(el=>el.decode());
   const link=p.locator('#openTool[href]');
   await link.waitFor();
   const [editor,start]=await Promise.all([p.waitForEvent('popup'),link.evaluate(btn=>{
    const start=performance.timeOrigin+performance.now();
    btn.click();
    return start;
   })]);
   await editor.waitForURL('**/'+name+'/#*');
   await editor.waitForFunction(()=>window.paintTime!==undefined);
   const {drawn,frame,zero}=await editor.evaluate(()=>window.paintTime);
   assert.deepEqual(errors,[]);
   const initial=await editor.evaluate(()=>performance.getEntriesByType('navigation')[0].name);
   assert.deepEqual(await decodeHash(new URL(initial).hash.slice(1)),toolState(specimen(name)));
   rows.push({handoff:zero-start,drawn,frame:zero-start+frame});
   await context.close();
  }
  const median=key=>rows.map(r=>r[key]).sort((a,b)=>a-b)[Math.floor(runs/2)];
  console.log(engine.name(),name,width,'px,',delay,'ms/module,',runs,'runs, medians in ms',
   Object.fromEntries(Object.keys(rows[0]).map(k=>[k,Math.round(median(k))])));
 }
}finally{
 server.stop();
 await browser?.close();
}
