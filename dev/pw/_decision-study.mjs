import {linked} from './_linked.mjs';
import assert from 'node:assert/strict';
import {parse} from '../../volvelle/diagrams/model.js';

export async function exerciseStudy(page,decisions){
 const button=name=>page.getByRole('button',{name,exact:true});
 const loaded=()=>page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name)
  .filter(s=>/\/(future-panel|experiment-panel)\.js$/.test(s)).map(s=>s.split('/').pop()));
 await page.goto(decisions+'linked/');
 const doc=linked(page);
 await doc.ready();
 const original=await doc.source.inputValue();
 await button('Compare assumptions').click();
 assert.deepEqual(await loaded(),[]);
 assert.equal(await button('Price an experiment').count(),0,'The full editor must offer one pricing workflow');
 await button('Compare experiments').click();
 await page.locator('.experiments .answer').filter({hasText:'Quick check adds £18'}).waitFor();
 assert.deepEqual(await loaded(),['experiment-panel.js']);
 const extra=page.locator('.experiments .followup');
 const planned=()=>page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/stopping-panel.js')));
 assert.equal(await planned(),false);
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/diagrams/mount.js'))),false,
  'Pricing a test must not download unrelated drawings');
 await extra.locator('summary').first().click();
 const accept=extra.getByRole('checkbox');
 await accept.waitFor();
 assert.equal(await planned(),true);
 assert.equal(await extra.locator('h3').count(),0);
 await accept.check();
 assert.match(await extra.innerText(),/Quick check · £59\.6/);
 assert.match(await extra.innerText(),/Run Longer check/);
 await button('Copy stopping plan').click();
 assert.match(await page.evaluate(()=>window.block),/Quiet → Run Longer check/);
 await accept.uncheck();
 assert.equal(await extra.locator('.first-test').count(),0);
 await button('Back to assumptions').click();
 // Hold the first chart while its range is edited. When the module
 // arrives, the superseded plot must never reappear in the shared slot.
 const pattern='**/volvelle/diagrams/mount.js';
 let resume;
 const held=new Promise(resolve=>{resume=resolve});
 // A one-shot handler lets the pending request finish before Playwright
 // detaches it. Removing a held route can continue the same request twice.
 await page.route(pattern,async route=>{await held;await route.continue()},{times:1});
 const pending=page.waitForRequest(pattern,{timeout:6000});
 try{
  await button('Compare').click();
  await pending;
  const low=page.locator('.ranges .axis').first().getByLabel('Low',{exact:true});
  const value=await low.inputValue();
  await low.fill('');
  await low.fill(value);
 }finally{resume()}
 await page.evaluate(()=>import('/volvelle/diagrams/mount.js').then(()=>null));
 assert.equal(await page.locator('.ranges svg[data-tool="sensitivity"]').count(),0);
 await button('Compare').click();
 await page.locator('.ranges svg[data-tool="sensitivity"]').waitFor();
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
 await button('What would it take to win?').click();
 await button('Find the lowest level').click();
 await panel.locator('.headline').filter({hasText:'7 days'}).waitFor();
 await panel.locator('input').first().fill('10000');
 await button('Find the lowest level').click();
 await panel.locator('.headline').filter({hasText:'falls short'}).waitFor();
 assert.equal(await doc.source.inputValue(),original);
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
