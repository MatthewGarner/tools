import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {workshopResponses} from './workshop-responses.mjs';
import {startServer} from './session.mjs';

export async function workshopEstimate(browser,base,{width=390,theme='dark',shots}={}){
 await workshopResponses(browser,base,{width,theme,shots});
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:840},
  hasTouch:true,colorScheme:theme,reducedMotion:'reduce'});
 const errors=[],sent=[];
 ctx.setDefaultTimeout(5000);
 ctx.on('request',r=>{
  const url=new URL(r.url());
  if(url.pathname.includes('/api/gauge')||url.origin!==new URL(base).origin)sent.push(url.pathname);
 });
 ctx.on('weberror',e=>errors.push(e.error().message));

 try{
  const page=await ctx.newPage();
  // Only Gauge writes to the clipboard. The new tab starts clean.
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}}));
  await page.goto(new URL('/gauge/',base).href);
  await page.getByRole('button',{name:'Run offline'}).click();
  const review=page.locator('#brief-review');
  await review.locator('[name=subject]').fill('Will next Saturday be busy?');
  await review.locator('[name=finding]').fill('Estimates differ by about half the scale.');
  await review.locator('[name=note]').fill('The school holidays may distort demand.');
  await review.locator('.copy').click();
  const handoff=await page.evaluate(()=>copied);
  assert.match(handoff,/Offline estimates/);
  const [linked]=await Promise.all([ctx.waitForEvent('page'),
   review.getByRole('button',{name:/Open Linked decisions/}).click()]);
  await linked.getByRole('button',{name:'Decision record'}).waitFor();
  assert.equal(linked.url(),new URL('/decisions/linked/',base).href,'no room or finding in URL');
  assert.equal(await linked.evaluate(()=>opener),null);
  const note=linked.locator('#source'),original=await note.inputValue();
  const dialog=linked.getByRole('dialog',{name:'Decision record'}),button=name=>dialog.getByRole('button',{name});
  await linked.getByRole('button',{name:'Decision record'}).click();
  await dialog.locator('[name=action]').selectOption('Book cover');
  await dialog.locator('[name=reason]').fill('Recent Saturdays are comparable.');
  await dialog.locator('[name=criterion]').fill('Two quiet mornings');
  const made=await dialog.locator('[name=made]').inputValue();
  const date=new Date(made);date.setUTCDate(date.getUTCDate()+7);
  await dialog.locator('[name=review]').fill(date.toISOString().slice(0,10));
  await dialog.getByText('Include a workshop finding').click();
  const paste=dialog.getByLabel('Paste the workshop Markdown');
  await paste.fill(handoff+'\nOther private text');
  await button('Review finding').click();
  await dialog.getByText(/Use one reviewed finding/).waitFor();
  await ctx.setOffline(true);
  if(width>600)await dialog.locator('input[type=file]').setInputFiles({
   name:'private-workshop.md',mimeType:'text/markdown',buffer:Buffer.from(handoff)
  });
  else{
   await paste.fill(handoff);
   await button('Review finding').click();
  }
  const finding=dialog.locator('.estimate');
  await finding.getByText(/Concern · The school holidays/).waitFor();
  await dialog.getByText('Try two chances').click();
  const low=dialog.getByLabel('Low (%)'),high=dialog.getByLabel('High (%)');
  assert.equal(await low.inputValue(),'','no inferred group probability');
  await low.fill('20');await high.fill('80');
  await dialog.getByText('Different choices at these points').waitFor();
  assert.match(await finding.innerText(),/20% → Rotate/);
  assert.match(await finding.innerText(),/80% → Book cover/);
  const approve=finding.getByRole('checkbox');
  await approve.check();
  await dialog.getByLabel('How will you address this concern?').fill('Check demand in comparable holiday weeks.');
  assert.equal(await approve.isChecked(),false,'changed response requires a fresh review');
  await button('Add decision to note').click();
  await dialog.getByText(/Check the workshop summary/).waitFor();
  assert.equal(await note.inputValue(),original);
  await approve.check();
  await dialog.getByText('Clear scenarios').click();
  assert.equal(await approve.isChecked(),false,'clearing scenarios also clears approval');
  await low.fill('20');await high.fill('80');
  await approve.check();
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  assert.ok(await finding.locator('button:visible,summary:visible').evaluateAll(nodes=>nodes.every(b=>b.offsetHeight>=44)));
  if(shots){
   await finding.evaluate(f=>{f.parentElement.closest('dialog').scrollTop=f.offsetTop-10});
   await linked.screenshot({path:shots+'-'+width+'-'+theme+'.png'});
  }
  await button('Add decision to note').click();
  await dialog.waitFor({state:'detached'});
  const saved=await note.inputValue();
  assert.ok(saved.startsWith(original));
  assert.match(saved,/Workshop judgement.*Offline estimates/);
  assert.match(saved,/holidays may distort/);
  assert.doesNotMatch(saved,/Other private text|private-workshop|\/gauge\/|https:/);
  await linked.getByRole('button',{name:'Decision record'}).click();
  await dialog.getByText(/Workshop judgement ·/).click();
  assert.match(await dialog.innerText(),/Check demand in comparable holiday weeks/);
  assert.match(await dialog.innerText(),/Author’s scenarios.*20% → Rotate.*80% → Book cover/);
  await button('Cancel').click();
  await linked.locator('#undo').click();
  assert.equal(await note.inputValue(),original);
  // Deliberately import the saved note into a second, optional workflow.
  // The archive carries the decision, never the workshop material behind it.
  // Service workers are disabled here. Fetch the register code from the test server.
  await ctx.setOffline(false);
  await linked.goto(new URL('/decisions/',base).href);
  await linked.getByRole('link',{name:'Review past decisions'}).click();
  await linked.locator('#paste').click();
  await linked.locator('#source').fill(saved);
  await linked.locator('#pasting button[type=submit]').click();
  await linked.locator('#available input').first().check();
  await linked.locator('#add').click();
  await linked.locator('#save').click();
  const archive=await linked.locator('#archive').textContent();
  assert.match(archive,/Recent Saturdays are comparable/);
  assert.doesNotMatch(archive,/workshop|school holidays|holiday weeks|Offline estimates|private-workshop/i);
  assert.deepEqual(sent,[]);assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=await startServer();
 try{
  for(const engine of [chromium,webkit]){
   const browser=await engine.launch();
   try{
    for(const width of [320,1344])for(const theme of ['light','dark']){
     await workshopEstimate(browser,server.base,{width,theme,shots:engine===chromium&&process.env.WORKSHOP_SHOTS});
     console.log(engine.name(),width,theme,'· risk, ranking and group estimate through offline decision review passed');
    }
   }finally{await browser.close()}
  }
 }finally{server.stop()}
}
