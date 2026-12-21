import {chromium} from 'playwright';
import {evidenceDirectory} from './session.mjs';
const OUT = evidenceDirectory('check');
import {trackErrors, report, tally, until, untilValue, openRoadmapSource, openExamples, fileItem} from './_harness.mjs';

const BASE = (process.env.BASE || 'http://localhost:8087') + '/roadmap/';

/* Condition polling replaces fixed padding throughout this suite (2026-08-18).
   Three shapes cover nearly every wait here, and each is FALSE before the action
   it follows — the property that separates a wait from a decoration:

   roadmapSrc(pg)   the doc as the assertions read it. roadmap's doRefresh paints
                    and THEN persists in the same tick, so storage carrying a doc
                    means that doc is already on screen. It is also NULL until the
                    first genuine interaction (assets/mobile.js suppresses the
                    first-run autoload's writes), which is what makes "storage is
                    non-null" a real signal that a chip click's own refresh ran —
                    where "#preview svg exists" is already true from the autoload.
   changed(pg,was)  the doc has left a known state. Used after drags and undos,
                    where WHERE it lands is exactly what the check asserts, so
                    polling for the landing would be polling the assertion.
   rendered(pg,sel) a selector that matches nothing until the paint under test. */
const roadmapSrc = pg => pg.evaluate(() => localStorage.getItem('roadmap-src'));
const seeded = pg => until(() => roadmapSrc(pg));
const changed = (pg, was) => untilValue(() => roadmapSrc(pg), v => v !== was);
/* A dense Roadmap may correctly enter its reader layout after an inline edit.
   Undo remains a source operation: use the visible named return route first,
   then focus the actual CodeMirror surface. This tests the authoring contract
   a person has, rather than trying to click a deliberately hidden editor. */
async function focusRoadmapSource(pg){
  const source = pg.locator('.cm-content');
  /* A hidden rail's CodeMirror child can retain a non-zero layout box, so
     visibility alone is not its authoring state. Take Roadmap's named return
     route whenever reading/collapse owns the rail; never send a shortcut to
     a pointer-disabled editor. */
  const railClosed = await pg.locator('#workspace').evaluate(el =>
    el.classList.contains('collapsed') || el.classList.contains('focus-artefact') || el.classList.contains('reading-pending'));
  if(railClosed || !(await source.isVisible())){
    await pg.locator('#railtab').click();
    await source.waitFor({state:'visible'});
  }
  /* The rail is visibly back, but its expanding grid column can briefly sit
     beneath the stage during the CSS transition. Keep the source click in the
     same undo turn without making the browser wait on that decorative overlap. */
  await until(() => source.evaluate(el => getComputedStyle(el.closest('.rail')).pointerEvents !== 'none'));
  await source.click({force:true});
}
// Raw pointer coordinates must be measured in the reading surface, after its
// CSS transition and native scroll have settled. Source entry can leave both
// the card and a distant horizon outside the viewport.
async function prepareRoadmapDrag(pg, target){
  if(!await pg.locator('#workspace').evaluate(el=>el.classList.contains('collapsed')))
    await pg.locator('#railtab').click();
  await pg.waitForTimeout(300); // source drawer width transition
  await target.scrollIntoViewIfNeeded();
  await pg.waitForTimeout(150); // native scroll settles before measuring pointer coordinates
}
const holds = (pg, read) => until(() => read(pg));
const rendered = (pg, sel) => until(() => pg.locator(sel).count());
const browser = await chromium.launch();
/* A drag whose endpoints are not both inside the viewport is a SILENT no-op:
   the app resolves its drop target with document.elementsFromPoint, which is
   viewport-relative and simply returns nothing off-screen. That is how a real
   regression and a page that merely grew taller look identical — Swiss 6b's
   metrics row pushed roadmap's lower cells past the default 720px page and four
   drag checks started failing with the app working perfectly. Assert the
   endpoints instead of trusting them, and give the drag pages a viewport tall
   enough to hold a board. */
function dragBoxesVisible(page, ...boxes){
  const vp = page.viewportSize();
  return boxes.every(b => b && b.y >= 0 && b.y + b.height <= vp.height &&
                          b.x >= 0 && b.x + b.width <= vp.width);
}
const DRAG_VIEWPORT = {width: 1280, height: 1000};

const page = await browser.newPage();
const errors = trackErrors(page);

const results = [];
process.on('uncaughtExceptionMonitor',()=>console.log(results.join('\n')));
const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);

await page.goto(BASE, {waitUntil: 'networkidle'});
check('page loads with editor mounted', await page.locator('.cm-editor').count() === 1);

// load example via chip
await openRoadmapSource(page);
await openExamples(page); await page.getByRole('button', {name: 'Reading app roadmap'}).click();
await page.locator('#stylepicker [data-style="grid"]').click();
await seeded(page);
check('example renders SVG preview', await page.locator('#preview svg').count() === 1);
check('swimlanes render', (await page.locator('#preview svg text', {hasText: 'Growth'}).count()) >= 1);

// syntax highlighting present (heading token gets a highlight class)
const hlCount = await page.locator('.cm-editor [class*="ͼ"]').count();
check('syntax highlighting active (' + hlCount + ' styled spans)', hlCount > 5);

// type at end: add an item, preview updates
await focusRoadmapSource(page);
await page.keyboard.press('ControlOrMeta+End'); // end of doc
await page.keyboard.press('Enter');
await page.keyboard.type('Platform: Parity check item [risk]');
await until(() => page.locator('#preview svg').innerHTML().then(h => h.includes('Parity check item')));
check('typed item appears in preview', (await page.locator('#preview svg').innerHTML()).includes('Parity check item'));

// typing latency: time 20 keystrokes
const t0 = Date.now();
await page.keyboard.type(' plus some more typed text here', {delay: 0});
const typed = Date.now() - t0;
check('30 chars typed in ' + typed + 'ms (<1500ms)', typed < 1500);

// Alt+ArrowUp moves line (wait out the debounce so the baseline is current —
// the flush is observable: the typed tail reaching storage IS the debounce done)
await until(() => roadmapSrc(page).then(s => (s || '').includes('plus some more typed text here')));
const before = await page.evaluate(() => localStorage.getItem('roadmap-src'));
await page.keyboard.press('Alt+ArrowUp');
await changed(page, before);
const after = await page.evaluate(() => localStorage.getItem('roadmap-src'));
check('Alt+ArrowUp moves the line', before !== after);

// undo works — ControlOrMeta so it's Cmd on macOS (local) and Ctrl on Linux (CI);
// CodeMirror binds undo to the OS modifier, so a hardcoded Meta fails on Linux
await page.keyboard.press('ControlOrMeta+z');
await changed(page, after);
const undone = await page.evaluate(() => localStorage.getItem('roadmap-src'));
check('Cmd+Z undoes', undone === before);

