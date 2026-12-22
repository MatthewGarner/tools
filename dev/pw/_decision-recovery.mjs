import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

// Prove the whole contract from the author’s entry point. A storage write
// alone cannot show that the correct revision reopens or reaches Backup.
export async function decisionRecovery(browser,origin){
 const context=await browser.newContext({viewport:{width:375,height:800},serviceWorkers:'block'});
 context.setDefaultTimeout(6500);
 const page=await context.newPage();
 const field=page.locator('#starter [name=question]'),doc=linked(page),{source}=doc;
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
  await atTree(page,origin);
  await doc.ready();
  const initial=await source.inputValue();
  assert.match(initial,/min: hours/);
  assert.equal(await doc.choice.innerText(),'Keep hours');
  await page.reload();
  await doc.ready();
  assert.equal(await source.inputValue(),initial);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tree-src')),initial);
  const canLeave=()=>page.evaluate(()=>dispatchEvent(new Event('beforeunload',{cancelable:true})));
  await page.getByRole('button',{name:'Add option',exact:true}).click();
  await page.locator('dialog[open] [name=option]').fill('New option');
  assert.equal(await canLeave(),false);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await canLeave(),true);
  assert.equal(await source.inputValue(),initial);
  // A copy saved by the old workspace keeps its address, and its notes arrive as one.
  const token='0123456789abcdef0123456789abcdef';
  const old={version:1,kind:'linked',name:'Opening hours',savedAt:1,body:{path:'Plan',notes:[
   ['Plan','Private brief.\n\n```volvelle tree\ntitle: Opening hours\nWeekend?\n  Hire: -500\n    Demand\n      Busy (p=30% live [[Survey#rate]]): 2000\n      Quiet (p=rest): 100\n  Rotate: 250\n```\n'],
   ['Survey','```volvelle-metrics\nid: rate\nRate = 0.6\n```']]}};
  await page.evaluate(([key,raw])=>localStorage.setItem(key,raw),['mg:file:1:linked:'+token,JSON.stringify(old)]);
  await page.goto(origin+'/explore/#recent-work');
  const link=page.locator('a[href*="#work="]').filter({hasText:'Opening hours'});
  await link.waitFor();
  await link.click();
  await atTree(page,origin);
  await doc.ready();
  assert.equal(await doc.choice.innerText(),'Hire');
  const opened=await source.inputValue();
  assert.match(opened,/^Private brief\.[^]*live \[\[#rate\]\][^]*id: rate/);
  const saved=await backup();
  assert.equal(saved.length,1,'the old copy is read and never rewritten');
  assert.equal(saved[0].value,JSON.stringify(old));
  assert.ok(await page.evaluate(title=>Object.entries(localStorage).some(([k,v])=>k!=='tree-src'&&v.includes(title)),title),'the earlier draft is kept');
  await page.goto(origin+'/decisions/');
  await page.getByRole('link',{name:'Open your notes'}).click();
  const note=page.locator('dialog[open]');
  await note.locator('input[type=file]').setInputFiles({name:'Cover.md',mimeType:'text/markdown',buffer:Buffer.from(initial+'\nPrivate note')});
  await note.locator('.accept').click();
  await atTree(page,origin);
  await doc.ready();
  await page.reload();
  await doc.ready();
  assert.match(await source.inputValue(),/Private note/);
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
  await atTree(restricted,origin);
  await linked(restricted).ready();
  await restricted.getByText(/cannot keep the draft|stays saved here/).first().waitFor();
 }finally{await context.close()}
}
