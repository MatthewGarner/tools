/* Links never cost the reader their work: what a link is allowed to do to a saved draft, to the tab it opens in, and what the
   reader is told when it cannot be read or the browser will not keep a draft. Moved out of untouched.mjs (the suite that owns
   what counts as saved work) so that suite keeps its running time. */
import {chromium, devices} from 'playwright';
import {deflateRawSync} from 'node:zlib';
import {until, untilValue} from './_harness.mjs';
import {scopeFor} from './_scope.mjs';
const scope = scopeFor('links.mjs');
const T = process.env.BASE || 'http://localhost:8087';
const E = process.env.EBASE || process.env.ENERGY_BASE || 'http://localhost:' + (process.env.EPORT || 8089);
let pass = 0, fail = 0;
const ok = (c, m) => { scope.checked(); if(c){ pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const browser = await chromium.launch();
const SOURCE_SAVERS = ['roadmap', 'tree', 'why', 'map', 'wardley', 'bets', 'gauge', 'timeline', 'case', 'paths', 'proxy']
  .map(n => [n, T + '/' + n + '/']);
const srcKeys = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-src') || k.startsWith('mg:work-meta:')));
const SEEN = {desktop: {viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'}};
/* focus the source editor, opening the rail first if it is closed; false when this width has no source rail */
async function openSource(page){
  // Guarded workspaces can fold on their first drawing, moving the focused editor.
  await page.locator('.workspace.reading-pending').waitFor({state:'detached', timeout:6000});
  const cm = page.locator('.cm-content').first();
  if(!(await cm.isVisible())){
    const opener = page.locator('#railtab:visible, #editsource:visible').first();
    if(!(await opener.count())) return null;
    await opener.click();
  }
  await cm.waitFor({state: 'visible'});
  await cm.click();
  await page.keyboard.press('ControlOrMeta+End');
  return cm;
}
/* A document that arrives through a link is the sender's, not the reader's, until the reader changes it (assets/mobile.js
   adoptExample, assets/tool-shell.js). Per text tool, with the reader already holding a draft of their own:
   (1) opening a link in another tab shows the link and leaves the draft where it was; the bare address still shows the draft;
   (2) a link that the reader makes of their own saved text changes nothing (no new saved work, no new dates);
   (3) a link opened in the tab that already shows the tool is shown, Back returns to the draft, and typing never reloads
       the page or costs the undo history;
   (4) the first change to the link's document is saved, and a reload of the link's address still shows the link;
   (5) a link that cannot be read says so once, in the status note, shows the draft (or an example) and saves nothing;
   (6) a browser that will not keep the draft says so once, and again only if saving fails after it had worked. */
const zlink = state => '#z:' + deflateRawSync(Buffer.from(JSON.stringify(state))).toString('base64url');
const docOf = async page => {
  // On-demand editors are absent until the reader asks to edit the source.
  if(['/paths/','/proxy/'].includes(new URL(page.url()).pathname)&&!await page.locator('.cm-editor').count()){
    // Back can restore an open rail while its editor module is still loading.
    // Wait for the document before deciding whether to open the rail.
    await page.locator('#preview svg, .cm-editor').first().waitFor({state:'attached',timeout:3000});
    const toggle=page.locator('#workbench-bar #railtab');
    if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
    await page.locator('.cm-editor').waitFor({state:'attached',timeout:3000});
  }
  if(new URL(page.url()).pathname==='/timeline/'&&!await page.locator('.cm-editor').count()){
    await page.locator('#forecast:not([hidden]) #plot, .cm-editor').first().waitFor({state:'attached'});
    if(!await page.locator('.cm-editor').count())await openSource(page);
  }
  return page.evaluate(async () => { const m = await import('/assets/vendor/codemirror.js'); const at = document.querySelector('.cm-editor'); return at ? m.EditorView.findFromDOM(at)?.state.doc.toString() ?? null : null; });
};
const noteOf = page => page.evaluate(() => document.querySelector('[data-shell-row] [role=status]')?.textContent.trim() ?? '');
const storedSource = (page, name) => page.evaluate(n => localStorage.getItem(n + '-src'), name);
const metaOf = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('mg:work-meta:')).sort().map(k => k + '=' + localStorage.getItem(k)).join('\n'));
// A same-tab link and Back can replace the execution context during a read.
// Poll across navigations, always requiring the actual document, never an empty rail.
const waitDoc = (page, expected) => untilValue(() => docOf(page),
  doc => expected == null ? !!doc : doc === expected, {timeout: 8000});
const waitSave = (page, name, expected) => untilValue(() => storedSource(page, name), t => t === expected);
const waitNote = (page, pattern) => until(async () => pattern.test(await noteOf(page)));
const LINKED = '\n// from a link';
for(const [name, url] of SOURCE_SAVERS){
  if(!scope.wants(name)) continue;
  const c = await browser.newContext(SEEN.desktop);
  const mine = await c.newPage();
  await mine.goto(url, {waitUntil: 'load'});
  await waitDoc(mine);
  if(!await openSource(mine)){ console.log(`SKIP ${name}: no source rail at this width`); await c.close(); continue; }
  /* the document a page loads is not an edit: undo straight after load leaves it alone (it used to empty the editor, and typing
     within half a second of a load joined the load's undo step, so one undo took the whole document) */
  const loaded = await docOf(mine);
  await mine.keyboard.press('ControlOrMeta+z');
  // Undo dispatches synchronously. An empty document here is a failure.
  ok(!!loaded && await docOf(mine) === loaded, `${name}: undo straight after load keeps the loaded document`);
  await mine.keyboard.type('x');
  const draftText = await docOf(mine);
  const draft = await waitSave(mine, name, draftText);
  ok(!!draft && draft === draftText, `${name}: a draft of the reader's own is saved to start from`);
  const metaBefore = await metaOf(mine);
  // Ask Roadmap for its source rail explicitly. The cold, folded reading path
  // is covered in chapter.mjs, where no editor is loaded until an edit.
  const sourceLink = t => zlink(name === 'roadmap' ? {t, e: 1} : {t});
  const link = sourceLink(draftText + LINKED);
  /* (1) another tab opens the link */
  const other = await c.newPage();
  await other.goto(url + link, {waitUntil: 'load'});
  await waitDoc(other, draftText + LINKED);
  // Absence matters through the render/save window, including the lazy keep-draft import.
  await other.waitForTimeout(800);
  ok((await docOf(other)).endsWith(LINKED), `${name}: a link opened in another tab is shown`);
  ok(await storedSource(other, name) === draft, `${name}: opening a link and changing nothing leaves the reader's own draft saved`);
  ok(await metaOf(other) === metaBefore, `${name}: and writes no new work dates`);
  /* (4) a reload of the link's address still shows the link; the first change is saved */
  await other.reload({waitUntil: 'load'});
  await waitDoc(other, draftText + LINKED);
  await other.waitForTimeout(900); // same no-write window after reload
  ok((await docOf(other)).endsWith(LINKED) && await storedSource(other, name) === draft, `${name}: reloading the link shows the link and still saves nothing`);
  /* the bare address still shows the reader's draft */
  const bare = await c.newPage();
  await bare.goto(url, {waitUntil: 'load'});
  await waitDoc(bare, draft);
  ok(await docOf(bare) === draft, `${name}: after looking at a link, the bare address still shows the reader's draft`);
  await bare.close();
  /* (2) a link of the reader's own saved text changes nothing */
  const own = await c.newPage();
  await own.goto(url + sourceLink(draft), {waitUntil: 'load'});
  await waitDoc(own, draft);
  await own.waitForTimeout(800); // an identical link must not schedule a later save
  ok(await storedSource(own, name) === draft && await docOf(own) === draft, `${name}: a link made of the reader's own saved text shows it and changes nothing`);
  await own.close();
  /* (3) a link opened in the tab that already shows the tool */
  const same = await c.newPage();
  await same.goto(url, {waitUntil: 'load'});
  await waitDoc(same, draft);
  await same.evaluate(() => { window.__stayed = true; });
  await same.goto(url + link, {waitUntil: 'commit'});
  ok(await waitDoc(same, draftText + LINKED) === draftText + LINKED, `${name}: a link opened in a tab that already shows the tool is shown`);
  await same.waitForTimeout(700); // no delayed write on a same-tab link
  ok(await storedSource(same, name) === draft, `${name}: and is not saved just for being opened there`);
  await same.goBack();
  ok(await waitDoc(same, draft) === draft, `${name}: Back returns to the document before the link`);
  /* the old page may still be writing its draft to the address, before or just after the link arrives */
  for(const when of ['in flight', 'just after']){
    await same.evaluate(async ({link, draft, when}) => {
      const {writeHashState} = await import('/assets/series.js');
      if(when === 'in flight') void writeHashState({t: draft});
      location.hash = link;
      if(when === 'just after') void writeHashState({t: draft});
    }, {link, draft, when});
    ok(await waitDoc(same, draftText + LINKED) === draftText + LINKED, `${name}: a draft write ${when} cannot replace the link`);
    await same.goBack();
    ok(await waitDoc(same, draft) === draft, `${name}: and Back still returns to the draft (${when})`);
  }
  /* typing must not reload the page, and the undo history must survive the URL writes that follow it */
  await openSource(same);
  await same.keyboard.press('ControlOrMeta+End');
  await same.evaluate(() => { window.__stayed = true; });
  const before = await docOf(same);
  await same.keyboard.insertText('qz');   // one input event: typing key by key can split into two undo steps (500ms grouping) on a slow runner
  await same.waitForTimeout(1000);   // KEPT SETTLE: the URL write is debounced ~400ms after a render; a reload would show here
  ok(await same.evaluate(() => window.__stayed === true), `${name}: typing, and the URL write after it, does not reload the page`);
  await same.keyboard.press('ControlOrMeta+z');
  await waitSave(same, name, before);
  ok(await waitDoc(same, before) === before && await storedSource(same, name) === draft, `${name}: and the undo history is kept`);
  /* (4) the first change to the link's document is the reader's, and is saved */
  await openSource(other);
  await other.keyboard.press('ControlOrMeta+End');
  await other.keyboard.type('y');
  await waitSave(other, name, draftText + LINKED + 'y');
  ok((await storedSource(other, name) ?? '').endsWith(LINKED + 'y'), `${name}: the first change to the link's document is saved`);
  /* Phase B (2026-12-12): that first save would replace the reader's earlier draft, so the draft is kept first as a copy in Your work */
  const copies = await other.evaluate(t => Object.keys(localStorage).filter(k => k.startsWith('mg:recent:v1:')).map(k => JSON.parse(localStorage.getItem(k))).filter(r => r.tool === t), name);
  const kept = copies.find(r => { try{ return JSON.parse(decodeURIComponent(escape(atob(r.hash)))).t === draft; }catch(e){ return false; } });
  ok(copies.length === 1 && !!kept, `${name}: and the earlier draft is kept first as one saved copy in Your work (${copies.length} copies)`);
  await waitNote(other, /Your earlier draft is kept in Your work as/);
  ok(/Your earlier draft is kept in Your work as/.test(await noteOf(other)), `${name}: and the page says so (${JSON.stringify(await noteOf(other))})`);
  if(kept){
    const back = await c.newPage();
    await back.goto(url + '#' + kept.hash, {waitUntil: 'load'});
    if(name === 'roadmap'){
      await back.locator('#preview svg').first().waitFor();
      await openSource(back);
    }
    await waitDoc(back, draft);
    ok(await docOf(back) === draft, `${name}: and that copy opens as the earlier draft`);
    await back.close();
  }
  await c.close();
  /* (5) a link that cannot be read */
  for(const [kind, hash] of [['damaged', '#z:AAAA!!'], ['cut short', link.slice(0, Math.floor(link.length / 2))]]){
    const cn = await browser.newContext(SEEN.desktop);
    const none = await cn.newPage();
    await none.goto(url + hash, {waitUntil: 'load'});
    await waitNote(none, /link cannot be read, so you are seeing an example/);
    await none.waitForTimeout(700); // a fallback example must never be persisted
    ok(/link cannot be read, so you are seeing an example/.test(await noteOf(none)), `${name}: a ${kind} link says so, and that an example is shown (${JSON.stringify(await noteOf(none))})`);
    ok((await srcKeys(none)).length === 0, `${name}: and saves nothing`);
    await cn.close();
  }
  /* a slow first visit without a link: the page may write its own address first, and must not call that an unreadable link */
  const cs = await browser.newContext(SEEN.desktop);
  const slow = await cs.newPage();
  await slow.route(/\.woff2|\/app\.js/, async route => { await new Promise(done => setTimeout(done, 700)); await route.continue(); });
  await slow.goto(url, {waitUntil: 'load'});
  await slow.waitForTimeout(1500);   // KEPT SETTLE: nothing may appear, so there is nothing to wait for
  ok(!/cannot be read/.test(await noteOf(slow)), `${name}: a slow first visit without a link is not told that its link cannot be read (${JSON.stringify(await noteOf(slow))})`);
  await cs.close();
  const cd = await browser.newContext(SEEN.desktop);
  const withDraft = await cd.newPage();
  await withDraft.goto(url, {waitUntil: 'load'});
  await withDraft.evaluate(([key, value]) => localStorage.setItem(key, value), [name + '-src', draft]);
  await withDraft.goto(url + '#z:AAAA!!', {waitUntil: 'load'});
  await waitNote(withDraft, /link cannot be read, so you are seeing your saved draft/);
  await waitDoc(withDraft, draft);
  ok(/link cannot be read, so you are seeing your saved draft/.test(await noteOf(withDraft)) && await docOf(withDraft) === draft, `${name}: an unreadable link shows the reader's saved draft and says so`);
  await cd.close();
  /* (6) storage that will not take a write */
  const cq = await browser.newContext(SEEN.desktop);
  await cq.addInitScript(() => {
    window.__attempts = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v){ if(window.__full && /-src$/.test(k)){ window.__attempts++; throw new DOMException('full', 'QuotaExceededError'); } return set.call(this, k, v); };
    addEventListener('DOMContentLoaded', () => {
      window.__said = [];
      const status = document.querySelector('[data-shell-row] [role=status]');
      if(status) new MutationObserver(() => { const t = status.textContent.trim(); if(t) window.__said.push(t); }).observe(status, {childList: true, characterData: true, subtree: true});
    });
  });
  const full = await cq.newPage();
  await full.goto(url, {waitUntil: 'load'});
  await waitDoc(full);
  await openSource(full);
  await full.evaluate(() => { window.__full = true; });
  async function failSave(ch){
    const before = await full.evaluate(() => window.__attempts);
    await full.locator('.cm-content').first().press(ch);
    if(!await until(async () => await full.evaluate(n => window.__attempts > n, before))){
      throw Error(name + ': failed save was not attempted after ' + ch + ' ' + JSON.stringify(await full.evaluate(() => ({
        focused: document.activeElement.className, attempts: window.__attempts, messages: window.__said
      }))));
    }
  }
  for(const ch of ['a', 'b', 'c']) await failSave(ch);
  const said = () => full.evaluate(() => window.__said.filter(t => /This browser cannot keep the draft/.test(t)).length);
  ok(await said() === 1, `${name}: a draft the browser will not keep is said so, once, however often it fails (said ${await said()})`);
  await full.evaluate(() => { window.__full = false; });
  await full.locator('.cm-content').first().press('d');
  await waitSave(full, name, await docOf(full));
  await full.evaluate(() => { window.__full = true; });
  await failSave('e');
  ok(await said() === 2, `${name}: and again when saving fails after it had worked (said ${await said()})`);
  await cq.close();
}

/* Crafted links on the two pages that read their own state (Duel, Rank): a link that is not a document this page can run is
   refused whole, with the same words as an unreadable text link, and shows the example. */
if(scope.wants('duel')){
  const base = T + '/duel/';
  const good = {q: 'Which first?', items: ['Alpha', 'Beta', 'Gamma'], duels: [{a: 0, b: 1, w: 0}], finished: false};
  const cases = {
    'a question that is not text': {...good, q: 5},
    'a duel that is null': {...good, duels: [null]},
    'a contender that is an object': {...good, items: [{a: 1}, 'b', 'c']},
    'a winner who was not in the duel': {...good, duels: [{a: 0, b: 1, w: 2}]},
    'three thousand contenders': {...good, items: Array.from({length: 3000}, (_, i) => 'item ' + i), duels: []},
  };
  for(const [what, state] of Object.entries(cases)){
    const c = await browser.newContext(SEEN.desktop);
    const page = await c.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + zlink(state), {waitUntil: 'load'});
    await waitNote(page, /link cannot be read, so you are seeing an example/);
    ok(errors.length === 0, `duel: a link with ${what} throws nothing${errors.length ? ' — ' + errors[0] : ''}`);
    ok(await page.locator('#setupcard').isVisible() && /^Alpha|Resume position/.test(await page.locator('#items').inputValue()), `duel: and shows the setup form with the example, not a broken duel`);
    ok(/link cannot be read, so you are seeing an example/.test(await noteOf(page)), `duel: and says so (${JSON.stringify(await noteOf(page))})`);
    await c.close();
  }
  const c = await browser.newContext(SEEN.desktop);
  const page = await c.newPage();
  await page.goto(base + zlink(good), {waitUntil: 'load'});
await page.locator('#duelcard').waitFor({state: 'visible'});
  ok(await page.locator('#duelcard').isVisible() && await noteOf(page) === '', 'duel: a link the page made itself still opens its duel, with nothing said');
  await c.close();
}
if(scope.wants('rank')){
  const base = T + '/rank/';
  const rows = n => Array.from({length: n}, (_, i) => ['n' + i, (i % 10) + 1, (i % 7) + 1]);
  const link = (extra = {}) => ({c: [['Value', 1], ['Time', 1], ['Risk', 1]], e: ['Effort', 1], i: rows(5), k: 2, ...extra});
  const c = await browser.newContext(SEEN.desktop);
  for(const [what, state] of Object.entries({'no criteria': link({c: []}), 'an unnamed effort': link({e: []})})){
    const page = await c.newPage();
    await page.goto(base + zlink(state), {waitUntil: 'load'});
    await waitNote(page, /link cannot be read, so you are seeing an example/);
    ok(/link cannot be read, so you are seeing an example/.test(await noteOf(page)) && !/undefined/.test(await page.locator('#snote').innerText()), `rank: a link with ${what} says so and shows the example (${JSON.stringify(await noteOf(page))})`);
    await page.close();
  }
  /* a link may carry 100 rows; the rest are named as left out. The time is a freeze guard (the page took minutes at 3,000 rows),
     not the one-second target, which is measured by hand on a CPU slowed fourfold. Best of two. */
  let best = Infinity, shown = 0, said = '';
  for(let go = 0; go < 2; go++){
    const page = await c.newPage();
    const cdp = await c.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});
    const t0 = Date.now();
    await page.goto(base + zlink(link({i: rows(1000)})), {waitUntil: 'commit'});
    await page.waitForFunction(() => document.querySelectorAll('.rrow').length > 0, null, {timeout: 20000}).catch(() => {});
    best = Math.min(best, Date.now() - t0);
    shown = await page.locator('.rrow').count();
    said = await noteOf(page);
    await page.close();
  }
  ok(shown === 100 && /first 100/.test(said), `rank: a link of 1,000 rows shows 100 and says so (${shown} rows; ${JSON.stringify(said)})`);
  ok(best < 4000, `rank: and opens at once, not after a freeze (${best} ms on a CPU slowed fourfold)`);
  await c.close();
}

await browser.close();
scope.report('links', {pass, fail, min: 100});