// snapshot + compare shows badges
await page.getByText('Baselines', {exact: true}).click();
await page.getByRole('button', {name: 'Save baseline'}).click();
await focusRoadmapSource(page);
await page.keyboard.press('ControlOrMeta+End');
await page.keyboard.press('Enter');
await page.keyboard.type('Core: Brand new initiative');
await until(() => roadmapSrc(page).then(s => (s || '').includes('Brand new initiative')));
/* focusing the editor was a press elsewhere, which closed the Baselines menu: open it again to pick the baseline */
if(!(await page.locator('#snapsel').isVisible())) await page.getByText('Baselines', {exact: true}).click();
await page.locator('#snapsel').selectOption({index: 1});
await until(() => page.locator('#preview svg').innerHTML().then(h => h.includes('>New<')));
check('compare shows New badge', (await page.locator('#preview svg').innerHTML()).includes('>New<'));
check('comparison exposes the Change preflight', await page.locator('#changepreview').isVisible());
await page.locator('#changepreview').click();
await holds(page, p => p.locator('#slidepreviewdialog').evaluate(d => d.open));
check('Change preflight opens the actual page-set dialog', await page.locator('#slidepreviewdialog').evaluate(d => d.open) &&
  await page.locator('#slidepreviewtitle').innerText() === 'Change deck preview');
const changeAction = await page.locator('#slidedownload').textContent();
check('Change preflight names its actual one-page or multi-page action', /^Download (slide PNG|[2-9]\d*-slide ZIP)$/.test(changeAction || ''));
check('Change preflight is an explicit modal with initial focus', await page.locator('#slidepreviewdialog').getAttribute('aria-modal') === 'true' &&
  await page.locator('#slideclose').evaluate(el => document.activeElement === el));
await page.keyboard.press('Shift+Tab');
check('Change preflight keeps backward tab focus inside its dialog',
  await page.locator('#slidepreviewdialog').evaluate(dialog => dialog.contains(document.activeElement)));
await page.keyboard.press('Tab');
check('Change preflight cycles tab focus back to its close control',
  await page.locator('#slideclose').evaluate(el => document.activeElement === el));
await page.keyboard.press('Escape');
check('Escape closes Change preflight and restores its trigger focus', await page.locator('#slidepreviewdialog').evaluate(d => !d.open) &&
  await page.locator('#changepreview').evaluate(el => document.activeElement === el));

/* a baseline link opens on the comparison. The differ is fetched on demand (2026-12-11), so the first painted roadmap
   must already carry it: no frame without the New badge, then one with it */
const baselineToken = await page.evaluate(async () => (await import('/assets/work-reference.js')).workToken(JSON.parse(localStorage.getItem('roadmap-snaps'))[0]));
await page.addInitScript(() => {
  if(!location.search.includes('baseline=')) return;
  new MutationObserver((_, obs) => {
    const svg = document.querySelector('#preview svg');
    if(svg && svg.querySelector('[data-item-title]')){ window.__firstPaintNew = svg.innerHTML.includes('>New<'); obs.disconnect(); }
  }).observe(document, {childList: true, subtree: true});
});
await page.goto(BASE + '?baseline=' + encodeURIComponent(baselineToken));
await until(() => page.evaluate(() => typeof window.__firstPaintNew === 'boolean'));
check('a baseline link paints the comparison on its first frame', await page.evaluate(() => window.__firstPaintNew === true));
check('the baseline link selects that baseline', await page.locator('#snapsel').evaluate(s => s.value === '0'));

// wip warning: load a 7-item NOW doc via URL hash (a plain now/next/later doc
// renders the chart — board-live is opt-in via an explicit style: line)
const wipDoc = 'NOW\n' + Array.from({length:7}, (_, i) => 'Item number ' + i).join('\n') + '\nNEXT\nx';
const wipPage = await browser.newPage();
await wipPage.goto(BASE + '#' + Buffer.from(wipDoc, 'utf8').toString('base64'), {waitUntil: 'networkidle'});
await rendered(wipPage, '#warns li');
await openRoadmapSource(wipPage);
check('WIP warning fires', (await wipPage.locator('#warns').innerText()).includes('Now has 7 items in flight (wip: 6).'));
check('WIP flag in svg', (await wipPage.locator('#preview svg').innerHTML()).includes('Over WIP 6'));
await wipPage.close();

/* Board does not have a fixed three-horizon ceiling: it keeps every horizon
   that fits at the card reading floor, then uses a hash-backed window only at
   the constrained rail-open width. The controls must target source indices. */
{
  const normalDoc = 'title: Normal Board\nstyle: board\nNOW\nCore: One\nNEXT\nCore: Two\nLATER\nCore: Three';
  const normalPage = await browser.newPage({viewport: {width:1440, height:1000}});
  await normalPage.goto(BASE + '#' + Buffer.from(normalDoc, 'utf8').toString('base64'), {waitUntil:'networkidle'});
  await rendered(normalPage, '#preview svg rect[data-hdrop]');
  check('a normal three-horizon Board never becomes a two-horizon carousel',
    await normalPage.locator('#boardwindow').isHidden() && await normalPage.locator('#preview svg rect[data-hdrop]').count() === 3);
  if(!(await normalPage.locator('#workspace').evaluate(el => el.classList.contains('collapsed')))) await normalPage.locator('#railtab').click();
  const sourceTab = await normalPage.locator('#railtab').evaluate(el => ({text:el.textContent.trim(), rect:el.getBoundingClientRect().toJSON()}));
  check('collapsed source returns through a named 44px DSL control', sourceTab.text === 'Edit source' && sourceTab.rect.width >= 44 && sourceTab.rect.height >= 44);
  await normalPage.getByRole('button', {name:'More options: One'}).click();
  await normalPage.getByRole('menuitem', {name:'Inspect item'}).click();
  await rendered(normalPage, '[data-inspected="true"]');
  check('item review selects one card and exposes a textual receipt',
    await normalPage.locator('[data-inspected="true"]').count() === 1 &&
    await normalPage.getByRole('complementary', {name:'Selected roadmap item'}).isVisible() &&
    (await normalPage.getByRole('complementary', {name:'Selected roadmap item'}).innerText()).includes('One'));
  await normalPage.getByRole('button', {name:'More options: One'}).click();
  await normalPage.keyboard.press('Escape');
  check('Escape closes an item menu before it can clear the open review',
    await normalPage.locator('.eip-pop').count() === 0 &&
    await normalPage.getByRole('complementary', {name:'Selected roadmap item'}).isVisible());
  await normalPage.keyboard.press('Escape');
  await normalPage.waitForTimeout(50);  // receipt restores focus on the next paint
  check('Escape clears item review and restores focus to its card menu',
    await normalPage.locator('#roadmapreceipt').isHidden() &&
    await normalPage.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'More options: One'));
  await normalPage.getByRole('button', {name:'More options: One'}).click();
  await normalPage.getByRole('menuitem', {name:'Inspect item'}).click();
  await focusRoadmapSource(normalPage);
  await normalPage.keyboard.press('ControlOrMeta+Home');
  await normalPage.keyboard.insertText('// source revision\n');
  /* KEPT SLEEP: both halves of the check below assert an ABSENCE (the receipt is
     hidden, no card is inspected). A poll on an absence is satisfied by a state
     that has not changed yet, so it would pass before the revision was processed
     and prove nothing. Time is the only honest wait for "nothing came back". */
  await normalPage.waitForTimeout(350);
  check('a source revision clears review rather than retargeting a shifted line',
    await normalPage.locator('#roadmapreceipt').isHidden() && await normalPage.locator('[data-inspected="true"]').count() === 0);
  await normalPage.close();

  const boardDoc = 'title: Board capacity\nstyle: board\nhorizons: A, B, C, D, E\nA\nCore: One\nB\nCore: Two\nC\nCore: Three\nD\nCore: Four\nE\nCore: Five';
  const boardPage = await browser.newPage({viewport: {width:1440, height:1000}});
  await boardPage.goto(BASE + '#' + Buffer.from(boardDoc, 'utf8').toString('base64'), {waitUntil:'networkidle'});
  await openRoadmapSource(boardPage);
  await holds(boardPage, p => p.locator('#boardwindow').isVisible());
  check('dense Board exposes a bounded horizon window when the editor is open', await boardPage.locator('#boardwindow').isVisible());
  check('bounded Board window carries source-horizon drop targets', await boardPage.locator('#preview svg rect[data-hdrop="2"]').count() === 1);
  await boardPage.locator('#railtab').click();
  /* the windowed board shows fewer than five bands; reaching five is the relayout
     having happened, and it is false right up until it does */
  await until(() => boardPage.locator('#preview svg rect[data-hdrop]').count().then(n => n === 5));
  check('presentation-width Board restores all five horizons instead of fixing at three',
    await boardPage.locator('#boardwindow').isHidden() && await boardPage.locator('#preview svg rect[data-hdrop]').count() === 5);
  check('a quiet five-horizon Board offers one-slide copy and exact deck review',
    await boardPage.locator('#exportdeck').isEnabled() && await boardPage.locator('#copypng').isVisible());
  await boardPage.close();
}

