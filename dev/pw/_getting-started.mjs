import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

export async function startFromTools(page,base){
 await page.goto(base+'/');
 const start=page.getByRole('link',{name:/Start a multi-part decision/i});
 assert.equal(await start.count(),1,'A new visitor can start a multi-part decision from Tools');
 const gallery=page.getByRole('link',{name:/Find a figure/i});
 assert.equal(await gallery.getAttribute('href'),'/volvelle/');
 const input=page.getByRole('searchbox');
 for(const [query,href] of [['Causal loop','/volvelle/guide.html#loop'],['Conditional roadmap','/roadmap/'],['multi part decision','/decisions/'],['multipart decisions','/decisions/']]){
  await input.fill(query);
  assert.equal(await page.locator('.matches a').first().getAttribute('href'),href,query);
 }
 await input.fill('');
 await start.click();
 assert.equal(await page.locator('header .section').textContent(),'Decisions');
 assert.equal(await page.getByRole('link',{name:'Your work',exact:true}).getAttribute('href'),'/explore/#recent-work');
 await page.getByRole('link',{name:/Is it worth the risk/}).click();
 const form=page.locator('#starter');
 await form.waitFor({timeout:3000});
 const question='Should we try the evening shift?';
 for(const [key,value] of Object.entries({question,option:'Extend hours',alternative:'Keep hours',chance:'60',win:'900',loss:'-100',fixed:'300'})){
  await form.locator('[name='+key+']').fill(value);
 }
 await form.getByRole('button',{name:/Create decision/}).click();
 const doc=linked(page);
 await atTree(page,base);
 await doc.ready();
 assert.match((await page.locator('#preview').innerText()).replace(/\s+/g,' '),new RegExp(question.replace('?','\\?')));
 const source=await doc.source.inputValue();
 assert.ok(source.includes(question)&&source.includes('live [[#'));
 assert.ok(!source.includes('Busy Saturdays')&&!page.url().includes('evening'));
 assert.equal(await page.locator('#figures>div').count(),2);
 assert.equal(await page.locator('#warns').innerText(),'');
 assert.ok(await page.locator('[data-do=save]').isVisible());
 await doc.source.fill(source+'\n\nKeep my draft');
 await page.goto(base+'/tree/');
 await doc.ready();
 assert.ok((await doc.source.inputValue()).endsWith('Keep my draft'));
}

export async function getStarted(page,url){
 await page.goto(url);
 await page.locator('a.sample').first().waitFor();
 const checkHome=async()=>{
  const home=page.locator('header').getByRole('link',{name:'Tools',exact:true});
  assert.equal(await home.getAttribute('href'),'/');
  const box=await home.boundingBox();
  assert.ok(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=page.viewportSize().width);
 };
 await checkHome();
 const start=page.getByRole('link',{name:/Getting started/});
 assert.equal(await start.count(),1,'Setup is explicit in the gallery');
 await start.click();
 await page.locator('#obsidian').waitFor();
 await checkHome();
 assert.equal(await page.locator('h1').innerText(),'Get started with Volvelle');
 await page.locator('#example img').evaluate(img=>img.decode());
 await page.goto(url+'guide.html#tree');
 await page.locator('#plot img').waitFor();
 await checkHome();
 await page.locator('#copy').click();
 const setup=page.locator('#notice a');
 await setup.waitFor({timeout:3000});
 assert.equal(await setup.getAttribute('href'),'./notes.html');
 assert.ok((await page.evaluate(()=>window.block)).includes('volvelle'));
 await setup.click();
 assert.equal(await page.locator('#obsidian code').first().textContent(),'volvelle-figures');
}
