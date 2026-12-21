// Local, same-machine timing evidence. CI exercises comparison logic only.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {cpus} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const journeys=['map','linked'];
const engines=['chromium','webkit'];

export function compare(before,after){
 assert.deepEqual(after.conditions,before.conditions,'Measurement conditions changed. Capture a fresh baseline on this machine.');
 const rows=[];
 for(const engine of engines)for(const journey of journeys)for(const measure of ['frame','interaction']){
  const median=report=>{
   const samples=report[engine]?.[journey]?.map(item=>item[measure]);
   assert.ok(samples?.length===report.conditions.runs&&samples.every(ms=>Number.isFinite(ms)&&ms>0),
    'Invalid timing samples for '+[engine,journey,measure].join(' '));
   return samples.toSorted((a,b)=>a-b)[Math.floor(samples.length/2)];
  };
  const from=median(before),to=median(after);
  rows.push({engine,journey,measure,before:Math.round(from),after:Math.round(to),
   delta:Math.round(to-from)||0,review:to-from>16&&to>from*1.2});
 }
 return rows;
}

// Measure inside the page. A toolbar mutation, stale image or pending
// calculation must never count as the result of the action.
async function interact(page,name){
 return page.evaluate(async name=>{
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const map=name==='map';
  const outcome=()=>map?document.querySelector('#plot img'):
   document.querySelector('#figures [data-type=decision]')?.shadowRoot?.querySelector('.choice');
  const before=outcome();
  const previous=before.src;
  const button=document.querySelector(map?'#try':'#pinned');
  const start=performance.now();
  button.click();
  for(;;){
   if(performance.now()-start>5000)throw Error('No updated result after '+name+' interaction');
   const result=outcome();
   if(result?.getBoundingClientRect().width&&(map?result.src!==previous:result.textContent==='Rotate')){
    if(map)await result.decode();
    await frame();await frame();
    if(result===outcome())return performance.now()-start;
   }
   await frame();
  }
 },name);
}

async function run([mode,file,...extra]){
 if(!['save','compare'].includes(mode)||!file||extra.length)
  throw Error('Usage: node dev/quality-baseline.mjs save|compare /tmp/before.json');
 const before=mode==='compare'?JSON.parse(readFileSync(file,'utf8')):null;
 const runs=Number(process.env.RUNS||7),width=Number(process.env.WIDTH||390);
 assert.ok(Number.isSafeInteger(runs)&&runs>0&&Number.isSafeInteger(width)&&width>0,'Use positive integer RUNS and WIDTH');
 const {measureOpenings}=await import('./volvelle-opening-speed.mjs');
 const browsers=await import('./pw/node_modules/playwright/index.mjs');
 const conditions={version:1,cpu:cpus()[0].model,platform:process.platform,arch:process.arch,runs,width};
 const after={conditions};
 for(const engine of engines){
  const {version,results}=await measureOpenings(browsers[engine],journeys,{runs,width,interact});
  conditions[engine]=version;
  after[engine]=results;
 }
 const rows=compare(mode==='save'?after:before,after);
 console.log(runs,'fresh sessions per journey at',width+'px. Medians in ms through two frames.');
 console.table(rows);
 execFileSync(process.execPath,['dev/volvelle-fit.mjs','dev/quality-baseline.md'],{stdio:'inherit'});
 if(mode==='save'){
  writeFileSync(file,JSON.stringify(after,null,2)+'\n',{flag:'wx'});
  console.log('Saved',file);
 }else if(rows.some(r=>r.review)){
  console.error('Review medians up by over 20% and 16 ms. Compare on an idle machine and inspect the flagged journey.');
  process.exitCode=1;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run(process.argv.slice(2));
