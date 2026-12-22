import {linked} from './_linked.mjs';
import assert from 'node:assert/strict';

// Use the same note through trial, target, report, edit and undo.
// A price from the original 60% would say £320 instead of £6,020.
export async function onDecision(browser,base){
 const p=await browser.newPage({viewport:{width:375,height:820},serviceWorkers:'block'});
 p.setDefaultTimeout(6500);
 const el=s=>p.locator(s);
 const click=name=>p.getByRole('button',{name}).click();
 const doc=linked(p),{source}=doc;
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 try{
  await p.goto(base);
  await el('a[href="/decisions/linked/#rollout"]').click();
  const leader=doc.choice;
  await leader.waitFor();
  const original=await source.inputValue();
  assert.equal(await leader.innerText(),'Full launch');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource')
   .some(e=>/\/(?:diagrams\/model|future-panel|experiment-panel)\.js$/.test(e.name))),false,
   'The answer and first edit must not wait for charts, simulations or tests');
  assert.match((await el('#preview').innerText()).replace(/\s+/g,' '),/Choose Full launch: expected value £19\.2k/);
  assert.ok(await el('[data-do=trace]').isVisible());
  await click('Try 35%');
  assert.equal(await leader.innerText(),'Small launch');
  assert.equal(await source.inputValue(),original);
  await click('Can we reach');
  assert.match(await el('.focus').innerText(),/62% to 100%/);
  await click('Run a pilot first');
  await el('.answer h3').filter({hasText:'£6,020'}).waitFor();
  assert.match(await el('.evidence').innerText(),/£6,020/);
  await click('Back to decision');
  assert.match(await el('.goal').innerText(),/Misses/);
  await click('Review changes');
  await click('Apply to note');
  assert.equal(await source.inputValue(),original.replace('Chance = 0.6','Chance = 0.35'));
  await doc.undo();
  assert.equal(await source.inputValue(),original);
  await fits();
  await source.fill(original.replace('title: How far','// volvelle.display-font: Georgia\n// volvelle.number-font: Courier New\ntitle: How far'));
  assert.match(await leader.evaluate(e=>getComputedStyle(e).fontFamily),/Georgia/);
  assert.match(await el('.insight .quantity').evaluate(e=>getComputedStyle(e).fontFamily),/Courier New/);
  await fits();

  // A hash change within one open copy deliberately preserves the draft.
  await p.goto(base);
  await el('a[href="/decisions/linked/#commute"]').click();
  await click('Can we reach');
  await click('Try 64%');
  assert.equal(await leader.innerText(),'Bus');
  assert.ok((await leader.boundingBox()).y>=0);
  await click('Reset trial');
  await click('Check traffic first');
  await el('.answer h3').filter({hasText:/2\.66/}).waitFor();
  await click('Back to decision');
  await click('Try 2 minutes');
  await click('What tips the balance?');
  await el('.sw-map button').first().click();
  await click('Try these inputs on the decision');
  await el('.switches').waitFor({state:'detached'});
  assert.match(await el('.delta').locator('..').innerText(),/Clear roads/);
  await fits();
 }finally{await p.close()}
}
