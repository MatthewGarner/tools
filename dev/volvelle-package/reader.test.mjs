import {shift} from '../../decisions/tests/fixtures/shift.mjs';
import {calculationsIn} from '../../volvelle/metric-decision.js';
import {examples} from '../../volvelle/diagrams/examples.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit} from '../pw/node_modules/playwright/index.mjs';
import {bundle} from '../volvelle-markdown/bundle.mjs';
import {specimen} from '../../volvelle/api.js';

const {outputFiles,metafile}=await bundle({
 absWorkingDir:fileURLToPath(new URL('.',import.meta.url)),entryPoints:['reader.js'],
 outdir:'dist',metafile:true,write:false,splitting:true
});
// Playwright's fulfillment body accepts a string or Buffer. esbuild's
// outputFiles.contents is a Uint8Array, so use the decoded JS text instead.
const files=new Map(outputFiles.map(f=>[basename(f.path),f.text]));
const inputs=new Map(Object.entries(metafile.outputs).map(([path,out])=>[basename(path),Object.keys(out.inputs)]));
const origin='https://markdown.invalid';
const html='<meta name="viewport" content="width=device-width"><style>:root{color-scheme:light dark;font:16px system-ui}</style>'+
 '<article><pre id="why" data-info="volvelle why view=map"><code><span></span></code></pre>'+
 '<pre id="other"><code class="language-dsl">example</code></pre></article>'+
 '<section><pre id="paths"><code class="language-volvelle-paths"></code></pre>'+
 '<pre id="map"><code data-info="dsl tool=map"></code></pre></section><div id="slot"></div>';

