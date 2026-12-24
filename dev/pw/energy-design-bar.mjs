/* Design audit regressions: receipts survive delivery; coarse controls expose
   the same edits as the chart without requiring a precise hit. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BASE || 'http://localhost:8087';
const route=tool=>`${BASE}/energy/${tool}/`;
/* the instruments: on a phone their controls are a sheet that a tab opens, and their headline sticks to the top */
const SHEET={'merit-order':'#tab-day',cycles:'#tab-market',risk:'#tab-market',frequency:'#tab-grid'}, HEADLINE={'merit-order':'earn',cycles:'price',risk:'you',frequency:'fnow'};
const browser=await chromium.launch();
try{
 for(const tool of ['cycles','risk','frequency','merit-order']){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage(), errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
  {
   await page.locator(SHEET[tool]).click();   // the phone's controls are a sheet; a tab opens it
   const range=page.locator('input[type=range]:visible').first();
   assert.ok((await range.boundingBox()).height>=44,'full slider lane must be hittable');
   const id=HEADLINE[tool], was=await page.locator('#'+id).textContent();
   await range.focus(); await page.keyboard.press('End');
   await page.waitForFunction(([i,w])=>document.getElementById(i).textContent!==w,[id,was]);
   const seen=await page.evaluate(i=>{const e=document.getElementById(i).getBoundingClientRect(),k=document.getElementById('knobs').getBoundingClientRect();return e.top>=0&&e.bottom<=k.top},id);
   assert.ok(seen,tool+': the headline stays in view above the open controls');
   await page.locator('#close').click();
  }
  if(tool==='frequency'){
   const rate=page.locator('.fq-rocof b');
   assert.ok(await rate.isVisible(),'the initial fall is visible on a phone');
   assert.ok(await rate.evaluate(el=>el.querySelector('small').getBoundingClientRect().top < el.querySelector('span').getBoundingClientRect().bottom),
    'Frequency rate and unit stay on the same line');
   await page.locator('#scenes [data-s="stack"]').click();
   await page.waitForFunction(()=>document.getElementById('fnow').textContent==='49.65');
  }
  await page.locator('[data-act=share]').click(); await page.waitForFunction(()=>/Link copied/.test(document.querySelector('[data-tool-header] [role=status]').textContent));
  const link=await page.evaluate(()=>navigator.clipboard.readText()); assert.ok(new URL(link).hash.length>10);
  const expectedVerdict=await page.locator('#verdict').textContent();
  const recipient=await context.newPage(); await recipient.goto(route(tool)+new URL(link).hash); await recipient.locator('#verdict:not([hidden])').waitFor();
  await recipient.waitForFunction(expected=>document.querySelector('#verdict').textContent===expected,expectedVerdict);
  await recipient.close();
  /* an instrument's headline and chart stick to the top on a phone: a reader scrolls Export to just below them (a click's own
     scroll centres it, which on a phone is under the stuck instrument) */
  const below=sel=>page.locator(sel).evaluate(e=>{const t=document.getElementById('top');scrollBy(0,e.getBoundingClientRect().top-(parseFloat(getComputedStyle(t).top)||0)-t.offsetHeight-16);});
  // An independently chosen number font must survive the whole scene.
  const before = await page.locator('#cv').evaluate(canvas => canvas.toDataURL());
  await page.locator('[data-shell-file] summary').first().click();
  await page.locator('[data-item="figure-fonts"]').click();
  for(const [role,font] of [['display','Georgia'],['body','Verdana'],['number','monospace']]){
    const field = page.locator('[data-typeface="'+role+'-font"]');
    await field.fill(font); await field.press('Tab');
  }
  await page.locator('.visual-type-dialog > button').click();
  assert.notEqual(await page.locator('#cv').evaluate(canvas => canvas.toDataURL()),before);
  await below('#actions'); await page.getByText('Export',{exact:true}).click();
  await below('#dlsvg');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#dlsvg').click()]);
  const stream=await download.createReadStream();let svg='';for await(const chunk of stream) svg+=chunk;
  if(tool==='frequency'){ assert.match(svg,/80 GVA·s of spinning inertia/); assert.match(svg,/= 100 GVA·s effective inertia/); }
  assert.match(svg,/<svg [^>]*font-family="[^"]*Verdana/);
  assert.match(svg,/<text [^>]*font-family="[^"]*Georgia/);
  assert.match(svg,/<text [^>]*font-family="monospace"/);
  assert.match(svg,/data-receipt="true"/); assert.match(svg,/Assumptions · illustrative model/);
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
  for(const tool of ['merit-order','cycles','risk','frequency']) for(const scheme of ['light','dark']) for(const width of [1280,390]){
   const context=await browser2.newContext({viewport:{width,height:844},colorScheme:scheme,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const {track,surface}=await page.locator('input[type=range]:visible').first().evaluate(el=>{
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
  console.log('PASS Energy merit-order, cycles, risk and frequency: slider tracks reach 3:1 in light and dark, desktop and phone');
 }finally{await browser2.close();}
}

/* An Energy page the reader has not touched writes nothing: a clean URL, nothing in localStorage, and one Back press
   leaves it. The first real change writes the model to the URL; a link that carries that model opens to it and stays put.
   (Frequency, Merit order and Intraday used to write their default state into the URL two seconds after opening.) */
{
 const browser3=await chromium.launch();
 try{
  for(const tool of ['cycles','risk','frequency','merit-order']) for(const [seen,viewport] of [['desktop',{width:1280,height:800}],['phone',{width:390,height:844}]]){
   const context=await browser3.newContext({viewport,reducedMotion:'reduce'});
   const page=await context.newPage();
   await page.goto('about:blank');
   await page.goto(route(tool),{waitUntil:'networkidle'}); await page.locator('#verdict:not([hidden])').waitFor();
   await page.waitForTimeout(1500);   // KEPT SETTLE: the URL write is debounced ~400ms after a render, so a stray write has landed by now
   const untouched=await page.evaluate(()=>({hash:location.hash,keys:Object.keys(localStorage)}));
   assert.equal(untouched.hash,'',`${tool} (${seen}): an untouched page has a clean URL, found ${untouched.hash.slice(0,40)}`);
   assert.deepEqual(untouched.keys,[],`${tool} (${seen}): an untouched page saves nothing`);
   await page.goBack();
   assert.equal(page.url(),'about:blank',`${tool} (${seen}): one Back press leaves the page`);
   await page.goForward(); await page.locator('#verdict:not([hidden])').waitFor();
   {
    if(seen==='phone') await page.locator(SHEET[tool]).click();   // a closed sheet is inert; a reader opens it first
    const range=page.locator('input[type=range]:visible').first();
    await range.focus(); await page.keyboard.press('ArrowRight');
   }
   await page.waitForFunction(()=>location.hash.length>10,null,{timeout:4000}).catch(()=>assert.fail(`${tool} (${seen}): the first change writes the model to the URL`));
   const hash=await page.evaluate(()=>location.hash);
   const verdict=await page.locator('#verdict').textContent();
   const shared=await context.newPage(); await shared.goto(route(tool)+hash,{waitUntil:'networkidle'}); await shared.locator('#verdict:not([hidden])').waitFor();
   await shared.waitForTimeout(1500);   // KEPT SETTLE: as above
   assert.equal(await shared.locator('#verdict').textContent(),verdict,`${tool} (${seen}): a shared link opens to the model it carries`);
   assert.equal(await shared.evaluate(()=>location.hash),hash,`${tool} (${seen}): and leaves its URL as it found it`);
   await context.close();
  }
  console.log('PASS Energy pages: untouched means a clean URL and nothing saved; the first change writes; a shared link opens to its model and stays put');
 }finally{await browser3.close();}
}

/* The instruments on a phone: the instrument sticks to the top and the controls are a bottom sheet. Closed, the sheet leaves
   the whole chart in view once the instrument is stuck at the top; open, it stops at the instrument's lower edge, so a slider and what it moves are seen together. */
{
 const browser4=await chromium.launch();
 try{
  for(const tool of Object.keys(SHEET)) for(const viewport of [{width:390,height:844},{width:375,height:667},...(tool==='frequency'?[{width:320,height:568}]:[])]){
   const context=await browser4.newContext({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const box=()=>page.evaluate(()=>({cv:document.getElementById('cv').getBoundingClientRect().bottom,top:document.getElementById('top').getBoundingClientRect().bottom,sheet:document.getElementById('knobs').getBoundingClientRect().top}));
   await page.evaluate(()=>scrollTo(0,document.querySelector('.ins-grid').getBoundingClientRect().top+scrollY)); await page.waitForTimeout(100);   // the instrument stuck at the top, as when reading it
   const closed=await box();
   assert.ok(closed.sheet>=closed.cv-1,`${tool} (phone ${viewport.width}×${viewport.height}): the closed sheet covers the chart, ${JSON.stringify(closed)}`);
   await page.locator(SHEET[tool]).click(); await page.waitForTimeout(100);
   const open=await box();
   if(tool==='frequency') assert.ok(await page.locator('#panes').evaluate(e=>e.clientHeight>=100),'Frequency leaves room for a label and a slider in the open sheet');
   assert.ok(open.sheet>=open.top-1,`${tool} (phone ${viewport.width}×${viewport.height}): the open sheet covers the instrument, ${JSON.stringify(open)}`);
   await context.close();
  }
  console.log('PASS Energy instruments (phone): the controls sheet never covers the instrument, closed or open');
 }finally{await browser4.close();}
}

/* Merit order's chart labels are painted on a canvas; energy/merit-order/tests/instrument.test.mjs holds them apart. */

/* A chosen chip that the pointer is over keeps legible text: the shared .chip:hover inverts to an ink fill, and the page's
   own .chip.on kept its accent text, which on that fill is 2.4:1 to 2.6:1. Merit order, light and dark. */
{
 const browser7=await chromium.launch();
 try{
  const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4});return 0.2126*r+0.7152*g+0.0722*b};
  const ratio=(a,b)=>{const [hi,lo]=[lum(a),lum(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05)};
  const rgb=s=>s.match(/rgba?\(([^)]+)\)/)[1].split(',').slice(0,3).map(Number);
  for(const tool of Object.keys(SHEET)) for(const scheme of ['light','dark']){
   const context=await browser7.newContext({viewport:{width:1280,height:800},colorScheme:scheme,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const chip='#scenes .chip', target=page.locator(chip).nth(1); await target.click(); await target.hover();
   await page.waitForFunction(sel=>{const e=document.querySelectorAll(sel)[1];return e.classList.contains('on')&&e.matches(':hover')},chip);
   await page.waitForTimeout(400);   // KEPT SETTLE: the chip's colour transition is ~150ms
   const {color,bg}=await target.evaluate(e=>({color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor}));
   const r=ratio(rgb(color),rgb(bg));
   assert.ok(r>=4.5,`${tool} ${scheme}: a chosen chip under the pointer is ${color} on ${bg}, ${r.toFixed(2)}:1, needs 4.5:1`);
   await context.close();
  }
  console.log('PASS Energy instruments: a chosen chip under the pointer stays legible in light and dark');
 }finally{await browser7.close();}
}
