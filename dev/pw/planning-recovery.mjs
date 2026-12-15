import {readFile} from 'node:fs/promises';
import {encodeHash} from '../../assets/series.js';
import assert from 'node:assert/strict';
import {trackErrors} from './_harness.mjs';
import {example,history,proposals} from '../../roadmap/tests/fixtures/planning-example.js';

// Section and layout controls belong to the workspace. During presentation
// the dialog owns its own controls and the workspace is inert.
export const planningClick=page=>async op=>{
  const dialog=page.locator('#planning #modal[open]');
  const screen=page.locator('#planning #screen[open]');
  const selector=`[data-do="${op}"]:visible`;
  if(await dialog.count())return dialog.locator(selector).first().click();
  if(await screen.count())return screen.locator(selector).first().click();
  if(op==='share')return page.locator('[data-act=share]').click();
  if(op==='custom')await page.locator('#appearance summary').click();
  if(op==='source'||op==='audience'&&!await page.locator(selector).count()){
    await page.locator('#roadnav [data-do=file]').click();
    return dialog.locator(selector).first().click();
  }
  return page.locator(selector).first().click();
};

export async function previewCurrent(page){
  const click=planningClick(page);
  await click('audience');await click('previewView');
  await page.locator('#planning #chapter svg').first().waitFor();
}

// Restore an existing planning backup through the UI. Production ships no
// example proposals, evidence or synthetic decision history.
export async function loadMeeting(page,url){
  const buffer=Buffer.from(JSON.stringify({format:'roadmap-prototype-1',data:{p:example,history,proposals,views:[],planner:true}}));
  await page.goto(url);
  await page.locator('#preview svg').first().waitFor();
  await page.locator('#planner').click();
  await page.locator('[data-do=file]').click();
  await page.locator('[data-do=restore]').click();
  await page.locator('[name=backup]').setInputFiles({name:'meeting.json',mimeType:'application/json',buffer});
  await page.locator('#modal button[type=submit]').click();
  await page.locator('[data-drag=LIB]').waitFor();
}

