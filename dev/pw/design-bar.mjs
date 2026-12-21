import {visualTypeContract} from './_visual-type.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {decodeHash} from '../../assets/series.js';
import {fileItem, openExamples} from './_harness.mjs';
const base = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const context = await browser.newContext({viewport:{width:1440,height:1000}, reducedMotion:'reduce', serviceWorkers:'block'});
await context.grantPermissions(['clipboard-read','clipboard-write']);
const page = await context.newPage();
let failed = 0;
async function test(name, run){try{await run(); console.log('PASS',name);}catch(error){failed++;console.error('FAIL',name,error.message);}}
await test('Fermi invalid model disables verdict copy and explains recovery outside source',async()=>{
  await page.goto(base+'/fermi/');
  await page.locator('#results').waitFor({state:'visible'});
  await page.locator('#editmodel').click();
  await page.locator('#formula').fill('attendees *');
  await page.locator('#err').waitFor({state:'visible'});
  await page.locator('#returntoreview').click();
  assert.equal(await page.getByRole('button',{name:'Copy the verdict',exact:true}).isDisabled(),true);
  assert.match(await page.locator('#estimate-status').innerText(),/expression ends early/i);
  await page.locator('#editmodel').click();
  await page.locator('#chips').getByRole('button',{name:'Weekly meeting, annual cost'}).click();
  await page.waitForFunction(()=>!document.querySelector('#results').classList.contains('is-stale'));
  assert.equal(await page.getByRole('button',{name:'Copy the verdict',exact:true}).isDisabled(),false);
});
await test('Rank fast copy carries current model and ranking, and removal is recoverable',async()=>{
  await page.goto(base+'/rank/');
  await page.locator('#rrows .rrow').first().waitFor();
  const effort=page.getByRole('spinbutton',{name:'Reading reminders effort score',exact:true});
  await effort.fill('9');
  // Copy before the 400ms URL debounce; the export must take its own snapshot.
  await page.locator('#copydoc').click();
  // Encoding and clipboard writes are asynchronous. CI can finish the click
  // before copying finishes; wait for completion without delaying the click.
  await page.waitForFunction(()=>document.querySelector('#copydoc').textContent==='Copied');
  const markdown=await page.evaluate(()=>navigator.clipboard.readText());
  const url=markdown.match(/\[live table\]\(([^)]+)\)/)?.[1];
  const state=await decodeHash(new URL(url).hash.slice(1));
  assert.equal(state?.i.find(row=>row[0]==='Reading reminders')?.at(-1),9);
  const recipient=await context.newPage();await recipient.goto(url);
  assert.equal(await recipient.getByRole('spinbutton',{name:'Reading reminders effort score',exact:true}).inputValue(),'9');await recipient.close();
  await page.getByRole('button',{name:'Remove Resume position',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Remove Resume position',exact:true}).count(),0);
  await page.getByRole('button',{name:'Undo removal',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Remove Resume position',exact:true}).count(),1);
});
await test('Roadmap undo works after diagram editing without moving into source',async()=>{
  await page.goto(base+'/roadmap/');
  const label=page.locator('#preview [data-edit="title"][data-raw="Curated shelves"]').first();
  await label.click();
  const input=page.locator('.eip-input');
  await input.fill('Offline library pilot');await input.press('Enter');
  await page.locator('#preview [data-raw="Offline library pilot"]').first().waitFor();
  await page.keyboard.press('ControlOrMeta+z');
  await page.locator('#preview [data-raw="Curated shelves"]').first().waitFor({timeout:2500});
  assert.equal(await page.getByRole('button',{name:'Undo',exact:true}).isVisible(),true);
});
await test('Document start and sharing actions are independent of source',async()=>{
  for(const tool of ['timeline','map','why','wardley','paths','proxy']){
    await page.goto(base+'/'+tool+'/');
    if(tool==='paths'||tool==='proxy') await page.getByRole('button',{name:tool==='paths'?'Figures':'Report',exact:true}).click();
    await page.locator(tool==='timeline'?'#plot svg':'#preview svg').waitFor();
    // New, Examples and Share live in the header's File menu and Share button.
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state:'attached'});
    await fileItem(page,'New');
    await page.waitForFunction(()=>document.querySelector('#preview svg')?.textContent.includes('Your'));
    await page.locator('[data-act=share]').click();await page.getByRole('status').filter({hasText:'Link copied. It opens as a separate copy.'}).waitFor();
    const url=await page.evaluate(()=>navigator.clipboard.readText());
    const model=await decodeHash(new URL(url).hash.slice(1));
    assert.match(model.t,/Your/i,tool+' links the starter');
    const recipient=await context.newPage();await recipient.goto(url);
    await recipient.waitForFunction(()=>document.querySelector('#preview svg')?.textContent.includes('Your'));
    await recipient.close();
    await openExamples(page);await page.locator('[data-shell-examples-list] button').first().click();
    assert.equal(await page.locator('[data-shell-file]').evaluate(el=>el.open),false,tool+' choosing an example closes File');
  }
});
await test('Document example menus fit phones and keep every choice at least 44px',async()=>{
  for(const touch of [false,true]) for(const theme of ['light','dark']){
    const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:touch,hasTouch:touch,colorScheme:theme,reducedMotion:'reduce',serviceWorkers:'block'});
    const p=await phone.newPage();
    for(const tool of ['timeline','map','why','wardley','paths','proxy','energy/cycles','energy/risk']){
      await p.goto(base+'/'+tool+'/');
      if(tool==='paths'||tool==='proxy')await p.getByRole('button',{name:tool==='paths'?'Figures':'Report',exact:true}).click();
      await p.locator(tool==='timeline'?'#plot svg':/^energy\//.test(tool)?'#cv':'#preview svg').waitFor();
      await p.locator('[data-tool-header][data-shell-ready]').waitFor({state:'attached'});await openExamples(p);
      const geometry=await p.locator('[data-shell-file] .tool-menu').evaluate(menu=>{
        const box=menu.getBoundingClientRect(),viewport=document.documentElement.clientWidth;
        const buttons=menu.querySelectorAll('[data-shell-examples-list] button');
        return {left:box.left,right:box.right,viewport,scroll:menu.scrollWidth,width:menu.clientWidth,
          choices:[...buttons].map(b=>{const r=b.getBoundingClientRect();return {height:r.height,left:r.left,right:r.right};})};
      });
      assert.ok(geometry.left>=0 && geometry.right<=geometry.viewport+1,tool+' menu fits viewport');
      assert.ok(geometry.scroll<=geometry.width+1,tool+' has no horizontal menu scrolling');
      assert.ok(geometry.choices.length>0,tool+' exposes examples');
      for(const choice of geometry.choices){
        assert.ok(choice.height>=44,tool+' choice meets target floor');
        assert.ok(choice.left>=geometry.left-1 && choice.right<=geometry.right+1,tool+' complete choice stays inside menu');
      }
    }
    await phone.close();
  }
});
await test('Every Energy tool page reaches the Energy landing from its strip',async()=>{
  for(const tool of ['cycles','risk','frequency','merit-order']){
    await page.goto(base+'/energy/'+tool+'/');
    const all=page.locator('[data-tool-header] .series a[aria-label="All energy tools"]');
    assert.equal(await all.count(),1,tool+' has the All energy tools item');
    await all.click();await page.waitForURL(u=>new URL(u).pathname==='/energy/');
  }
});
await test('Visual type follows live results, secondary views and reload, with a local reset', () => visualTypeContract(browser,base));
await browser.close();
process.exitCode=failed?1:0;