/* Continuations are available only by asking for the complete deck from Export,
   not as permanent toolbar chrome. Eight horizons force a truthful page set. */
{
  const fullDoc = 'style: board\nhorizons: A, B, C, D, E, F, G, H\nA\nCore: One\nB\nCore: Two\nC\nCore: Three\nD\nCore: Four\nE\nCore: Five\nF\nCore: Six\nG\nCore: Seven\nH\nCore: Eight';
  const fullPage = await browser.newPage({viewport: {width:1440, height:1000}});
  await fullPage.goto(BASE + '#' + Buffer.from(fullDoc, 'utf8').toString('base64'), {waitUntil:'networkidle'});
  await fullPage.getByText('Export', {exact:true}).click();
  const exportMenu = await fullPage.locator('.roadmap-utilities .action-disclosure:not(.history) .action-menu').evaluate(menu => {
    const summary = menu.parentElement.querySelector('summary').getBoundingClientRect();
    const rect = menu.getBoundingClientRect();
    return {text: menu.textContent, opensAbove: rect.bottom <= summary.top};
  });
  const exportText = exportMenu.text.toUpperCase();
  check('Export names its rows plainly (Download PNG, Download SVG, Copy as Markdown) and keeps its menu out of the editorial copy',
    /DOWNLOAD PNG/.test(exportText) && /DOWNLOAD SVG/.test(exportText) && /COPY AS MARKDOWN/.test(exportText) &&
    !/FULL-DETAIL|REVIEW 16:9/.test(exportText) && exportMenu.opensAbove);
  check('Copy PNG is always present, and the one Export deck opener is enabled', await fullPage.locator('#copypng').isVisible() && await fullPage.locator('#exportdeck').isEnabled());
  await fullPage.locator('#exportdeck').click();
  await holds(fullPage, p => p.locator('#slidepreviewdialog').evaluate(d => d.open));
  check('full deck review opens the actual page set',
    await fullPage.locator('#slidepreviewdialog').evaluate(d => d.open) &&
    await fullPage.locator('#slidepreviewtitle').innerText() === 'Roadmap slide set' &&
    /^Slide 1 of [2-9]\d*$/.test(await fullPage.locator('#slideposition').innerText()));
  await fullPage.close();
}

// URL round trip
const url = page.url();
const page2 = await browser.newPage();
await page2.goto(url, {waitUntil: 'networkidle'});
await until(() => page2.locator('#preview svg').innerHTML().then(h => h.includes('Brand new initiative')).catch(() => false));
check('URL round-trips into second tab', (await page2.locator('#preview svg').count()) === 1 &&
  (await page2.locator('#preview svg').innerHTML()).includes('Brand new initiative'));

// dark theme renders
/* the light artefact is on screen until onThemeChange repaints, so "a dark scheme
   base is in the markup" is precisely false-then-true across this repaint */
/* the paper is the artefact's first rect; any palette's dark paper is under 0.18 relative luminance */
const paperLum = () => page2.locator('#preview svg rect').first().evaluate(r => {
  const h = r.getAttribute('fill') || '', c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return /^#[0-9a-f]{6}$/i.test(h) ? .2126 * c[0] + .7152 * c[1] + .0722 * c[2] : 1;
});
check('the light paper reads as light before the switch', (await paperLum()) > .5);
await page2.emulateMedia({colorScheme: 'dark'});
await until(async () => (await paperLum()) < .18);
check('dark theme re-renders svg', (await paperLum()) < .18);

// markdown import round trip
if(await page2.locator('#workspace').evaluate(el => el.classList.contains('collapsed')))
  await page2.locator('#railtab').click();
await openRoadmapSource(page2);
await fileItem(page2, 'Import markdown');
await page2.locator('#importarea').fill('## Imported Plan\n### Now\n- **Core:** Probe [bet: signal]\n### Next\n- **Core:** Imported item _(in progress)_ [if signal] — with note -> https://example.test/item');
await page2.getByRole('button', {name: 'Convert'}).click();
await until(() => page2.locator('#preview svg').innerHTML().then(h => h.includes('Imported item')));
const impSvg = await page2.locator('#preview svg').innerHTML();
check('markdown import renders with conditionality and safe link', impSvg.includes('Imported item') &&
  impSvg.includes('Imported Plan') && impSvg.includes('if signal') &&
  impSvg.includes('href="https://example.test/item"'));

/* import reads a status note as people write one: a # title, ## quarter headings holding task bullets and a
   table, a ## Later heading with * bullets. Ten cards, three columns, nothing left out, no warnings. */
