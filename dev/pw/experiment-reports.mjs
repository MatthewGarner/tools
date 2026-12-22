import {linked} from './_linked.mjs';
import {pathToFileURL} from 'node:url';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {startServer} from './session.mjs';
import {blocks} from '../../assets/figure-fence.js';
import {compareExperiments} from '../../decisions/experiment-model.js';
import {outcome} from '../../volvelle/metric-decision.js';

export async function experimentReports(browser,base,{width=390,theme='dark',shots}={}){
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height:844},colorScheme:theme,
  hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(6000);
 const sent=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{
  const url=new URL(r.url());
  if(url.origin!==new URL(base).origin||url.pathname.includes('/api/')||r.method()!=='GET')sent.push(url.pathname);
 });
 try{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}}));
  await page.goto(new URL('/decisions/linked/#festival',base).href);
  const panel=page.locator('.experiments');
  const button=name=>page.getByRole('button',{name,exact:true});
  const doc=linked(page),{source}=doc;
  const check=async state=>{
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),state+' overflows at '+width);
   assert.ok(await panel.locator('input:visible,button:visible,summary:visible').evaluateAll(nodes=>
    nodes.every(n=>n.type==='checkbox'?n.parentElement.offsetHeight>=44:n.offsetHeight>=44)));
   if(width>1100)assert.ok(await panel.evaluate(el=>el.clientWidth>900),'the study should use the available grid width');
   if(shots)await panel.screenshot({path:shots+'-'+state+'-'+width+'-'+theme+'.png'});
  };
  await panel.getByText('Waitlist check adds £270',{exact:true}).waitFor();
  if(shots)await page.screenshot({path:shots+'-first-'+width+'-'+theme+'.png'});
  const original=await source.inputValue();
  assert.match(original,/Festival booking/);
  await panel.locator('.design').last().tap();
  const mixed=panel.locator('.signal').filter({hasText:'Mixed'});
  await mixed.getByText('43.75% likely',{exact:true}).waitFor();
  assert.match(await mixed.innerText(),/82.29%/);
  assert.match(await mixed.innerText(),/Outdoor stage would return £328/);
  assert.match(await mixed.innerText(),/Switch to Small hall · £400/);
  await check('report');
  const policy=panel.locator('.followup');
  await policy.locator('summary').first().click();
  await policy.getByRole('checkbox').check();
  assert.match(await policy.innerText(),/Start with Waitlist check/);
  await policy.locator('.first-test').nth(1).click();
  assert.match(await policy.innerText(),/Run Waitlist check/);
  await check('policy');
  await page.context().setOffline(true);
  const copy=async name=>{await button('Copy '+name).click();return page.evaluate(()=>window.copied)};
  const full=await copy('stopping plan');
  assert.match(full,/Mixed → Run Waitlist check/);
  assert.equal(outcome(blocks(full)[0].source,false).choice,'Test · Waitlist check');
  const brief=await copy('experiment brief');
  assert.match(brief,/Mixed.*82.29%.*Switch to Small hall/);
  assert.doesNotMatch(brief,/#hire|\[\[/);
  const map=blocks(await copy('assumption map'))[0];
  assert.equal(map.tool,'map');assert.match(map.source,/Quiet.*Mixed 13%/);
  const tree=blocks(await copy('fixed decision'))[0];
  assert.equal(outcome(tree.source,false).choice,'Test · Waitlist check');
  await panel.getByText('How this was calculated').click();
  const settings=JSON.parse(await copy('test settings'));
  assert.deepEqual(settings.tests[1].reports,['Weak','Mixed','Strong']);
  assert.equal(settings.tests[1].conditionals[1].probabilities[1],.8);
  assert.deepEqual(compareExperiments({'':original},settings).leaders,['Waitlist check']);
  await button('Edit tests').tap();
  await check('edit');
  const first=panel.getByRole('group',{name:'Test 1'}),rate=first.getByLabel('Below target (%) if Quiet');
  await rate.fill('80');
  await first.getByText(/10% missing/).waitFor();
  await button('Compare tests').tap();
  await panel.getByRole('alert').filter({hasText:/add up to 100%/}).waitFor();
  assert.ok(await rate.evaluate(el=>el.matches(':focus')));
  await rate.fill('90');
  await first.getByRole('button',{name:'Add report',exact:true}).click();
  const third=first.getByLabel('Report 3',{exact:true});
  await third.fill('Unsure');
  for(const state of ['Quiet','Steady','Full'])await first.getByLabel('Unsure (%) if '+state).fill('0');
  const delay=panel.getByLabel('Cost of waiting',{exact:false});
  await delay.fill('0');await delay.press('Enter');
  await panel.getByText(/Ticket survey adds £293.2/).waitFor();
  assert.equal(await policy.locator(".first-test").count(),0);
  await panel.locator('.design').first().click();
  await panel.locator('.signal').filter({hasText:'Unsure'}).getByText('Impossible').waitFor();
  await button('Edit tests').click();
  await first.getByRole('button',{name:'Remove last report'}).click();
  assert.equal(await third.count(),0);
  await first.getByLabel('Sample size',{exact:true}).fill('40');
  await button('Compare tests').tap();
  await panel.getByText('Check all report rates for the new sample size.').waitFor();
  await first.getByRole('checkbox').check();
  await button('Compare tests').click();
  await panel.getByText(/Ticket survey adds £293.2/).waitFor();
  assert.equal(await source.inputValue(),original);
  // Replacing a live input must expire the example and every trial setting.
  await page.context().setOffline(false);
  await source.fill(original.replace('-1600 £','-1900 £'));
  await panel.waitFor({state:'detached'});
  await button('Compare assumptions').click();
  await button('Compare experiments').click();
  await panel.getByLabel('Test name').waitFor();
  assert.equal(await panel.getByLabel('Report 1',{exact:true}).inputValue(),'');
  assert.equal(await panel.locator('.given input').first().inputValue(),'');
  assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);
 }finally{await page.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=await startServer();
 try{
  for(const engine of [chromium,webkit]){
   const browser=await engine.launch();
   try{
    for(const width of [320,1344])for(const theme of ['light','dark']){
     await experimentReports(browser,server.base,{width,theme,shots:engine===chromium&&process.env.EXPERIMENT_SHOTS});
     console.log(engine.name(),width,theme,'· festival comparison, conditional rates and offline transfers passed');
    }
   }finally{await browser.close()}
  }
 }finally{server.stop()}
}
