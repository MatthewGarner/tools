// Cold entry from a bookmark, with no prior gallery visit or service worker.
// Wait for real content, including the selected example and image decode.
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {startServer} from './pw/session.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const pages={
 map:['/volvelle/guide.html#map','#plot img','map'],
 options:['/volvelle/guide.html#options','#plot img','options'],
 metrics:['/volvelle/guide.html#metrics','article','metrics'],
 decisionStart:['/decisions/linked/#new','#try-case',/Try an evening service/],
 switch:['/decisions/linked/#switch','.sw-trial h3',/Extend hours/],
 linked:['/decisions/linked/','.choice',/Book cover/],
 venue:['/decisions/linked/#festival','.experiments .answer h3',/Waitlist check adds/],
 target:['/decisions/linked/#target','.futures',/Find the lowest level/],
 service:['/decisions/service/','#rides',/179/],
 register:['/decisions/register/#example','.record',/Paid reading club/]
};
export async function measureOpenings(engine,names,{runs,width,delay=0,interact}){
 assert.ok(names.every(k=>Object.hasOwn(pages,k)),'Choose from '+Object.keys(pages).join(', '));
 assert.ok(Number.isSafeInteger(runs)&&runs>0&&Number.isFinite(delay)&&delay>=0);
 const server=await startServer();
 let browser;
 try{
  browser=await engine.launch();
  const results={};
  for(const name of names){
   const [path,selector,expected]=pages[name];
   const samples=[];
   for(let i=0;i<runs;i++){
    const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
    p.setDefaultTimeout(8000);
    const errors=[],scripts=new Set();
    p.on('pageerror',error=>errors.push(error.message));
    p.on('request',req=>{if(req.url().endsWith('.js'))scripts.add(req.url())});
    if(delay)await p.route('**/*.js',async route=>{
     await new Promise(done=>setTimeout(done,delay));
     await route.continue();
    });
    // Record from the document on each frame. Locator retries back off by
    // hundreds of milliseconds, which would distort the cold-start times.
    await p.addInitScript(({selector,expectText,family})=>{
     function find(root){
      const el=root.querySelector(selector);
      if(el)return el;
      for(const host of root.querySelectorAll('#plot div,#figures>div')){
       const hit=host.shadowRoot?.querySelector(selector);
       if(hit)return hit;
      }
     }
     async function check(){
      const node=find(document);
      if(!node?.getBoundingClientRect().width||expectText&&!new RegExp(expectText).test(node.textContent)
         ||family&&document.querySelector('#family')?.value!==family)return requestAnimationFrame(check);
      if(node.tagName==='IMG')await node.decode();
      if(!node.isConnected)return requestAnimationFrame(check);
      const content=performance.now();
      requestAnimationFrame(()=>requestAnimationFrame(()=>{window.measured={content,frame:performance.now()}}));
     }
     requestAnimationFrame(check);
    },{selector,expectText:expected.source,family:typeof expected==='string'?expected:null});
    await p.goto(server.base+path,{waitUntil:'commit'});
    const sample=await p.waitForFunction(()=>window.measured).then(v=>v.jsonValue());
    if(interact)sample.interaction=await interact(p,name);
    assert.deepEqual(errors,[]);
    samples.push({...sample,scripts:scripts.size});
    await p.close();
   }
   results[name]=samples;
  }
  return {version:browser.version(),results};
 }finally{
  server.stop();
  await browser?.close();
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const engine=process.env.ENGINE==='webkit'?webkit:chromium;
 const runs=Number(process.env.RUNS||7),width=Number(process.env.WIDTH||390);
 const delay=Number(process.env.MODULE_DELAY||0);
 const names=process.argv.slice(2);
 if(!names.length)names.push(...Object.keys(pages));
 const {results}=await measureOpenings(engine,names,{runs,width,delay});
 for(const [name,samples] of Object.entries(results)){
  const median=k=>Math.round(samples.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(runs/2)]);
  console.log(engine.name(),name,width+'px',delay+'ms/module',runs+' runs, median',
   median('content')+'ms content',median('frame')+'ms frame',median('scripts')+' scripts');
 }
}
