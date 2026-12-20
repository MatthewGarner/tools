// Cold brief editor comparison, not a CI stopwatch. Each run starts without a worker,
// HTTP cache, pointer hover or a previous document. All fixtures are fictional.
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {specimen,ids,example} from '../volvelle/catalog.js';

const runs=Number(process.env.RUNS||7);
const delay=Number(process.env.MODULE_DELAY||0);
if(!Number.isFinite(delay)||delay<0)throw Error('MODULE_DELAY must be a non-negative number of milliseconds');
const engine=process.env.ENGINE==='webkit'?webkit:chromium;
const jobs=process.argv.slice(2);
const median=a=>a.toSorted((x,y)=>x-y)[Math.floor(a.length/2)];
const server=spawn(process.execPath,['dev/serve.mjs','0','--exit-with-parent'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
 const [output]=await once(server.stdout,'data');
 const url='http://localhost:'+String(output).match(/ on (\d+)/)[1]+'/volvelle/';
 browser=await engine.launch();
 console.log(engine.name(),runs,'fresh sessions per row, medians in ms');
 if(delay)console.log('Simulated delay for each JS request:',delay,'ms');
 const data=[];
 for(const name of jobs.length?jobs:[...ids,'brief']){
  if(!ids.includes(name)&&name!=='brief')throw Error('Unknown diagram '+name);
  const results=[];
  for(let i=0;i<runs;i++){
   const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
   page.setDefaultTimeout(10000);
   const failures=[];
   page.on('pageerror',error=>failures.push(error));
   const brief=name==='brief';
   if(brief)await page.addInitScript(doc=>sessionStorage.setItem('volvelle:studio:1',JSON.stringify([doc])),{
    ...example,brief:true,id:'sample',figures:ids.map(specimen)
   });
   await page.goto(url+(brief?'#drafts':''));
   const button=page.locator('[data-do="'+(brief?'resume:0':'briefWith:'+name)+'"]').first();
   await button.waitFor();
   await page.evaluate(()=>document.fonts.ready);
   if(delay)await page.route('**/*.js',async route=>{
    await new Promise(done=>setTimeout(done,delay));
    await route.continue();
   });
   const opened=await button.evaluate((button,count)=>new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Editor did not mount')),10000);
    let first;
    const drawn=p=>p.childElementCount&&!p.querySelector('.loading-figure');
    const watch=new MutationObserver(()=>{
     const plots=[...document.querySelectorAll('.plot')];
     if(!document.querySelector('.cm-content')||!plots.length||!drawn(plots[0]))return;
     first??=performance.now()-start;
     if(plots.length!==count||!plots.every(drawn))return;
     watch.disconnect();clearTimeout(timeout);
     const mounted=performance.now()-start;
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const js=performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.js'));
      resolve({first,mounted,frame:performance.now()-start,files:js.length,kB:js.reduce((n,r)=>n+r.decodedBodySize,0)/1000});
     }));
    });
    watch.observe(document.querySelector('#page'),{subtree:true,childList:true});
    const start=performance.now();
    button.click();
   }),brief?ids.length:1);
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))});
   const cm=page.locator('.cm-content');
   await cm.focus();
   await page.keyboard.press('Control+Home');
   await page.keyboard.press('End');
   await page.evaluate(()=>{
    window.latency=new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('No drawing after edit')),5000);
     document.addEventListener('beforeinput',()=>{
      const start=performance.now();
      const watcher=new MutationObserver(()=>{
       watcher.disconnect();
       const edit=performance.now()-start;
       requestAnimationFrame(()=>requestAnimationFrame(()=>{
        clearTimeout(timeout);resolve({edit,editFrame:performance.now()-start});
       }));
      });
      watcher.observe(document.querySelector('#plot0'),{subtree:true,childList:true});
     },{once:true,capture:true});
    });
   });
   await page.keyboard.insertText(' pilot');
   const timing=await page.evaluate(()=>window.latency);
   if(failures.length)throw failures[0];
   results.push({...opened,...timing});
   await page.close();
  }
  data.push({name,...Object.fromEntries(Object.keys(results[0]).map(k=>[k,Math.round(median(results.map(r=>r[k])))]))});
 }
 console.table(data);
}finally{
 server.kill();
 await browser?.close();
}
