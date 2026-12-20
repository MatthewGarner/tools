import assert from 'node:assert/strict';
import {blocks} from '../../volvelle/api.js';

export async function testHandbook(browser,origin,figures){
 const url=origin+'/site/index.html';
 const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:820},colorScheme:'dark'});
 try{
  await plain.goto(url);
  await plain.locator('img').first().evaluate(img=>img.decode());
  assert.equal(await plain.locator('button:visible').count(),0);
  await plain.locator('summary').first().click();
  assert.ok(await plain.locator('code').first().isVisible());
  assert.equal(await plain.locator('a[download]').getAttribute('href'),'source.md');
 }finally{await plain.close()}

 const page=await browser.newPage({hasTouch:true}),errors=[],requests=[];
 page.setDefaultTimeout(8000);
 try{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>requests.push(request.url()));
  await page.route(/^https?:/,route=>{
   const path=route.request().url();
   if(path.startsWith(origin+'/site/'))return route.continue();
   errors.push(path);
   return route.abort();
  });
  const first=page.getByRole('button',{name:'Try changes'}).first();
  const dialog=page.getByRole('dialog');
  const sources=async()=>blocks((await page.locator('section code').allTextContents()).join('\n\n'));
  for(const [width,size] of [[320,288],[390,350],[1120,680]])for(const colorScheme of ['light','dark']){
   await page.setViewportSize({width,height:844});
   await page.emulateMedia({colorScheme});
   await page.goto(url);
   await first.waitFor();
   const paths=await page.locator('img').evaluateAll(list=>Promise.all(list.map(async img=>{
    await img.decode();
    return img.currentSrc.split('/').at(-1);
   })));
   assert.deepEqual(paths,figures.map((_,i)=>'figure-'+i+'-'+size+'-'+colorScheme+'.svg'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.VOLVELLE_SHOTS)await page.screenshot({path:process.env.VOLVELLE_SHOTS+'-book-'+width+'-'+colorScheme+'.png',fullPage:true});
  }
  assert.ok(requests.includes(origin+'/site/reader.js'));
  assert.ok(!requests.some(href=>href.includes('/lib/')));
  assert.deepEqual(await sources(),figures);
  const slow=Promise.withResolvers();
  await page.route('**/site/lib/markdown.js',async route=>{
   await slow.promise;await route.continue();
  },{times:1});
  try{
   await Promise.all([page.waitForRequest('**/site/lib/markdown.js'),first.click()]);
   await dialog.getByRole('button',{name:'Close'}).click();
   await page.locator('section button').last().click();
  }finally{slow.resolve()}
  await dialog.locator('img').evaluate(img=>img.decode());
  await dialog.getByRole('button',{name:/Explore positions/}).click();
  await dialog.locator('input[name=x]').waitFor();
  assert.equal(await dialog.locator('#trial>div').count(),1);
  await page.keyboard.press('Escape');
  await page.locator('#trial>div').waitFor({state:'detached'});
  await page.setViewportSize({width:390,height:844});
  await first.tap();
  await dialog.getByRole('button',{name:/Explore decision/}).tap();
  await dialog.locator('.trial select').first().waitFor();
  assert.equal(await dialog.locator('output').textContent(),'£740');
  await dialog.getByRole('slider').fill('0.3');
  assert.equal(await dialog.locator('output').textContent(),'£250');
  assert.equal(await dialog.locator('strong').innerText(),'Rotate staff');
  await dialog.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await dialog.locator('output').textContent(),'£740');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.VOLVELLE_SHOTS)await page.screenshot({path:process.env.VOLVELLE_SHOTS+'-trial.png'});
  await dialog.getByRole('button',{name:'Close',exact:true}).tap();
  await page.locator('#trial>div').waitFor({state:'detached'});
  assert.deepEqual(await sources(),figures);
  assert.ok(!requests.some(href=>/\/(?:volvelle|agent|cli)\.js$/.test(href)));

  // On a fresh document the host itself must recover from a failed import.
  await page.route('**/site/lib/markdown.js',route=>route.abort(),{times:1});
  await page.reload();
  await first.click();
  await dialog.getByText(/reader is unavailable/).waitFor();
  await dialog.getByRole('button',{name:'Close'}).click();
  await page.locator('section img').first().evaluate(img=>img.decode());
  assert.deepEqual(await sources(),figures);
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
}
