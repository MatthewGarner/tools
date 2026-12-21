import assert from 'node:assert/strict';
import {parse} from '../../volvelle/diagrams/model.js';

export async function rankJourneys(browser,base){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.note=text}}));
  page.setDefaultTimeout(6000);
  try{
    const l=s=>page.locator(s);
    const reopen=async(button,fence)=>{
      await l(button).click();
      await page.waitForFunction(()=>window.note);
      const markdown=await page.evaluate(()=>window.note);
      const [,info,body]=markdown.match(/```(volvelle-\w+)\n([\s\S]+)\n```$/);
      assert.equal(info,fence);
      const model=parse(info,body);
      const [,url]=markdown.match(/\[live table\]\(([^)]+)\)/);
      await page.goto('about:blank');
      await page.goto(url);
      await l('.decision-scores button').first().waitFor();
      assert.equal(await l('.mg-masthead nav a').getAttribute('href'),'/decisions/');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
      return model;
    };
    await page.goto(base+'/decisions/');
    await l('a[href="/rank/#offers"]').first().click();
    await l('.decision-scores .highest').waitFor();
    assert.equal(await l('#rows .iname').first().inputValue(),'Design studio');
    assert.equal(await l('#rows .effcol').count(),0);
    assert.equal(await l('.decision-scores .highest b').textContent(),'7.9');
    await l('.decision-scores button').nth(1).click();
    assert.equal(await page.evaluate(()=>document.activeElement.value),'Local agency');
    await page.keyboard.type('My choice');
    await page.getByRole('button',{name:'Edit weights ↓'}).click();
    assert.ok(await l('#wstrip .wsnum').first().evaluate(el=>el===document.activeElement));
    await l('#wstrip .wsnum').first().fill('3');
    await l('#wstrip .wsnum').first().press('Tab');
    await l('.decision-scores .highest').filter({hasText:'My choice'}).waitFor();
    const matrix=await reopen('#copydoc','volvelle-matrix');
    assert.deepEqual(matrix.leaders,['My choice']);
    assert.equal(await l('#wstrip .wsnum').first().inputValue(),'3');
    await l('#addrow').click();
    assert.equal(await l('#rows tr').count(),4);
    await l('#rows .del').last().click();
    await l('#rows .undorow button').click();
    assert.equal(await l('#rows tr').count(),4);
    await l('.mg-masthead nav a').click();
    await l('a[href="/rank/#capacity"]').first().click();
    await l('.decision-scores button').first().waitFor();
    assert.equal(await l('#urows .iname').first().inputValue(),'Booking system');
    assert.equal(await l('#ucap').inputValue(),'12');
    await page.getByRole('button',{name:'Set capacity ↓'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'ucap');
    await l('#ucap').fill('10');
    await l('.decision-scores button').filter({hasText:'Reminder texts'}).waitFor();
    const allocation=await reopen('#ucopydoc','volvelle-allocation');
    assert.equal(allocation.resources[0].used,10);
    assert.equal(await l('#ucap').inputValue(),'10');
    assert.deepEqual(errors,[]);
  }finally{await page.close()}
}
