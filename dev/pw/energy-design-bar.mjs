/* Design audit regressions: receipts survive delivery; coarse controls expose
   the same edits as the chart without requiring a precise hit. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BASE || 'http://localhost:8087';
const route=tool=>`${BASE}/energy/${tool}/`;
const browser=await chromium.launch();
try{
 for(const tool of ['cycles','risk','frequency','merit-order','intraday']){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage(), errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
  if(['cycles','risk'].includes(tool)){
   await page.locator('#preview:not([inert]) svg').waitFor();
   assert.equal(await page.locator('#assumptionrow').getByRole('button',{name:'Edit assumption',exact:true}).count(),1,'Edit assumption sits in the row at the top of main');
   await page.getByRole('button',{name:'Edit assumption',exact:true}).click();
   await page.locator('.eip-input').waitFor();
   assert.doesNotMatch((await page.locator('[role=status]').allTextContents()).join(' '),/can.t be edited/);
   await page.keyboard.press('Escape');
  }else{
   const range=page.locator('input[type=range]').first();
   assert.ok((await range.boundingBox()).height>=44,'full slider lane must be hittable');
   await range.focus(); await page.keyboard.press('ArrowRight');
   await page.waitForFunction(()=>document.querySelector('.energy-outcome').textContent.length>20);
   assert.equal(await page.locator('.energy-outcome').isVisible(),true);
  }
  if(['merit-order','intraday'].includes(tool)){
   await page.getByRole('button',{name:'Inspect plant',exact:true}).click();
   await page.locator('.mo-callout').waitFor(); await page.keyboard.press('Escape');
  }
  if(tool==='frequency'){
   await page.locator('[data-preset="stack"]').click();
   await page.waitForFunction(()=>document.querySelector('#effinertia').textContent.includes('= 100'));
  }
  await page.locator('[data-act=share]').click(); await page.waitForFunction(()=>/Link copied/.test(document.querySelector('[data-tool-header] [role=status]').textContent));
  const link=await page.evaluate(()=>navigator.clipboard.readText()); assert.ok(new URL(link).hash.length>10);
  const expectedVerdict=await page.locator('#verdict').textContent();
  const recipient=await context.newPage(); await recipient.goto(route(tool)+new URL(link).hash); await recipient.locator('#verdict:not([hidden])').waitFor();
  await recipient.waitForFunction(expected=>document.querySelector('#verdict').textContent===expected,expectedVerdict);
  await recipient.close();
  await page.getByText('Export',{exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#dlsvg').click()]);
  const stream=await download.createReadStream();let svg='';for await(const chunk of stream) svg+=chunk;
  if(tool==='frequency'){ assert.match(svg,/80 GVA·s synchronous/); assert.match(svg,/= 100 GVA·s effective inertia/); }
  assert.match(svg,/data-receipt="true"/); assert.match(svg,/ILLUSTRATIVE MODEL/);
  assert.match(svg,/href="https:\/\/energy.matthewgarner.me\//);
  assert.deepEqual(errors,[]); console.log(`PASS Energy ${tool}: edit controls, phone feedback, recipient and complete SVG receipt`);
  await context.close();
 }
}finally{await browser.close();}

/* Slider tracks: the painted track must reach 3:1 (WCAG 1.4.11) against the surface it sits on, in both themes.
   Merit order's track was --track on the card (1.04:1 light, 1.08:1 dark) and Frequency's --mg-line on the page (1.6:1, 2.4:1). */
{
 const browser2=await chromium.launch();
 try{
  const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4});return 0.2126*r+0.7152*g+0.0722*b};
  const ratio=(a,b)=>{const [hi,lo]=[lum(a),lum(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05)};
  const rgb=s=>s.match(/rgba?\(([^)]+)\)/)[1].split(',').slice(0,3).map(Number);
  for(const tool of ['merit-order','frequency']) for(const scheme of ['light','dark']) for(const width of [1280,390]){
   const context=await browser2.newContext({viewport:{width,height:844},colorScheme:scheme,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const {track,surface}=await page.locator('input[type=range]').first().evaluate(el=>{
    const cs=getComputedStyle(el);
    const track=(cs.backgroundImage.match(/rgba?\([^)]+\)/)||[cs.backgroundColor])[0];
    let n=el,surface='rgb(255, 255, 255)';
    for(;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(c&&!/rgba\(0, 0, 0, 0\)|transparent/.test(c)){surface=c;break}}
    return {track,surface};
   });
   const r=ratio(rgb(track),rgb(surface));
   assert.ok(r>=3,`${tool} ${scheme} ${width}px: slider track ${track} on ${surface} is ${r.toFixed(2)}:1, needs 3:1`);
   await context.close();
  }
  console.log('PASS Energy merit-order and frequency: slider tracks reach 3:1 in light and dark, desktop and phone');
 }finally{await browser2.close();}
}
