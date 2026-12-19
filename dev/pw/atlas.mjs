import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {trackErrors,report} from './_harness.mjs';
import {tools} from '../../atlas/api.js';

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
  await press('export');
  const [download]=await Promise.all([page.waitForEvent('download'),press('briefHTML')]);
  await page.context().setOffline(true);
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
report('Atlas',{pass,fail:0,min:26});
