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
  const source=await page.locator('.cm-content').innerText();
  await action.click();
  const panel=page.locator('#decision-copy');
  await panel.waitFor();
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth));
  if(tool==='tree'){
   await panel.getByRole('button',{name:'Use midpoints'}).click();
   assert.deepEqual(await panel.locator('input').evaluateAll(rows=>rows.map(r=>r.value)),['47.5','38000']);
  }else{
   await panel.getByRole('button',{name:/Open in Decisions/}).click();
   await panel.getByText(/Select assumptions/).waitFor();
   await panel.getByRole('checkbox',{name:'Readers want company'}).check();
  }
  const [copy]=await Promise.all([page.waitForEvent('popup'),panel.getByRole('button',{name:/Open in Decisions/}).click()]);
  try{
   if(tool==='tree'){
    await copy.locator('#figures .choice').waitFor();
    const text=await copy.locator('#source').inputValue();
    assert.match(text,/Both checks pass \(p=47\.5% live \[\[#estimate\]\]\): 38000/);
    assert.ok(text.includes('Chance = 0.475'));
    assert.match(text,/38000 live \[\[#range-\d+\]\]/);
    assert.match(text,/Amount = 38000 £/);
   }else{
    const context=copy.locator('#starter .context li');
    await context.first().waitFor();
    assert.deepEqual(await context.allTextContents(),['Readers want company']);
    const form=copy.locator('#starter');
    assert.equal(await form.locator('[name=chance]').inputValue(),'');
    for(const [key,value] of Object.entries({question:'Invite readers?',option:'Trial',alternative:'Wait',chance:'25',win:'2000',loss:'-100',fixed:'0'})){
     await form.locator('[name='+key+']').fill(value);
    }
    await form.getByRole('button',{name:/Create decision/}).click();
    await copy.locator('#figures .choice').waitFor();
    const note=await copy.locator('#source').inputValue();
    assert.match(note,/Assumptions to check[\s\S]*Readers want company/);
    assert.doesNotMatch(note,/Offer a private pilot|Invites feel welcome|19,88/);
    assert.match(note,/Chance = 0\.25/);
    const item=copy.getByRole('checkbox',{name:'Readers want company'});
    await item.press('Space');
    await copy.waitForFunction(()=>document.activeElement?.matches('.working .context input:checked'));
    assert.ok(await item.isChecked());
    const marked=await copy.locator('#source').inputValue();
    assert.equal(marked,note.replace('- [ ] Readers','- [x] Readers'));
    await copy.locator('#up-undo').click();
    assert.equal(await copy.locator('#source').inputValue(),note);
    await copy.locator('#source').fill(marked);
    await copy.locator('.working .context input:checked').waitFor({state:'attached'});
    await copy.locator('.working .context summary').click();
    await item.waitFor();
    await copy.getByRole('button',{name:'Estimate · Readers want company'}).click();
    const estimate=copy.locator('.build-estimate');
    assert.equal(await estimate.locator('[name=title]').inputValue(),'Readers want company');
    await estimate.locator('[name=op]').selectOption('/');
    for(const [key,value] of Object.entries({first:'Yes',value:'6',second:'Invited',other:'8'}))
     await estimate.locator('[name='+key+']').fill(value);
    await estimate.locator('[type=submit]').click();
    await copy.locator('.root output').last().waitFor();
    assert.match(await copy.locator('#source').inputValue(),/id: readers-want-company/);
    const measured=await copy.locator('#source').inputValue();
    await copy.getByRole('button',{name:'Link to existing decision'}).last().click();
    const change=copy.locator('dialog[open]');
    await change.locator('.replacement select').selectOption({index:1});
    assert.match(await change.locator('.selected').last().innerText(),/Readers want company · 75%/);
    assert.match(await change.locator('.effect').first().innerText(),/1,475/);
    await change.getByRole('button',{name:'Apply to copy'}).click();
    const linked=await copy.locator('#source').inputValue();
    assert.ok(linked.includes('live [[#readers-want-company]]'));
    assert.match(await copy.locator('#figures .change').first().innerText(),/1,475/);
    await copy.locator('#up-undo').click();
    assert.equal(await copy.locator('#source').inputValue(),measured);
    await copy.locator('#up-undo').click();
    assert.equal(await copy.locator('#source').inputValue(),marked);
   }
   assert.equal(copy.url(),base+'/decisions/linked/');
   assert.equal(await copy.evaluate(()=>window.opener),null);
   await panel.waitFor({state:'detached'});
   assert.equal(await page.locator('.cm-content').innerText(),source);
  }finally{await copy.close()}
 }
}