for(const engine of [chromium,webkit])test(engine.name()+' · enhance rendered Markdown and restore source on disposal',{timeout:20000},async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(6000);
 const errors=[],loaded=new Set();
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const {origin:host,pathname}=new URL(route.request().url());
  const file=pathname.slice(1);
  if(host===origin&&pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  if(host===origin&&files.has(file)){
   const modules=inputs.get(file);
   if(modules.some(name=>name.endsWith('/volvelle/figures/timeline.js')))
    return route.fulfill({status:503,body:'Missing renderer'});
   for(const module of modules)loaded.add(module);
   return route.fulfill({contentType:'text/javascript',body:files.get(file)});
  }
  errors.push(route.request().url());
  return route.abort();
 });
 await page.goto(origin);
 await page.evaluate(async samples=>{
  window.reader=await import('./reader.js');
  for(const {tool,source} of samples)document.querySelector('#'+tool+' span, #'+tool+' code:empty').textContent=source;
  window.original=document.querySelector('#why span');
  window.stopArticle=reader.enhance(document.querySelector('article'));
 },['why','map','paths'].map(specimen));
 await page.locator('#why img').evaluate(img=>img.decode());
 assert.match(await page.locator('#why img').getAttribute('alt'),/Delivery lens/);
 assert.equal(await page.locator('#other code').innerText(),'example');
 assert.equal(await page.locator('#map code').count(),1);
 const readers=()=>[...loaded].filter(name=>/\/volvelle\/(?:path|map)-reader\.js$/.test(name)).map(file=>basename(file)).sort();
 assert.deepEqual(readers(),[]);
 const families=[...loaded].filter(name=>/\/volvelle\/figures\/(?!common\.js)[^.]+\.js$/.test(name));
 assert.deepEqual(families.map(file=>basename(file)),['why.js']);
 const view=page.locator('#why .vvl-picker select');
 assert.equal(await view.inputValue(),'map');
 await view.selectOption('ost');
 assert.doesNotMatch(await page.locator('#why img').getAttribute('alt'),/Delivery lens/);
 await page.locator('#why .vvl-picker button').click();
 await page.locator('#why .toggle').click();
 await page.locator('#why').getByLabel('Status').selectOption('holds');
 await page.locator('#why').getByRole('button',{name:'Update figure'}).click();
 assert.match(await page.locator('#why textarea[aria-label]').inputValue(),/company \[holds\]/);
 assert.match(await page.locator('#why img').getAttribute('alt'),/Delivery lens/);
 assert.equal(await page.locator('#why button').filter({hasText:'Review changes'}).count(),0);
 await page.evaluate(sample=>{window.stopLandscape=reader.mountFigure(document.querySelector('#slot'),sample)},specimen('wardley'));
 await page.locator('#slot .toggle').click();
 await page.locator('#slot').getByLabel('Evolution').selectOption('commodity');
 await page.locator('#slot').getByRole('button',{name:'Update figure'}).click();
 assert.match(await page.locator('#slot textarea[aria-label]').inputValue(),/Private circle @ commodity/);
 await page.evaluate(()=>{stopLandscape();window.stopSection=reader.enhance()});
 await page.locator('#map img').evaluate(img=>img.decode());
 await page.locator('#paths img').evaluate(img=>img.decode());
 assert.deepEqual(readers(),['map-reader.js','path-reader.js']);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
 // The default poster fits the article. The wide plate remains available
 // with its controls for native scale, overview and keyboard panning.
 await page.setViewportSize({width:840,height:900});
 const map=page.locator('#map img');
 const mapButton=name=>page.locator('#map').getByRole('button',{name});
 await mapButton('Wide map').waitFor();
 await map.evaluate(img=>img.decode());
 assert.ok(await map.evaluate(img=>img.naturalWidth===img.clientWidth));
 const reading=await map.getAttribute('src');
 assert.match(decodeURIComponent(reading),/data-map-layout="article"/);
 await mapButton('Wide map').click();
 await page.waitForFunction(()=>document.querySelector('#map > div').shadowRoot.querySelector('img').alt!==''&&document.querySelector('#map > div').shadowRoot.querySelector('img').naturalWidth>1000);
 const nativeSize=()=>map.evaluate(img=>img.width>=img.naturalWidth);
 assert.ok(await nativeSize());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),840);
 const viewport=page.locator('#map [role=region]');
 await viewport.press('ArrowRight');
 await page.waitForFunction(()=>document.querySelector('#map > div').shadowRoot.querySelector('[role=region]').scrollLeft>0);
 await page.locator('#map').getByRole('button',{name:'Fit to width'}).click();
 assert.ok(await map.evaluate(img=>img.width<=img.parentElement.clientWidth));
 await page.locator('#map').getByRole('button',{name:'Actual size'}).click();
 await map.evaluate(img=>img.decode());
 assert.ok(await nativeSize());
 await page.emulateMedia({media:'print'});
 assert.ok(await map.evaluate(img=>img.width<=img.parentElement.clientWidth));
 await page.emulateMedia({media:'screen'});
 await mapButton('Reading view').click();
 assert.equal(await map.getAttribute('src'),reading);
 assert.equal(await viewport.count(),0);
 await page.locator('#paths [data-path=open]').click();
 await page.locator('#paths [data-path=close]').click();
 await page.locator('#map .toggle').click();
 await page.locator('#map input[name=x]').waitFor();
 assert.equal(await page.evaluate(()=>{
  stopArticle();stopSection();stopArticle();
  return original===document.querySelector('#why span');
 }),true);
 assert.equal(await page.locator('#paths code').textContent(),specimen('paths').source);

 // An old async render must not displace a replacement or leave fonts behind.
 assert.ok(![...loaded].some(name=>name.endsWith('/volvelle-markdown/tree.js')));
 await page.evaluate(sample=>{
  const slot=document.querySelector('#slot');
  const old=reader.mountFigure(slot,sample);
  window.stopNew=reader.mount(slot,'volvelle unknown','<script>never()</script>');
  old();
  window.stopLoaded=reader.mountFigure(document.querySelector('section'),sample);
 },specimen('tree'));
 await page.locator('section img').evaluate(img=>img.decode());
 await page.locator('section .toggle').click();
 await page.locator('section .trial select').waitFor();
 assert.ok([...loaded].some(name=>name.endsWith('/volvelle-markdown/tree.js')));
 assert.match(await page.locator('#slot [role=alert]').innerText(),/Unknown diagram/);
 assert.equal(await page.locator('#slot code').textContent(),'<script>never()</script>');
 assert.equal(await page.locator('#slot script').count(),0);
 await page.evaluate(()=>{stopNew();stopLoaded()});
 for(const [tool,field,value] of [['bets','Stake · £k','12.5'],['case','Still unresolved','Invite a second cohort']]){
  const slot=page.locator('#slot');
  const loadedEditor=()=>[...loaded].some(name=>name.endsWith('/volvelle-markdown/'+tool+'.js'));
  assert.equal(loadedEditor(),false);
  await page.evaluate(sample=>{window.stopRecord=reader.mountFigure(document.querySelector('#slot'),sample)},specimen(tool));
  await slot.locator('.toggle').click();
  assert.equal(loadedEditor(),true);
  await slot.getByLabel(field).fill(value);
  await slot.getByRole('button',{name:'Update figure'}).click();
  assert.ok((await slot.locator('textarea[aria-label]').inputValue()).includes(value));
  await page.evaluate(()=>stopRecord());
 }
 // If an asset is unavailable, preserve its DSL and keep the rest usable.
 await page.evaluate(([bad,good])=>{
  const slot=document.querySelector('#slot');
  window.stopFailed=reader.mountFigure(slot,bad);
  window.stopGood=reader.mountFigure(document.querySelector('section'),good);
 },[specimen('timeline'),specimen('why')]);
 await page.locator('#slot [role=alert]').waitFor();
 assert.equal(await page.locator('#slot code').textContent(),specimen('timeline').source);
 await page.locator('section img').evaluate(img=>img.decode());
 await page.evaluate(()=>{stopFailed();stopGood()});
 assert.equal(await page.locator('head style').count(),1);
 // Resolve references within this article only, including a later metric.
 assert.ok(![...loaded].some(name=>name.endsWith('/volvelle/metric-decision-view.js')));
 await page.evaluate(()=>{
  const article=document.createElement('article');article.id='connected';
  document.body.append(article);
  article.innerHTML='<pre><code class="language-volvelle-tree"></code></pre><pre><code class="language-volvelle-metrics"></code></pre>';
  const source='Hire?\n  Book: -500\n    Busy (p=30% live [[#busy]]): 2000\n    Quiet (p=rest): 100\n  Rotate: 250';
  article.querySelector('code').textContent=source;
  article.querySelectorAll('code')[1].textContent='id: busy\nRate = 0.6';
  window.stopCalcs=reader.enhance(article);
  window.stopIsolated=reader.mount(document.querySelector('#slot'),'volvelle tree',source);
 });
 assert.equal(await page.locator('#connected .choice').textContent(),'Book');
 // Both figures have a copy status paragraph. Check the actual metric.
 await page.locator('#connected footer p').filter({hasText:'Used by Hire'}).waitFor();
 assert.equal(await page.locator('#slot .choice').textContent(),'Rotate');
 assert.equal(await page.locator('#slot [role=alert]').count(),1);
 await page.evaluate(()=>{stopCalcs();stopIsolated()});
 assert.equal(await page.locator('#connected code').count(),2);
 // Replay the same note checked by the visual editor and agent tests.
 for(const [ready,choice,total] of [[9,'Local',1.5],[8,'Tie · Local / Agency',2]]){
  await page.evaluate(records=>{
   const article=document.querySelector('#connected');
   article.replaceChildren(...records.map(({tool,source})=>{
    const pre=document.createElement('pre'),code=document.createElement('code');
    code.dataset.info=tool==='decision'?'volvelle tree':'volvelle-'+tool;
    code.textContent=source;
    pre.append(code);
    return pre;
   }));
   window.stopCalcs=reader.enhance(article);
  },calculationsIn(shift.replace('Count = 9','Count = '+ready)));
  const decision=page.locator('#connected > div').first();
  assert.equal(await decision.locator('.choice').textContent(),choice);
  assert.equal(await decision.locator('.change').textContent(),total+' hours · lowest expected value');
  assert.match(await decision.locator('.follow-up').textContent(),/Short → Reserve/);
  const agency=decision.getByRole('row',{name:/Agency/}).getByRole('cell').last();
  assert.equal((await agency.innerText()).replace(/\s+/g,' '),ready===8?'2 hours Lowest':'2 hours');
  await decision.getByText('Show working',{exact:true}).click();
  assert.match(await decision.locator('details[open]').innerText(),/Short = lowest of .*Reserve 6 hours.*Overtime 8 hours/);
  await page.evaluate(()=>stopCalcs());
 }
 assert.ok(![...loaded].some(name=>name.endsWith('/volvelle/diagrams/render.js')));
 for(const [language,source] of Object.entries(examples)){
  await page.evaluate(([language,source])=>{
   window.stopDiagram=reader.mount(document.querySelector('#slot'),language,source);
  },[language,source]);
  await page.locator('#slot svg').waitFor();
  await page.locator('#slot summary').first().click();
  const editor=page.locator('#slot textarea');
  if(language==='volvelle-boundary'){
   const slot=page.locator('#slot');
   await slot.getByRole('slider',{name:'Chance of Busy'}).press('ArrowRight');
   assert.match(await slot.locator('svg').getAttribute('aria-label'),/At 66% for Busy/);
   assert.equal(await editor.inputValue(),source);
   assert.ok(await editor.isDisabled());
   await slot.getByRole('button',{name:'Discard trial'}).click();
   assert.match(await slot.locator('svg').getAttribute('aria-label'),/At 65% for Busy/);
   await slot.getByRole('button',{name:'Try tie at 4/7'}).click();
   await slot.getByRole('button',{name:'Keep chance'}).click();
   assert.equal(await editor.inputValue(),source.replace('65%','4/7'));
   await slot.getByRole('button',{name:'Undo',exact:true}).click();
   assert.equal(await editor.inputValue(),source);
  }
  if(language==='volvelle-forecast'){
   const slot=page.locator('#slot');
   await slot.getByRole('button',{name:'Record result'}).click();
   await slot.getByRole('combobox',{name:'Outcome'}).selectOption('void');
   await slot.getByLabel('Evidence or reason').fill('No signed log');
   await slot.getByRole('button',{name:'Add result'}).click();
   assert.match(await slot.locator('svg').getAttribute('aria-label'),/Brier score 0.2175.*Void.*No signed log/);
   await slot.getByRole('button',{name:'Undo',exact:true}).click();
   assert.equal(await editor.inputValue(),source);
  }
  await editor.fill(source+'\n// portable change');
  await editor.press('Meta+Enter');
  await page.locator('#slot').getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await editor.inputValue(),source);
  await page.evaluate(()=>stopDiagram());
 }
 assert.equal(await page.locator('#slot>div').count(),0);
 assert.deepEqual(errors,[]);
});
