import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {samples} from '../../decisions/register/sample.js';

export async function exerciseRegister(page,decisions){
 const url=decisions+'register/';
 const el=selector=>page.locator(selector);
 const view=name=>el('[data-view="'+name+'"]').click();
 await page.goto(url+'#example');
 await el('.record').first().waitFor();
 assert.equal(await el('.record').count(),3);
 await view('compare');
 assert.ok(await el('#group').evaluate(e=>e.offsetHeight>=44),'Event selection needs a full touch target');
 await el('#group').selectOption('0');
 await el('#all-eligible').click();
 assert.equal(await el('#compare').isDisabled(),true);
 await el('#confirm').check();
 await el('#compare').click();
 assert.match(await el('#score').textContent(),/0.29667/);
 await el('.report input').last().uncheck();
 assert.equal(await el('#score').textContent(),'');
 assert.equal(await el('#confirm').isChecked(),false);
 await el('#confirm').check();
 await el('#compare').click();
 assert.match(await el('#score').textContent(),/0.365/);
 await el('#group').selectOption('1');
 assert.equal(await el('#score').count(),0);

 await el('#close').click();
 const {notes}=samples();
 await el('#files').setInputFiles([
  {name:'Private file.md',mimeType:'text/markdown',buffer:Buffer.from('Other private prose.\n'+notes[1][1])},
  {name:'Unrelated.md',mimeType:'text/markdown',buffer:Buffer.from('Unrelated prose')}
 ]);
 await el('#available input').first().waitFor();
 assert.equal(await el('#available input').count(),3);
 assert.ok(await el('#add').isDisabled());
 assert.match(await el('#excluded').textContent(),/Unrelated\.md/);
 await el('#available input').first().check();
 await el('#add').click();
 await view('all');
 assert.equal(await el('.record').count(),1);
 await el('#date').fill('2027-07-16');
 await el('#date').blur();
 await el('.record summary').click();
 assert.match(await el('.reading').textContent(),/The deposit would have used/);
 assert.equal(await el('.reading a').getAttribute('href'),'/decisions/linked/#open');
 await el('#save').click();
 const download=page.waitForEvent('download');
 await el('#download').click();
 const file=await download;
 const copy=await readFile(await file.path(),'utf8');
 assert.doesNotMatch(copy,/Private file|private prose|Unrelated|courier changes|#demand/);
 assert.equal(JSON.parse(copy).entries.length,1);
 await el('.record .remove').click();
 assert.equal(await el('.record').count(),0);
 await el('#undo').click();
 assert.equal(await el('.record').count(),1);
 await page.reload();
 assert.equal(await el('.record').count(),0);
 await el('#files').setInputFiles({name:file.suggestedFilename(),mimeType:'application/json',buffer:Buffer.from(copy)});
 await el('#select-all').click();
 await el('#add').click();
 await el('.record summary').click();
 assert.match(await el('.reading').textContent(),/The deposit would have used/);
 assert.equal(await el('#date').inputValue(),'2027-07-16');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // Pasted prose and labels are text, even inside the preview.
 await el('#paste').click();
 await el('#source').fill('~~~volvelle-forecast\nas-of: 2027-01-01\nyes: <img alt=private>\nforecast 2027-01-01 20% for 2027-01-05\n~~~');
 await el('#pasting button[type=submit]').click();
 await el('#available input').waitFor();
 assert.equal(await el('#available img').count(),0);
 assert.match(await el('#available').textContent(),/<img alt=private>/);
 await el('#cancel').click();
}
