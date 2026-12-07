/* An example the reader has not changed is not their work (assets/mobile.js adoptExample, premortem/store.js unchangedSeed).
   Moved out of mobile.mjs so that suite keeps its running time. */
import {chromium, devices} from 'playwright';
import {scopeFor} from './_scope.mjs';
import {openExamples, fileItem} from './_harness.mjs';
const scope = scopeFor('untouched.mjs');
const T = process.env.BASE || 'http://localhost:8087';
const E = process.env.EBASE || process.env.ENERGY_BASE || 'http://localhost:' + (process.env.EPORT || 8089);
let pass = 0, fail = 0;
const ok = (c, m) => { scope.checked(); if(c){ pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const browser = await chromium.launch();

/* The same rule when the example arrives through the URL (assets/mobile.js adoptExample). Pressing the source tab is a
   chosen view and is written to the URL; a reload then boots from that URL and used to save the example as the reader's
   work, and so did opening a shared link to an unedited example. Per tool: (a) press the tab, repaint, reload, on a phone
   and on a desktop (the tab is not there on every layout): nothing saved, and a rail that was collapsed stays collapsed;
   (b) a link whose text is the example (made by changing one character and undoing it): nothing saved;
   (c) one character changed, then a reload: saved. signal-vs-noise stores no source (first loop). */
const SOURCE_SAVERS = ['roadmap', 'tree', 'why', 'map', 'wardley', 'bets', 'cycles', 'risk', 'gauge', 'timeline', 'case', 'paths', 'proxy']
  .map(n => [n, (n === 'cycles' || n === 'risk' ? E : T) + '/' + n + '/']);
const srcKeys = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-src') || k.startsWith('mg:work-meta:')));
const railOpen = page => page.evaluate(() => document.getElementById('railtab')?.getAttribute('aria-expanded'));
const SEEN = {desktop: {viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'}, phone: {...devices['iPhone 13'], reducedMotion: 'reduce'}};
/* focus the source editor, opening the rail first if it is closed; false when this width has no source rail */
async function openSource(page){
  const cm = page.locator('.cm-content').first();
  if(!(await cm.isVisible())){
    const opener = page.locator('#railtab:visible, #editsource:visible').first();   // Timeline and Case open it from "Edit source"
    if(!(await opener.count())) return null;
    await opener.click();
  }
  await cm.waitFor({state: 'visible'});
  await cm.click();
  await page.keyboard.press('ControlOrMeta+End');
  return cm;
}
for(const [name, url] of SOURCE_SAVERS){
  if(!scope.wants(name)) continue;
  for(const [seen, options] of Object.entries(SEEN)){
    const c = await browser.newContext(options);
    const page = await c.newPage();
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForTimeout(700);
    const tab = page.locator('#railtab');
    if(await tab.isVisible()){
      const opened = await railOpen(page);
      await tab.click();
      await page.getByRole('button', {name: /^Appearance:/}).click();
      await page.waitForTimeout(1100);   // KEPT SETTLE: URL writes are debounced ~400ms after a render
      const hash = await page.evaluate(() => location.hash);
      const chosen = await railOpen(page);
      if(hash.length > 1){
        await page.reload({waitUntil: 'networkidle'});
        await page.waitForTimeout(900);
        const kept = await srcKeys(page);
        ok(kept.length === 0, `${name} (${seen}): an untouched example is not saved after a view change and a reload${kept.length ? ' — ' + kept.join(', ') : ''}`);
        /* a rail that opens expanded and was collapsed is written as e=0 and must come back collapsed */
        if(opened === 'true') ok(await railOpen(page) === chosen, `${name} (${seen}): the collapsed rail survives that reload`);
      }
    }
    await c.close();
  }
  /* (c) one character changed, then a reload: saved. Undoing it leaves a URL whose text is the example: that is (b)'s link. */
  const c2 = await browser.newContext(SEEN.desktop);
  const edit = await c2.newPage();
  await edit.goto(url, {waitUntil: 'networkidle'});
  await edit.waitForTimeout(700);
  let link = '';
  if(await openSource(edit)){
    await edit.keyboard.type('x');
    await edit.waitForTimeout(1100);
    await edit.reload({waitUntil: 'networkidle'});
    await edit.waitForTimeout(900);
    ok((await srcKeys(edit)).some(k => k.endsWith('-src')), `${name}: one character changed, then a reload, is saved as work`);
    await openSource(edit);
    await edit.keyboard.press('Backspace');
    await edit.waitForTimeout(1100);
    link = await edit.evaluate(() => location.hash);
  } else console.log(`SKIP ${name}: no source rail at this width`);
  await c2.close();
  ok(link.length > 1, `${name}: a link whose text is the untouched example can be made`);
  if(link.length > 1){
    const c4 = await browser.newContext(SEEN.desktop);
    const shared = await c4.newPage();
    await shared.goto(url + link, {waitUntil: 'networkidle'});
    await shared.waitForTimeout(1100);
    const viaLink = await srcKeys(shared);
    ok(viaLink.length === 0, `${name}: a shared link to an unedited example is not saved${viaLink.length ? ' — ' + viaLink.join(', ') : ''}`);
    await c4.close();
  }
  /* (e) the rail a reader opened comes back open after a reload, on a desktop, and the link it makes does not open the rail
     for someone on a phone. A rail the reader closed after editing stays closed. */
  const c6 = await browser.newContext(SEEN.desktop);
  const keepRail = await c6.newPage();
  await keepRail.goto(url, {waitUntil: 'networkidle'});
  await keepRail.waitForTimeout(700);
  if(await openSource(keepRail)){
    await keepRail.keyboard.type('x');
    await keepRail.waitForTimeout(1100);
    const wasOpen = await railOpen(keepRail), openLink = await keepRail.evaluate(() => location.hash);
    await keepRail.reload({waitUntil: 'networkidle'});
    await keepRail.waitForTimeout(1000);
    ok(wasOpen === 'true' && await railOpen(keepRail) === 'true', `${name}: a rail the reader opened is open again after a reload (was ${wasOpen}, now ${await railOpen(keepRail)})`);
    /* links made before the rail was written by one rule (e=0 or e=1 always present) open as they did */
    const legacyText = await keepRail.locator('.cm-content').first().innerText();
    for(const e of [0, 1]){
      const old = await keepRail.context().newPage();
      await old.goto(url + '#' + Buffer.from(JSON.stringify({t: legacyText, e})).toString('base64'), {waitUntil: 'networkidle'});
      await old.waitForTimeout(900);
      ok(await railOpen(old) === (e === 1 ? 'true' : 'false'), `${name}: an older link with e=${e} opens with the rail ${e === 1 ? 'open' : 'closed'} (${await railOpen(old)})`);
      await old.close();
    }
    const phoneRail = await browser.newContext(SEEN.phone);
    const onPhone = await phoneRail.newPage();
    await onPhone.goto(url, {waitUntil: 'networkidle'});
    await onPhone.waitForTimeout(700);
    const phoneAlone = await onPhone.evaluate(() => document.getElementById('workspace')?.className + '|' + document.getElementById('workspace')?.dataset.workspaceView);
    await onPhone.goto('about:blank');   // a link opened in a fresh tab: opened on this page it now reloads on its own, which a second reload here would abort
    await onPhone.goto(url + openLink, {waitUntil: 'networkidle'});
    await onPhone.waitForTimeout(900);
    const phoneLinked = await onPhone.evaluate(() => document.getElementById('workspace')?.className + '|' + document.getElementById('workspace')?.dataset.workspaceView);
    ok(phoneAlone.split('|')[1] === phoneLinked.split('|')[1], `${name}: a link from an open rail leaves the rail alone on a phone (${phoneAlone} / ${phoneLinked})`);
    await phoneRail.close();
    const tabNow = keepRail.locator('#railtab');
    if(await tabNow.isVisible() && await railOpen(keepRail) === 'true'){
      await tabNow.click();
      await keepRail.waitForTimeout(1100);
      await keepRail.reload({waitUntil: 'networkidle'});
      await keepRail.waitForTimeout(1000);
      ok(await railOpen(keepRail) === 'false', `${name}: a rail the reader closed after editing stays closed after a reload`);
    }
  } else console.log(`SKIP ${name}: no source rail at this width`);
  await c6.close();
  /* (b2) Paths' example carries dates that move with the day (paths/app.js lanternToday), so a link made on one day holds
     the example with that day's dates. Opened on another day it is still the example: nothing saved; one character then is. */
  if(name === 'paths'){
    const made = await browser.newContext(SEEN.desktop);
    await made.clock.setFixedTime('2026-10-01T12:00:00Z');
    const maker = await made.newPage();
    await maker.goto(url, {waitUntil: 'networkidle'});
    await maker.waitForTimeout(700);
    let oldLink = '';
    if(await openSource(maker)){
      await maker.keyboard.type('x');
      await maker.waitForTimeout(600);
      await maker.keyboard.press('Backspace');
      await maker.waitForTimeout(1100);
      oldLink = await maker.evaluate(() => location.hash);
    }
    await made.close();
    ok(oldLink.length > 1, `${name}: a link to the untouched example can be made on one day`);
    if(oldLink.length > 1){
      const later = await browser.newContext(SEEN.desktop);
      await later.clock.setFixedTime('2026-10-05T12:00:00Z');
      const opened = await later.newPage();
      await opened.goto(url + oldLink, {waitUntil: 'networkidle'});
      await opened.waitForTimeout(1100);
      const viaOldLink = await srcKeys(opened);
      ok(viaOldLink.length === 0, `${name}: a link to the example made on another day is not saved${viaOldLink.length ? ' — ' + viaOldLink.join(', ') : ''}`);
      if(await openSource(opened)){
        await opened.keyboard.type('x');
        await opened.waitForTimeout(1100);
        ok((await srcKeys(opened)).some(k => k.endsWith('-src')), `${name}: one character typed into it is saved as work`);
      }
      await later.close();
    }
  }
  /* (d) an example picked from File > Examples is not the reader's work either (it used to be saved as soon as it differed from the first one) */
  const c5 = await browser.newContext(SEEN.desktop);
  const pick = await c5.newPage();
  await pick.goto(url, {waitUntil: 'networkidle'});
  await pick.waitForTimeout(700);
  await openExamples(pick);
  const choices = pick.locator('[data-shell-examples-list] button');
  if(await choices.count() > 1){
    await choices.nth(1).click();
    await pick.waitForTimeout(1100);
    const picked = await srcKeys(pick);
    ok(picked.length === 0, `${name}: an example picked from the menu is not saved as work${picked.length ? ' — ' + picked.join(', ') : ''}`);
  } else console.log(`SKIP ${name}: one example only`);
  await c5.close();
}


/* Premortem keeps its registers in its own store: the example register shown on a first open is held back until it first differs. */
if(scope.wants('premortem')){
  const url = T + '/premortem/';
  const stored = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('premortem:')));
  const yourWork = async page => { await fileItem(page, 'Your work…'); const dlg = page.getByRole('dialog', {name: /^Your work/}); await dlg.waitFor(); return dlg.innerText(); };
  for(const [seen, options] of Object.entries(SEEN)){
    const c = await browser.newContext(options);
    const page = await c.newPage();
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForTimeout(900);
    ok(await page.locator('[data-field="title"]').count() + await page.locator('#app, main').count() > 0, `premortem (${seen}): opens on its example`);
    await page.waitForTimeout(600);
    let keys = await stored(page);
    ok(keys.length === 0, `premortem (${seen}): a first open stores nothing${keys.length ? ' — ' + keys.join(', ') : ''}`);
    await page.reload({waitUntil: 'networkidle'});
    await page.waitForTimeout(900);
    keys = await stored(page);
    ok(keys.length === 0, `premortem (${seen}): and neither does a reload${keys.length ? ' — ' + keys.join(', ') : ''}`);
    ok(!/Lantern 2\.0 launch/.test(await yourWork(page)), `premortem (${seen}): the example is not listed under Your work`);
    await c.close();
    const c2 = await browser.newContext(options);
    const edit = await c2.newPage();
    await edit.goto(url, {waitUntil: 'networkidle'});
    await edit.waitForTimeout(900);
    await edit.locator('[data-field="title"]').first().fill('Lantern 2.1 launch');
    await edit.waitForTimeout(900);
    await edit.reload({waitUntil: 'networkidle'});
    await edit.waitForTimeout(900);
    ok((await stored(edit)).includes('premortem:index'), `premortem (${seen}): one real change, then a reload, is stored`);
    ok(/Lantern 2\.1 launch/.test(await yourWork(edit)), `premortem (${seen}): and listed under Your work`);
    await c2.close();
  }
  /* a reader who already has the example saved keeps it */
  const c3 = await browser.newContext(SEEN.desktop);
  const keep = await c3.newPage();
  await keep.goto(url, {waitUntil: 'networkidle'});
  await keep.evaluate(() => {
    localStorage.setItem('premortem:index', JSON.stringify([{id: 'example-lantern', title: 'Lantern 2.0 launch', mode: 'risk', entries: 1, risks: 1, opportunities: 0, saved: 1}]));
    localStorage.setItem('premortem:example-lantern', JSON.stringify({v: 1, id: 'example-lantern', title: 'Lantern 2.0 launch', question: '', unit: '£k', people: 5, phase: 'FRAME', entries: []}));
  });
  await keep.reload({waitUntil: 'networkidle'});
  await keep.waitForTimeout(900);
  ok((await stored(keep)).includes('premortem:example-lantern'), 'premortem: an example already saved by an earlier visit is kept');
  await c3.close();
}

await browser.close();
scope.report('untouched', {pass, fail, min: 60});
