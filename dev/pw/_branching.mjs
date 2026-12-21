import assert from 'node:assert/strict';

// Grow a fixed alternative visually, then change what happens after the
// bad outcome. One undo restores the whole previous step, including links.
export async function branching(page,base){
 await page.goto(base+'/decisions/');
 await page.getByRole('link',{name:'Open your notes'}).click();
 const open=page.locator('dialog[open]');
 const text=['Discuss cover before Friday.','','~~~volvelle-decision','title: Cover the weekend?',
  'Choose','  Contract: 30','  Wait: 10 live [[#pay]]','~~~','','~~~volvelle-metrics',
  'id: pay','Rate = 20 £','~~~','','Leave this sentence alone.'].join('\n');
 await open.locator('input[type=file]').setInputFiles({name:'Cover.md',mimeType:'text/markdown',buffer:Buffer.from(text)});
 await open.locator('.accept').click();
 const source=page.locator('#source');
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const field=name=>open.locator('[name="'+name+'"]');
 const fill=async fields=>{for(const [key,value] of Object.entries(fields))await field(key).fill(value)};
 const edit=()=>click('Edit option Contract');
 await edit();
 await click('Add outcomes · Contract');
 await fill({a:'Available',b:'Busy',otherValue:'-10',assumption:'Cover confirmed',splitChance:'60'});
 await click('Preview change');
 assert.match(await open.locator('.structure-result').innerText(),/Wait · £20/);
 assert.equal(await source.inputValue(),text);
 await click('Apply change');
 const pair=await source.inputValue();
 assert.match(pair,/Available \(p=60% live \[\[#cover-confirmed\]\]\): 30/);
 // A single suitable estimate is immediately available, but is only
 // linked when explicitly chosen. The new branch keeps the payoff link.
 await click('Edit option Wait');
 await click('Add outcomes · Wait');
 assert.equal(await field('source').isChecked(),false);
 await field('source').check();
 // Keep the fieldset hidden even when the paired fields would use grid.
 assert.equal(await field('assumption').isVisible(),false);
 await fill({a:'Ready',b:'Late',otherValue:'0'});
 await click('Preview change');
 await click('Apply change');
 assert.match(await source.inputValue(),/Ready \(p=0.6 live \[\[#cover-confirmed\]\]\): 10 live \[\[#pay\]\]/);
 await edit();
 assert.ok(await field('chance').evaluate(el=>el.readOnly));
 await click('Cancel');
 await page.locator('#up-undo').click();
 assert.equal(await source.inputValue(),pair);
 await edit();
 await click('Decide next · Busy');
 await fill({a:'Carry on',b:'Call agency',otherValue:'15'});
 assert.ok(await open.evaluate(el=>el.clientWidth>=el.scrollWidth));
 await click('Preview change');
 assert.match(await open.locator('.structure-result').innerText(),/Contract · £24[\s\S]*choose “Call agency”/);
 await click('Apply change');
 const continued=await source.inputValue();
 assert.match(continued,/Busy \(p=rest\)\n      Carry on: -10\n      Call agency: 15/);
 await edit();
 await fill({name_6:'Call friend',amount_6:'10',chance:'45'});
 assert.equal(await open.locator('output.remainder').innerText(),'55% left');
 await click('Preview change');
 assert.match(await open.locator('.structure-result').innerText(),/Wait · £20/);
 await click('Apply change');
 assert.equal(await source.inputValue(),continued.replace('Chance = 0.6','Chance = 0.45').replace('Call agency: 15','Call friend: 10'));
 await page.locator('#up-undo').click();
 assert.equal(await source.inputValue(),continued);
 await edit();
 await click('Show Call agency in source');
 assert.equal(await source.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd).trim()),'Call agency: 15');
 await page.locator('#up-undo').click();
 assert.equal(await source.inputValue(),pair);
 await page.locator('#up-undo').click();
 assert.equal(await source.inputValue(),text);
}