export async function checkRecovery(browser,url){
  const p=await browser.newPage({viewport:{width:1360,height:900},reducedMotion:'reduce'});
  p.setDefaultTimeout(12000);
  const errors=trackErrors(p);
  const plan=p.locator('#planning'),dialog=plan.locator('#modal[open]');
  const click=planningClick(p);
  const submit=()=>dialog.locator('button[type=submit]').click();
  const file=async op=>{await click('file');await click(op);};
  const save=async op=>{
    const ready=p.waitForEvent('download');await click(op);
    return readFile(await (await ready).path());
  };
  // Opening a saved copy waits for the replaced draft's IndexedDB commit.
  const openCopy=async name=>{
    await dialog.getByRole('button',{name}).first().click();
    await dialog.waitFor({state:'hidden'});
  };
  const input=name=>dialog.locator(`[name="${name}"]`);
  const importSource=async source=>{
    await file('newPlan');
    await dialog.locator('[data-source-mode]').click();await input('text').fill(source);
    // Submit after the preview has drawn the pasted plan, as a slower machine does: the closed dialog must not keep a copy of it.
    await dialog.locator('.srcPreview [data-item-title]').filter({hasText:source.split('\n').at(-1).split(' [')[0]}).first().waitFor({state:'attached'});
    await submit();await dialog.waitFor({state:'hidden'});
    await plan.locator('#modal .srcPreview [data-item-title]').first().waitFor({state:'detached',timeout:2000});
  };
  await loadMeeting(p,url);
  await previewCurrent(p);await click('view:register');
  const editBet=()=>plan.locator('[data-initiative=READ]').click();
  await plan.locator('[data-initiative=GIFT]').click();
  await dialog.locator('details summary').click();
  const cyclic=dialog.locator('label.tick').filter({hasText:'School pilot'}).locator('input');
  assert(await cyclic.isDisabled());
  await dialog.locator('label.tick').filter({hasText:'Library sign-in'}).locator('input').check();
  await submit();await plan.locator('[data-initiative=GIFT]').getByText(/needs Library/).waitFor();
  await click('undo');
  await plan.locator('#comparison').selectOption('0');
  await editBet();await input('outcome').selectOption('lost');await submit();
  await plan.locator('[data-initiative=STREAK][data-world-state=dropped]').waitFor();
  assert.equal(await plan.locator('#comparison').inputValue(),'0');
  await click('undo');await plan.locator('[data-initiative=STREAK][data-world-state=cond]').waitFor();
  await click('source');
  await dialog.locator('.cm-content').waitFor();
  await dialog.locator('.cm-content').press('Control+Home');
  await p.keyboard.insertText('// Draft\n');
  await dialog.locator('[data-local-undo]').click();
  assert.match(await input('text').inputValue(),/^title: Lantern/);
  await click('close');
  await file('library');await click('duplicate');await input('name').fill('Launch copy');await submit();
  await dialog.getByText('Launch copy',{exact:false}).first().waitFor();
  const backup=await save('backup');
  assert.equal(JSON.parse(backup).data.history.length,3);
  await click('template');await input('name').fill('Launch template');await submit();
  await dialog.getByText('Launch template',{exact:false}).first().waitFor();
  await click('close');
  const keyless='title: Example\nlinks: https://example.invalid/t/\nstyle: register\nNow\nDiscovery\nBuild [key: LAN-101/b]\nNext\nLaunch [key: team:test]';
  await importSource(keyless);
  await plan.locator('#chapter [data-item-title=Discovery]').waitFor();
  assert.equal(await plan.locator('#chapter [data-item-title=Discovery] a').count(),0);
  assert.equal(await plan.locator('#chapter [data-item-title=Build] a').count(),1);
  await plan.locator('#chapter [data-item-title=Launch]').click();
  await input('owner').fill('Robin');await submit();
  await plan.locator('#chapter').getByText('Robin',{exact:false}).first().waitFor();
  await click('file');const saved=(await save('saveSource')).toString();
  assert(saved.includes('[key: team:test]')&&saved.includes('[owner: Robin]')&&!saved.includes('RM-'));
  await click('close');
  await p.reload();await p.locator('#planner').click();await file('library');
  await openCopy(/Launch template/);
  await click('tab:History');assert.equal(await plan.locator('.logEntry').count(),1);
  await file('library');
  await openCopy(/Launch copy/);
  await click('tab:History');assert.equal(await plan.locator('.logEntry').count(),3);
  await click('dropSnapshot');await submit();await dialog.waitFor({state:'hidden'});assert.equal(await plan.locator('.logEntry').count(),2);
  await file('library');await click('restore');
  await input('backup').setInputFiles({name:'work.json',mimeType:'application/json',buffer:backup});
  await submit();await dialog.waitFor({state:'hidden'});
  await click('tab:History');assert.equal(await plan.locator('.logEntry').count(),3);
  await click('tab:Plan');await previewCurrent(p);
  console.log('PASS Native typing, bet resolution, templates, snapshots, local copies, private backup and restore');
  await click('export');await dialog.locator('.preview svg').waitFor();
  await input('record').check();await click('close');await click('export');
  await dialog.locator('.preview svg').waitFor();assert(!(await input('record').isChecked()));
  await click('close');
  await importSource('headline: '+('Keep the entire title readable. '.repeat(55))+'\nNow\nAccessible reading');
  await click('export');await dialog.locator('.callout.bad').waitFor();
  const svg=await save('image:svg');assert(svg.toString().includes('Accessible reading'));
  await click('close');await file('library');
  await openCopy(/Example.*Previous draft/);await previewCurrent(p);
  await click('view:register');
  await plan.locator('#chapter').getByText('Robin',{exact:false}).first().waitFor();
  const shared=await encodeHash({t:'title: Shared\nNow\nTry it'});
  await file('openPlan');await input('url').fill(url+'#'+shared);await submit();
  await p.getByText('Independent copy.',{exact:false}).waitFor();
  await file('library');await click('duplicate');await input('name').fill('Kept from link');await submit();
  await dialog.getByText('Kept from link',{exact:false}).first().waitFor();await click('close');
  await file('returnLocal');await p.locator('#preview svg').first().waitFor();await previewCurrent(p);await click('view:register');
  await plan.locator('#chapter').getByText('Robin',{exact:false}).first().waitFor();
  assert.deepEqual(errors,[]);await p.close();
  console.log('PASS Recovery after plan switch, shared-copy isolation, ZIP privacy reset and oversized-deck SVG fallback');
}
