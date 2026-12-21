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
    const check='.rank-check ',trial=l('#check-x');
    const copyComparison=async()=>{
      await l(check+'.btn:not(:disabled)').click();
      await page.waitForFunction(()=>window.note?.includes('[Open preview]'));
      const markdown=await page.evaluate(()=>{const t=window.note;window.note='';return t;});
      const preview=markdown.match(/\[Open preview\]\(([^)]+)\)/)[1];
      assert.equal(preview,await l(check+'a').getAttribute('href'));
      assert.equal(await l(check+'a').getAttribute('target'),'_blank');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
      return {markdown,preview};
    };
    const previewPage=async(url,selector,expected)=>{
      const other=await browser.newPage({viewport:{width:390,height:844}});
      try{
        await other.goto(url);
        await other.locator('.decision-scores button').first().waitFor({timeout:6000});
        assert.equal(await other.locator(selector).first().inputValue(),expected);
      }finally{await other.close();}
    };
    await page.goto(base+'/decisions/');
    await l('a[href="/rank/#offers"]').first().click();
    await l('.decision-scores .highest').waitFor();
    assert.equal(await l('#rows .iname').first().inputValue(),'Design studio');
    assert.equal(await l('#rows .effcol').count(),0);
    assert.equal(await l('.decision-scores .highest b').textContent(),'7.9');
    assert.ok(await page.evaluate(()=>!performance.getEntriesByType('resource').some(r=>r.name.includes('/rank/challenge'))));
    await l(check+'summary').press('Enter');
    await l(check+'.check-highlight').first().waitFor({state:'attached'});
    assert.equal(await trial.inputValue(),'3');
    assert.equal(await l(check+'.check-highlight dd').textContent(),'Local agency');
    await l(check+'.check-step button').last().click();
    assert.equal(await l(check+'.check-highlight dt').textContent(),'At 4');
    const comparison=await copyComparison();
    assert.match(comparison.markdown,/Design studio · Local agency \(tie\)/);
    await previewPage(comparison.preview,'#wstrip .wsnum','4');
    await l(check+'select').selectOption('1');
    assert.equal(await trial.inputValue(),'4.25');
    await trial.fill('-1');
    assert.ok(await l(check+'a').isHidden(),'an invalid value must remove the old link');
    await l(check+'summary').click();
    assert.equal(await l('#wstrip .wsnum').first().inputValue(),'5');
    await l(check+'summary').click();
    await trial.waitFor();
    await l('.decision-scores button').nth(1).click();
    assert.equal(await page.evaluate(()=>document.activeElement.value),'Local agency');
    const choice=l('#rows .iname').nth(2);
    // WebKit defers the row link’s focus scroll until the next frame.
    await page.waitForFunction(()=>document.activeElement.getBoundingClientRect().bottom<innerHeight);
    const before=(await choice.boundingBox()).y;
    await page.keyboard.type('My choice');
    assert.ok(Math.abs((await choice.boundingBox()).y-before)<30,'the edited field must stay in view as the preview closes');
    assert.equal(await l('.rank-check[open]').count(),0,'editing invalidates an open preview');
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
    await l(check+'summary').click();
    await l(check+'h3').filter({hasText:'£15,000 more'}).waitFor();
    await trial.fill('10');
    assert.match(await l(check+'h3').textContent(),/£11,000 less/);
    const change=await copyComparison();
    assert.match(change.markdown,/Add.*Reminder texts.*needs Booking system/);
    assert.match(change.markdown,/Drop.*Faster check-in/);
    await previewPage(change.preview,'#ucap','10');
    assert.equal(await l('#ucap').inputValue(),'12');
    await page.getByRole('button',{name:'Done',exact:true}).click();
    assert.ok(await l(check+'summary').evaluate(el=>document.activeElement===el));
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
