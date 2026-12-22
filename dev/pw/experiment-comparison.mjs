import {linked} from './_linked.mjs';
// Standalone journey for the on-demand Tools comparison. Optional shots:
// EXPERIMENT_SHOTS=/tmp/pricing node dev/pw/experiment-comparison.mjs
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {startServer} from './session.mjs';
import {blocks} from '../../assets/figure-fence.js';
import {outcome} from '../../volvelle/metric-decision.js';

const server=await startServer();
try{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
   const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
   page.setDefaultTimeout(5000);
   const requests=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>requests.push(r.url()));
   await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copyValue=s}}}));
   await page.goto(server.base+'/decisions/linked/');
   const doc=linked(page);
   await doc.ready();
   const original=await doc.source.inputValue();
   // Safari's arrows used to cover the last digit of a long amount.
   assert.equal(await doc.card.locator('.study .rail input[type=number]').first().evaluate(el=>getComputedStyle(el).appearance),'textfield');
   const button=name=>page.getByRole('button',{name,exact:true});
   const panel=page.locator('.experiments');
   const loaded=()=>requests.some(url=>url.endsWith('/decisions/experiment-panel.js'));
   await button('Compare assumptions').tap();
   assert.equal(await button('Price an experiment').count(),0,'Tools should offer one pricing workflow');
   assert.equal(loaded(),false,'pricing loads on request');
   await button('Compare experiments').press('Enter');
   await panel.getByText('Quick check adds £18',{exact:true}).waitFor();
   assert.equal(loaded(),true);
   assert.match(await panel.innerText(),/27.27% chance of “Busy”.\s*Switch to Rotate · £250/);
   assert.match(await panel.innerText(),/from about £2 to £28 per day/);
   const fit=async state=>{
    for(const [width,theme] of [[320,'light'],[390,'dark'],[1344,'light'],[1344,'dark']]){
     await page.setViewportSize({width,height:860});
     await page.emulateMedia({colorScheme:theme});
     await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),state+' overflows at '+width);
     assert.ok(await panel.locator('button:visible,summary:visible').evaluateAll(all=>all.every(b=>b.offsetHeight>=44)));
     if(process.env.EXPERIMENT_SHOTS&&engine===chromium)
      await panel.screenshot({path:process.env.EXPERIMENT_SHOTS+'-'+state+'-'+width+'-'+theme+'.png'});
    }
   };
   await fit('report');
   const copy=async name=>{await button('Copy '+name).click();return page.evaluate(()=>copyValue)};
   assert.match(await copy('experiment brief'),/Quick adds|Quick check adds/);
   assert.equal(blocks(await copy('assumption map'))[0].tool,'map');
   const [tree]=blocks(await copy('fixed decision'));
   assert.equal(outcome(tree.source,false).choice,'Test · Quick check');
   await panel.locator('.design').last().tap();
   assert.match(await panel.locator('.answer h4').first().innerText(),/Longer check/);
   await panel.getByText('How this was calculated').click();
   assert.match(await panel.locator('.method').first().innerText(),/£5 setup.*40 × £3.*4 days.*£10 per day = £165/);
   const settings=JSON.parse(await copy('test settings'));
   assert.equal(settings.tests.length,2);assert.equal(settings.tests[1].secondAccuracy,.9);
   assert.equal(settings.dayCost,10);
   await button('Edit tests').click();
   await fit('edit');
   assert.equal(await panel.getByRole('checkbox').count(),0,'no confirmation until a sample size changes');
   const delay=panel.getByLabel(/Cost of waiting/);
   await delay.fill('0');await delay.press('Enter');
   await panel.getByText('Longer check adds £34').waitFor();
   await button('Edit tests').click();
   await panel.getByLabel('Sample size',{exact:true}).first().fill('2');
   await button('Compare tests').click();
   await panel.getByText('Check both rates for the new sample size.').waitFor();
   await panel.getByRole('checkbox').check();
   const accuracy=panel.getByLabel(/Correct if Busy/).first();
   await accuracy.fill('110');
   await button('Compare tests').click();
   await panel.getByText('Enter each correct report rate from 0 to 100%.').waitFor();
   await accuracy.fill('80');
   await button('Add test').click();
   await button('Remove test 3').click();
   await delay.fill('999');
   await button('Compare tests').click();
   await panel.getByText('Act now. Every test costs more than it adds.').waitFor();
   assert.equal(await doc.source.inputValue(),original);
   await panel.locator('.answer').press('Escape');
   assert.ok(await button('Compare experiments').evaluate(el=>el.matches(':focus')));
   await button('Compare experiments').click();
   await panel.getByText('Quick check adds £18').waitFor();
   await doc.source.fill(original.replace('live [[#busy]]','pinned [[#busy]]'));
   assert.equal(await doc.choice.innerText(),'Rotate');
   assert.equal(await panel.count(),0,'a changed link removes the old comparison');
   // A pasted decision starts with no invented power or prices.
   await page.setViewportSize({width:320,height:760});
   const custom=original.replace('Busy (p=', 'A very high number of last minute bookings (p=');
   await doc.source.fill(custom);
   await button('Compare assumptions').tap();
   await button('Compare experiments').tap();
   await panel.getByLabel('Test name').waitFor();
   assert.equal(await panel.getByLabel('Sample size',{exact:true}).inputValue(),'');
   assert.equal(await panel.getByLabel('Correct if Quiet (%)').inputValue(),'');
   await panel.getByLabel('Test name').fill('Survey'.repeat(12));
   await panel.getByLabel('Sample size',{exact:true}).fill('1');
   await panel.getByLabel(/Correct if A very/).fill('100');
   await panel.getByLabel('Correct if Quiet (%)').fill('0');
   await button('Compare tests').tap();
   await panel.getByText('Impossible').waitFor();
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.equal(await doc.source.inputValue(),custom);
   assert.deepEqual(errors,[]);
   console.log(engine.name(),'· linked experiment comparison, mobile, desktop, fixed handoffs and stale reset passed');
  }finally{await browser.close()}
 }
}finally{server.stop()}
