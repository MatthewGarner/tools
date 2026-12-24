/* Edit-in-place browser checks: map. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {trackErrors, until, untilValue, settled, sourceBaseline, openExamples} from '../_harness.mjs';
import {scope, BASE, browser, check, undoStep, settledTap} from './_shared.mjs';

/* ---- map: card menu (tap card body → menu; rename/field/remove; real drag
   suppresses the menu) ---- */
if(scope.wants("map")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/map/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Assumption map'}).click();
  await p.waitForTimeout(600);

  /* "Readers finish the first book they start" (srcLine 3) carries a `test:` field so the
     Edit-field row isn't vacuous. Unlike roadmap, map's data-hit rect is snug
     around the capsule (same width as the label) — its geometric CENTRE
     lands on a glyph, which both fails Playwright's actionability check and
     would (for real) open the label editor instead of the menu. Tap the
     left padding strip instead (card padding is 8px; x+4 clears any glyph). */
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tapCard = async line => {
    if(await p.locator('.cm-content').isVisible()){
      await p.getByRole('button', {name: 'Hide source', exact: true}).click();
      await p.waitForTimeout(100);
    }
    /* Closing the receipt widens the pane at once, but the drawing takes its new width from a ResizeObserver a frame later
       (assets/workspace.js reconcileLayout). A box read in that frame is 45px off, and the tap lands beside the card. */
    await settled(p, {quiet: 100});
    const box = await cardBody(line).boundingBox();
    await p.mouse.click(box.x + 4, box.y + box.height / 2);
  };
  const baseline = await sourceBaseline(p, 'map-src');
  const undo = () => undoStep(p, async () => {
    if(!(await p.locator('.cm-content').isVisible()))
      await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  });

  await tapCard(3);
  check('map: card body tap opens the menu with the expected rows', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Edit field…|Inspect…|Move…|Remove')));

  /* Review-first selection is deliberately a menu action, not an accidental
     edit. Its receipt must be closable, escapeable, and able to hand the
     reader straight to the authored source without changing that source. */
  await p.locator('.eip-pop button', {hasText: 'Inspect…'}).click();
  check('map: Inspect opens the textual decision receipt beside the artefact', await until(async () => (!(await p.locator('#margin').isHidden()) &&
    await p.locator('#margin').getByRole('heading', {name: 'Readers finish the first book they start'}).count() === 1)));
  await p.locator('#margin button', {hasText: 'Close'}).click();
  check('map: closing the receipt restores focus to the originating menu target', await until(async () => (await p.evaluate(() => document.activeElement?.dataset.edit === 'cardmenu' && document.activeElement?.dataset.line === '3'))));

  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Inspect…'}).click();
  await p.keyboard.press('Escape');
  check('map: Escape closes the receipt and restores its menu focus', await until(async () => (await p.locator('#margin').isHidden() &&
    await p.evaluate(() => document.activeElement?.dataset.edit === 'cardmenu' && document.activeElement?.dataset.line === '3'))));

  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Inspect…'}).click();
  await p.locator('#margin button', {hasText: 'Edit in source'}).click();
  check('map: receipt source handoff clears selection and focuses the DSL line', await until(async () => (await p.locator('#margin').isHidden() &&
    await p.evaluate(() => document.activeElement?.closest('.cm-editor') && !document.getElementById('workspace').classList.contains('collapsed')))));

  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('map: menu Rename opens the label input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Readers finish the first book they start')));
  await p.locator('.eip-input').fill('Readers finish what they start each night');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('map-src')),
    tRename => (tRename.includes('Readers finish what they start each night') && !tRename.includes('Readers finish the first book they start')));
  check('map: menu Rename commits the new label', tRename.includes('Readers finish what they start each night') && !tRename.includes('Readers finish the first book they start'));
  await undo();
  check('map: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline);

  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Edit field…'}).click();
  check('map: menu Edit field opens the field input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'watch 5 onboarding sessions')));
  await p.locator('.eip-input').fill('watch 8 onboarding sessions');
  await p.keyboard.press('Enter');
  const tField = await untilValue(() => p.evaluate(() => localStorage.getItem('map-src')),
    tField => (tField.includes('test: watch 8 onboarding sessions')));
  check('map: menu Edit field commits the new value', tField.includes('test: watch 8 onboarding sessions'));
  await undo();
  check('map: one undo restores the pre-field baseline', (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline);

  await tapCard(3);
  await p.locator('.eip-pop button.danger', {hasText: 'Remove'}).click();
  await p.waitForTimeout(600);
  const tRemove = await p.evaluate(() => localStorage.getItem('map-src'));
  check('map: menu Remove drops the card', !tRemove.includes('Readers finish the first book they start'));
  await undo();
  check('map: one undo restores the removed card', (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline);

  /* Move…: the menu row arms a one-shot tap-the-plane placement (built for
     coarse pointers, but not gated — it works with a mouse too) */
  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Move…'}).click();
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('map: Move… arms the placement hint and commits nothing', await until(async () => (await p.locator('.placehint').count() === 1 &&
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));
  const plane0 = await p.locator('#preview svg rect[data-plane]').boundingBox();
  await p.mouse.click(plane0.x + plane0.width * 0.25, plane0.y + plane0.height * 0.25);
  check('map: the place-tap writes @ 25,75 as one text edit', await until(async () => ((await p.evaluate(() => localStorage.getItem('map-src'))).includes('Readers finish the first book they start @ 25,75'))));
  check('map: placement disarms after the tap', await p.locator('.placehint').count() === 0);
  await undo();
  check('map: one undo restores the pre-move baseline',
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline);

  /* an off-plane tap cancels the armed placement without a write */
  await tapCard(3);
  await p.locator('.eip-pop button', {hasText: 'Move…'}).click();
  /* Prove the placement ARMED before the off-plane tap, or the cancel check below is
     vacuous: "no .placehint + storage unchanged" is ALSO the pre-arm state, and
     mouse.click at raw coordinates auto-waits for nothing (unlike a locator click),
     so a tap landing before the placement UI attached would satisfy it having
     cancelled nothing. This replaces a bare waitForTimeout(250) that the conversion
     dropped — asserting the precondition beats sleeping through it. The phone
     equivalent below already does this via the .placehint .btn box. */
  check('map: Move… armed the placement before the off-plane tap',
    await until(async () => await p.locator('.placehint').count() === 1));
  await p.mouse.click(plane0.x + plane0.width / 2, plane0.y - 40);
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('map: an off-plane tap cancels the placement, nothing written', await until(async () => (await p.locator('.placehint').count() === 0 &&
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));

  /* tray items get the same menu with Place on map… — the unplaced item's
     only non-drag placement path */
  const trayHit = p.locator('#preview svg g[data-tray] rect[data-hit]');
  const trayBox = await trayHit.boundingBox();
  await p.mouse.click(trayBox.x + 4, trayBox.y + trayBox.height / 2);
  check('map: tray card menu offers only reachable actions, including Place on map…', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Inspect…|Place on map…|Remove')));
  await p.locator('.eip-pop button', {hasText: 'Place on map…'}).click();
  await p.mouse.click(plane0.x + plane0.width * 0.6, plane0.y + plane0.height * 0.3);
  check('map: placing the tray item writes @ 60,70 (leaves the tray)', await until(async () => ((await p.evaluate(() => localStorage.getItem('map-src'))).includes('Legal sign-off on publisher licensing @ 60,70'))));
  await undo();
  check('map: one undo restores the pre-place baseline',
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline);

  /* real mouse drag: "Abandoned books drive churn" (@ 75,80) dropped near
     the plane centre rewrites its position and must NOT open a card menu */
  const plane = await p.locator('#preview svg rect[data-plane]').boundingBox();
  const dragSrc = await cardBody(4).boundingBox();
  const tx = plane.x + plane.width * 0.5, ty = plane.y + plane.height * 0.5;
  await p.mouse.move(dragSrc.x + dragSrc.width / 2, dragSrc.y + dragSrc.height / 2);
  await p.mouse.down();
  for(let i = 1; i <= 8; i++)
    await p.mouse.move(dragSrc.x + (tx - dragSrc.x) * i / 8, dragSrc.y + (ty - dragSrc.y) * i / 8);
  await p.mouse.up();
  const tDrag = await untilValue(() => p.evaluate(() => localStorage.getItem('map-src')),
    tDrag => (/Abandoned books drive churn @ \d+,\d+/.test(tDrag) && !tDrag.includes('Abandoned books drive churn @ 75,80')));
  check('map: real drag moves the card (position rewritten)',
    /Abandoned books drive churn @ \d+,\d+/.test(tDrag) && !tDrag.includes('Abandoned books drive churn @ 75,80'));
  check('map: drag does not open the card menu', await p.locator('.eip-pop').count() === 0);

  check('map: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- map narrow (mobile-emulated): card menu away-listener leak proof ---- */
if(scope.wants("map")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  const merrors = trackErrors(mpage);
  await mpage.goto(BASE.replace('/tree/', '/map/'), {waitUntil: 'networkidle'});
  await mpage.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(mpage); await mpage.getByRole('button', {name: 'Assumption map'}).click();
  await mpage.waitForTimeout(600);

  /* The phone ledger now makes its two card actions spatially explicit:
     tap the named title route to rename; tap the separate right-gutter
     ellipsis route for contextual actions. Keep the title behaviour direct
     rather than silently collapsing it back into the legacy menu-first path. */
  {
    const labelField = mpage.locator('#preview svg [data-edit="label"][data-line="3"]').first();
    await labelField.scrollIntoViewIfNeeded();
    await mpage.waitForTimeout(300);
    const labelBox = await labelField.boundingBox();
    const labelRaw = await labelField.getAttribute('data-raw');
    await mpage.mouse.click(labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height / 2);
    check('map: coarse title route opens its prefilled rename input, not the menu', await until(async () =>
      (await mpage.locator('.eip-pop').count() === 0 && await mpage.locator('.eip-input').count() === 1 &&
       await mpage.locator('.eip-input').inputValue() === labelRaw)));
    await mpage.keyboard.press('Escape');
    await mpage.waitForTimeout(200);
  }

  /* Fields deliberately stay out of the live plane. The item's menu carries
     the authored value/key instead, so the exact edit remains available without
     reintroducing a second visual readout. */
  {
    const fieldMenu = mpage.locator('#preview svg g[data-edit="cardmenu"][data-line="3"] rect[data-hit]');
    await fieldMenu.scrollIntoViewIfNeeded();
    await mpage.waitForTimeout(300);
    const fieldBox = await fieldMenu.boundingBox();
    await mpage.mouse.click(fieldBox.x + 4, fieldBox.y + fieldBox.height / 2);
    await mpage.locator('.eip-pop button', {hasText: 'Edit field…'}).click();
    check('map: coarse menu keeps the authored field editable without a visual readout', await until(async () =>
      (await mpage.locator('.eip-pop').count() === 0 && await mpage.locator('.eip-input').count() === 1 &&
       await mpage.locator('.eip-input').inputValue() === 'watch 5 onboarding sessions')));
    await mpage.keyboard.press('Escape');
    await mpage.waitForTimeout(200);
  }

  /* same off-glyph tap concern as the desktop block above: map's data-hit
     rect is snug around the capsule, so settledTap's centre tap would land
     on the label glyph — scroll-settle, then tap the left padding strip. */
  const mCardBody = mpage.locator('#preview svg g[data-edit="cardmenu"][data-line="3"] rect[data-hit]');
  await mCardBody.scrollIntoViewIfNeeded();
  await mpage.waitForTimeout(300);
  const mCardBox = await mCardBody.boundingBox();
  await mpage.mouse.click(mCardBox.x + 4, mCardBox.y + mCardBox.height / 2);
  check('map narrow: tap opens the card menu', await until(async () => (await mpage.locator('.eip-pop').count() === 1)));
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Rename…'}));
  check('map narrow: menu Rename opens the input', await until(async () => (await mpage.locator('.eip-input').count() === 1)));

  const ib = await mpage.locator('.eip-input').boundingBox();
  await mpage.touchscreen.tap(ib.x + ib.width / 2, ib.y + ib.height / 2);
  check('map narrow: a touch INTO the input does not dismiss it (away-listener leak)', await until(async () => (await mpage.locator('.eip-input').count() === 1)));

  await mpage.locator('.eip-input').fill('Reading sessions get shorter');
  await mpage.keyboard.press('Enter');
  check('map narrow: commit lands after the away-tap proof', await until(async () => ((await mpage.evaluate(() => localStorage.getItem('map-src'))).includes('Reading sessions get shorter'))));
  check('map narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}

/* Map's Field contract keeps destructive controls out of the resting artefact.
   A coarse item tap opens its one contextual menu; the menu owns Remove and Undo
   restores the authored line. The standalone ['×'] cycle-popover is proved on
   timeline-tablet below. */
if(scope.wants("map")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const p = await mctx.newPage();
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/map/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Assumption map'}).click();
  await p.waitForTimeout(700);
  const baseline = await sourceBaseline(p, 'map-src');
  check('phone map: Field keeps destructive remove marks out of the resting map',
    (await p.locator('[data-edit="removeitem"]').count()) === 0);
  await settledTap(p, p.locator('#preview svg g[data-edit="cardmenu"] rect[data-hit]').first());
  check('phone map: item tap opens the one contextual MENU (not a silent removal)', await until(async () => (await p.locator('.eip-pop').count() === 1 &&
    await p.locator('.eip-pop button', {hasText: 'Rename…'}).count() === 1 &&
    await p.locator('.eip-pop button.danger', {hasText: 'Remove'}).count() === 1)));
  check('phone map: doc text UNCHANGED while the menu is open',
    (await sourceBaseline(p, 'map-src')) === baseline);
  await p.locator('.eip-pop button.danger', {hasText: 'Remove'}).click();
  const removed = await untilValue(() => p.evaluate(() => localStorage.getItem('map-src')),
  removed => (removed !== baseline &&
    removed.split('\n').length === baseline.split('\n').length - 1));
  check('phone map: the menu Remove commits the removal', removed !== baseline &&
    removed.split('\n').length === baseline.split('\n').length - 1);
  await settledTap(p, p.locator('.actions .touch-undo'));
  check('phone map: ↶ Undo restores the removed line', await until(async () => ((await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));

  /* Move… (mobile-input map stage): the card menu arms a ONE-SHOT
     tap-the-plane placement — the coarse repositioning path (the fine drag
     needs a mouse). The tap's client coords map through the plane rect's
     live getBoundingClientRect, so the coarse 100% zoom + pan are already
     in the maths; assert the written @ x,y lands within ±2 of the tap. */
  const mHit = p.locator('#preview svg g[data-edit="cardmenu"][data-line="3"] rect[data-hit]');
  await mHit.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const mBox = await mHit.boundingBox();
  await p.mouse.click(mBox.x + 4, mBox.y + mBox.height / 2);
  check('phone map: the card menu offers Move…', await until(async () => (await p.locator('.eip-pop button', {hasText: 'Move…'}).count() === 1)));
  await p.locator('.eip-pop button', {hasText: 'Move…'}).click();
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('phone map: Move… arms the hint (with a Cancel), commits nothing', await until(async () => (await p.locator('.placehint').count() === 1 &&
    await p.locator('.placehint .btn', {hasText: 'Cancel'}).count() === 1 &&
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));
  /* tap a point inside plane ∩ preview clip ∩ viewport (the plane is wider
     than the phone; only the visible part is tappable, as for a real thumb) */
  const plane = await p.locator('#preview svg rect[data-plane]').boundingBox();
  const pvBox = await p.locator('#preview').boundingBox();
  const vp = p.viewportSize();
  const x0 = Math.max(plane.x, pvBox.x, 0) + 12, x1 = Math.min(plane.x + plane.width, pvBox.x + pvBox.width, vp.width) - 12;
  const y0 = Math.max(plane.y, pvBox.y, 0) + 12, y1 = Math.min(plane.y + plane.height, pvBox.y + pvBox.height, vp.height) - 12;
  const tapX = (x0 + x1) / 2, tapY = (y0 + y1) / 2;
  const expX = Math.round((tapX - plane.x) / plane.width * 100);
  const expY = Math.round((1 - (tapY - plane.y) / plane.height) * 100);
  await p.touchscreen.tap(tapX, tapY);
  await p.waitForTimeout(700);
  const mPlaced = (await p.evaluate(() => localStorage.getItem('map-src'))).match(/Readers finish the first book they start @ (\d+),(\d+)/);
  check('phone map: the place-tap writes @ x,y within ±2 of the tapped point',
    mPlaced && Math.abs(+mPlaced[1] - expX) <= 2 && Math.abs(+mPlaced[2] - expY) <= 2);
  check('phone map: placement disarms after the tap', await p.locator('.placehint').count() === 0);
  check('phone map: coarse place does NOT focus the editor (no soft-keyboard jump)',
    await p.evaluate(() => !(document.activeElement && document.activeElement.closest && document.activeElement.closest('.cm-editor'))));
  check('phone map: no page h-scroll while placing',
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await settledTap(p, p.locator('.actions .touch-undo'));
  check('phone map: ↶ Undo reverts the placement', await until(async () => ((await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));

  /* the armed state is escapable (no silent trap): Cancel disarms, no write */
  await mHit.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const mBox2 = await mHit.boundingBox();
  await p.mouse.click(mBox2.x + 4, mBox2.y + mBox2.height / 2);
  await p.locator('.eip-pop button', {hasText: 'Move…'}).click();
  const cBox = await untilValue(() => p.locator('.placehint .btn').boundingBox(),
  cBox => (cBox.height >= 44));
  check('phone map: the hint Cancel is a >=44px target', cBox.height >= 44);
  await p.touchscreen.tap(cBox.x + cBox.width / 2, cBox.y + cBox.height / 2);
  check('phone map: Cancel disarms without a write', await until(async () => (await p.locator('.placehint').count() === 0 &&
    (await p.evaluate(() => localStorage.getItem('map-src'))) === baseline)));

  check('phone map: no console/page errors', errs.length === 0);
  await p.close();
  await mctx.close();
}