await fileItem(page2, 'Import markdown');
await page2.locator('#importarea').fill(['# Lantern status, December', '', '## Q1 2027', '',
  '- [x] Offline reading', '- [ ] Sync across devices', '- [ ] Reading streaks — in progress', '',
  '| Item | Owner | Status |', '|---|---|---|', '| Annotations export | Platform | In progress |',
  '| Family sharing | Growth | At risk |', '| Store review prompts | Growth | Not started |', '',
  '## Q2 2027', '', '- [ ] Audiobook pairing', '- [x] Dark mode polish', '',
  '## Later', '', '* Library lending', '* Translation mode (at risk)'].join('\n'));
await page2.getByRole('button', {name: 'Convert'}).click();
/* the last card of the note is on the artefact: the paint the warning list below belongs to has happened */
await until(() => page2.locator('#preview svg [data-item-title="Translation mode"]').count().then(n => n > 0));
const noteCards = await page2.locator('#preview svg [data-item-title]').evaluateAll(els => [...new Set(els.map(el => el.getAttribute('data-item-title')))]);
check('a pasted status note imports as ten cards with no warnings', noteCards.length === 10 &&
  await page2.locator('#warns li').count() === 0 &&
  (await page2.locator('#importreport').innerText()).includes('Imported 10 items into 3 columns.'));

// drag-and-drop: drag "Offline downloads" (NEXT/Platform) into LATER/Platform.
// The flagship doc is a plain now/next/later roadmap → the CHART, whose drag is
// the lane×horizon cell gesture (data-cell) — distinct from the horizon-band
// drag register/board share below.
{
  const dragPage = await browser.newPage({viewport: DRAG_VIEWPORT});
  await dragPage.goto(BASE + '?v=drag', {waitUntil: 'networkidle'});
  await openRoadmapSource(dragPage);
await openExamples(dragPage); await dragPage.getByRole('button', {name: 'Reading app roadmap'}).click();
await dragPage.locator('#stylepicker [data-style="grid"]').click();
  await seeded(dragPage);
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a render settle.
     The source change made by the example chip must be more than newGroupDelay
     (500ms) old before this drag starts: otherwise both changes can form one undo
     group, and one Cmd+Z truthfully jumps past the pre-drag baseline. A storage
     poll only proves the chip rendered (~120ms); it cannot prove the history
     boundary. CI run 32361775529 exposed this after the 2026-08-18 poll refactor. */
  await dragPage.waitForTimeout(700);
  const textBefore = await dragPage.evaluate(() => localStorage.getItem('roadmap-src'));
  const card = dragPage.locator('#preview svg g[data-line]', {hasText: 'Offline downloads'});
  const cell = dragPage.locator('#preview svg rect[data-cell="2|Platform"]');
  await prepareRoadmapDrag(dragPage, card);
  const from = await card.boundingBox();
  const to = await cell.boundingBox();
  // A tall cell may extend below the fold while both gesture points are visible.
  check('drag endpoints are both on screen (an off-screen drop is a silent no-op)',
    dragBoxesVisible(dragPage,
      {x:from.x+from.width/2,y:from.y+10,width:0,height:0},
      {x:to.x+to.width/2,y:to.y+to.height/2,width:0,height:0}));
  await dragPage.mouse.move(from.x + from.width/2, from.y + 10);
  await dragPage.mouse.down();
  await dragPage.mouse.move(to.x + to.width/2, to.y + to.height/2, {steps: 12});
  await dragPage.mouse.up();
  await changed(dragPage, textBefore);
  const textAfter = await dragPage.evaluate(() => localStorage.getItem('roadmap-src'));
  const laterIdx = textAfter.split('\n').findIndex(l => l.trim() === 'LATER');
  const movedIdx = textAfter.split('\n').findIndex(l => l.includes('Offline downloads'));
  check('drag moves line under LATER in the text', movedIdx > laterIdx && laterIdx > 0);
  check('drag changed the doc', textAfter !== textBefore);
  check('no text selected after drag', (await dragPage.evaluate(() => window.getSelection().toString())) === '');
  // one undo restores the pre-drag doc (ControlOrMeta: Cmd on macOS, Ctrl on Linux/CI)
  await focusRoadmapSource(dragPage);
  await dragPage.keyboard.press('ControlOrMeta+z');
  await changed(dragPage, textAfter);
  const textUndone = await dragPage.evaluate(() => localStorage.getItem('roadmap-src'));
  check('Cmd+Z undoes the drag', textUndone === textBefore);
  await dragPage.close();
}

