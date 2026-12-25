import {verifyRegularWork} from './regular-work.mjs';
import {verifyWorkplaceModels} from './workplace-models.mjs';
import {SUITE_CATALOG} from '../../assets/suite-catalog.js';
import { chromium, devices } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LAB_ROUTES} from '../suite-pages.mjs';
const base=process.env.BASE||'http://localhost:8087';
const currentCount=SUITE_CATALOG.filter(tool=>tool.status==='active').length;
const out=process.env.SUITE_SCREENSHOTS;if(out)fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
const errors=[];
try {
  for(const phone of [false,true]) for(const colorScheme of ['light','dark']) {
    const context=await browser.newContext({ ...(phone?devices['iPhone 13']:{viewport:{width:1440,height:1000}}), colorScheme,reducedMotion:'reduce',serviceWorkers:'block' });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/explore/');
    await page.locator('[data-explore-form]').waitFor({state:'visible'});
    const catalogueLink=page.locator('.mg-nav [data-suite-link="explore"]');
    assert.equal(await catalogueLink.textContent(),'Tools');
    assert.equal(await catalogueLink.getAttribute('aria-current'),null,'the full catalogue is a sub-page of the front door, not the current item');
    assert.equal(new URL(await catalogueLink.getAttribute('href'),page.url()).pathname,'/');
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('[data-result-count]').textContent(),currentCount+' tools');
    assert.equal(await page.locator('[data-catalog-id]:visible').count(),currentCount);
    const library=page.getByRole('link',{name:/Volvelle.*visual library/i});
    const checkLibrary=async()=>{
      const box=await library.boundingBox();
      assert.ok(box&&box.width>=44&&box.height>=44&&box.y+box.height<=page.viewportSize().height,'Volvelle is a first-screen tap target');
      assert.equal(await library.getAttribute('href'),'/volvelle/');
    };
    await checkLibrary();
    assert.equal(await page.locator('.explore-decisions a').getAttribute('href'),'/decisions/');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await page.locator('#recent-work .work-filters').count(),1);
    assert.equal(await page.locator('#recent-work').isVisible(),false,'empty work shelf stays out of the catalogue');
    const columns=await page.locator('.explore-list').first().evaluate(list=>getComputedStyle(list).gridTemplateColumns.split(' ').length);
    assert.equal(columns,phone?1:3);
    if(out)await page.screenshot({path:`${out}/${phone?'phone':'desktop'}-${colorScheme}.png`});
    if(phone){
      const top = (await page.locator('[data-catalog-id]:visible').first().boundingBox()).y;
      assert.ok(top < 420, 'The first tool starts in the top half of the phone at '+top);
      await page.getByRole('button',{name:'Filters',exact:true}).tap();
    }
    const targets=await page.locator('.explore-filters button:visible, .explore-filters input, .explore-filters select, .mg-nav a').evaluateAll(els=>els.filter(e=>{const r=e.getBoundingClientRect();return r.height<44 || r.width<44}).map(e=>({text:e.textContent,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));
    assert.deepEqual(targets,[]);
    const overlaps=await page.locator('.explore-filters button, .explore-filters input, .explore-filters select').evaluateAll(els=>{const boxes=els.map(e=>({name:e.getAttribute('name')||e.textContent,rect:e.getBoundingClientRect()}));return boxes.flatMap((a,i)=>boxes.slice(i+1).filter(b=>Math.min(a.rect.right,b.rect.right)-Math.max(a.rect.left,b.rect.left)>1&&Math.min(a.rect.bottom,b.rect.bottom)-Math.max(a.rect.top,b.rect.top)>1).map(b=>[a.name,b.name]))});
    assert.deepEqual(overlaps,[]);
    if(phone) {
      const filters=page.locator('.explore-toggle');
      await page.getByLabel('Domain',{exact:true}).selectOption('energy');
      assert.equal(await library.isVisible(),false);
      await page.getByLabel('Type',{exact:true}).selectOption('model');
      await filters.tap();
      assert.equal(await filters.textContent(),'Filters (2) · Energy · Models');
      assert.equal(await page.locator('#explore-domain').isVisible(),false);
      await page.goBack();
      assert.equal(await filters.textContent(),'Filters (1) · Energy');
      await page.locator('[data-clear-filters]').tap();
      assert.equal(await filters.textContent(),'Filters');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'explore-query');
      assert.equal(await page.locator('[data-result-count]').textContent(),currentCount+' tools');
    }
    if(!phone && colorScheme==='light') {
      await page.locator('[data-explore-form]').getByRole('searchbox').fill('BÁTTÉRY');
      assert.equal(await page.locator('[data-catalog-id]:visible').count(),6);   // 7 when Merit order became a battery's day, 6 once Intraday folded into it (2026-12-17)
      const typedURL=page.url();
      await page.getByLabel('Maturity',{exact:true}).selectOption('experimental');
      assert.equal(await page.locator('[data-catalog-id]:visible').count(),2);
      await page.goBack();assert.equal(page.url(),typedURL);assert.equal(await page.locator('[data-catalog-id]:visible').count(),6);
      await page.goBack();assert.equal(await page.locator('[data-result-count]').textContent(),currentCount+' tools');
      await page.goForward();assert.equal(await page.locator('[data-explore-form]').getByRole('searchbox').inputValue(),'BÁTTÉRY');
      await page.reload();assert.equal(await page.locator('[data-catalog-id]:visible').count(),6);
      await page.getByRole('button',{name:'Clear filters',exact:true}).first().click();
      await page.getByLabel('Maturity',{exact:true}).selectOption('archived');
      assert.equal(await page.locator('[data-catalog-id]:visible').count(),7);
      await page.locator('[data-explore-form]').getByRole('searchbox').fill('<img src=x onerror=alert(1)>');
      assert.equal(await page.locator('[data-empty-results]').isVisible(),true);
      assert.equal(await page.locator('.explore img').count(),0);
      await page.locator('[data-empty-clear]').click();
      assert.equal(await page.locator('[data-result-count]').textContent(),currentCount+' tools');
      await page.getByLabel('Type',{exact:true}).selectOption('calculator');
      assert.equal(await page.locator('[data-catalog-id]:visible').count(),3);
    }
    const query=page.locator('[data-explore-form]').getByRole('searchbox');
    await page.goto(base+'/explore/?q=volvelle');
    await query.waitFor();
    assert.equal(await page.locator('[data-result-count]').textContent(),'1 library');
    assert.equal(await page.locator('[data-empty-results]').isVisible(),false);
    await checkLibrary();
    for(const text of ['Vólvelle','visual library','DSL diagrams']){
      await query.fill(text);
      assert.ok(await library.isVisible());
    }
    await query.fill('bus service');
    assert.equal(await page.locator('.explore-decisions a').getAttribute('href'),'/decisions/service/');
    assert.equal(await page.locator('[data-empty-results]').isVisible(),false);
    assert.equal(await page.locator('[data-result-count]').textContent(),'1 example');
    await query.fill('battery');
    assert.equal(await page.locator('.explore-decisions').isVisible(),false);
    assert.equal(await library.isVisible(),false);
    await page.goto(base+'/');
    await page.evaluate(()=>document.fonts.ready);
    await checkLibrary();
    if(phone)await library.tap();else await library.click();
    await page.waitForURL(u=>u.pathname==='/volvelle/');
    await page.getByRole('navigation',{name:'Library'}).waitFor({timeout:5000});
    // A visitor should never need Back or a footer to get home from Volvelle.
    await page.locator('header').getByRole('link',{name:'Tools',exact:true}).click();
    await page.waitForURL(base+'/');
    await page.getByRole('link',{name:/Start a multi-part decision/i}).click();
    await page.getByRole('link',{name:'Your work',exact:true}).click();
    await page.locator('#recent-work details.work-disclosure[open]').waitFor();
    assert.equal(page.url(),base+'/explore/#recent-work','An explicit visit opens Your work even when it is empty');
    await context.close();
  }
  const tablet=await browser.newContext({viewport:{width:900,height:1000},colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
  const tabletPage=await tablet.newPage();await tabletPage.goto(base+'/explore/');await tabletPage.locator('[data-explore-form]').waitFor({state:'visible'});
  assert.equal(await tabletPage.locator('.explore-list').first().evaluate(list=>getComputedStyle(list).gridTemplateColumns.split(' ').length),2);
  assert.equal(await tabletPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(out)await tabletPage.screenshot({path:`${out}/tablet-light.png`});
  await tablet.close();
  const workContext=await browser.newContext({serviceWorkers:'block'}),workPage=await workContext.newPage();
  await workPage.goto(base+'/explore/');await workPage.locator('#recent-work .work-filters').waitFor({state:'attached'});
  assert.equal(await workPage.locator('#recent-work').isVisible(),false);
  await workPage.evaluate(async()=>{const {recentStore}=await import('/assets/recent-store.js');recentStore(localStorage,'tools').add({id:'catalogue-preview',tool:'flow',name:'Saved work example',hash:btoa('{}'),savedAt:Date.now()});});
  await workPage.reload();await workPage.locator('#recent-work .work-disclosure-summary').waitFor({state:'visible'});
  assert.equal(await workPage.locator('#recent-work').isVisible(),true,'work shelf appears when there is saved work');
  assert.equal(await workPage.locator('#recent-work .work-filters').isVisible(),false,'single saved copy does not need work filters');
  assert.equal(await workPage.locator('.work-disclosure').evaluate(node=>node.open),false,'saved work is collapsed by default');
  assert.equal(await workPage.locator('.recent-open').isVisible(),false,'saved rows stay out of the catalogue until requested');
  if(out)await workPage.screenshot({path:`${out}/desktop-work-present.png`});
  await workPage.locator('.work-disclosure-summary').click();await workPage.locator('.recent-open').waitFor({state:'visible'});
  await workContext.close();
  // Every original Lab route still runs under the consolidated CSP and prefix.
  // No model is replaced or silently omitted merely because it was archived.
  for(const phone of [false,true])for(const theme of ['light','dark']){
    const context=await browser.newContext({viewport:{width:phone?390:1440,height:phone?844:1000},colorScheme:theme,reducedMotion:'reduce',serviceWorkers:'block'});
    const page=await context.newPage();const broken=[];
    page.on('pageerror',e=>broken.push(e.message));
    page.on('response',r=>{if(r.status()>=400)broken.push(r.status()+' '+r.url());});
    for(const route of LAB_ROUTES){
      await page.goto(base+'/lab/'+route+'/');
      await page.locator('html[data-mg-ready]').waitFor();
      await page.locator('#lab-experiment').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.locator('#lab-experiment').inputValue(),route);
      assert.equal(await page.locator('.mg-masthead').count(),1);
      const homeLink=page.locator('.mg-nav [data-suite-link="explore"]');
      assert.equal(await homeLink.textContent(),'Tools',route+' home link label');
      assert.equal(await homeLink.getAttribute('aria-current'),null,route+' home link is not the current page');
      assert.equal(new URL(await homeLink.getAttribute('href'),page.url()).pathname,'/',route+' home link target');
      assert.equal(await page.locator('.lab-header').count(),0,'no duplicate shell');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,route+' '+phone+' '+theme+' page overflow');
      if(out&&['knowledge','reframe','flexibility','accuracy'].includes(route))await page.screenshot({path:`${out}/lab-${route}-${phone?'phone':'desktop'}-${theme}.png`});
    }
    assert.deepEqual(broken,[], 'Lab routes, assets and CSP '+phone+' '+theme);
    await context.close();
  }
  console.log('PASS all '+LAB_ROUTES.length+' Lab routes on desktop/phone in both themes, real assets and CSP');
  const routes=await browser.newContext({serviceWorkers:'block'}),rp=await routes.newPage();
  await rp.goto(base+'/lab/');
  const labTools=SUITE_CATALOG.filter(tool=>tool.source==='lab'&&tool.status==='active');
  for(const kind of ['model','scaffold']){
    const count=labTools.filter(tool=>tool.type===kind).length;
    const filter=rp.locator('[data-filter="'+kind+'"]');
    await filter.click();
    assert.equal(await filter.textContent(),(kind==='model'?'Models':'Workbenches')+' · '+count);
    assert.equal(await rp.locator('.experiment:visible').count(),count);
    // The view is in the link, so a copied address opens the same list.
    assert.equal(new URL(rp.url()).hash,kind==='model'?'#models':'#workbenches');
    await rp.reload();
    assert.equal(await filter.getAttribute('aria-pressed'),'true');
    assert.equal(await rp.locator('.experiment:visible').count(),count);
  }
  await rp.getByRole('link',{name:/Browse all tools/}).click();
  await rp.locator('[data-explore-form]').waitFor();
  assert.equal(new URL(rp.url()).pathname,'/explore/');
  assert.equal(await rp.locator('[data-result-count]').textContent(),currentCount+' tools');
  await rp.goBack();
  const labHomeLink=rp.locator('.mg-nav [data-suite-link="explore"]');
  assert.equal(await labHomeLink.textContent(),'Tools');
  assert.equal(await labHomeLink.getAttribute('aria-current'),null);
  await labHomeLink.click();
  assert.equal(new URL(rp.url()).pathname,'/');
  await rp.locator('.tools-body').waitFor({state:'visible'});
  assert.equal(await rp.locator('.mg-nav [data-suite-link="explore"]').textContent(),'Tools');
  assert.equal(await rp.locator('.mg-nav [data-suite-link="explore"]').getAttribute('aria-current'),'page','the front door is the current item');
  const response=await rp.request.get(base+'/lab/knowledge?entry=old',{maxRedirects:0});
  assert.equal(response.status(),308);assert.equal(response.headers().location,'/lab/knowledge/?entry=old');
  await rp.goto(base+'/lab/dist/knowledge/?entry=old#saved');
  assert.equal(new URL(rp.url()).pathname,'/lab/knowledge/');assert.equal(new URL(rp.url()).hash,'#saved');assert.equal(new URL(rp.url()).search,'?entry=old');
  await rp.locator('.mg-nav').getByRole('link',{name:'Tools',exact:true}).click();
  assert.equal(new URL(rp.url()).pathname,'/');
  await rp.goto(base+'/explore/');await rp.locator('[data-explore-form]').waitFor({state:'visible'});
  await rp.getByLabel('Domain',{exact:true}).selectOption('energy');
  assert.equal(new URL(rp.url()).search,'?domain=energy');
  assert.equal(await rp.locator('[data-catalog-id]:visible').count(),6);
  await rp.getByLabel('Domain',{exact:true}).selectOption('teams');
  assert.ok(await rp.locator('[data-catalog-id="lab:knowledge"]').isVisible());
  assert.equal(await rp.locator('[data-catalog-id="lab:flexibility"]').isVisible(),false);
  const missing=await rp.goto(base+'/a-tool-that-does-not-exist/');
  assert.equal(missing.status(),404);await rp.getByRole('heading',{name:'Page not found'}).waitFor();
  await rp.locator('.mg-nav').getByRole('link',{name:'Tools',exact:true}).click();
  assert.equal(new URL(rp.url()).pathname,'/');
  await routes.close();
  const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});const page=await context.newPage();
  await page.goto(base+'/explore/?q=battery');
  assert.equal(await page.locator('[data-catalog-id]:visible').count(),currentCount);
  assert.equal(await page.locator('[data-explore-form]').isVisible(),false);
  await page.locator('[data-archive-list] summary').click();assert.equal(await page.locator('[data-catalog-id]:visible').count(),SUITE_CATALOG.length);
  await context.close();assert.deepEqual(errors,[]);
  await verifyRegularWork(browser,base,out);
  await verifyWorkplaceModels(browser,base,out);
  console.log('PASS: light/dark desktop/phone; 44px targets; no horizontal overflow; search/filter/history/reload; archive and no-JS discovery; hostile query inert; no page errors.');
} finally {await browser.close()}
