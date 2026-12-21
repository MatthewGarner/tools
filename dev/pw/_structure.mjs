import assert from 'node:assert/strict';
import {startDecision} from '../../decisions/starter.js';

export async function exerciseStructure(page,base){
 await page.goto(base+'/decisions/linked/');
 const source=page.locator('#source');
 const original='Personal note.\n\n'+startDecision({question:'Should we open late?',currency:'£',option:'Open late',
  alternative:'Keep hours',chance:'60',win:'900',loss:'-100',fixed:'300'});
 await source.fill(original);
 const choice=page.locator('#figures .choice');
 await choice.filter({hasText:/^Open late$/}).waitFor();
 const actions=page.locator('#figures .structure');
 await actions.first().waitFor();
 const button=(root,name)=>root.getByRole('button',{name,exact:true});
 const panel=page.locator('dialog[open]');
 const field=name=>panel.locator('[name='+name+']');
 const preview=async()=>button(panel,'Preview change').click();
 const commit=async()=>button(panel,'Apply change').click();
 await button(actions,'Add option').click();
 await field('kind').selectOption('chance');
 assert.ok((await field('kind').boundingBox()).height>=44,'Outcome picker meets phone tap size');
 for(const [key,value] of Object.entries({option:'Fridays',chance:'80',assumption:'Friday demand',win:'800',loss:'0'}))
  await field(key).fill(value);
 await preview();
 assert.match(await panel.locator('.impact').innerText(),/Fridays.*£640/);
 await panel.getByText('Review Markdown',{exact:true}).click();
 assert.match(await panel.locator('pre').innerText(),/Friday demand/);
 assert.doesNotMatch(await panel.locator('pre').innerText(),/Personal note/);
 assert.equal(await source.inputValue(),original);
 await commit();
 assert.equal(await choice.textContent(),'Fridays');
 assert.match(await source.inputValue(),/live \[\[#friday-demand\]\]/);
 await page.locator('#undo').click();
 assert.equal(await source.inputValue(),original);
 await button(actions,'Edit options').click();
 await field('chance').fill('20');
 await preview();
 await commit();
 assert.equal(await choice.textContent(),'Keep hours');
 assert.equal(await source.inputValue(),original.replace('Chance = 0.6','Chance = 0.2'));
 await button(actions,'Edit options').click();
 await button(panel,'Create assumption').click();
 await field('assumption').fill('Late receipts');
 await field('rule').selectOption('product');
 await field('value').fill('40');await field('other').fill('15');
 await preview();
 assert.match(await panel.locator('.impact').innerText(),/40 × £15 = £600/);
 await commit();
 assert.match(await source.inputValue(),/900 live \[\[#late-receipts\]\]/);
 await button(actions,'Edit options').click();
 await field('index').selectOption('1');
 await button(panel,'Show in source').click();
 assert.equal(await source.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd).trim()),'Keep hours: 300');
}
