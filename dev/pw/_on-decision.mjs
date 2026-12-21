import assert from 'node:assert/strict';

// Use the same note through trial, report, pin, changed input and undo.
// A price from the original 60% would say £320 instead of £6,020.
export async function onDecision(browser,base){
 const p=await browser.newPage({viewport:{width:375,height:820},serviceWorkers:'block'});
 p.setDefaultTimeout(6500);
 const el=s=>p.locator(s);
 const click=name=>p.getByRole('button',{name}).click();
 const source=el('#source');
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 try{
  await p.goto(base);
  await el('a[href="/decisions/linked/#rollout"]').click();
  const leader=el('.study .choice');
  await leader.waitFor();
  const original=await source.inputValue();
  assert.equal(await leader.innerText(),'Full launch');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource')
   .some(e=>/\/(?:diagrams\/model|future-panel|experiment-panel)\.js$/.test(e.name))),false,
   'The answer and first edit must not wait for charts, simulations or tests');
  assert.ok((await leader.boundingBox()).y<500);
  assert.ok(await el('#connections').isVisible());
  await click('Try 35%');
  assert.equal(await leader.innerText(),'Small launch');
  assert.equal(await source.inputValue(),original);
  await click('Can we reach');
  assert.match(await el('.focus').innerText(),/62% to 100%/);
  await click('Run a pilot first');
  await el('.answer h3').filter({hasText:'£6,020'}).waitFor();
  await click('Pin comparison with test');
  await click('Add comparison to note');
  const pinned=await source.inputValue();
  assert.ok(pinned.startsWith(original));
  assert.match(pinned,/tools-study/);
  await p.reload();
  await click('Comparisons (1)');
  await click('Replay on current inputs');
  await el('.evidence').filter({hasText:'£6,020'}).waitFor();
  assert.match(await el('.goal').innerText(),/Misses/);
  await click('Review changes');
  await click('Apply to note');
  assert.equal(await source.inputValue(),pinned.replace('Chance = 0.6','Chance = 0.35'));
  await el('#up-undo').click();
  assert.equal(await source.inputValue(),pinned);
  await source.fill(pinned.replace('Readers = 10000','Readers = 5000'));
  await click('Comparisons (1) · Check inputs');
  assert.match(await el('.focus').innerText(),/Small launch · £2,300[\s\S]*Source changed[\s\S]*With current inputs · Wait/);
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

  await p.goto(base+'service/#wait-limit');
  await el('#verdict').filter({hasText:/Only 2 West/}).waitFor();
  await el('#short-trial').click();
  assert.match(await el('#verdict').innerText(),/No split works/);
  assert.ok(await el('#apply-trial').isDisabled());
  await el('#hour-trial').click();
  await el('#apply-trial').click();
  await el('#undo').click();
  await fits();
 }finally{await p.close()}
}
