import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

// From a blank estimate to a comparison with a live source, using only
// the visual controls. Keep the underlying text portable and undoable.
export async function estimateJourney(page,base){
 await page.goto(base+'/decisions/');
 await page.getByRole('link',{name:'Build an estimate'}).click();
 const form=page.locator('.build-estimate'),source=page.locator('#source');
 async function fill(fields){
  for(const [name,value] of Object.entries(fields))await form.locator('[name='+name+']').fill(value);
 }
 const apply=()=>form.locator('button[type=submit]').click();
 await form.locator('[name=op]').selectOption('*');
 await fill({title:'Net per evening',first:'Guests',value:'16',unit:'people',second:'Margin',other:'8',measure:'£/people'});
 assert.match(await form.locator('output').textContent(),/£128/);
 await apply();
 await page.locator('.root').first().waitFor();
 const text=await source.inputValue();
 assert.match(text,/Guests \* Margin/);
 assert.ok(!text.includes('Volunteers'));
 assert.ok(!await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/tree/engine.js'))));
 await page.getByRole('button',{name:'Use in a decision'}).click();
 await fill({question:'Open later?',option:'Open',alternative:'Close',fixed:'110'});
 await apply();
 // The decision opens where decisions are edited. Back returns to the estimate.
 await atTree(page,base);
 const doc=linked(page);
 await doc.choice.filter({hasText:/^Open$/}).waitFor();
 const note=await doc.source.inputValue();
 assert.ok(note.startsWith(text)&&note.includes('128 live [[#net-per-evening]]'));
 await page.goBack();
 await page.locator('.root').first().waitFor();
 assert.equal(await source.inputValue(),text);
 await page.getByRole('button',{name:'Calculate from this'}).click();
 await fill({title:'Net after fee',second:'Fee',other:'30',measure:'£'});
 await form.locator('[name=op]').selectOption('-');
 await apply();
 await page.locator('.root output').nth(1).waitFor();
 assert.ok((await source.inputValue()).includes('Result = 128 £ live [[#net-per-evening]]'));
 assert.ok((await page.locator('.root output').last().textContent()).includes('98'));
 await page.locator('#up-undo').click();
 assert.equal(await source.inputValue(),text);
 await page.goto(base+'/decisions/linked/#new');
 await page.locator('#try-case').click();
 const choice=page.locator('.first-look h2');
 assert.equal(await choice.textContent(),'Extend hours');
 await page.locator('[name=chance]').fill('20');
 assert.equal(await choice.textContent(),'Keep hours');
 assert.ok(await page.locator('#try-case').isHidden());
 await page.locator('#starter [type=submit]').click();
 await atTree(page,base);
 await doc.choice.filter({hasText:'Keep hours'}).waitFor();
 assert.equal(await page.evaluate(()=>scrollY),0);
 // Work made here is saved at once, and the earlier decision stays in Your work.
 assert.match(await page.evaluate(()=>localStorage.getItem('tree-src')),/Extend hours/);
 assert.ok(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes('Open later?'))));
}
