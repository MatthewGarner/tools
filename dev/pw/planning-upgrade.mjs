import assert from 'node:assert/strict';
import {encodeHash,decodeHash} from '../../assets/series.js';
import {fileItem,trackErrors} from './_harness.mjs';
import {planningClick} from './planning-recovery.mjs';
import {waitChapterSource} from './chapter-state.mjs';

// Existing browser records use the shipped wire formats. Preserve their
// actual bytes, including unknown metadata, while exercising the real File UI.
export async function preserveWork(browser,url){
  const text='title: Library renewal\n// Keep  these  spaces\nNow\nBooks: Trial  cards -- Try it\nNext\nBooks: Rollout [needs: Trial  cards]\nLater\nReview [key: LIB-9]';
  const starter='title: Quarterly template\nNow\nListen\nNext\nDeliver';
  const copy='title: December copy\nNow\nEarlier work';
  const savedAt=1797206400000;
  const common={v:1,scope:'tools',tool:'roadmap',savedAt};
  const original={
    'roadmap-snaps':JSON.stringify([{label:'Pre-upgrade baseline',src:copy}]),
    'mg:recent:v1:tools:december':JSON.stringify({...common,id:'december',name:'December copy',hash:await encodeHash({t:copy}),extra:'preserved'}),
    'mg:template:v1:tools:roadmap:quarter':JSON.stringify({...common,id:'quarter',name:'Quarterly template',format:'model-link',content:await encodeHash({t:starter})}),
    'mg:template-default:v1:tools:roadmap':'quarter'
  };
  const localStorage=Object.entries({...original,'roadmap-src':text}).map(([name,value])=>({name,value}));
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage}]}});
  const page=await context.newPage(),errors=trackErrors(page);
  page.setDefaultTimeout(10000);
  const requests=[];
  page.on('request',req=>{if(req.url().includes('/roadmap/planning/'))requests.push(req.url());});
  const draft=()=>page.evaluate(()=>localStorage.getItem('roadmap-src'));
  const kept=async()=>assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(original)),original);
  const plan=page.locator('#planning');
  const click=planningClick(page);
  const toLayout=async(style='grid')=>{
    await click('view:'+style);
    await page.locator('#preview svg').first().waitFor();
  };
  const enter=async()=>{await page.locator('#planner').click();await plan.locator('.chart').waitFor();};
  await page.goto(url);
  await waitChapterSource(page,text);
  assert.deepEqual(requests,[],'ordinary Roadmap loads without the planner bundle');
  // The card menu and planner must land on the same source line.
  await page.locator('#preview [data-item-title=Rollout][data-edit=cardmenu]').first().press('Enter');
  await page.getByRole('menuitem',{name:'Plan this item'}).click();
  await plan.locator('.chart').waitFor();
  assert.equal(await plan.locator('#inspector h2').textContent(),'Rollout');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert(requests.some(url=>url.endsWith('planning/app.js')));
  await click('tab:History');
  await plan.locator('#savedBaseline').selectOption('0');
  await page.locator('#preview svg').first().waitFor();
  assert.equal(await page.locator('#snapsel').inputValue(),'0');
  await page.locator('.history summary').click();
  await page.locator('#snapsel').selectOption('');
  await page.locator('.history summary').click();
  await fileItem(page,'Planning archives…');
  await plan.getByRole('dialog',{name:'Planning archives'}).waitFor();
  await click('close');
  await enter();
  await click('source');
  await plan.locator('.editorBox .cm-content').waitFor();
  assert.equal(await plan.locator('[name=text]').inputValue(),text);
  await click('close');
  await click('inspect:RM-1');await click('facts:RM-1');
  await plan.locator('[name=evidence]').fill('Private interview notes');
  await plan.locator('#modal button[type=submit]').click();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  await click('share');
  const shared=await plan.locator('#link').inputValue();
  const packet=await decodeHash(new URL(shared).hash.slice(1));
  assert.equal(packet.t,text);
  assert(!JSON.stringify(packet).includes('Private interview notes'));
  await click('close');await toLayout();
  await kept();assert.equal(await draft(),text);
  await page.reload();await enter();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  // The normal source rail remains live in Planner. An incomplete edit must
  // not leave old initiative controls able to overwrite the editor.
  await page.locator('#railtab').click();
  const cm=page.locator('#cmhost .cm-content');
  await cm.fill('');
  await page.locator('#plannerstatus').waitFor();
  assert.equal(await plan.locator('[data-drag]').count(),0);
  const renamed=text.replace('Library renewal','Reading rooms');
  await cm.fill(renamed);
  await plan.locator('h1').filter({hasText:'Reading rooms'}).waitFor();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  await waitChapterSource(page,renamed);
  await cm.fill(text);await waitChapterSource(page,text);
  await page.locator('#railtab').click();
  await click('add');
  await plan.locator('[name=title]').fill('Check accessibility');
  await plan.locator('#modal button[type=submit]').click();
  await plan.locator('.rowName').filter({hasText:'Check accessibility'}).waitFor();
  await toLayout();
  const updated=await draft();
  assert.match(updated,/Check accessibility/);assert.doesNotMatch(updated,/RM-|Private interview/);
  await waitChapterSource(page,updated);
  await page.locator('#railtab').click();
  await page.locator('#cmhost .cm-content').press('ControlOrMeta+z');
  await waitChapterSource(page,text);
  await page.locator('#railtab').click();
  // A native view edit changes the source outside the planner.
  await page.locator('#stylepicker [data-style=board]').click();
  await page.waitForFunction(()=>localStorage.getItem('roadmap-src')?.includes('style: board'));
  await waitChapterSource(page,await draft());
  await page.reload();await enter();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  await toLayout('board');
  await page.locator('#railtab').click();
  await page.locator('#cmhost .cm-content').fill(text);
  await waitChapterSource(page,text);
  await page.locator('#railtab').click();
  await kept();
  await enter();await fileItem(page,'Your work…');
  const work=page.getByRole('dialog',{name:'Your work in Roadmap'});
  await work.getByText('December copy',{exact:true}).first().waitFor();
  await work.getByRole('button',{name:'Start from Quarterly template'}).waitFor();
  await page.keyboard.press('Escape');
  await fileItem(page,'New');
  await page.locator('#preview [data-item-title=Listen]').waitFor();
  await enter();
  assert.equal(await plan.locator('.task').count(),2);
  await toLayout();await kept();
  assert.equal(await draft(),text,'starting a template keeps the previous draft until edited');
  const incoming=await context.newPage();
  await incoming.goto(url+'#'+await encodeHash({t:text}));
  await incoming.locator('#planner').click();await incoming.locator('#planning .chart').waitFor();
  assert.equal(await incoming.locator('#planning').getByText('Private interview notes',{exact:true}).count(),0);
  await planningClick(incoming)('pin:RM-1');
  await incoming.locator('#planning').getByText('Unpin',{exact:true}).waitFor();
  await incoming.close();
  const local=await context.newPage();
  await local.goto(url);await local.locator('#planner').click();
  await local.locator('#planning').getByText('Private interview notes',{exact:true}).waitFor();
  await local.close();
  await page.goto(shared);
  await plan.locator('.chart').waitFor();
  assert(!((await plan.innerText()).includes('Private interview notes')));
  await click('pin:RM-1');await plan.getByText('Unpin',{exact:true}).waitFor();
  assert.equal(await draft(),text);await kept();
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS Existing drafts, templates, default, saved copies, baseline, native undo, link privacy and lazy loading');
}
