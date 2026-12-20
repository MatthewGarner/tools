import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from '../pw/node_modules/playwright/index.mjs';
import {tools,specimen,render,check,blocks} from '../../volvelle/api.js';
import {readFundingNote} from '../../bets/funding-inputs.js';
import {readSettings} from '../../volvelle/buses-note.js';
import {testHandbook} from './test-handbook.mjs';
import {fences} from '../../volvelle/diagrams/fences.js';

const release=fileURLToPath(new URL('./release.mjs',import.meta.url));
const manifest=JSON.parse(readFileSync(new URL('./manifest.json',import.meta.url)));

test('a clean consumer can install the tarball offline and run the example',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'volvelle-consumer-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const run=(exe,...args)=>execFileSync(exe,args,{cwd,encoding:'utf8'});
 const read=name=>readFileSync(join(cwd,name),'utf8');
 run(process.execPath,release,'downloads');
 const {version}=manifest;
 const tar='tools-lab-volvelle-'+version+'.tgz';
 await t.test('the release contains only matched archives, plugin files and examples',()=>{
  const plugin=JSON.parse(read('downloads/manifest.json'));
  assert.equal(plugin.version,version);
  const notices=['OFL-DM-Sans.txt','OFL-Instrument-Serif.txt'];
  const files=['main.js','manifest.json',...notices];
  const zip=name=>'Volvelle-'+name+'-'+version+'.zip';
  const members=name=>run('unzip','-Z1','downloads/'+zip(name)).trim().split('\n');
  assert.deepEqual(members('Obsidian'),files.map(n=>plugin.id+'/'+n));
  assert.deepEqual(members('browser'),['volvelle-markdown.mjs',...notices].map(n=>'browser/'+n));
  // The default 1 MiB child-process pipe can reject an intact plugin
  // before comparison. Bound each extraction by the actual candidate.
  for(const file of files){
   const expected=readFileSync(join(cwd,'downloads',file));
   const bytes=execFileSync('unzip',['-p','downloads/'+zip('Obsidian'),plugin.id+'/'+file],
    {cwd,maxBuffer:expected.byteLength+1});
   assert.ok(bytes.equals(expected),file+' must match the standalone download byte for byte');
  }
  const names=[...files,tar,'Volvelle-bus-service.md','Volvelle-Saturday-buses.md','Volvelle-funding.md','Volvelle-reading-club.md','Volvelle-reading.html','Volvelle-reading.md',zip('Obsidian'),zip('browser')].sort();
  assert.deepEqual(readdirSync(join(cwd,'downloads')).sort(),[...names,'SHA256SUMS'].sort());
  assert.equal(read('downloads/SHA256SUMS'),names.map(n=>
   createHash('sha256').update(readFileSync(join(cwd,'downloads',n))).digest('hex')+'  '+n+'\n').join(''));
  const funding=read('downloads/Volvelle-funding.md');
  assert.deepEqual(readFundingNote(funding).rules.needs,[[1,0],[2,0]]);
  assert.match(funding,/\+£27k/);
  assert.equal(readSettings(read('downloads/Volvelle-Saturday-buses.md')).west,2);
  const diagrams=read('downloads/Volvelle-bus-service.md');
  assert.deepEqual([...diagrams.matchAll(/^```(volvelle-\w+)/gm)].map(m=>m[1]),fences);
  const figures=blocks(read('downloads/Volvelle-reading.md'));
  assert.deepEqual(figures.map(f=>f.tool),tools);
  for(const f of figures)assert.deepEqual(check(f,{today:'2027-01-05'}).warnings,[]);
 });
 writeFileSync(join(cwd,'package.json'),'{"private":true}');
 run('npm','install','--offline','--ignore-scripts','--no-fund','--no-audit','./downloads/'+tar);
 const installed='node_modules/'+manifest.name;
 assert.deepEqual(JSON.parse(read(installed+'/package.json')),manifest);
 cpSync(join(cwd,installed,'example'),cwd,{recursive:true});
 cpSync(join(cwd,installed,'handbook'),join(cwd,'handbook'),{recursive:true});
 run(process.execPath,'prepare.mjs');
 assert.equal(read('review.md').trim(),read('strategy.md').replace('owner: Product','owner: Front desk').replace('6 out of 10','8 out of 10').trim());
 assert.match(read('decision.svg'),/Front desk/);

 await t.test('offline CLI and guarded API change one figure in place',()=>{
  const bin=join(cwd,'node_modules/.bin/volvelle');
  const invoke=(input,...args)=>execFileSync(bin,args,{cwd,input,encoding:'utf8'});
  const before='---\ntags: [workshop]\n---\n'+read('strategy.md')+'\n<!-- context -->\n';
  assert.equal(invoke(before,'edit','--figure','waitlist','--set','decision.refill.owner=Front desk'),before.replace('owner: Product','owner: Front desk'));
  assert.equal(JSON.parse(invoke(before,'check')).figures[0].figure.id,'waitlist');
  const style=JSON.parse(invoke(before,'style','--preset','Studio'));
  assert.equal(style.figures[0].changed,true);
  assert.equal(style.brand.palette,'ocean');
  writeFileSync(join(cwd,'Studio.json'),JSON.stringify({format:'volvelle-style/1',brand:style.brand}));
  const themed=invoke(before,'style','--file','Studio.json','--markdown');
  assert.match(themed,/palette: ocean/);
  assert.equal(invoke(themed,'style','--preset','Studio','--markdown'),themed);
  assert.match(invoke(before,'svg','--figure','waitlist'),/^<svg/);
  assert.ok(JSON.parse(invoke('','describe','paths')).views.ripple);
  const Rota=['```volvelle-metrics','id: share','Busy = 0.6','```'].join('\n');
  const Plan=['```volvelle-decision','currency: £','Hire?','  Cover: -500','    Demand',
   '      Busy (p=30% live [[Rota#share]]): 2000','      Quiet (p=rest): 100','  Rotate: 250','```'].join('\n');
  const check=notes=>JSON.parse(invoke(JSON.stringify(notes),'calculate','--notes'));
  const graph=JSON.parse(invoke(JSON.stringify({Rota,Plan}),'links'));
  assert.equal(graph[1].inputs[0].target,0);
  assert.deepEqual(graph[0].users,[{figure:1,input:0}]);
  const fix=JSON.stringify({notes:{Revised:Rota,Plan},change:{note:'Plan',block:0,input:0,
   replacement:'Revised#share',expectedSource:Plan.split('\n').slice(1,-1).join('\n')}});
  const patch=JSON.parse(invoke(fix,'relink'));
  assert.equal(patch.impact[0].after.choice,'Cover');
  assert.equal(patch.markdown,undefined);
  assert.equal(invoke(fix,'relink','--markdown'),Plan.replace('Rota#share','Revised#share'));
  const cross={notes:{Rota,Plan},note:'Plan'};
  const listing=JSON.parse(invoke(JSON.stringify(cross),'sensitivity'));
  assert.equal(listing.inputs[0].note,'Rota');
  const endpoints=JSON.stringify({...cross,ranges:[{note:'Rota',id:'share',row:'Busy',low:.2,high:.8}]});
  const ranges=JSON.parse(invoke(endpoints,'sensitivity'));
  assert.equal(ranges.rows[0].changes,true);
  assert.equal(invoke(endpoints,'sensitivity','--markdown'),ranges.markdown);
  const explored=JSON.parse(invoke(JSON.stringify({...JSON.parse(endpoints),explore:true,
   experiment:{accuracy:1,secondAccuracy:1,cost:10,delay:5}}),'sensitivity'));
  const [transition]=explored.exploration.singles[0].switches;
  assert.ok(transition.lower.value<650/1900&&650/1900<transition.upper.value);
  assert.equal(explored.experiment.net,245);
  assert.equal(explored.experiment.breakEvenFee,255);
  assert.doesNotMatch(ranges.markdown,/Rota/);
  const club=read('downloads/Volvelle-reading-club.md');
  const decision=check({club}).figures.at(-1);
  assert.equal(decision.baseline.choice,'Launch');
  assert.equal(decision.current.choice,'Wait');
  assert.equal(decision.plan[0],'Keep the waiting list');
  assert.equal(Math.round(decision.experiment.net),1840);
  const original=blocks(club);
  assert.deepEqual(original.map(f=>f.tool),['tree','roadmap']);
  assert.match(original[0].source,/p=0.6\)/);
  const change={note:'Club',id:'renewal',row:'Chance',value:.6,
   expectedSource:'id: renewal\ntitle: Chance of strong retention\nChance = 0.2'};
  const request=JSON.stringify({notes:{Club:club},change});
  const trial=JSON.parse(invoke(request,'trial'));
  assert.equal(trial.impact.at(-1).after.choice,'Launch');
  assert.equal(trial.impact.at(-1).before.choice,'Wait');
  assert.equal(trial.markdown,undefined);
  const revised=invoke(request,'trial','--markdown');
  assert.equal(revised,club.replace('Chance = 0.2','Chance = 0.6'));
  assert.throws(()=>invoke(JSON.stringify({notes:{Club:revised},change}),'trial','--markdown'),
   e=>e.status===2&&e.stdout===''&&JSON.parse(e.stderr).error.includes('changed'));
  const live=check({Rota,Plan});
  assert.ok(live.verified);
  assert.equal(live.figures[0].usedBy[0].path,'Plan');
  const tree=live.figures[1];
  assert.deepEqual([tree.baseline.choice,tree.current.choice,tree.current.value],['Rotate','Cover',740]);
  assert.equal(check({Rota,Plan:Plan.replace('live','pinned')}).figures[1].current.value,250);
  assert.throws(()=>invoke(Plan,'calculate'),e=>e.status===1&&JSON.parse(e.stdout).figures[0].current===null);
  for(const name of ['v1','markdown','agent','volvelle'])assert.ok(read(installed+'/'+name+'.d.ts'));
 });

 await t.test('installed exports match native diagnostics, SVGs and the schema',()=>{
  // Run bare imports from the temporary project, with no source tree imports.
  const output=run(process.execPath,'--input-type=module','-e',`
   import {tools,specimen,render,check} from '@tools-lab/volvelle';
   import {load,apiVersion} from '@tools-lab/volvelle/v1';
   import assert from 'node:assert/strict';
   import {parse as diagram,render as draw} from '@tools-lab/volvelle/diagrams';
   import {readFileSync} from 'node:fs';
   import {fences} from '@tools-lab/volvelle/diagrams';
   const guide=readFileSync('downloads/Volvelle-bus-service.md','utf8');
   for(const fence of fences){
    const delimiter=String.fromCharCode(96).repeat(3);
    const source=guide.split(delimiter+fence+'\\n')[1].split('\\n'+delimiter)[0];
    const figure=diagram(fence,source);
    if(figure.family==='cascade')assert.equal(figure.rows[1].alternative,'First-time applicants');
    if(figure.family==='capability')assert.deepEqual([figure.gaps,figure.unknown],[4,1]);
    if(figure.family==='allocation')assert.deepEqual(figure.resources.map(r=>r.remaining),[0,-3,3]);
    if(figure.family==='matrix'){
     assert.deepEqual(figure.leaders,['Town hall']);
     assert.equal(figure.rows[2].score,4.7);
     assert.equal(figure.rows[2].veto,'No step-free entrance');
    }
    assert.ok(draw(figure,320,'dark').includes('data-tool="'+figure.family+'"'));
   }
   assert.match(draw(diagram('volvelle-network','Plan\\nBuild <- Plan'),360,'dark'),/<svg/);
   const bands=diagram('volvelle-histogram','unit: £\\nstart: -0.1\\nwidth: 0.1\\ncounts: 3 | 0 | 4');
   assert.equal(bands.total,7);
   assert.equal(bands.rows.at(-1).high,'0.2');
   assert.match(draw(bands,260,'dark'),/0 inclusive to 0.1 exclusive, 0 observations.*0.1 inclusive to 0.2 inclusive, 4 observations/);
   const plot=diagram('volvelle-sensitivity','base: 120\\nunit: £\\nCrew cost = £380: 180 | £530: 30');
   assert.equal(plot.rows[0].span,150);
   assert.match(draw(plot,320,'light'),/£530 → 30.*£380 → 180/);
   import {appendResult,appendForecast} from '@tools-lab/volvelle/diagrams';
   const series=appendForecast('as-of: 2027-03-01\\nyes: 500 rides\\nforecast 2027-03-01 80% for 2027-03-06',
    {made:'2027-03-08',target:'2027-03-13',percent:35});
   const diary=diagram('volvelle-forecast',appendResult(series,{target:'2027-03-06',status:'yes',recorded:'2027-03-08',evidence:'524 rides'}));
   assert.equal(diary.brier,.04);
   assert.match(draw(diary,320,'dark'),/Brier score 0.04.*524 rides.*Open/);
   import {setChance} from '@tools-lab/volvelle/diagrams';
   const route='max: rides\\nchance: Busy 65% | Quiet\\nWest = 200 | 60\\nEast = 140';
   const boundary=diagram('volvelle-boundary',route);
   assert.equal(boundary.switches[0].fraction,'4/7');
   const changed=diagram('volvelle-boundary',setChance(route,boundary.switches[0].exact));
   assert.deepEqual(changed.winners,['West','East']);
   assert.match(draw(changed,320,'dark'),/Tie · West \\+ East/);
   import schema from '@tools-lab/volvelle/schema' with {type:'json'};
   const samples=tools.map(specimen).concat({tool:'paths',source:'decision test:\\n  question: Ready?'});
   const rendered=samples.map(f=>[check(f,{today:'2027-01-01'}),render(f,{today:'2027-01-01',width:382,dark:true}).svg]);
   assert.equal(apiVersion,1);
   for(const [i,f] of samples.entries()){
    const api=await load(f.tool);
    assert.deepEqual(api.check(f,{today:'2027-01-01'}),rendered[i][0]);
    assert.equal(api.render(f,{today:'2027-01-01',width:382,dark:true}).svg,rendered[i][1]);
   }
   console.log(JSON.stringify({tools:schema.$defs.figure.properties.tool.enum,rendered}));
  `);
  const result=JSON.parse(output);
  assert.deepEqual(result.tools,tools);
  const samples=tools.map(specimen).concat({tool:'paths',source:'decision test:\n  question: Ready?'});
  assert.ok(result.rendered.at(-1)[0].diagnostics.length);
  for(const [i,f] of samples.entries()){
   assert.deepEqual(result.rendered[i][0],check(f,{today:'2027-01-01'}));
   assert.equal(result.rendered[i][1],render(f,{today:'2027-01-01',width:382,dark:true}).svg);
  }
 });

 await t.test('a second host can build a static handbook from published entry points',()=>{
  assert.match(run(process.execPath,'handbook/conformance.mjs'),/2 document figures/);
  assert.match(run(process.execPath,'handbook/conformance.mjs','downloads/Volvelle-reading.md'),new RegExp(tools.length+' document figures'));
  run(process.execPath,'handbook/build.mjs');
  assert.equal(read('site/source.md'),read('handbook/saturday.md'));
  const samples=blocks(read('site/source.md'));
  for(const [i,f] of samples.entries())for(const dark of [true,false])for(const width of [288,680]){
   const {svg}=render(f,{article:true,today:'2027-03-01',width,dark});
   assert.equal(read(`site/figure-${i}-${width}-${dark?'dark':'light'}.svg`),svg);
  }
  const input=read('handbook/saturday.md').replace('# Who','# <script>Who</script>').replace('title: Saturday cover','title: </code><script>Cover</script>');
  // Keep the hostile example separate from the article served below.
  cpSync(join(cwd,installed,'handbook'),join(cwd,'hostile'),{recursive:true});
  writeFileSync(join(cwd,'hostile/saturday.md'),input);
  run(process.execPath,'hostile/build.mjs','quoted');
  assert.match(read('quoted/index.html'),/&lt;script&gt;Who/);
  assert.match(read('quoted/index.html'),/&lt;script&gt;Cover/);
  assert.doesNotMatch(read('quoted/index.html'),/<script>/);
  assert.equal(read('quoted/source.md'),input);
 });

 await t.test('the standalone review loads only its own files and supports local trials',async t=>{
  const routes=new Map([['/','index.html'],['/strategy.md','strategy.md'],['/review.md','review.md'],['/decision.svg','decision.svg']]);
  for(const file of readdirSync(join(cwd,'site'),{recursive:true})){
   if(file!=='lib')routes.set('/site/'+file,'site/'+file);
  }
  for(const file of readdirSync(join(cwd,installed)))if(file.endsWith('.js'))routes.set('/'+installed+'/'+file,installed+'/'+file);
  const server=createServer((req,res)=>{
   const file=routes.get(req.url);
   if(!file){res.writeHead(404).end();return}
   const mime={js:'text/javascript',html:'text/html',md:'text/markdown',svg:'image/svg+xml',css:'text/css'};
   res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]+'; charset=utf-8'}).end(read(file));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  await t.test('the static handbook stays usable before, during and after an experiment',()=>
   testHandbook(browser,origin,blocks(read('handbook/saturday.md'))));
  await t.test('the downloadable brief opens from disk and responds offline',async()=>{
   const page=await browser.newPage({offline:true,viewport:{width:375,height:812}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   await page.goto(pathToFileURL(join(cwd,'downloads','Volvelle-reading.html')).href);
   await page.locator('.map-ui').waitFor();
   assert.equal(await page.locator('section>figure').count(),tools.length);
   const list=page.locator('#contents details');
   assert.equal(await list.evaluate(el=>el.open),false);
   await page.locator('#section0 [data-jump="contents"]').click();
   assert.equal(await list.evaluate(el=>el.open),true);
   await page.locator('#contents [data-jump="2"]').click();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'section2');
   await page.locator('[data-path="open"]').first().click();
   await page.locator('[data-path="close"]').first().waitFor();
   await page.locator('.try select').first().selectOption('won');
   assert.match(await page.locator('.try').textContent(),/Expand circles/);
   assert.deepEqual(errors,[]);
   await page.close();
  });
  // A working visual alone cannot tell us whether a host paid for all
  // the other tools. Exercise the installed entry through a cold browser.
  await t.test('each v1 family transfers less than half the full renderer set',async()=>{
   const size=files=>[...files].reduce((sum,file)=>sum+gzipSync(read(installed+'/'+file)).length,0);
   async function transfer(tool){
    const consumer=await browser.newPage();
    const files=new Set();
    await consumer.route('**/*',route=>{
     const {origin:host,pathname}=new URL(route.request().url());
     if(host!==origin)return route.abort();
     if(pathname==='/test')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Host</title>'});
     files.add(pathname.split('/').at(-1));
     return route.continue();
    });
    try{
     await consumer.goto(origin+'/test');
     const entry=tool?'v1':'volvelle';
     await consumer.evaluate(async({src,f})=>{
      const api=await import(src);
      if(f){
       const renderer=await api.load(f.tool);
       if(!renderer.render(f,{width:390}).svg.startsWith('<svg'))throw Error('Missing figure');
      }
     },{src:'/'+installed+'/'+entry+'.js',f:tool?specimen(tool):null});
     assert.ok(files.has(entry+'.js'));
     return size(files);
    }finally{await consumer.close()}
   }
   const full=await transfer(null);
   for(const tool of tools){
    const bytes=await transfer(tool);
    assert.ok(bytes<full/2,tool+' loaded '+bytes+' of '+full+' gzip bytes');
   }
  });
  const page=await browser.newPage();
  const errors=[],requests=new Set();
  page.on('request',req=>requests.add(new URL(req.url()).pathname.split('/').at(-1)));
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route(/^https?:/,route=>{
   const url=route.request().url();
   if(new URL(url).origin===origin)return route.continue();
   errors.push(url);
   return route.abort();
  });
  for(const width of [390,1100])for(const colorScheme of ['dark','light']){
   await page.setViewportSize({width,height:940});
   await page.emulateMedia({colorScheme});
   await page.goto(origin);
   await page.locator('#figure img').evaluate(img=>img.decode());
   assert.equal(await page.locator('h1').innerText(),'Can a waitlist fill empty seats?');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.VOLVELLE_SHOTS)await page.screenshot({path:process.env.VOLVELLE_SHOTS+'-'+width+'-'+colorScheme+'.png',fullPage:true});
  }
  assert.ok(requests.has('v1.js')&&requests.has('markdown.js'));
  for(const name of ['volvelle.js','agent.js','cli.js'])assert.ok(!requests.has(name),name+' is not needed in the article');
  await page.getByText('Compare the DSL').click();
  assert.match(await page.locator('#delta').textContent(),/− enough: At least 6 out of 10/);
  for(const [label,file] of [['Original','strategy.md'],['Revised','review.md']]){
   await page.getByRole('button',{name:label,exact:true}).click();
   await page.locator('#figure img').evaluate(img=>img.decode());
   const link=await page.getByText('Download Markdown').getAttribute('href');
   assert.equal(decodeURIComponent(link.slice(link.indexOf(',')+1)),read(file));
   const owner=label==='Original'?'Product':'Front desk';
   assert.ok(decodeURIComponent(await page.locator('#figure img').getAttribute('src')).includes(owner));
   assert.ok(decodeURIComponent(await page.getByText('Download SVG').getAttribute('href')).includes(owner));
  }
  await page.getByText('Compare the DSL').click();
  await page.locator('[data-path=open]').click();
  await page.locator('button[data-path="try:yes"]').click();
  await page.locator('button[data-path=reset]').waitFor();
  await page.locator('[data-path=close]').click();
  await page.locator('#figure img').evaluate(img=>img.decode());
  assert.deepEqual(errors,[]);
 });
});
