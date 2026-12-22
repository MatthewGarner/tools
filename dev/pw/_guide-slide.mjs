/* A figure leaves the guide as a picture: the one on the page now, dated for its writer. */
import assert from 'node:assert/strict';
import {names as diagrams} from '../../volvelle/diagrams/fences.js';
import {tools,today} from '../../volvelle/notation.js';
import {calculationTypes} from '../../volvelle/metric-info.js';

const drawn=page=>page.locator('#plot').locator('img, article').first().waitFor();
export async function guideSlides(browser,url){
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();
 const scripts=[];page.on('request',r=>scripts.push(new URL(r.url()).pathname));
 const toggle=page.locator('#slide'),copy=page.getByRole('button',{name:'Copy image'}),about=page.locator('.slide .sub');
 const picture=()=>page.locator('.slide img').evaluate(img=>decodeURIComponent(img.src));
 await page.goto(url+'guide.html#tree');
 await drawn(page);
 assert.ok(!scripts.some(path=>path.endsWith('/slide-panel.js')),'reading a lesson loads no slide code');
 for(const width of [1280,1171,900,768,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'the buttons fit at '+width);
 }
 await toggle.click();
 await about.filter({hasText:/pt$/}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'the panel fits a small phone');
 await page.setViewportSize({width:1280,height:900});
 assert.match(await picture(),/2027-01-05/,'the lesson keeps its reporting date');
 await copy.click();
 await page.getByText('Copied. Paste it into your slide.').waitFor();
 assert.deepEqual(await page.evaluate(async()=>{
  const [item]=await navigator.clipboard.read(),image=await createImageBitmap(await item.getType('image/png'));
  return [image.width,image.height];
 }),[3840,2160]);
 // An edit must never leave the previous figure ready to copy.
 const source=page.locator('#source');
 const held=await source.evaluate(area=>{
  area.value=area.value.replace('Keep solo reading','Quokka reading');
  area.dispatchEvent(new Event('input',{bubbles:true}));
  return [...document.querySelectorAll('.slide footer button')].every(b=>b.disabled);
 });
 assert.ok(held,'both buttons wait for the redraw');
 await copy.and(page.locator(':enabled')).waitFor();
 const own=await picture();
 assert.match(own,/Quokka/);
 assert.ok(own.includes(today())&&!own.includes('2027-01-05'),'a figure of your own has the real date');
 await source.fill('');
 await about.filter({hasNotText:/pt$/}).waitFor();
 assert.ok(await copy.isDisabled(),'an empty source has no slide');
 await page.locator('#reset').click();
 // Every language the guide teaches, from its own registries.
 for(const tool of [...tools,...Object.keys(diagrams),...calculationTypes]){
  await page.evaluate(id=>{location.hash=id},tool);
  await page.locator('#index a[aria-current][href="#'+tool+'"]').waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false',tool+' starts closed');
  await drawn(page);
  await toggle.click();
  await about.filter({hasText:/pt$/}).waitFor({timeout:8000});
  assert.ok(await copy.isEnabled(),tool+' can be copied');
 }
 // The linked decision opens on itself and can offer the metric beside it.
 const figure=page.locator('#slidePanel label').filter({hasText:/^Figure/}).locator('select');
 if(await page.locator('#family').inputValue()!=='decision'){
  await page.evaluate(()=>{location.hash='decision'});
  await page.locator('#index a[aria-current][href="#decision"]').waitFor();
  await drawn(page);await toggle.click();
 }
 await about.filter({hasText:/pt$/}).waitFor();
 const before=await picture();
 await figure.selectOption('0');
 await page.waitForFunction(old=>decodeURIComponent(document.querySelector('.slide img').src)!==old,before);
 await context.close();
}
