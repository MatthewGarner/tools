import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

// Keep both tabs open while editing. A copied judgement is a dated record,
// while the linked working figures in the new tab can still recalculate.
export async function exerciseCohort(page,decisions){
 await page.goto(decisions+'launch/#cohort');
 const counts=page.locator('#cohort-counts'),apply=page.locator('#use-cohort');
 await page.locator('#cohort-title:not(:empty)').waitFor();
 const sample=await counts.inputValue();
 assert.match(await page.locator('#cohort-impact').textContent(),/Wait would lead by £2,400/);
 assert.match(await page.locator('#now').textContent(),/Launch leads by £19,200/);
 await page.getByLabel('We chose').selectOption('Launch');
 await page.locator('textarea[name=reason]').fill('Review after the full year.');
 await page.locator('#commit button').click();
 const original=await page.locator('#preview').textContent();
 await counts.fill(sample.replace('75','105'));
 assert.ok(await apply.isDisabled());
 assert.equal(await page.locator('#preview').textContent(),original);
 await counts.fill(sample.replaceAll(', ','\t'));
 await apply.click();
 await page.locator('#steps').filter({hasText:'Keep the waiting list'}).waitFor();
 const draft=await page.locator('#preview').textContent();
 assert.equal(draft.split('## Working model')[0],original.split('## Working model')[0]);
 assert.match(await page.locator('#copy-notice').textContent(),/1 dated decision/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

 const receiving=page.context().waitForEvent('page');
 await page.locator('#send-club').click();
 const copy=await receiving;
 try{
  await atTree(copy,decisions);
  await copy.locator('.plan').filter({hasText:'Keep the waiting list'}).waitFor();
  assert.ok(await copy.evaluate(()=>!window.opener&&document.documentElement.scrollWidth<=innerWidth));
  const doc=linked(copy),{source}=doc;
  assert.equal(await source.inputValue(),draft);
  await source.fill(draft.replace('Net per payment = 15','Net per payment = 24'));
  await copy.locator('.plan').filter({hasText:'Open paid enrolment'}).waitFor();
  assert.equal(await page.locator('#preview').textContent(),draft);
  await page.locator('#undo').click();
  assert.equal(await page.locator('#preview').textContent(),original);
  // A malformed invitation must never open an unrelated demo instead.
  await copy.goto(decisions+'linked/?expired#reading-club-copy=invalid');
  await copy.locator('.transfer').filter({hasText:'The copy is unavailable'}).waitFor();
  assert.ok(await copy.locator('#starter').isHidden());
  assert.equal(new URL(copy.url()).hash,'');
  await copy.goto(decisions+'linked/?again#reading-club');
  await copy.locator('.plan').filter({hasText:'Keep the waiting list'}).waitFor();
  await doc.trace();
  const trace=copy.locator('.connections');
  assert.equal(await trace.locator('.answer').textContent(),'£75 per person');
  assert.ok(await trace.locator('.pick').evaluate(x=>x.offsetHeight>=44));
  await trace.locator('.close').click();
  const example=await source.inputValue();
  assert.match(example,/2027-01-15 · Launch · Pinned/);
  assert.match(example,/800 payments/);
  assert.doesNotMatch(example,/Review after the full year/);
 }finally{await copy.close()}
}
