import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../pw/node_modules/playwright/index.mjs';
import {tools,specimen,render,check} from '../../atlas/api.js';

const pack=fileURLToPath(new URL('./pack.mjs',import.meta.url));
const manifest=JSON.parse(readFileSync(new URL('./manifest.json',import.meta.url)));

test('a clean consumer can install the tarball offline and run the example',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'atlas-consumer-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const run=(exe,...args)=>execFileSync(exe,args,{cwd,encoding:'utf8'});
 const read=name=>readFileSync(join(cwd,name),'utf8');
 run(process.execPath,pack,cwd);
 writeFileSync(join(cwd,'package.json'),'{"private":true}');
 const tar=readdirSync(cwd).find(name=>name.endsWith('.tgz'));
 run('npm','install','--offline','--ignore-scripts','--no-fund','--no-audit','./'+tar);
 const installed='node_modules/'+manifest.name;
 assert.deepEqual(JSON.parse(read(installed+'/package.json')),manifest);
 cpSync(join(cwd,installed,'example'),cwd,{recursive:true});
 run(process.execPath,'prepare.mjs');
 assert.equal(read('review.md').trim(),read('strategy.md').replace('owner: Product','owner: Front desk').trim());
 assert.match(read('decision.svg'),/Front desk/);

 await t.test('installed exports match native diagnostics, SVGs and the schema',()=>{
  // Run bare imports from the temporary project, with no source tree imports.
  const output=run(process.execPath,'--input-type=module','-e',`
   import {tools,specimen,render,check} from '@tools-lab/atlas';
   import schema from '@tools-lab/atlas/schema' with {type:'json'};
   const samples=tools.map(specimen).concat({tool:'paths',source:'decision test:\\n  question: Ready?'});
   const rendered=samples.map(f=>[check(f,{today:'2027-01-01'}),render(f,{today:'2027-01-01',width:382,dark:true}).svg]);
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

 await t.test('the standalone review loads only its own files and supports local trials',async t=>{
  const routes=new Map([['/','index.html'],['/review.md','review.md'],['/decision.svg','decision.svg']]);
  for(const file of readdirSync(join(cwd,installed)))if(file.endsWith('.js'))routes.set('/'+installed+'/'+file,installed+'/'+file);
  const server=createServer((req,res)=>{
   const file=routes.get(req.url);
   if(!file){res.writeHead(404).end();return}
   const mime={js:'text/javascript',html:'text/html',md:'text/markdown',svg:'image/svg+xml'};
   res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]+'; charset=utf-8'}).end(read(file));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors=[];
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
   if(process.env.ATLAS_SHOTS)await page.screenshot({path:process.env.ATLAS_SHOTS+'-'+width+'-'+colorScheme+'.png',fullPage:true});
  }
  await page.locator('[data-path=open]').click();
  await page.locator('button[data-path="try:yes"]').click();
  await page.locator('button[data-path=reset]').waitFor();
  await page.locator('[data-path=close]').click();
  await page.locator('#figure img').evaluate(img=>img.decode());
  assert.deepEqual(errors,[]);
 });
});
