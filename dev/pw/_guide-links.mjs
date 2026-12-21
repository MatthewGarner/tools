import assert from 'node:assert/strict';
import {tools,fromState} from '../../volvelle/notation.js';
import {load} from '../../volvelle/v1.js';
import {calculationTypes} from '../../volvelle/metric-info.js';
import {names as diagrams} from '../../volvelle/diagrams/fences.js';
import {decodeHash} from '../../assets/series.js';

// Derive the list from the supported languages, independently of the cards.
// Clicking the picture and pressing Enter must never bypass the lesson.
export async function galleryLinks(page,url){
 const keys=[...tools,...Object.keys(diagrams),...calculationTypes].sort();
 const tiles=page.locator('a.sample');
 await tiles.first().waitFor();
 assert.deepEqual(await tiles.evaluateAll(links=>links.map(a=>a.href).sort()),
  keys.map(k=>url+'guide.html#'+k).sort(),'Every figure opens its own Volvelle lesson');
 assert.deepEqual(await page.locator('.plate a[href*="diagrams.html#"]').evaluateAll(links=>links.map(a=>a.hash.slice(1)).sort()),
  Object.keys(diagrams).sort(),'Standalone styling and SVG export remain reachable');
}

// The guide is a language lesson. Every opening view must survive the
// trip to the full editor without requiring a draft, project or account.
export async function guideLinks(book,url){
 await book.goto(url+'guide.html#options');
 const find=book.locator('#find'),toggle=book.locator('#search'),family=book.locator('#family');
 const open=book.locator('#openTool[href]');
 const selected=tool=>book.locator('#index a[aria-current][href="#'+tool+'"]').waitFor({state:'attached'});
 if(await toggle.isVisible()){
  await toggle.click();
  await find.fill('no such example');
  await book.locator('#empty').waitFor();
  await find.press('Escape');
  assert.ok(await toggle.evaluate(el=>el===document.activeElement));
  await toggle.click();
 }
 await find.fill('holding costs');
 assert.equal(await book.locator('#index a:visible').count(),1);
 await find.press('Enter');
 assert.equal(await open.count(),0);
 if(await toggle.isVisible()){
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await toggle.click();
 }else await find.fill('');
 await find.fill('roadmap');
 await book.locator('#index a[href="#roadmap"]').click();
 await selected('roadmap');
 if(!await toggle.isVisible())await find.fill('');
 for(const tool of tools){
  if(await family.isVisible())await family.selectOption(tool);
  else await book.locator('#index a[href="#'+tool+'"]').click();
  await selected(tool);
  const api=await load(tool);
  const views=Object.keys(api.describe().views);
  await book.locator('#plot img').waitFor();
  for(const view of views.length?views:[null]){
   if(views.length>1)await book.locator('#view').selectOption(view);
   await open.waitFor({state:'attached'});
   const link=new URL(await open.getAttribute('href'),url);
   assert.equal(link.origin,new URL(url).origin);
   assert.equal(link.pathname,'/'+tool+'/');
   assert.equal(link.search,'');
   const f=fromState(tool,await decodeHash(link.hash.slice(1)));
   assert.equal(f.source,await book.locator('#source').inputValue());
   if(view)assert.equal(api.check(f).view,view,tool+' · '+view);
  }
 }
 if(await family.isVisible())await family.selectOption('roadmap');
 else await book.locator('#index a[href="#roadmap"]').click();
 await selected('roadmap');
 await book.locator('#view').selectOption('register');
 if(await book.locator('#showEditor').isVisible())await book.locator('#showEditor').click();
 const source=book.locator('#source');
 const revised=await source.inputValue()+'\n// Copy only this example';
 await source.fill(revised);
 const [editor]=await Promise.all([book.waitForEvent('popup'),open.click()]);
 try{
  await editor.locator('#preview svg text').first().waitFor({state:'attached'});
  assert.equal(new URL(editor.url()).pathname,'/roadmap/');
  assert.equal(await editor.evaluate(()=>!!window.opener),false);
  assert.equal((await decodeHash(new URL(editor.url()).hash.slice(1))).t,revised);
  assert.equal(await source.inputValue(),revised);
 }finally{await editor.close()}
 // Undo can beat the delayed redraw. A restored link must still work.
 await source.fill('');
 assert.equal(await open.count(),0);
 await book.locator('#undo').click();
 await open.waitFor();
 assert.equal(await source.inputValue(),revised);
}
