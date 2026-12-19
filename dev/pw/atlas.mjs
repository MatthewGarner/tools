import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {trackErrors,report} from './_harness.mjs';
import {openEditor,fileMenuItem} from './assistant-roundtrip-helpers.mjs';
import {encodeHash} from '../../assets/series.js';
import {tools,specimen,toolState} from '../../atlas/api.js';

const url=(process.env.BASE||'http://localhost:8087')+'/atlas/';
const browser=await chromium.launch();
let pass=0;
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},colorScheme:width===390?'dark':'light'});
  const errors=trackErrors(page);
  page.setDefaultTimeout(8000);
  const press=name=>page.locator('[data-do="'+name+'"]:visible').first().click();
  const saved=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('atlas:studio:1'))[0]);
  await page.goto(url);
  await page.locator('.sample').first().waitFor();
  assert.equal(await page.locator('.sample').count(),tools.length);
  for(const tool of tools){
   await press('start:'+tool);
   await page.locator('.cm-content').waitFor();
   assert.equal((await saved()).figures[0].tool,tool);
   assert.equal(await page.locator('#status .ok').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,tool+' fits the page');
   await press('tab:design');
   if(tool==='timeline'){
    await page.locator('[data-setting="layout"]').selectOption('forecast');
    assert.equal(await page.locator('[data-setting="level"]').inputValue(),'80');
    await page.locator('[data-setting="level"]').selectOption('90');
    assert.equal((await saved()).figures[0].level,90);
    assert.match(await page.locator('.native').textContent(),/90%/);
    pass++;
   }
   if(tool==='map'){
    const pin=page.locator('[data-pin]').first();
    const original=(await saved()).figures[0].source;
    await pin.press('ArrowRight');
    assert.notEqual((await saved()).figures[0].source,original);
    await press('undo');
    assert.equal((await saved()).figures[0].source,original);
    pass++;
   }
   await page.locator('a.logo').click();
   await page.locator('.sample').first().waitFor();
   pass++;
  }
  await press('example');
  await page.locator('.document').waitFor();
  assert.equal(await page.locator('.piece').count(),4);
  assert.equal(await page.locator('.related').count(),3);
  await press('edit');
  await page.locator('[data-causal-node="4"]').first().click();
  await page.locator('.card-form input[data-key="label"]').fill('Reading with friends');
  await page.locator('.card-form .primary').click();
  assert.match((await saved()).figures[1].source,/Readers want company/);
  assert.match(await page.locator('#section1 .related').innerText(),/review change/);
  await press('review:0,1');
  await press('accept:0,1,apply');
  assert.match((await saved()).figures[1].source,/Reading with friends @ 19,88/);
  assert.match(await page.locator('#section2 .related').innerText(),/review change/);
  pass++;
  // Leave one linked figure, change both its DSL and view, then review
  // before writing. The entire rest of the strategy must survive intact.
  const before=await saved();
  const first=before.figures[0];
  await press('editFig:0');
  const edited=first.source.replace('Reading with friends','Readers return for their club');
  await press('tool');
  await page.locator('[data-atlas-return]:visible').waitFor();
  assert.equal(new URL(page.url()).pathname,'/why/');
  await page.locator('#viewmap').click();
  await openEditor(page,false);
  const cm=page.locator('#cmhost .cm-content');
  await cm.click();
  await cm.press('ControlOrMeta+a');
  await page.keyboard.insertText(edited);
  await page.locator('[data-atlas-return]').click();
  await page.locator('dialog.native-review[open]').waitFor();
  assert.match(await page.locator('ins').textContent(),/their club/);
  assert.match(await page.locator('.lens').textContent(),/Delivery lens/);
  assert.deepEqual(await saved(),before);
  await press('applyNative');
  assert.deepEqual(await saved(),{...before,figures:[{...first,source:edited,view:'map'},...before.figures.slice(1)]});
  await press('undo');
  assert.deepEqual(await saved(),before);
  pass++;
  await press('export');
  const [download]=await Promise.all([page.waitForEvent('download'),press('briefHTML')]);
  // Ordinary tool visits never offer a return target. Every File menu
  // must be able to start an independent Atlas figure from live source.
  if(width===390)for(const tool of tools){
   const pageUrl=new URL('/'+tool+'/',url);
   const model=specimen(tool);
   if(tool==='bets')model.view='quadrant';
   if(tool==='timeline')Object.assign(model,{view:'forecast',level:90,target:20900});
   pageUrl.hash=await encodeHash(toolState(model));
   await page.goto(pageUrl.href);
   await page.locator('[data-shell-ready]').waitFor();
   assert.equal(await page.locator('[data-atlas-return]').isVisible(),false);
   await fileMenuItem(page,'Open in Atlas',false);
   await page.locator('#margin').waitFor();
   const [f]=(await saved()).figures;
   assert.equal(f.tool,tool);
   assert.equal(f.source,model.source);
   if(['bets','timeline','why'].includes(tool))assert.deepEqual(toolState(f),toolState(model));
   pass++;
  }
  if(width===390){
   // Wait for actual activation before testing a new offline navigation.
   // The first page remains uncontrolled for the lifetime of that page.
   await page.evaluate(()=>Promise.race([
    navigator.serviceWorker.ready.then(({active})=>active.state==='activated'||new Promise(resolve=>{
     active.addEventListener('statechange',()=>resolve(true),{once:true});
    })),
    new Promise((_,reject)=>setTimeout(()=>reject(Error('Offline release did not activate')),15000))
   ]));
   await page.context().setOffline(true);
   await press('tool');
   await page.locator('[data-atlas-return]:visible').click();
   await page.locator('#margin').waitFor();
   assert.equal(await page.locator('dialog[open]').count(),0);
   assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true);
   pass++;
  }else await page.context().setOffline(true);
  // A raw Playwright download path has no suffix. Chromium reads it as
  // text/plain. Exercise the actual file type the browser saves for an author.
  const path=(await download.path())+'-'+download.suggestedFilename();
  await download.saveAs(path);
  await page.goto(pathToFileURL(path).href);
  await page.locator('.map-ui').waitFor();
  await page.locator('.paths-ui [data-path="open"]').first().click();
  await page.locator('.paths-ui [data-path="close"]').first().waitFor();
  await page.locator('.try select').first().selectOption('won');
  assert.match(await page.locator('.try').textContent(),/Expand circles/);
  assert.equal(await page.locator('section>figure').count(),4);
  assert.deepEqual(errors,[]);
  pass++;
  await page.close();
 }
}finally{await browser.close()}
report('Atlas',{pass,fail:0,min:38});
