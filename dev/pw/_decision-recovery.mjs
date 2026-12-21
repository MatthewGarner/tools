import assert from 'node:assert/strict';

// Prove the whole contract from the author’s entry point. A storage write
// alone cannot show that the correct revision reopens or reaches Backup.
export async function decisionRecovery(browser,origin){
 const context=await browser.newContext({viewport:{width:375,height:800},serviceWorkers:'block'});
 context.setDefaultTimeout(6500);
 const page=await context.newPage();
 const field=page.locator('#starter [name=question]'),source=page.locator('#source');
 const backup=()=>page.evaluate(async()=>{
  const {exportArchive}=await import('/assets/backup-store.js');
  return exportArchive(localStorage,{origin:location.origin}).entries.filter(e=>e.key.startsWith('mg:file:1:'));
 });
 const title='Cover the late shift?';
 try{
  await page.goto(origin+'/decisions/linked/#new');
  await page.locator('#try-case').click();
  await page.locator('[name=currency]').selectOption('hours');
  await page.locator('[name=goal]').selectOption('min');
  // A history pointer per keystroke can exhaust WebKit's history quota.
  await page.evaluate(()=>{
   const replace=history.replaceState.bind(history);
   window.pointers=0;
   history.replaceState=(...args)=>{window.pointers++;return replace(...args)};
  });
  await field.fill('');
  await field.pressSequentially(title);
  assert.equal(await page.evaluate(()=>window.pointers),0);
  await page.reload();
  await field.waitFor();
  assert.equal(await field.inputValue(),title);
  assert.equal(await page.locator('[name=goal]').inputValue(),'min');
  assert.equal((await backup()).length,0);
  await page.locator('#starter [type=submit]').click();
  await page.locator('.choice').waitFor();
  const initial=await source.inputValue();
  assert.match(initial,/min: hours/);
  assert.equal(await page.locator('.choice').innerText(),'Keep hours');
  await source.scrollIntoViewIfNeeded();
  await page.locator('.return-to-result button').first().click();
  assert.ok(await page.locator('.choice').evaluate(el=>el.getBoundingClientRect().top>=0));
  await page.reload();
  await page.locator('.choice').waitFor();
  assert.equal(await source.inputValue(),initial);
  assert.equal((await backup()).length,1);
  const canLeave=()=>page.evaluate(()=>dispatchEvent(new Event('beforeunload',{cancelable:true})));
  await page.getByRole('button',{name:'Add option',exact:true}).click();
  await page.locator('dialog[open] [name=option]').fill('New option');
  assert.equal(await canLeave(),false);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await canLeave(),true);
  assert.equal(await source.inputValue(),initial);
  await page.goto(origin+'/explore/#recent-work');
  const link=page.locator('a[href*="#work="]').filter({hasText:title});
  await link.waitFor();
  const second=await context.newPage();
  await second.goto(await link.evaluate(e=>e.href));
  await second.locator('.choice').waitFor();
  await link.click();
  await page.locator('.choice').waitFor();
  assert.equal(await source.inputValue(),initial);
  assert.ok(!page.url().includes('work='));
  await source.fill(initial+'\nMorning handover');
  await second.locator('#source').fill(initial+'\nFriday handover');
  assert.match(await second.locator('.save-location summary').innerText(),/Saved separately/);
  const saved=await backup();
  assert.equal(saved.length,2);
  for(const label of ['Morning','Friday'])assert.equal(saved.filter(e=>e.value.includes(label)).length,1);
  await page.goto(origin+'/decisions/');
  await page.getByRole('link',{name:'Open your notes'}).click();
  const note=page.locator('dialog[open]');
  await note.locator('input[type=file]').setInputFiles({name:'Cover.md',mimeType:'text/markdown',buffer:Buffer.from(initial+'\nPrivate note')});
  await note.locator('.accept').click();
  await page.reload();
  await page.locator('.choice').waitFor();
  assert.match(await source.inputValue(),/Private note/);
  assert.deepEqual(await backup(),saved);
  await page.locator('.save-location summary').click();
  page.once('dialog',d=>d.accept());
  await page.locator('.save-location button').click();
  assert.equal((await backup()).length,3);
  await page.locator('.save-location summary').click();
  page.once('dialog',d=>d.accept());
  await page.locator('.save-location button').click();
  assert.deepEqual(await backup(),saved);
  await page.goto(origin+'/volvelle/#lantern');
  await page.locator('button[data-do=export]').click();
  await page.locator('button[data-do=snapshot]').click();
  const copy=(await backup()).find(e=>e.key.includes(':document:'));
  assert.ok(copy);
  await page.goto(origin+'/volvelle/#work='+copy.key.split(':').at(-1));
  await page.locator('#crumb').waitFor({state:'attached'});
  assert.equal(await page.locator('#crumb').textContent(),JSON.parse(copy.value).name);
  const restricted=await context.newPage();
  await restricted.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new Error('Storage disabled')}});
  await restricted.goto(origin+'/decisions/linked/#new');
  await restricted.locator('#try-case').click();
  await restricted.locator('#starter [type=submit]').click();
  await restricted.locator('.choice').waitFor();
  await restricted.locator('.save-problem').waitFor();
  assert.equal(await restricted.evaluate(()=>dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
 }finally{await context.close()}
}
