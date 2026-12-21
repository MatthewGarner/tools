import assert from 'node:assert/strict';
import {encodeHash} from '../../assets/series.js';
import {start} from '../../rank/decision-start.js';

export async function reopenTable(page,base){
 const offers=start('offers');
 offers.i=offers.i.map(row=>[...row]);
 offers.i[0][0]='Evenings';
 const capacity=start('capacity',offers);
 capacity.u.c=10;
 const link=async model=>'[live table]('+base+'/rank/#'+await encodeHash(model)+')';
 const first=await link(offers),second=await link(capacity);
 await page.goto(base+'/decisions/');
 await page.getByRole('link',{name:'Open your notes'}).click();
 const panel=page.locator('.note-editor');
 await panel.locator('.paste').click();
 const area=panel.locator('textarea');
 const file='# Private memo\n'+first;
 await area.fill(file);
 const open=panel.getByRole('link',{name:/Open priorities/});
 await open.waitFor();
 assert.equal(await panel.locator('.accept').isVisible(),false);
 assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth));
 async function inspect(button,selector,expected){
  assert.equal(await button.getAttribute('target'),'_blank');
  assert.equal(await button.getAttribute('rel'),'noopener noreferrer');
  const [copy]=await Promise.all([page.waitForEvent('popup'),button.click()]);
  try{
   await copy.locator('.decision-scores button').first().waitFor();
   assert.equal(await copy.locator(selector).first().inputValue(),expected);
   assert.equal(new URL(copy.url()).origin,base);
   assert.ok(!copy.url().includes('Private'));
   assert.equal(await copy.evaluate(()=>window.opener),null);
   assert.ok(await panel.isVisible());
  }finally{await copy.close()}
 }
 await inspect(open,'#rows .iname','Evenings');
 await area.fill(first.replace(base,'https://elsewhere.invalid'));
 await panel.getByText(/Could not reopen/).waitFor();
 assert.equal(await panel.locator('a').count(),0);
 await area.fill(first);
 await area.fill('~~~volvelle-metrics\nid: demand\nRiders = 10\n~~~\n'+first);
 const mixed=await area.inputValue();
 await open.waitFor();
 await panel.locator('input[type=file]').setInputFiles({name:'Plan.md',mimeType:'text/markdown',buffer:Buffer.from(second+'\n'+first)});
 const plan=panel.getByRole('link',{name:/Open capacity/});
 await plan.waitFor();
 assert.equal(await panel.getByRole('link').count(),3);
 await inspect(plan,'#ucap','10');
 await panel.locator('.accept').click();
 await page.locator('#figures>div').first().waitFor();
 assert.equal(await page.locator('#source').inputValue(),mixed);
}
