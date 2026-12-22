import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

export async function figureEntry(page,base){
 for(const tool of ['tree','map']){
  await page.goto(base+'/volvelle/guide.html#'+tool);
  const launch=page.locator('#openTool[href]');
  await launch.waitFor({state:'attached'});
  await page.goto(new URL(await launch.getAttribute('href'),page.url()).href);
  const action=page.locator('#todecision');
  await action.waitFor();
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/figure-entry-dialog.js'))),false);
  if(tool==='tree'){
   // A number becomes an estimate in place. Every range that was not chosen stays a range.
   const doc=linked(page),before=await doc.source.inputValue();
   await action.click();
   const panel=page.locator('dialog[open]');
   await panel.waitFor();
   assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth));
   assert.equal(await panel.locator('[name=value]').inputValue(),'47.5');
   await panel.getByRole('button',{name:'Link this number'}).click();
   await page.locator('#notes .figures>div').first().waitFor();
   const text=await doc.source.inputValue();
   assert.match(text,/Both checks pass \(p=47\.5% live \[\[#estimate\]\]\): 28k to 48k/);
   assert.ok(text.includes('Chance = 0.475'));
   assert.equal(await page.locator('#warns').innerText(),'');
   assert.ok(await action.isHidden());
   await page.locator('#preview [data-edit=prob]').first().click();
   await page.locator('dialog[open]').getByText(/Live\. It follows/).waitFor();
   await page.locator('dialog[open]').getByRole('button',{name:/Unlink and keep/}).click();
   assert.equal(await doc.source.inputValue(),text.replace(' live [[#estimate]]',''));
   await doc.undo();await doc.undo();
   assert.equal(await doc.source.inputValue(),before);
   assert.ok(await page.locator('#notes').isHidden());
   continue;
  }
  const source=await page.locator('.cm-content').innerText();
  await action.click();
  const panel=page.locator('#decision-copy');
  await panel.waitFor();
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth));
  await panel.getByRole('button',{name:/Open in Decisions/}).click();
  await panel.getByText(/Select assumptions/).waitFor();
  await panel.getByRole('checkbox',{name:'Readers want company'}).check();
  const [copy]=await Promise.all([page.waitForEvent('popup'),panel.getByRole('button',{name:/Open in Decisions/}).click()]);
  try{
    const context=copy.locator('#starter .context li');
    await context.first().waitFor();
    assert.deepEqual(await context.allTextContents(),['Readers want company']);
    const form=copy.locator('#starter');
    assert.equal(await form.locator('[name=chance]').inputValue(),'');
    for(const [key,value] of Object.entries({question:'Invite readers?',option:'Trial',alternative:'Wait',chance:'25',win:'2000',loss:'-100',fixed:'0'})){
     await form.locator('[name='+key+']').fill(value);
    }
    await form.getByRole('button',{name:/Create decision/}).click();
    const doc=linked(copy);
    await atTree(copy,base);
    await doc.ready();
    const note=await doc.source.inputValue();
    assert.match(note,/Assumptions to check[\s\S]*Readers want company/);
    assert.doesNotMatch(note,/Offer a private pilot|Invites feel welcome|19,88/);
    assert.match(note,/Chance = 0\.25/);
    const item=copy.getByRole('checkbox',{name:'Readers want company'});
    await item.press('Space');
    await copy.waitForFunction(()=>document.activeElement?.matches('#notes .context input:checked'));
    assert.ok(await item.isChecked());
    const marked=await doc.source.inputValue();
    assert.equal(marked,note.replace('- [ ] Readers','- [x] Readers'));
    await doc.undo();
    assert.equal(await doc.source.inputValue(),note);
    await doc.source.fill(marked);
    await copy.locator('#notes .context input:checked').waitFor({state:'attached'});
    await copy.locator('#notes .context summary').click();
    await item.waitFor();
    await copy.getByRole('button',{name:'Estimate · Readers want company'}).click();
    const estimate=copy.locator('.build-estimate');
    assert.equal(await estimate.locator('[name=title]').inputValue(),'Readers want company');
    await estimate.locator('[name=op]').selectOption('/');
    for(const [key,value] of Object.entries({first:'Yes',value:'6',second:'Invited',other:'8'}))
     await estimate.locator('[name='+key+']').fill(value);
    await estimate.locator('[type=submit]').click();
    await copy.locator('#notes .root output').last().waitFor();
    assert.match(await doc.source.inputValue(),/id: readers-want-company/);
    const measured=await doc.source.inputValue();
    await copy.getByRole('button',{name:'Link to existing decision'}).last().click();
    const change=copy.locator('dialog[open]');
    await change.locator('.replacement select').selectOption({index:1});
    assert.match(await change.locator('.selected').last().innerText(),/Readers want company · 75%/);
    assert.match(await change.locator('.effect').first().innerText(),/1,475/);
    await change.getByRole('button',{name:'Apply to copy'}).click();
    const joined=await doc.source.inputValue();
    assert.ok(joined.includes('live [[#readers-want-company]]'));
    assert.match(await doc.card.locator('.study .outcome, .study').first().innerText(),/1,475/);
    await doc.undo();
    assert.equal(await doc.source.inputValue(),measured);
    await doc.undo();
    assert.equal(await doc.source.inputValue(),marked);
   assert.equal(await copy.evaluate(()=>window.opener),null);
   await panel.waitFor({state:'detached'});
   assert.equal(await page.locator('.cm-content').innerText(),source);
  }finally{await copy.close()}
 }
}
