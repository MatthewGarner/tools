import assert from 'node:assert/strict';
import {encodeHash,decodeHash} from '../../assets/series.js';
import {fileItem,trackErrors} from './_harness.mjs';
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
  const click=op=>plan.locator(`[data-do="${op}"]:visible`).first().click();
  const enter=async()=>{await page.locator('#planner').click();await plan.locator('.chart').waitFor();};
  await page.goto(url);
  await waitChapterSource(page,text);
  assert.deepEqual(requests,[],'ordinary Roadmap loads without the planner bundle');
  await enter();
  assert(requests.some(url=>url.endsWith('planning/app.js')));
  await click('source');
  await plan.locator('.editorBox .cm-content').waitFor();
  assert.equal(await plan.locator('[name=text]').inputValue(),text);
  await click('close');
  await click('facts:RM-1');
  await plan.locator('[name=evidence]').fill('Private interview notes');
  await plan.locator('#modal button[type=submit]').click();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  await click('share');
  const shared=await plan.locator('#link').inputValue();
  const packet=await decodeHash(new URL(shared).hash.slice(1));
  assert.equal(packet.t,text);
  assert(!JSON.stringify(packet).includes('Private interview notes'));
  await click('close');await click('leave');
  await kept();assert.equal(await draft(),text);
  await page.reload();await enter();
  await plan.getByText('Private interview notes',{exact:true}).waitFor();
  await click('add');
  await plan.locator('[name=title]').fill('Check accessibility');
  await plan.locator('#modal button[type=submit]').click();
  await plan.locator('.rowName').filter({hasText:'Check accessibility'}).waitFor();
  await click('leave');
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
  await click('leave');
  await page.locator('#railtab').click();
  await page.locator('#cmhost .cm-content').fill(text);
  await waitChapterSource(page,text);
  await page.locator('#railtab').click();
  await kept();
  await enter();await click('file');await click('native:work');
  const work=page.getByRole('dialog',{name:'Your work in Roadmap'});
  await work.getByText('December copy',{exact:true}).first().waitFor();
  await work.getByRole('button',{name:'Start from Quarterly template'}).waitFor();
  await page.keyboard.press('Escape');
  await fileItem(page,'New');
  await page.locator('#preview [data-item-title=Listen]').waitFor();
  await enter();
  assert.equal(await plan.locator('.task').count(),2);
  await click('leave');await kept();
  assert.equal(await draft(),text,'starting a template keeps the previous draft until edited');
  await page.goto(shared);
  await plan.locator('.chart').waitFor();
  assert(!((await plan.innerText()).includes('Private interview notes')));
  await click('pin:RM-1');await plan.getByText('Unpin',{exact:true}).waitFor();
  assert.equal(await draft(),text);await kept();
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS Existing drafts, templates, default, saved copies, baseline, native undo, link privacy and lazy loading');
}
