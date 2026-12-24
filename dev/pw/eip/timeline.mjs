/* Edit-in-place browser checks: timeline. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {trackErrors, until, untilValue, sourceBaseline} from '../_harness.mjs';
import {menuLabels} from '../../../timeline/menu-labels.js';
import {scope, BASE, browser, check, settledTap} from './_shared.mjs';

/* ---- mobile-input PILOT: /timeline's narrow relayout is now fully phone-
   editable ("the card is the control"). Every milestone row is a data-menu
   cardmenu; tapping it opens Rename/Dates/Status…/Lane…/note/Remove — no
   silent commit on a coarse tap. ＋ Add to <lane> capsules close each lane.
   Same round-trip contract as the tree/why blocks above: commit, assert, ONE
   touch-Undo, assert full revert to the pre-menu baseline before the next
   action starts clean. ---- */
// Pin the editing fixture: the public example and source visibility can evolve.
if(scope.wants("timeline")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  await mpage.setViewportSize({width: 390, height: 844});
  const merrors = trackErrors(mpage);
  const touchUndo = async () => {
    await settledTap(mpage, mpage.locator('.stage .actions .touch-undo'));
    await mpage.waitForTimeout(600);
  };
  const tlFixture = 'title: Editing programme\nApp: Feature freeze 2026-09 .. 2026-10\nApp: Store review 2026-10 .. 2026-11\nMarketing: Landing page 2026-09 .. 2026-10\nMarketing: Campaign 2026-10 .. 2026-11\nCompliance: Privacy audit 2026-10 .. 2026-12\nCompliance: Terms 2026-09 .. 2026-11\nApp: Launch 2026-11 .. 2026-12';
  const tlHash = Buffer.from(JSON.stringify({t:tlFixture,e:0})).toString('base64');
  await mpage.goto((process.env.BASE || 'http://localhost:8087') + '/timeline/#' + tlHash, {waitUntil: 'networkidle'});
  /* This settle stays a sleep. The poll that replaced it waited for the narrow
     relayout to RENDER, which happens before the example's text reaches
     localStorage through the editor's debounce — so the baseline below captured
     the PREVIOUS document, and every "commits NOTHING" and one-Undo check that
     compares against it failed. Same class as tlTapCard's box: the poll's
     condition was true earlier than the state the assertions depend on. */
  await mpage.waitForTimeout(800);
  const tlNarrow = await untilValue(() => mpage.evaluate(() => {
    const svg = document.querySelector('#preview svg');
    return {narrow: !!(svg && svg.hasAttribute('data-narrow')),
      menus: document.querySelectorAll('#preview svg g[data-edit="cardmenu"][data-menu]').length};
  }),
    /* poll for the FULL assertion, not just `narrow`: data-narrow can land before the
       cardmenu groups do, and the counts below are read from this same snapshot. */
    tlNarrow => (tlNarrow.narrow && tlNarrow.menus === 7));
  check('timeline narrow: the phone preview is the narrow relayout (data-narrow)', tlNarrow.narrow);
  check('timeline narrow: every milestone row is now a data-menu cardmenu (the pilot landed)', tlNarrow.menus === 7);

  const tlHit = line => mpage.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tlTapCard = async line => {
    const h = tlHit(line);
    await h.scrollIntoViewIfNeeded();
    /* This sleep stays. A box that EXISTS is not a box that has STOPPED MOVING:
       scrollIntoViewIfNeeded returns before the scroll settles, so polling for the
       box's existence succeeds immediately at stale coordinates and the raw
       mouse.click below lands on a neighbouring card — which commits an edit, breaks
       "a coarse card tap commits NOTHING", and corrupts the baseline every following
       Undo check compares against. Cost 11 failures during the 2026-08-17 conversion:
       the poll's condition was already true before the action, the one case the
       conversion rules say to leave alone. */
    await mpage.waitForTimeout(300);
    const b = await h.boundingBox();
    await mpage.mouse.click(b.x + 24, b.y + b.height / 2);   // left of the diamonds — the title/sub band
    await mpage.waitForTimeout(300);
  };
  const tlSrc = () => sourceBaseline(mpage, 'timeline-src');   // saved, else the document shown: a document opened from a link is not saved until it changes
  const tlBase = await tlSrc();

  // Feature freeze (App, srcLine 1): the full menu, no silent commit
  await tlTapCard(1);
  check('timeline narrow: milestone tap opens the card menu with the expected rows (one popover)',
    (await mpage.locator('.eip-pop button').allInnerTexts()).join('|') === menuLabels({derived: false, status: null, started: null, note: null}).join('|') &&
    await mpage.locator('.eip-pop').count() === 1);
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('timeline narrow: a coarse card tap commits NOTHING on its own (menu-first, no silent step)',
    (await tlSrc()) === tlBase);

  // Status… → marked picker (none/done/risk); pick risk — a real rewrite, no bare-tap step
  await mpage.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('timeline narrow: Status… opens a marked picker (none current), not a blind step', await until(async () => ((await mpage.locator('.eip-pop button').allInnerTexts()).join('|') === 'none|done|risk|fixed' &&
    (await mpage.locator('.eip-pop button.on').innerText()) === 'none')));
  await mpage.locator('.eip-pop button', {hasText: 'risk'}).click();
  check('timeline narrow: Status pick commits [risk]', await until(async () => (/App: Feature freeze [^\n]*\[risk\]/.test(await tlSrc()))));
  await touchUndo();
  check('timeline narrow: one Undo reverts the status', (await tlSrc()) === tlBase);

  // Lane… → submenu (existing lanes + New lane…); pick Marketing → rewrites the prefix
  await tlTapCard(1);
  await mpage.locator('.eip-pop button', {hasText: 'Lane…'}).click();
  check('timeline narrow: Lane… lists the model’s lanes (current marked) + New lane…', await until(async () => ((await mpage.locator('.eip-pop button').allInnerTexts()).join('|') === 'App|Marketing|Compliance|New lane…' &&
    (await mpage.locator('.eip-pop button.on').innerText()) === 'App')));
  await mpage.locator('.eip-pop button', {hasText: 'Marketing'}).click();
  check('timeline narrow: Lane… pick rewrites the lane prefix', await until(async () => (/^Marketing: Feature freeze\b/m.test(await tlSrc()))));
  await touchUndo();
  check('timeline narrow: one Undo reverts the lane', (await tlSrc()) === tlBase);

  // ＋ Add to App capsule → inserts a lane-prefixed milestone; coarse add opts OUT of editor focus
  await settledTap(mpage, mpage.locator('#preview svg g[data-edit="additem"][data-lane="App"]'));
  await mpage.locator('.eip-input').fill('Pen test');
  await mpage.keyboard.press('Enter');
  check('timeline narrow: ＋ Add to App inserts a lane-prefixed dated milestone', await until(async () => (/^App: Pen test \d{4}-\d{2} \.\. \d{4}-\d{2}$/m.test(await tlSrc()))));
  check('timeline narrow: coarse-pointer add opts OUT of editor focus', await mpage.evaluate(() =>
    !document.activeElement || !document.activeElement.closest('.cm-editor')));
  await touchUndo();
  check('timeline narrow: one Undo removes the added milestone', (await tlSrc()) === tlBase);

  // Remove milestone → danger action drops the line; Undo restores it
  await tlTapCard(1);
  await mpage.locator('.eip-pop button.danger', {hasText: 'Remove milestone'}).click();
  await mpage.waitForTimeout(600);
  check('timeline narrow: Remove milestone drops the row', !/Feature freeze/.test(await tlSrc()));
  await touchUndo();
  check('timeline narrow: one Undo restores the removed milestone', (await tlSrc()) === tlBase);

  check('timeline narrow: no h-scroll with the edit targets added', await mpage.evaluate(() => {
    const pv = document.getElementById('preview');
    return pv.scrollWidth <= pv.clientWidth + 1;
  }));
  check('timeline narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}

/* ---- timeline desktop: per-lane add zone opens empty, typed value replaces
   the dated placeholder (not "New milestone" — that would test nothing) ---- */
if(scope.wants("timeline")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  /* Three milestones exercise the live board composition. Sparse timelines use
     their single global add affordance; this block specifically covers the
     per-lane ghost zone. */
  const seed = {t: 'title: Pen test doc\nGrid: Existing item 2026-08 .. 2026-10\nGrid: Existing item two 2026-11 .. 2026-12\nGrid: Existing item three 2027-01 .. 2027-02\n'};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  await p.goto((process.env.BASE || 'http://localhost:8087') + '/timeline/#' + hash, {waitUntil: 'networkidle'});
  await p.waitForTimeout(500);
  /* The live-wide artefact holds its physical type floor and can pan. Settle
     that programmatic pan before tapping; otherwise the scroll-close handler
     correctly dismisses the input that Playwright opened during auto-scroll. */
  const gridAdd = p.locator('[data-edit="additem"][data-lane="Grid"]').first();
  await gridAdd.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const gridAddBox = await gridAdd.boundingBox();
  await p.mouse.click(gridAddBox.x + gridAddBox.width / 2, gridAddBox.y + gridAddBox.height / 2);
  check('timeline: lane zone opens the eip-input empty', await until(async () => (await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('Pen test');
  await p.keyboard.press('Enter');
  const t = await untilValue(() => p.evaluate(() => localStorage.getItem('timeline-src')),
    t => (/^Grid: Pen test \d{4}-\d{2} \.\. \d{4}-\d{2}$/m.test(t)));
  check('timeline: lane add writes a lane-prefixed dated placeholder, typed value in',
    /^Grid: Pen test \d{4}-\d{2} \.\. \d{4}-\d{2}$/m.test(t));
  check('timeline: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- Timeline tablet: the visible menu owns a 44px target. Status and
   removal remain explicit, undoable source edits. ---- */
if(scope.wants("timeline")){
  const tctx = await browser.newContext({...devices['iPad Pro 11 landscape'], reducedMotion: 'reduce'});
  const p = await tctx.newPage();
  const errs = trackErrors(p);
  const seed=Buffer.from(JSON.stringify({t:'title: Tablet editing\nApp: Beta 2026-10 .. 2026-11\nApp: Launch 2026-12 .. 2027-01',e:0})).toString('base64');
  await p.goto(BASE.replace('/tree/', '/timeline/#')+seed, {waitUntil: 'networkidle'});
  await until(async () => (await sourceBaseline(p, 'timeline-src'))?.includes('Tablet editing'));   // the link's document is shown, not saved, until it changes
  const baseline = await sourceBaseline(p, 'timeline-src');
  const menu = p.locator('[data-edit="cardmenu"]').first();
  const box = await untilValue(() => menu.boundingBox(), b => b && b.width >= 44 && b.height >= 44);
  check('tablet timeline: milestone menu owns a 44px target', box.width >= 44 && box.height >= 44);
  await settledTap(p, menu);
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('tablet timeline: opening status picker preserves source',
    (await sourceBaseline(p, 'timeline-src')) === baseline);
  await p.locator('.eip-pop button', {hasText: 'risk'}).click();
  check('tablet timeline: status selection commits', await until(async () => {
    const text = await p.evaluate(() => localStorage.getItem('timeline-src'));
    return text !== baseline && /\[risk\]/.test(text);
  }));
  await settledTap(p, p.locator('.actions .touch-undo'));
  check('tablet timeline: Undo restores status', await until(async () =>
    (await p.evaluate(() => localStorage.getItem('timeline-src'))) === baseline));
  await settledTap(p, menu);
  await p.locator('.eip-pop button', {hasText: 'Remove milestone'}).click();
  check('tablet timeline: explicit removal commits', await until(async () =>
    (await p.evaluate(() => localStorage.getItem('timeline-src'))) !== baseline));
  await settledTap(p, p.locator('.actions .touch-undo'));
  check('tablet timeline: Undo restores milestone', await until(async () =>
    (await p.evaluate(() => localStorage.getItem('timeline-src'))) === baseline));
  check('tablet timeline: no console/page errors', errs.length === 0);
  await tctx.close();
}
