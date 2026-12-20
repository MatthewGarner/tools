import assert from 'node:assert/strict';
import {parse} from '../../volvelle/diagrams/model.js';

export async function exerciseStudy(page,decisions){
 const button=name=>page.getByRole('button',{name,exact:true});
 const loaded=()=>page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name)
  .filter(s=>/\/(future-panel|experiment-panel)\.js$/.test(s)).map(s=>s.split('/').pop()));
 await page.goto(decisions+'linked/');
 const original=await page.locator('#source').inputValue();
 await button('Compare assumptions').click();
 assert.deepEqual(await loaded(),[]);
 assert.equal(await button('Price an experiment').count(),0,'The full editor must offer one pricing workflow');
 await button('Compare experiments').click();
 await page.locator('.experiments .answer').filter({hasText:'Quick check adds £18'}).waitFor();
 assert.deepEqual(await loaded(),['experiment-panel.js']);
 await button('Back to assumptions').click();
 await button('Compare').click();
 await button('Simulate uncertain inputs').click();
 const panel=page.locator('.futures');
 await button('Run simulation').click();
 await button('Copy histogram').click();
 const code=await page.evaluate(()=>window.block);
 const plot=parse('volvelle-histogram',code.split('\n').slice(1,-1).join('\n'));
 assert.equal(plot.total,2000);
 assert.equal(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth),true);
 await panel.locator('input').fill('100');
 assert.equal(await panel.locator('.headline').count(),0,'Changing the seed retires the result');
 await panel.getByRole('button',{name:'Back to ranges'}).first().click();
 await button('Work backwards from a target').click();
 await button('Find the lowest level').click();
 await panel.locator('.headline').filter({hasText:'7 days'}).waitFor();
 await panel.locator('input').first().fill('10000');
 await button('Find the lowest level').click();
 await panel.locator('.headline').filter({hasText:'falls short'}).waitFor();
 assert.equal(await page.locator('#source').inputValue(),original);
 // A direct entry starts the same comparison. It cannot require the prior page.
 await page.goto(decisions+'linked/?demo#simulation');
 await button('Run simulation').waitFor();
 assert.deepEqual(await loaded(),['future-panel.js']);
 await page.goto(decisions+'launch/#ranges');
 await button('Compare experiments').click();
 await button('Compare tests').click();
 await page.locator('.experiments .answer').filter({hasText:'Fixed quote'}).waitFor();
 await page.goto(decisions+'service/');
 await page.locator('#current-split').selectOption('2');
 await page.locator('#alternative').selectOption('1');
 const pair=page.locator('#pair-direction');
 const current=await pair.textContent();
 await page.locator('#swap').click();
 assert.notEqual(await pair.textContent(),current);
 await page.locator('#swap').click();
 assert.equal(await pair.textContent(),current);
 await page.locator('#stretch').click();
 await page.locator('#minimum').filter({hasText:'No split'}).waitFor();
 await page.locator('#repairs button').first().click();
 await page.locator('#minimum').filter({hasText:'needed'}).waitFor();
 assert.equal(await pair.textContent(),current,'Trying a limit must not adopt another allocation');
}