// register: drag a whole row onto another horizon's band (Task 7). The drop
// target is the horizon BAND (rect[data-hdrop]), painted UNDER its rows (A2)
// — the item keeps its OWN lane, unlike the chart drop which also targets a
// lane. Rows resolved BY TITLE, never data-line (a line number is a property
// of the example doc, not a stable identity).
{
  /* E9's per-horizon headers add ~20px per horizon to the register, which put
     the NEXT row below a 1000px fold — the endpoints must both be visible or
     the drop is a silent no-op, so the register block gets the extra height. */
  const p = await browser.newPage({viewport: {width: 1500, height: DRAG_VIEWPORT.height + 160}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await openRoadmapSource(p);
await openExamples(p); await p.getByRole('button', {name: 'Reading app roadmap'}).click();
await p.locator('#stylepicker [data-style="grid"]').click();
  await seeded(p);
  await p.getByRole('button', {name: 'Register'}).click();
  /* KEPT SLEEP: the drag below measures boundingBoxes, so the register relayout
     must be AT REST, not merely started. Polling for the first cardmenu to exist
     returned mid-relayout and the drop landed on the wrong band. */
  await p.waitForTimeout(400);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  /* switching to the register scrolls the page (the taller view + the chip's own
     focus), which puts the drag endpoints above the fold — and an off-screen drop
     is a silent no-op, not a failure. Start the gesture from the top. */
  await p.evaluate(() => window.scrollTo(0, 0));
  /* KEPT SLEEP: the boxes read below must be measured AFTER the scroll comes to
     rest. A box that exists is not a box that has stopped moving — polling for
     one is how the 2026-08-17 round landed clicks on neighbouring cards. */
  await p.waitForTimeout(150);
  // "Reading reminders" starts under NEXT — drag it onto NOW's band (data-hdrop="0")
  await prepareRoadmapDrag(p, rowOf('Reading reminders'));
  const hit = await rowOf('Reading reminders').locator('rect[data-hit]').boundingBox();
  const band = await p.locator('#preview svg rect[data-hdrop="0"]').boundingBox();
  check('register drag endpoints are both on screen', dragBoxesVisible(p, hit, band));
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(band.x + band.width / 2, band.y + band.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const nowIdx = tMove.split('\n').findIndex(l => l.trim() === 'NOW');
  const nextIdx = tMove.split('\n').findIndex(l => l.trim() === 'NEXT');
  const movedIdx = tMove.split('\n').findIndex(l => l.includes('Reading reminders'));
  check('register: dragging a row onto a horizon band moves it under that horizon',
    movedIdx > nowIdx && movedIdx < nextIdx);
  check('register: no text selected after the drag', (await p.evaluate(() => window.getSelection().toString())) === '');
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register: one undo restores the pre-drag baseline', tUndo === baseline);
  await p.close();
}

// register: drag into an EMPTY, HEADERLESS horizon — proves ensureHorizonHeader
// (A4) is wired into the drop path, not just the "Move to…"/+add paths. Q1 2027
// has no header line anywhere in the source before the drop.
{
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'title: Register drag test\n' +
    'style: register\n' +
    'horizons: quarterly from Q3 2026 x4\n' +
    '\n' +
    'Q3 2026\n' +
    'Core: Drag into the void\n');
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a settle. Changes made
     within newGroupDelay (500ms) of each other merge into ONE undo step, and this
     block asserts that ONE undo restores exactly this baseline. Polling the render
     instead (which is genuinely faster and was tried) let the drop merge with this
     setup insert, so undo reverted both and the baseline check went red. The
     history stack's shape is not observable from the page, so time is the only
     honest wait for it. */
  await p.waitForTimeout(700);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register (headerless): baseline has no literal Q1 2027 header yet', !baseline.includes('Q1 2027'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  await prepareRoadmapDrag(p, rowOf('Drag into the void'));
  const hit = await rowOf('Drag into the void').locator('rect[data-hit]').boundingBox();
  const band = await p.locator('#preview svg rect[data-hdrop="2"]').boundingBox();   // Q1 2027, index 2
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(band.x + band.width / 2, band.y + band.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register (headerless): the drop creates the header and relocates the row (A4, not a silent no-op)',
    /Q1 2027\s*\nCore: Drag into the void/.test(tMove));
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register (headerless): one undo removes BOTH the synthesised header and the move (one transaction)',
    tUndo === baseline);
  await p.close();
}

// board: drag a card from NOW onto NEXT's column band (rect[data-hdrop="1"]).
// The board reuses register's drop machinery (inBandView includes 'board' in
// app.js), so the drop target is the horizon BAND, not a lane cell — the
// dragged card keeps its OWN lane, same as register's row-drag. Rows resolved
// BY TITLE, never data-line.
{
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'title: Board drag test\n' +
    'style: board\n' +
    '\n' +
    'NOW\n' +
    'Growth: Draggable card\n' +
    'Core: Stays put\n' +
    '\n' +
    'NEXT\n' +
    'Core: Existing next item\n' +
    '\n' +
    'LATER\n' +
    'Core: Existing later item\n');
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a settle. Changes made
     within newGroupDelay (500ms) of each other merge into ONE undo step, and this
     block asserts that ONE undo restores exactly this baseline. Polling the render
     instead (which is genuinely faster and was tried) let the drop merge with this
     setup insert, so undo reverted both and the baseline check went red. The
     history stack's shape is not observable from the page, so time is the only
     honest wait for it. */
  await p.waitForTimeout(700);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  await prepareRoadmapDrag(p, rowOf('Draggable card'));
  const hit = await rowOf('Draggable card').locator('rect[data-hit]').boundingBox();
  const band = await p.locator('#preview svg rect[data-hdrop="1"]').boundingBox();   // NEXT
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(band.x + band.width / 2, band.y + band.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = tMove.split('\n');
  const nextIdx = lines.findIndex(l => l.trim() === 'NEXT');
  const laterIdx = lines.findIndex(l => l.trim() === 'LATER');
  const movedIdx = lines.findIndex(l => l.includes('Draggable card'));
  check('board: dragging a card onto a column band moves it under that column',
    movedIdx > nextIdx && movedIdx < laterIdx);
  check('board: the moved card keeps its own lane', lines[movedIdx].trim() === 'Growth: Draggable card');
  check('board: no text selected after the drag', (await p.evaluate(() => window.getSelection().toString())) === '');
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('board: one undo restores the pre-drag baseline', tUndo === baseline);
  await p.close();
}

// focus: the rail<->hero band drags (Task 6). A quarterly doc so Q3 2026 is
// the hero (first non-empty horizon, no `focus:` key written) and Q4 2026 /
// Q1 2027 are rail sections. Same band mechanism as register/board (data-hdrop,
// painted UNDER its section's rows) but focus also lays a transparent
// data-lens hit-rect OVER the header portion of that same band — the third
// case below (Fable-flagged) proves hbandAt digs through that lens rect to
// find the band underneath, so the header is not a dead drop zone. Rows
// resolved BY TITLE, never data-line.
const focusDragDoc =
  'title: Focus drag test\n' +
  'style: focus\n' +
  'horizons: quarterly from Q3 2026 x4\n' +
  '\n' +
  'Q3 2026\n' +
  'Core: Hero card A\n' +
  'Growth: Hero card B\n' +
  '\n' +
  'Q4 2026\n' +
  'Ops: Rail card to promote\n' +
  'Core: Rail card headertest\n' +
  '\n' +
  'Q1 2027\n';

// (a) drag a RAIL card onto the HERO band (data-hdrop="0", Q3 2026) — promoted
// into the focused horizon, own lane preserved.
{
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(focusDragDoc);
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a settle. Changes made
     within newGroupDelay (500ms) of each other merge into ONE undo step, and this
     block asserts that ONE undo restores exactly this baseline. Polling the render
     instead (which is genuinely faster and was tried) let the drop merge with this
     setup insert, so undo reverted both and the baseline check went red. The
     history stack's shape is not observable from the page, so time is the only
     honest wait for it. */
  await p.waitForTimeout(700);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  await prepareRoadmapDrag(p, rowOf('Rail card to promote'));
  const hit = await rowOf('Rail card to promote').locator('rect[data-hit]').boundingBox();
  const band = await p.locator('#preview svg rect[data-hdrop="0"]').boundingBox();   // Q3 2026, the hero
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(band.x + band.width / 2, band.y + band.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = tMove.split('\n');
  const q3Idx = lines.findIndex(l => l.trim() === 'Q3 2026');
  const q4Idx = lines.findIndex(l => l.trim() === 'Q4 2026');
  const movedIdx = lines.findIndex(l => l.includes('Rail card to promote'));
  check('focus: dragging a rail card onto the HERO band promotes it into the focused horizon',
    movedIdx > q3Idx && movedIdx < q4Idx);
  check('focus: the promoted card keeps its own lane', lines[movedIdx].trim() === 'Ops: Rail card to promote');
  check('focus: no text selected after the promote drag', (await p.evaluate(() => window.getSelection().toString())) === '');
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('focus: one undo restores the pre-drag baseline (promote)', tUndo === baseline);
  await p.close();
}

// (b) drag a HERO card onto a RAIL section's band (data-hdrop="1", Q4 2026) —
// demoted out of the hero, own lane preserved.
{
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(focusDragDoc);
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a settle. Changes made
     within newGroupDelay (500ms) of each other merge into ONE undo step, and this
     block asserts that ONE undo restores exactly this baseline. Polling the render
     instead (which is genuinely faster and was tried) let the drop merge with this
     setup insert, so undo reverted both and the baseline check went red. The
     history stack's shape is not observable from the page, so time is the only
     honest wait for it. */
  await p.waitForTimeout(700);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  await prepareRoadmapDrag(p, rowOf('Hero card B'));
  const hit = await rowOf('Hero card B').locator('rect[data-hit]').boundingBox();
  const band = await p.locator('#preview svg rect[data-hdrop="1"]').boundingBox();   // Q4 2026, a rail section
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(band.x + band.width / 2, band.y + band.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = tMove.split('\n');
  const q4Idx = lines.findIndex(l => l.trim() === 'Q4 2026');
  const q1Idx = lines.findIndex(l => l.trim() === 'Q1 2027');
  const movedIdx = lines.findIndex(l => l.includes('Hero card B'));
  check('focus: dragging a hero card onto a RAIL section band demotes it out of the hero',
    movedIdx > q4Idx && movedIdx < q1Idx);
  check('focus: the demoted card keeps its own lane', lines[movedIdx].trim() === 'Growth: Hero card B');
  check('focus: no text selected after the demote drag', (await p.evaluate(() => window.getSelection().toString())) === '');
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('focus: one undo restores the pre-drag baseline (demote)', tUndo === baseline);
  await p.close();
}

// (c) Fable-flagged: drop a card OVER a rail HEADER ([data-lens="Q4 2026"]).
// The header's own transparent hit-rect (for the click-to-lens gesture) sits
// ON TOP of that same section's data-hdrop band (the band is painted first,
// under the whole section including its header, per render-focus.js) — this
// proves hbandAt's elementsFromPoint walk digs THROUGH the lens rect down to
// the band, so the header is not a dead drop zone.
{
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(focusDragDoc);
  /* KEPT SLEEP — a CodeMirror history-group BOUNDARY, not a settle. Changes made
     within newGroupDelay (500ms) of each other merge into ONE undo step, and this
     block asserts that ONE undo restores exactly this baseline. Polling the render
     instead (which is genuinely faster and was tried) let the drop merge with this
     setup insert, so undo reverted both and the baseline check went red. The
     history stack's shape is not observable from the page, so time is the only
     honest wait for it. */
  await p.waitForTimeout(700);
  const baseline = await p.evaluate(() => localStorage.getItem('roadmap-src'));

  const rowOf = title => p.getByRole('button', {name:'More options: ' + title, exact:true});
  await prepareRoadmapDrag(p, rowOf('Hero card A'));
  const hit = await rowOf('Hero card A').locator('rect[data-hit]').boundingBox();
  const header = await p.locator('#preview svg [data-lens="Q4 2026"]').boundingBox();
  await p.mouse.move(hit.x + 8, hit.y + 4);
  await p.mouse.down();
  await p.mouse.move(header.x + header.width / 2, header.y + header.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, baseline);
  const tMove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = tMove.split('\n');
  const q4Idx = lines.findIndex(l => l.trim() === 'Q4 2026');
  const q1Idx = lines.findIndex(l => l.trim() === 'Q1 2027');
  const movedIdx = lines.findIndex(l => l.includes('Hero card A'));
  check('focus: dropping a card OVER a rail HEADER still lands in that section (hbandAt digs through the lens rect to the band)',
    movedIdx > q4Idx && movedIdx < q1Idx);
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  await changed(p, tMove);
  const tUndo = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('focus: one undo restores the pre-drag baseline (drop-over-header)', tUndo === baseline);
  await p.close();
}

// screenshots for the visual record
await page.screenshot({path: OUT + '/parity-light.png', fullPage: true});
await page2.screenshot({path: OUT + '/parity-dark.png', fullPage: true});

/* typing latency: a 150-item doc must re-render fast after a keystroke */
{
  const doc = 'title: Big\ndate: 2026-07-06\nNOW\n' +
    Array.from({length: 50}, (_, i) => 'Lane' + (i % 5) + ': Item number ' + i + ' with a name').join('\n') +
    '\nNEXT\n' + Array.from({length: 50}, (_, i) => 'Lane' + (i % 5) + ': Next item ' + i).join('\n') +
    '\nLATER\n' + Array.from({length: 50}, (_, i) => 'Lane' + (i % 5) + ': Later item ' + i).join('\n');
  const p = await browser.newPage({viewport: DRAG_VIEWPORT});
  await p.goto(BASE + '#' + Buffer.from(doc, 'utf8').toString('base64'), {waitUntil: 'networkidle'});
  /* this is a BENCHMARK: the keystroke below must be timed against a settled
     150-item board, not race its first paint. All 150 cards being on screen is
     that, exactly, and it is false until the render completes. */
  await until(() => p.locator('#preview svg g[data-line]').count().then(n => n >= 150));
  const ms = await p.evaluate(() => new Promise(res => {
    const pv = document.getElementById('preview');
    const t0 = performance.now();
    new MutationObserver((_, obs) => { obs.disconnect(); res(performance.now() - t0); })
      .observe(pv, {childList: true, subtree: true});
    const cm = document.querySelector('.cm-content');
    cm.dispatchEvent(new KeyboardEvent('keydown', {key: 'x'}));
    document.querySelector('.cm-line').textContent += 'x';
    setTimeout(() => res(9999), 3000);
  }));
  check('150-item doc: keystroke → re-render in ' + Math.round(ms) + 'ms (budget 1000)', ms < 1000);
  await p.close();
}

/* A spanning card is drawn at its start column but paints across the ones after it —
   and a transparent rect is a PAINTED hit target. Emitted per-column, the NEXT
   column's drop-zone lands ON TOP of the bar and makes it pointer-dead: no card
   menu, no edit-in-place, no edge handle, over everything past its first column.
   Bytes cannot see this (the SVG is identical either way), so it is checked here.
   Both properties must hold at once: the bar is grabbable across its whole length,
   AND every column it crosses still accepts a drop. */
{
  // Six monthly horizons need a genuinely wide canvas: at 1500px the approved
  // Grid safeguard intentionally stacks them rather than reducing the type floor.
  const p = await browser.newPage({viewport: {width: 2000, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: monthly from Jul 2026 x6\nJul 2026\nA: Long bar one x4\nA: Short\n');
  await rendered(p, '#preview svg rect[data-cell="3|A"]');
  await p.locator('#railtab').click();
  await p.locator('#preview').scrollIntoViewIfNeeded();
  const probe = await p.evaluate(() => [0, 1, 2, 3].map(h => {
    const cell = document.querySelector('#preview svg rect[data-cell="' + h + '|A"]');
    if(!cell) return {h, card: false, drop: false};
    const b = cell.getBoundingClientRect();
    const stack = document.elementsFromPoint(b.x + b.width / 2, b.y + 12);
    return {h,
      card: !!stack[0]?.closest('g[data-line]'),
      drop: stack.some(e => e.matches && e.matches('rect[data-cell="' + h + '|A"]'))};
  }));
  check('roadmap: a span is grabbable across every column it covers (drop-zones do not occlude it)',
    probe.every(o => o.card));
  check('roadmap: every column a span crosses still accepts a drop',
    probe.every(o => o.drop));
  await p.close();
}

/* the three drag gestures (Task 8). Cards are resolved by TITLE, never by
   data-line — line numbers are a property of the example doc, not a stable
   identity (the deck build's lesson). Each gesture gets its own fresh page
   and doc: moveItem renumbers OTHER lines on a drop, so chaining gestures on
   one page would make each step's geometry depend on the previous step. */
{
  /* right-edge widen (x2 -> x3) — and the SAME gesture is how a PLAIN card
     BECOMES a span: Task 4's early return in drawSpanDecoration nearly deleted
     the right handle from a 1-column card, so this path has no other test. */
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: quarterly from Q3 2026 x4\nQ3 2026\n' +
    'Core: Sync engine rewrite [doing] x2\nCore: Reading reminders\n');
  await until(() => roadmapSrc(p).then(v => (v || '').includes('Reading reminders')));

  const bar = p.getByRole('button', {name:'More options: Sync engine rewrite', exact:true});
  await prepareRoadmapDrag(p, bar.first());
  const barLine = await bar.first().getAttribute('data-line');
  const rEdge = p.locator('#preview svg rect[data-span-edge="r"][data-line="' + barLine + '"]');
  const edgeBox = await rEdge.boundingBox();
  const q1Cell = await p.locator('#preview svg rect[data-cell="2|Core"]').boundingBox();   // Q1 2027
  const preWiden = await roadmapSrc(p);
  await p.mouse.move(edgeBox.x + edgeBox.width / 2, edgeBox.y + edgeBox.height / 2);
  await p.mouse.down();
  await p.mouse.move(q1Cell.x + q1Cell.width / 2, q1Cell.y + q1Cell.height / 2, {steps: 10});
  await p.mouse.up();
  await changed(p, preWiden);
  let src = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('roadmap: right-edge drag widens the span (x2 -> x3)',
    /Sync engine rewrite \[doing\] x3/.test(src));

  const plain = p.getByRole('button', {name:'More options: Reading reminders', exact:true});
  const plainLine = await plain.first().getAttribute('data-line');
  const plainEdge = p.locator('#preview svg rect[data-span-edge="r"][data-line="' + plainLine + '"]');
  const plainBox = await plainEdge.boundingBox();
  const q4Cell = await p.locator('#preview svg rect[data-cell="1|Core"]').boundingBox();   // Q4 2026
  const preSpan = await roadmapSrc(p);
  await p.mouse.move(plainBox.x + plainBox.width / 2, plainBox.y + plainBox.height / 2);
  await p.mouse.down();
  await p.mouse.move(q4Cell.x + q4Cell.width / 2, q4Cell.y + q4Cell.height / 2, {steps: 10});
  await p.mouse.up();
  await changed(p, preSpan);
  src = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('roadmap: a plain card\'s right edge creates a span (Reading reminders -> x2)',
    /Reading reminders x2/.test(src));
  await p.close();
}
{
  /* left edge: moves the start, holds the end — dragged earlier, it LENGTHENS
     the item (Q4-start x2 becomes Q3-start x3; the end, Q1 2027, is untouched) */
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: quarterly from Q3 2026 x4\nQ3 2026\nQ4 2026\n' +
    'Core: Long haul project [doing] x2\n');
  await until(() => roadmapSrc(p).then(v => (v || '').includes('Long haul project')));

  const bar = p.getByRole('button', {name:'More options: Long haul project', exact:true});
  await prepareRoadmapDrag(p, bar.first());
  const barLine = await bar.first().getAttribute('data-line');
  const lEdge = p.locator('#preview svg rect[data-span-edge="l"][data-line="' + barLine + '"]');
  const edgeBox = await lEdge.boundingBox();
  const q3Cell = await p.locator('#preview svg rect[data-cell="0|Core"]').boundingBox();   // Q3 2026
  const preLengthen = await roadmapSrc(p);
  await p.mouse.move(edgeBox.x + edgeBox.width / 2, edgeBox.y + edgeBox.height / 2);
  await p.mouse.down();
  await p.mouse.move(q3Cell.x + q3Cell.width / 2, q3Cell.y + q3Cell.height / 2, {steps: 10});
  await p.mouse.up();
  await changed(p, preLengthen);
  const src = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = src.split('\n');
  const q4Idx = lines.findIndex(l => l.trim() === 'Q4 2026');
  const itemIdx = lines.findIndex(l => l.includes('Long haul project'));
  check('roadmap: left-edge drag lengthens the item and holds its end (x2 -> x3)',
    /Long haul project \[doing\] x3/.test(src));
  check('roadmap: left-edge drag moved the item under its new (earlier) start',
    itemIdx >= 0 && itemIdx < q4Idx);
  await p.close();
}
{
  /* middle drag: today's card move, UNCHANGED — the xN token travels with the
     line, so duration is preserved for free */
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: quarterly from Q3 2026 x4\nQ3 2026\n' +
    'Core: Sync engine rewrite [doing] x2\nQ1 2027\n');
  await until(() => roadmapSrc(p).then(v => (v || '').includes('Sync engine rewrite')));

  const bar = p.getByRole('button', {name:'More options: Sync engine rewrite', exact:true});
  await prepareRoadmapDrag(p, bar.first());
  const box = await bar.first().boundingBox();
  const q1Cell = await p.locator('#preview svg rect[data-cell="2|Core"]').boundingBox();   // Q1 2027
  const preMove = await roadmapSrc(p);
  await p.mouse.move(box.x + box.width / 2, box.y + 10);   // grab well clear of either edge handle
  await p.mouse.down();
  await p.mouse.move(q1Cell.x + q1Cell.width / 2, q1Cell.y + q1Cell.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, preMove);
  const src = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const lines = src.split('\n');
  const q1Idx = lines.findIndex(l => l.trim() === 'Q1 2027');
  const itemIdx = lines.findIndex(l => l.includes('Sync engine rewrite'));
  check('roadmap: middle drag preserves the duration (still x2)',
    /Sync engine rewrite \[doing\] x2/.test(src));
  check('roadmap: middle drag actually moved the item (now under Q1 2027)',
    itemIdx >= 0 && itemIdx > q1Idx);
  await p.close();
}

// dropped item still drags (spec §2: conditioned/dropped items keep full EIP,
// drag and span gestures — they are text, never the ghost treatment that
// strips data-hit/data-edit). A lost bet drops "Dropped rider" (its own [if]
// condition failed); dragging it into a later column must rewrite the text
// exactly like a plain card's chart drag above.
{
  const p = await browser.newPage({viewport: DRAG_VIEWPORT});
  const droppedDoc = 'NOW\nCore: Root gate [bet: gate lost]\nNEXT\n' +
    'Core: Dropped rider [if gate] -- should still drag\nCore: Other item\nLATER\nCore: Third item';
  const hash = Buffer.from(droppedDoc, 'utf8').toString('base64');
  await p.goto(BASE + '#' + hash, {waitUntil: 'networkidle'});
  await seeded(p);
  const textBefore = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const card = p.locator('#preview svg g[data-line]', {hasText: 'Dropped rider'});
  const cell = p.locator('#preview svg rect[data-cell="2|Core"]');   // LATER/Core
  await prepareRoadmapDrag(p, card);
  const from = await card.boundingBox();
  const to = await cell.boundingBox();
  check('roadmap dropped item: drag endpoints are both on screen', dragBoxesVisible(p, from, to));
  await p.mouse.move(from.x + from.width / 2, from.y + 10);
  await p.mouse.down();
  await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 12});
  await p.mouse.up();
  await changed(p, textBefore);
  const textAfter = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  const laterIdx = textAfter.split('\n').findIndex(l => l.trim() === 'LATER');
  const movedIdx = textAfter.split('\n').findIndex(l => l.includes('Dropped rider'));
  check('roadmap dropped item: drag moves it under LATER in the text', movedIdx > laterIdx && laterIdx > 0);
  check('roadmap dropped item: the [if gate] condition token survives the drag', /Dropped rider \[if gate\]/.test(textAfter));
  check('roadmap dropped item: drag changed the doc', textAfter !== textBefore);
  await p.close();
}

// Roadmap -> Paths decision-plan starter (planning-family Gate 1). The Roadmap
// reports direct conditional work on its own, and offers the transfer only when
// the pure builder can preserve every source occurrence without inventing the
// question, evidence, owner or due date Paths requires.
{
  const p = await browser.newPage({viewport: {width: 1280, height: 1000}, reducedMotion: 'reduce'});
  const handoffErrors = trackErrors(p);
  const source = `title: Lantern
horizons: Now, Next, Later
wip: 1
Now
Discovery: Price pilot [bet: Pricing] -- Test willingness
Next
Growth: Coach expansion [if Pricing]
Growth: Fixed-fee trial [unless Pricing]
Later
Growth: Shared foundations`;
  const hash = Buffer.from(source, 'utf8').toString('base64');
  await p.goto(BASE + '#' + hash, {waitUntil: 'networkidle'});
  await seeded(p);
  const health = p.locator('#conditionality');
  const action = p.getByRole('button', {name: 'Turn conditional work into a decision-plan starter'});
  check('roadmap -> paths: direct conditional-work health is explicit',
    await health.isVisible() && (await p.locator('#conditionalitymsg').innerText()) ===
      '2 unfinished delivery items are directly conditional on 1 open fork.');
  await openRoadmapSource(p);
  check('roadmap -> paths: WIP advice does not mutate starter eligibility',
    (await p.locator('#warns').innerText()).includes('Next has 2 items in flight (wip: 1).'));
  check('roadmap -> paths: exact starter action appears only for the safe source', await action.isVisible());
  const sourceBefore = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  await action.click();
  await p.waitForURL(/\/paths\/#z:/);
  await p.locator('#preview svg').waitFor({state:'attached'});
  const rail = p.locator('#workbench-bar #railtab');
  if(await rail.getAttribute('aria-expanded')==='false') await rail.click();
  await p.locator('.cm-editor').waitFor();
  /* the starter arrives as a link: Paths shows it and does not save it over a draft of the reader's until it changes */
  await until(() => p.evaluate(async () => !!(await import('/assets/vendor/codemirror.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'))?.state.doc.length));
  const target = await p.evaluate(async () => (await import('/assets/vendor/codemirror.js')).EditorView.findFromDOM(document.querySelector('.cm-editor')).state.doc.toString());
  const sourceAfter = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('roadmap -> paths: action opens a fresh codec-seeded Paths URL',
    p.url().includes('/paths/#z:') && target?.includes('title: Lantern — decision-plan starter'));
  check('roadmap -> paths: generated starter omits invented decision evidence',
    target?.includes('decision Pricing:') && !/^\s{2}(question|signal|owner|answer-by):/m.test(target));
  check('roadmap -> paths: Paths keeps its four truthful completion warnings',
    await p.locator('#warns li').count() === 4);
  check('roadmap -> paths: the source Roadmap is unchanged by the handoff',
    (sourceBefore ?? source) === source && (sourceAfter ?? source) === source);   // the Roadmap was itself opened from a link, so nothing of it is saved unless it changed
  check('roadmap -> paths: wide handoff has no console/page errors', handoffErrors.length === 0);
  await p.close();
}
{
  const p = await browser.newPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
  const handoffErrors = trackErrors(p);
  const safe = `title: Lantern
Now
Core: Probe [bet: x]
Next
Core: Conditional work [if x]`;
  await p.goto(BASE + '#' + Buffer.from(safe, 'utf8').toString('base64'), {waitUntil: 'networkidle'});
  await seeded(p);
  const action = p.getByRole('button', {name: 'Turn conditional work into a decision-plan starter'});
  const box = await action.boundingBox();
  const dimensions = await p.evaluate(() => ({scroll:document.documentElement.scrollWidth, width:innerWidth}));
  check('roadmap -> paths: 390px action stays legible with a 44px touch target',
    await action.isVisible() && box && box.height >= 44 && dimensions.scroll <= dimensions.width + 1);

  const unsafe = `title: Lantern
Now
Core: Probe [bet: x]
Next
Core: Already underway [doing] [if x]`;
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.insertText(unsafe);
  /* the health line REWORDS when the starter stops being safe; waiting for the new
     wording is what makes the isHidden() negative below land after the repaint */
  await until(() => p.locator('#conditionalitymsg').innerText()
    .then(t => t.includes('cannot convert automatically')));
  check('roadmap -> paths: health remains visible when a truthful starter is unavailable',
    await p.locator('#conditionality').isVisible() &&
    (await p.locator('#conditionalitymsg').innerText()) ===
      '1 unfinished delivery item is directly conditional on 1 open fork. Start a conditional plan for these items. This roadmap cannot convert automatically.');
  check('roadmap -> paths: unsafe source has no handoff action', await action.isHidden());
  check('roadmap -> paths: 390px handoff state has no console/page errors', handoffErrors.length === 0);
  await p.close();
}

check('no stray console/page errors', errors.length === 0);   // was folded into the exit condition
console.log(results.join('\n'));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console/page errors');
await browser.close();
report('check', {...tally(results), min: 77});   // ~90% of 86 measured 2026-08-16; the old 52 was ~90% of 58 and the suite has grown since
