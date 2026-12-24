/* Edit-in-place browser checks: roadmap. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {readFileSync} from 'node:fs';
import {sourceRoundTrip} from '../_source-link.mjs';
import {trackErrors, until, untilValue, sourceBaseline, openExamples, openRoadmapSource} from '../_harness.mjs';
import {scope, BASE, browser, check, undoStep, focusRoadmapSource, roadmapCard, settledTap, tapCardMenu} from './_shared.mjs';

if(scope.wants('roadmap')) await sourceRoundTrip(browser, BASE, 'roadmap', check);

/* ---- roadmap: title edit + status popover ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await openExamples(p); await p.getByRole('button', {name: 'Reading app roadmap'}).click();
  await p.locator('#stylepicker [data-style="grid"]').click();
  await p.waitForTimeout(500);
  /* The flagship is a plain now/next/later doc → the CHART, whose own markup
     this block exercises (the lane×horizon cell-ghost additem, the cell drag,
     a card menu with no Lane… row). Board's edit/drag coverage lives in the
     dedicated board blocks elsewhere in this file. */
  await p.locator('[data-edit="title"][data-raw="Resume where you left off"]').first().click();
  await p.locator('.eip-input').fill('Resume shield');
  await p.keyboard.press('Enter');
  const t = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    t => (t.includes('Resume shield [doing]')));
  check('roadmap: title rename lands', t.includes('Resume shield [doing]'));
  await p.locator('[data-edit="status"][data-raw="risk"]').first().click();
  await p.locator('.eip-pop button', {hasText: 'blocked'}).click();
  const t2 = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    t2 => (t2.includes('[blocked]')));
  check('roadmap: status popover rewrites tag', t2.includes('[blocked]'));

  /* add via the cell ghost */
  await p.locator('[data-edit="additem"][data-lane="Growth"][data-col="Next"]').click();
  await p.locator('.eip-input').fill('EIP suite added');
  await p.keyboard.press('Enter');
  const t3 = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    t3 => (t3.includes('Growth: EIP suite added')));
  check('roadmap: cell ghost adds a lane-prefixed item', t3.includes('Growth: EIP suite added'));
  /* three setup edits (t, t2, t3) landed back to back with no undo between them —
     CodeMirror groups same-source edits dispatched within its newGroupDelay (500ms)
     into ONE undo step. `baseline` below is captured after all three; without a real
     gap here the first round-trip edit could merge backward past it (see the why
     block's identical fix above for the mechanism). */
  await p.waitForTimeout(700);

  /* ---- card menu: tap the card BODY (the invisible data-hit rect, not a
     field) opens the menu; "Resume shield" carries both a note and a status so
     the Edit-note/Status rows aren't vacuous. Each action gets its own round
     trip: commit, assert, ONE Meta+z, assert full revert back to the pre-menu
     baseline before the next action starts clean.

     The card is found by its TITLE, not by a hard-coded data-line: srcLine is a
     property of the shipped example, and pinning it here means any edit to that
     example (adding `headline:` did exactly this) breaks the suite for reasons
     that have nothing to do with edit-in-place. ---- */
  const lineOfCard = async title => roadmapCard(p, title).getAttribute('data-line');
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  /* tap the top-left padding sliver, not the rect centre: the card paints its
     title/note/status text over the hit rect, and Playwright's default .click()
     targets the centre — on Linux (subtly different font metrics) that lands on
     the text element and the menu never opens. Same fix the why suite uses. */
  const tapCard = async title => {
    const line = await lineOfCard(title);
    await tapCardMenu(p, cardBody(line), line);
  };
  const baseline = await sourceBaseline(p, 'roadmap-src');
  const undo = () => undoStep(p, () => focusRoadmapSource(p));

  await tapCard("Resume shield");
  check('roadmap: card body tap opens the menu with the expected rows', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Show in source|Edit note…|Status…|Needs…|Fixed date…|Owner…|Key…|Condition…|Move to…|Plan this item|Inspect item|Remove item')));

  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('roadmap: menu Rename opens the title input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Resume shield')));
  await p.locator('.eip-input').fill('Resume anchor');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRename => (tRename.includes('Resume anchor [doing]') && !tRename.includes('Resume shield')));
  check('roadmap: menu Rename commits the new title', tRename.includes('Resume anchor [doing]') && !tRename.includes('Resume shield'));
  await undo();
  check('roadmap: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  await tapCard("Resume shield");
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('roadmap: menu Status opens the status options popover', await until(async () => (await p.locator('.eip-pop button', {hasText: 'blocked'}).count() === 1)));
  await p.locator('.eip-pop button', {hasText: 'blocked'}).click();
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tStatus => (tStatus.includes('Resume shield [blocked]')));
  check('roadmap: menu Status pick commits the new status', tStatus.includes('Resume shield [blocked]'));
  await undo();
  check('roadmap: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  /* Move to… row: a sub-popover lists the model's horizons (current one
     marked `on`); picking a different one is the phone replacement for
     dragging the card across columns — same undo/round-trip contract as
     every other menu row. */
  await tapCard("Resume shield");
  await p.locator('.eip-pop button', {hasText: 'Move to…'}).click();
  check('roadmap: Move to… submenu lists the model’s horizons', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Now|Next|Later')));
  check('roadmap: Move to… marks the item’s current horizon',
    (await p.locator('.eip-pop button.on').innerText()) === 'Now');
  await p.locator('.eip-pop button', {hasText: 'Next'}).click();
  const tMove = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tMove => (tMove.indexOf('Resume shield [doing]') > tMove.indexOf('NEXT') && tMove.indexOf('NEXT') > tMove.indexOf('NOW')));
  check('roadmap: Move to… Next relocates the item into the NEXT section',
    tMove.indexOf('Resume shield [doing]') > tMove.indexOf('NEXT') && tMove.indexOf('NEXT') > tMove.indexOf('NOW'));
  await undo();
  check('roadmap: one undo restores the pre-move baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  await tapCard("Resume shield");
  await p.locator('.eip-pop button.danger', {hasText: 'Remove item'}).click();
  await p.waitForTimeout(600);
  const tRemove = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('roadmap: menu Remove drops the card', !tRemove.includes('Resume shield'));
  await undo();
  check('roadmap: one undo restores the removed card', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  /* Start the drag proof from the complete fixture again. The menu cases above
     deliberately exercise a sequence of text transactions; drag only needs the
     chart's own lane×horizon geometry, so it should not inherit their layout
     history. */
  await focusRoadmapSource(p);
  await openExamples(p); await p.getByRole('button', {name: 'Reading app roadmap'}).click();
  await p.locator('#stylepicker [data-style="grid"]').click();
  await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    t => (t.includes('Platform: Sync engine rewrite') && t.includes('Growth: Home-screen widget gallery')));
  await until(async () => (await roadmapCard(p, 'Resume where you left off').count()) === 1);

  /* real mouse drag: "Sync engine rewrite" (Platform/Now) dropped into
     Platform/Next moves it (byte-preserved line, relocated after the NEXT
     header) and must NOT leave a card menu open (proves suppressClick).
  Resolved by title, not by srcLine — see lineOfCard above. */
  await p.locator('#railtab').click();
  await p.waitForTimeout(300); // source drawer transition changes drag coordinates
  await cardBody(await lineOfCard('Sync engine rewrite')).scrollIntoViewIfNeeded();
  await p.waitForTimeout(150); // native scroll must finish before the raw pointer gesture
  const dragSrc = await cardBody(await lineOfCard('Sync engine rewrite')).boundingBox();
  const dragDst = await p.locator('#preview svg rect[data-cell="1|Platform"]').boundingBox();
  const dragStart = {x: dragSrc.x + dragSrc.width / 2, y: dragSrc.y + 10};
  const dragEnd = {x: dragDst.x + dragDst.width / 2, y: dragDst.y + dragDst.height / 2};
  await p.mouse.move(dragStart.x, dragStart.y);
  await p.mouse.down();
  for(let i = 1; i <= 8; i++)
    await p.mouse.move(dragStart.x + (dragEnd.x - dragStart.x) * i / 8,
      dragStart.y + (dragEnd.y - dragStart.y) * i / 8);
  await p.mouse.up();
  const tDrag = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tDrag => (tDrag.indexOf('Sync engine rewrite') > tDrag.indexOf('NEXT')));
  check('roadmap: real drag moves the card into the NEXT section',
    tDrag.indexOf('Sync engine rewrite') > tDrag.indexOf('NEXT'));
  check('roadmap: drag does not open the card menu', await p.locator('.eip-pop').count() === 0);

  check('roadmap: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: Status…/Edit note… on a CHART item with neither set yet (the
   unset-edit fix batch, Part 1) — the chart renderer (roadmap/render.js)
   emits NO inline data-edit="status"/"note" target at all for a status-less/
   note-less card (unlike register/board/focus, which always emit an
   empty-raw target for these fields — see the narrow-register block below),
   so both rows used to resolve to nothing. They now fall back to the shared
   card-menu trigger (assets/edit-in-place.js's opens-row fallback) and open
   the real picker/input instead. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await openExamples(p); await p.getByRole('button', {name: 'Reading app roadmap'}).click();
  await p.locator('#stylepicker [data-style="grid"]').click();
  await p.waitForTimeout(500);

  const title = 'Home-screen widget gallery';   // NEXT/Growth: shipped with no status, no note
  const lineOfCard = async t => p.locator('#preview svg [data-edit="title"][data-raw="' + t + '"]')
    .first().getAttribute('data-line');
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tapCard = async t => {
    const line = await lineOfCard(t);
    await tapCardMenu(p, cardBody(line), line);
  };
  const line = await lineOfCard(title);
  check('roadmap: the chart renders neither a status nor a note target for this item',
    (await p.locator('#preview svg [data-edit="status"][data-line="' + line + '"]').count()) === 0 &&
    (await p.locator('#preview svg [data-edit="note"][data-line="' + line + '"]').count()) === 0);

  const baseline = await sourceBaseline(p, 'roadmap-src');
  const undo = () => undoStep(p, () => focusRoadmapSource(p));

  // (a) Status… — must open the real options picker, never silence
  await tapCard(title);
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('roadmap: Status… on an unset item opens the status picker (not silence)', await until(async () => (await p.locator('.eip-pop button', {hasText: 'doing'}).count() === 1)));
  await p.locator('.eip-pop button', {hasText: 'doing'}).click();
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tStatus => (tStatus.includes(title + ' [doing]')));
  check('roadmap: picking a status writes the bracket tag onto the item’s own line',
    tStatus.includes(title + ' [doing]'));
  await undo();
  check('roadmap: one undo reverts the status-set edit', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // (b) Edit note… — must open an empty input, never silence
  await tapCard(title);
  await p.locator('.eip-pop button', {hasText: 'Edit note…'}).click();
  check('roadmap: Edit note… on an unset item opens an EMPTY input (not silence)', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('now shipping in beta');
  await p.keyboard.press('Enter');
  const tNote = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tNote => (tNote.includes(title + ' -- now shipping in beta')));
  check('roadmap: the typed note lands as " -- note" on the item’s own line',
    tNote.includes(title + ' -- now shipping in beta'));
  await undo();
  check('roadmap: one undo reverts the note-set edit', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  check('roadmap unset-status/note: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: "Runs until…" — the coarse-pointer half of the edge drag
   (Task 9). Same submenu machinery as "Move to…": picking a column commits
   the same setSpan text rewrite a right-edge drag would. The row must appear
   ONLY on a time axis and only when there's more than one column to choose
   from — on a now/next/later doc it must not appear at all. Cards resolved
   by TITLE, never by data-line (see the desktop block above). ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: quarterly from Q3 2026 x4\nQ3 2026\n' +
    'Core: Sync engine rewrite [doing] x2\n');
  await p.waitForTimeout(700);

  const lineOfCard = async title => roadmapCard(p, title).getAttribute('data-line');
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  /* the top-left padding sliver the other blocks tap is INSIDE the left-edge
     span handle on a spanning card (Task 8's data-span-edge rects paint last,
     so they sit on top of the card body in their ~12px bands at each end) —
     tap the horizontal centre near the top instead, clear of both handles. */
  const tapCard = async title => {
    await tapCardMenu(p, cardBody(await lineOfCard(title)), await lineOfCard(title));
  };

  await tapCard('Sync engine rewrite');
  check('roadmap: the card menu offers Runs until… on a time axis', await until(async () => (await p.locator('.eip-pop button', {hasText: 'Runs until…'}).count() === 1)));

  await p.locator('.eip-pop button', {hasText: 'Runs until…'}).click();
  check('roadmap: Runs until… lists this item’s start column through the board’s last', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Q3 2026|Q4 2026|Q1 2027|Q2 2027')));
  check('roadmap: Runs until… marks the current end',
    (await p.locator('.eip-pop button.on').innerText()) === 'Q4 2026');

  // pick the THIRD column (Q1 2027) — commits x3
  await p.locator('.eip-pop button', {hasText: 'Q1 2027'}).click();
  const src = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    src => (/Sync engine rewrite \[doing\] x3/.test(src)));
  check('roadmap: Runs until… picking the third column commits x3 into the source',
    /Sync engine rewrite \[doing\] x3/.test(src));

  /* An item running PAST the board has no row for its true end, so NOTHING may be
     marked current — an `on` row is still clickable, and tapping the row the menu
     itself calls "current" would commit the last visible column as the end and
     silently shorten the work. x6 on a 4-column board must not become x4. */
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('horizons: quarterly from Q3 2026 x4\nQ3 2026\nCore: Big programme x6\n');
  await p.waitForTimeout(700);
  await tapCard('Big programme');
  await p.locator('.eip-pop button', {hasText: 'Runs until…'}).click();
  await p.waitForTimeout(200);
  check('roadmap: an off-board span marks NO row as current (its true end is not on the list)',
    await p.locator('.eip-pop button.on').count() === 0);
  await p.locator('.eip-pop button', {hasText: 'Q2 2027'}).click();   // the last visible column
  const offSrc = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    offSrc => (/Big programme x4/.test(offSrc)));
  check('roadmap: picking the last visible column on an off-board span is an explicit choice (x4), not a silent truncation of x6',
    /Big programme x4/.test(offSrc));

  // now/next/later doc: NOT a time axis — the row must not appear at all
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Sync engine rewrite [doing]\n');
  await p.waitForTimeout(700);
  await tapCard('Sync engine rewrite');
  await p.waitForTimeout(200);
  check('roadmap: no Runs until… without a time axis',
    await p.locator('.eip-pop button', {hasText: 'Runs until…'}).count() === 0);

  check('roadmap: no console/page errors (Runs until…)', errs.length === 0);
  await p.close();
}

/* ---- roadmap: conditional bets — Resolve…/Condition…/What-if… menu rows
   (A5). A dedicated bets doc: "Ship reminders" declares the bet, "Fallback
   plan" is its [unless] rider (drops once the bet WINS), "Depends on it" is
   its [if] rider, "Unrelated item" carries no bet/cond (the Condition… target
   for a fresh set). Cards resolved by TITLE (see the desktop block above). ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Ship reminders [bet: reminders]\n' +
    'Growth: Fallback plan [unless reminders]\nPlatform: Unrelated item\n' +
    'NEXT\nCore: Depends on it [if reminders]\n');
  await p.waitForTimeout(700);

  const lineOfCard = async title => roadmapCard(p, title).getAttribute('data-line');
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tapCard = async title => {
    const line = await lineOfCard(title);
    await tapCardMenu(p, cardBody(line), line);
  };
  const baseline = await sourceBaseline(p, 'roadmap-src');
  const undo = () => undoStep(p, () => focusRoadmapSource(p));

  // ---- Resolve… ----
  await tapCard('Ship reminders');
  check('roadmap: a bet item’s menu offers Resolve… but no "unresolve" while unresolved', await until(async () => ((await p.locator('.eip-pop button', {hasText: 'Resolve…'}).count()) === 1)));
  await p.locator('.eip-pop button', {hasText: 'Resolve…'}).click();
  check('roadmap: Resolve… submenu lists paid off/did not pay off, no reopen row yet', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === "paid off|did not pay off")));
  await p.locator('.eip-pop button', {hasText: /^paid off$/}).click();
  const tWon = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tWon => (tWon.includes('[bet: reminders won]')));
  check('roadmap: Resolve… paid off writes the resolution onto the [bet: …] token',
    tWon.includes('[bet: reminders won]'));
  const svgWon = await p.locator('#preview svg').innerHTML();
  const plainWon = svgWon.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  check('roadmap: resolving paid off drops the [unless] fallback and the board says so',
    /not needed:\s*reminders paid off/.test(plainWon) && plainWon.includes('Fallback plan'));
  /* the "paid off" edit above and "reopen" below are TWO edits with no undo between
     them, and the check just below expects TWO SEPARATE undos to unwind them — so
     they must land in two distinct CodeMirror undo groups, not merge into one (see
     the why/roadmap-setup fixes above for the newGroupDelay mechanism). */
  await p.waitForTimeout(700);

  await tapCard('Ship reminders');
  await p.locator('.eip-pop button', {hasText: 'Resolve…'}).click();
  check('roadmap: Resolve… on a resolved bet offers paid off (marked on)/didn\'t pay off/reopen', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === "paid off|did not pay off|reopen" &&
    (await p.locator('.eip-pop button.on').innerText()) === 'paid off')));
  await p.locator('.eip-pop button', {hasText: 'reopen'}).click();
  const tUnresolved = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tUnresolved => (tUnresolved.includes('[bet: reminders]') && !tUnresolved.includes('won')));
  check('roadmap: Resolve… unresolve clears the outcome, keeping the bare declaration',
    tUnresolved.includes('[bet: reminders]') && !tUnresolved.includes('won'));
  await undo(); await undo();
  check('roadmap: two undos restore the pre-resolve baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- What-if… (view-state only — the text must never change) ----
  await tapCard('Ship reminders');
  check('roadmap: an unresolved bet item’s menu offers the two What if… rows plus clear preview', await until(async () => ((await p.locator('.eip-pop button', {hasText: 'What if:'}).allInnerTexts()).join('|') ===
    "What if: it pays off|What if: it does not pay off" &&
    (await p.locator('.eip-pop button', {hasText: 'clear preview'}).count()) === 1)));
  await p.locator('.eip-pop button', {hasText: 'What if: it pays off'}).click();
  await p.waitForTimeout(400);
  check('roadmap: What if: it pays off does NOT touch the source text', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);
  check('roadmap: What if: it pays off shows the preview chip',
    !(await p.locator('#whatifchip').isHidden()) &&
    (await p.locator('#whatifchip').innerText()).includes('reminders') &&
    (await p.locator('#whatifchip').innerText()).includes('pays off'));
  const svgPreview = await p.locator('#preview svg').innerHTML();
  const plainPreview = svgPreview.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  check('roadmap: the previewed world drops the fallback in the LIVE board too, in the open words',
    (await p.locator('#preview svg g[data-world-state="dropped"]', {hasText: 'Fallback plan'}).count()) === 1 && /unless reminders/.test(plainPreview) && !/not needed:/.test(plainPreview));

  await tapCard('Ship reminders');
  check('roadmap: the "pays off" row now reads on', await until(async () => ((await p.locator('.eip-pop button', {hasText: 'What if: it pays off'}).getAttribute('class') || '').includes('on'))));
  await p.locator('.eip-pop button', {hasText: 'clear preview'}).click();
  await p.waitForTimeout(400);
  check('roadmap: clear preview hides the chip and restores the text world', await p.locator('#whatifchip').isHidden());
  check('roadmap: no source text ever changed across the what-if flow',
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Condition… ----
  await tapCard('Unrelated item');
  check('roadmap: a non-bet item’s menu offers Condition… (≥1 bet declared)', await until(async () => ((await p.locator('.eip-pop button', {hasText: 'Condition…'}).count()) === 1)));
  await p.locator('.eip-pop button', {hasText: 'Condition…'}).click();
  check('roadmap: Condition… lists if/unless for the declared bet, no clear row yet', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'if reminders|unless reminders')));
  await p.locator('.eip-pop button', {hasText: 'if reminders'}).click();
  const tCond = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tCond => (tCond.includes('Unrelated item [if reminders]')));
  check('roadmap: picking "if reminders" writes the condition token onto the item’s own line',
    tCond.includes('Unrelated item [if reminders]'));
  /* tCond and tClear below are two edits with no undo between them, and the checks
     after tClear expect TWO SEPARATE undos to unwind them one at a time — same
     newGroupDelay hazard as the resolve/reopen pair above. */
  await p.waitForTimeout(700);

  await tapCard('Unrelated item');
  await p.locator('.eip-pop button', {hasText: 'Condition…'}).click();
  check('roadmap: Condition… now marks "if reminders" on and offers "clear condition"', await until(async () => ((await p.locator('.eip-pop button.on').innerText()) === 'if reminders' &&
    (await p.locator('.eip-pop button', {hasText: 'clear condition'}).count()) === 1)));
  await p.locator('.eip-pop button', {hasText: 'clear condition'}).click();
  const tClear = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tClear => (tClear.includes('Unrelated item\n') || /Unrelated item\s*$/m.test(tClear)));
  check('roadmap: clear condition removes the token', tClear.includes('Unrelated item\n') || /Unrelated item\s*$/m.test(tClear));
  await undo();
  check('roadmap: one undo restores the just-cleared condition', (await p.evaluate(() => localStorage.getItem('roadmap-src'))).includes('Unrelated item [if reminders]'));
  await undo();
  check('roadmap: a second undo restores the pre-condition baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  check('roadmap conditional bets: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: conditional bets, additions (test-quality audit 2026-08-09) —
   exports ignore an active preview, the chip's full contract (a11y role,
   copy, multi-bet listing, reset clears everything), keyboard cycling
   surviving a repaint with no re-tabbing (F3 regression), and the menu rows'
   NEGATIVE cases (no Condition… with zero bets declared anywhere; no
   Resolve…/What-if… on an item that carries no bet of its own). Same doc
   shape as the block above, but with a SECOND bet so the chip's multi-
   preview listing has something real to list. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Ship reminders [bet: reminders]\n' +
    'Growth: Fallback plan [unless reminders]\nPlatform: Unrelated item\n' +
    'NEXT\nCore: Depends on it [if reminders]\nCore: Second bet [bet: launch]\n' +
    'Core: Launch rider [if launch]\n');
  await p.waitForTimeout(700);

  const lineOfCard = async title => roadmapCard(p, title).getAttribute('data-line');
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tapCard = async title => {
    const line = await lineOfCard(title);
    const body = cardBody(line);
    await body.scrollIntoViewIfNeeded();   // the Export disclosure can leave the page scrolled
    await tapCardMenu(p, body, line);
  };

  // ---- (a) exports ignore an active preview: the download/copy path reads
  // `model`, never the previewed `projected` — arm a what-if, then pull the
  // REAL SVG through the page's own Download SVG button and prove it still
  // states the true unresolved fork (both branch tags), never the preview's
  // dropped-looking world. ----
  await tapCard('Ship reminders');
  await p.locator('.eip-pop button', {hasText: 'What if: it pays off'}).click();
  await p.waitForTimeout(400);
  check('exports-ignore-preview: the chip confirms a preview really is active first',
    !(await p.locator('#whatifchip').isHidden()));
  await p.locator('details:has(summary:text("Export"))').first().locator('summary').click();
  await p.waitForTimeout(150);
  const [dl] = await Promise.all([
    p.waitForEvent('download', {timeout: 8000}),
    p.locator('#dlsvg').click(),
  ]);
  const exportedSvg = readFileSync(await dl.path(), 'utf8');
  check('exports-ignore-preview: the downloaded SVG carries BOTH branch tags (the true open fork)',
    exportedSvg.includes('if reminders') && exportedSvg.includes('unless reminders'));
  check('exports-ignore-preview: the downloaded SVG carries no preview-only dropped state',
    !exportedSvg.includes('not needed:'));
  await p.locator('details:has(summary:text("Export"))').first().locator('summary').click();   // close it — it sits over the canvas at this viewport
  check('chip: role="status" so a world flip is announced to assistive tech', await until(async () => ((await p.locator('#whatifchip').getAttribute('role')) === 'status')));
  check('chip: carries the fixed "exports show all paths" reassurance',
    (await p.locator('#whatifchip').innerText()).includes('Exports show all paths'));
  await tapCard('Second bet');
  await p.locator('.eip-pop button', {hasText: 'What if: it does not pay off'}).click();
  const chipText = await untilValue(() => p.locator('#whatifchip').innerText(),
    chipText => (chipText.includes('reminders') && chipText.includes('pays off') &&
    chipText.includes('launch') && chipText.includes('does not pay off')));
  check('chip: lists every armed preview, not just the most recent',
    chipText.includes('reminders') && chipText.includes('pays off') &&
    chipText.includes('launch') && chipText.includes('does not pay off'));
  await p.locator('#whatifchip button', {hasText: 'reset'}).click();
  await p.waitForTimeout(400);
  check('chip: reset hides the chip', await p.locator('#whatifchip').isHidden());
  await tapCard('Ship reminders');
  await p.waitForTimeout(200);
  check('chip: reset actually cleared BOTH bets\' previews, not just one — "pays off" no longer marked on',
    !((await p.locator('.eip-pop button', {hasText: 'What if: it pays off'}).getAttribute('class') || '').includes('on')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  await tapCard('Second bet');
  await p.waitForTimeout(200);
  check('chip: reset cleared the SECOND bet\'s preview too — "it doesn\'t" no longer marked on',
    !((await p.locator('.eip-pop button', {hasText: 'What if: it does not pay off'}).getAttribute('class') || '').includes('on')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);

  // ---- (c) keyboard: focus the capsule's what-if hit rect once, then
  // Enter×3 cycles unresolved→won→lost→unresolved with focus staying on the
  // SAME rect throughout — no re-tabbing (F3 regression guard). ----
  const wi = p.locator("#preview svg rect[data-whatif='reminders']").first();
  await wi.focus();
  check('keyboard: the what-if rect is the focused element after Tab-equivalent focus',
    await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-whatif')) === 'reminders');
  await p.keyboard.press('Enter');
  check('keyboard Enter #1: cycles to "pays off" and the chip says so', await until(async () => ((await p.locator('#whatifchip').innerText()).includes('pays off'))));
  check('keyboard Enter #1: focus survived the repaint, still on the SAME rect (no re-tab)',
    await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-whatif')) === 'reminders');
  await p.keyboard.press('Enter');
  check('keyboard Enter #2: cycles to "does not pay off"', await until(async () => ((await p.locator('#whatifchip').innerText()).includes('does not pay off'))));
  check('keyboard Enter #2: focus still on the same rect',
    await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-whatif')) === 'reminders');
  await p.keyboard.press('Enter');
  check('keyboard Enter #3: cycles back to cleared (chip hides, or drops "reminders" from its listing)', await until(async () => ((await p.locator('#whatifchip').isHidden()) || !(await p.locator('#whatifchip').innerText()).includes('reminders'))));
  check('keyboard Enter #3: focus still on the same rect after a full cycle, no Tab needed at any step',
    await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-whatif')) === 'reminders');

  // ---- (d) menu negatives ----
  // no bets declared anywhere → no Condition… row on ANY item.
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Plain item\nNEXT\nCore: Another one\n');
  await p.waitForTimeout(700);
  await tapCard('Plain item');
  await p.waitForTimeout(200);
  check('menu negative: zero bets declared anywhere → no Condition… row',
    (await p.locator('.eip-pop button', {hasText: 'Condition…'}).count()) === 0);
  check('menu negative: zero bets declared → no Resolve… row either',
    (await p.locator('.eip-pop button', {hasText: 'Resolve…'}).count()) === 0);
  await p.keyboard.press('Escape');

  // a doc WITH a bet, but tapping the item that carries neither bet nor
  // cond of its own → Resolve…/What-if… absent (those are bet-item-only),
  // Condition… present (≥1 bet exists elsewhere to condition on).
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Ship reminders [bet: reminders]\nGrowth: Plain neighbour\n');
  await p.waitForTimeout(700);
  await tapCard('Plain neighbour');
  await p.waitForTimeout(200);
  check('menu negative: a non-bet item never offers Resolve…',
    (await p.locator('.eip-pop button', {hasText: 'Resolve…'}).count()) === 0);
  check('menu negative: a non-bet item never offers What if…',
    (await p.locator('.eip-pop button', {hasText: 'What if:'}).count()) === 0);
  check('menu positive (contrast): the SAME non-bet item DOES offer Condition… once a bet exists elsewhere',
    (await p.locator('.eip-pop button', {hasText: 'Condition…'}).count()) === 1);

  check('roadmap conditional bets (additions): no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: REGISTER — inline cell edits (title/lane/note/status), the
   headerless-horizon "+add" fix (A4), and the coarse-pointer Lane… menu row
   (A10). A dedicated quarterly doc: the xN token exercises addNote's
   after-the-token ordering (A1's regression guard) and the time axis means
   "Runs until…" sits in the menu alongside Lane… — both accounted for below.
   Q4 2026 carries a written header with no items (a legitimate Move to…
   target); Q1 2027 carries NO header anywhere in the source — the headerless
   case A4 fixes. Rows resolved by TITLE, never data-line (see the desktop
   block above). Each action gets its own round trip: commit, assert, ONE
   Meta+z, assert full revert to the pre-menu baseline before the next action
   starts clean. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'title: Register test\n' +
    'style: register\n' +
    'horizons: quarterly from Q3 2026 x4\n' +
    '\n' +
    'Q3 2026\n' +
    'Core: Rename target\n' +
    'Lane-less target\n' +
    'Core: Note-less target\n' +
    'Core: Spanning target x2\n' +
    'Core: Status-less target\n' +
    '\n' +
    'Q4 2026\n');
  await p.waitForTimeout(700);

  const rowOf = title => roadmapCard(p, title);
  /* tap the top-left padding sliver, not the rect centre: the row paints its
     title/lane/status/note text over the hit rect, and a centred click can
     land on that text instead (same fix the chart block above uses). */
  const tapCard = async title => {
    await tapCardMenu(p, rowOf(title).locator('rect[data-hit]'));
  };
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const baseline = await sourceBaseline(p, 'roadmap-src');

  // ---- rename via the title cell ----
  await p.locator('[data-edit=\"title\"][data-raw=\"Rename target\"]').first().click();
  await p.locator('.eip-input').fill('Renamed OK');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRename => (tRename.includes('Core: Renamed OK') && !tRename.includes('Rename target')));
  check('register: title-cell rename lands in the source',
    tRename.includes('Core: Renamed OK') && !tRename.includes('Rename target'));
  await undo();
  check('register: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- add a lane to a laneless row (setLane) ----
  await tapCard('Lane-less target');
  await p.getByRole('menuitem',{name:'Lane…',exact:true}).click();
  await p.locator('.eip-input').fill('Growth');
  await p.keyboard.press('Enter');
  const tLane = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tLane => (tLane.includes('Growth: Lane-less target')));
  check('register: lane-cell edit adds "Lane: " to a laneless row', tLane.includes('Growth: Lane-less target'));
  await undo();
  check('register: one undo restores the pre-lane baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- add a note through the quiet row menu (addNote) ----
  await tapCard('Note-less target');
  await p.locator('.eip-pop button', {hasText: 'Edit note…'}).click();
  await p.locator('.eip-input').fill('first note');
  await p.keyboard.press('Enter');
  const tNote = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tNote => (tNote.includes('Core: Note-less target -- first note')));
  check('register: Edit note… adds " -- " to a note-less row', tNote.includes('Core: Note-less target -- first note'));
  await undo();
  check('register: one undo restores the pre-note baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- add a note to a row carrying an xN span: the note must land AFTER
  // the token (A1's regression guard — the bug it guards against would have
  // produced "Spanning target -- keeps span x2", silently destroying the span) ----
  await tapCard('Spanning target');
  await p.locator('.eip-pop button', {hasText: 'Edit note…'}).click();
  await p.locator('.eip-input').fill('keeps span');
  await p.keyboard.press('Enter');
  const tSpanNote = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tSpanNote => (/Core: Spanning target x2 -- keeps span/.test(tSpanNote)));
  check('register: note on a spanning row lands AFTER xN, preserving the span (A1 regression guard)',
    /Core: Spanning target x2 -- keeps span/.test(tSpanNote));
  await undo();
  check('register: one undo restores the pre-span-note baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- set a status through the quiet row menu (addStatus) ----
  await tapCard('Status-less target');
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  await p.locator('.eip-pop button', {hasText: 'risk'}).click();
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tStatus => (tStatus.includes('Core: Status-less target [risk]')));
  check('register: Status… adds "[status]" to a status-less row', tStatus.includes('Core: Status-less target [risk]'));
  await undo();
  check('register: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- change horizon via the row menu "Move to…" ----
  await tapCard('Rename target');
  await p.locator('.eip-pop button', {hasText: 'Move to…'}).click();
  check('register: Move to… submenu lists the model’s horizons', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Q3 2026|Q4 2026|Q1 2027|Q2 2027')));
  await p.locator('.eip-pop button', {hasText: 'Q4 2026'}).click();
  const tMove = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tMove => (tMove.indexOf('Rename target') > tMove.indexOf('Q4 2026') && tMove.indexOf('Q4 2026') > tMove.indexOf('Q3 2026')));
  check('register: Move to… relocates the row into the target horizon',
    tMove.indexOf('Rename target') > tMove.indexOf('Q4 2026') && tMove.indexOf('Q4 2026') > tMove.indexOf('Q3 2026'));
  await undo();
  check('register: one undo restores the pre-move baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Move to… an EMPTY, HEADERLESS horizon: Q1 2027 has no header line
  // anywhere in the source (same shape A4 fixed for "+add", now fixed for the
  // move path too — moveHorizon ensures the header before delegating to
  // moveItem). Pre-fix this was a SILENT no-op: the popover closed as though
  // it worked and the source was untouched — proven here by asserting the row
  // actually leaves Q3 2026 and lands under Q1 2027, not just "no crash" ----
  const preMoveEmpty = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register: baseline is restored and Q1 2027 has no literal header yet',
    preMoveEmpty === baseline && !preMoveEmpty.includes('Q1 2027'));
  await tapCard('Rename target');
  await p.locator('.eip-pop button', {hasText: 'Move to…'}).click();
  await p.locator('.eip-pop button', {hasText: 'Q1 2027'}).click();
  const tMoveEmpty = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tMoveEmpty => (/Q1 2027\s*\nCore: Rename target/.test(tMoveEmpty)));
  check('register: Move to… a headerless horizon creates the header and relocates the row (not a silent no-op)',
    /Q1 2027\s*\nCore: Rename target/.test(tMoveEmpty));
  const movedRow = await rowOf('Rename target').innerHTML();
  check('register: the moved row is grouped under Q1 2027 in the rendered table, not left under Q3 2026',
    movedRow.includes('Q1 2027') && !movedRow.includes('Q3 2026'));
  await undo();
  check('register: one undo removes BOTH the synthesised header and the move (one transaction)',
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- +add into an EMPTY, HEADERLESS horizon (A4): Q1 2027 has no header
  // line anywhere in the source before this click — the item must land under
  // THAT horizon (proves ensureHorizonHeader ran), not misfiled into Q4 2026
  // (the last WRITTEN header, where the pre-fix bug would silently drop it) ----
  const preAdd = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('register: baseline is restored and the target horizon has no literal header yet',
    preAdd === baseline && !preAdd.includes('Q1 2027'));
  await p.locator('[data-edit="additem"][data-col="Q1 2027"]').click();
  await p.locator('.eip-input').fill('New headerless item');
  await p.keyboard.press('Enter');
  const tAdd = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tAdd => (/Q1 2027\s*\nNew headerless item/.test(tAdd)));
  check('register: the missing header is created and the item lands right after it',
    /Q1 2027\s*\nNew headerless item/.test(tAdd));
  const addedRow = await rowOf('New headerless item').innerHTML();
  check('register: the new item is grouped under Q1 2027 in the rendered table, not misfiled into Q4 2026',
    addedRow.includes('Q1 2027') && !addedRow.includes('Q4 2026'));
  await undo();
  check('register: one undo removes BOTH the synthesised header and the item (one transaction)',
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- the Lane… menu row (A10): register only, reachable via the row menu
  // for coarse pointers that reroute in-card field taps ----
  await tapCard('Rename target');
  check('register: the card menu offers a Lane… row', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
      'Rename…|Show in source|Edit note…|Status…|Needs…|Fixed date…|Owner…|Key…|Lane…|Move to…|Runs until…|Plan this item|Inspect item|Remove item')));
  await p.locator('.eip-pop button', {hasText: 'Lane…'}).click();
  check('register: Lane… opens the lane input prefilled with the current lane', await until(async () => (await p.locator('.eip-input').inputValue() === 'Core')));
  await p.locator('.eip-input').fill('Ops');
  await p.keyboard.press('Enter');
  const tMenuLane = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tMenuLane => (tMenuLane.includes('Ops: Rename target') && !tMenuLane.includes('Core: Rename target')));
  check('register: Lane… commits the new lane',
    tMenuLane.includes('Ops: Rename target') && !tMenuLane.includes('Core: Rename target'));
  await undo();
  check('register: one undo restores the pre-Lane-menu baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  check('register: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: BOARD — direct title/lane edits plus quiet menu note/status edits and the
   +add-into-an-EMPTY-HEADERLESS-column path (ensureHorizonHeader), mirroring
   the register block above onto the board's own card markup: paintBoardCard
   emits the same data-edit targets (title/note/lane/status/additem) inside
   the same cardmenu <g> wrapper, so the shared edit-in-place plumbing is what's
   under test here, not new markup. A default now/next/later doc where only
   NOW/NEXT carry a header line — LATER stays headerless, the common real
   shape the code comments call out — so the "+add to Later" click exercises
   ensureHorizonHeader exactly like register's headerless case did. Cards
   resolved by TITLE, never data-line. Each action gets its own round trip:
   commit, assert, ONE Meta+z, assert full revert to the pre-action baseline
   before the next action starts clean. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'title: Board test\n' +
    'style: board\n' +
    '\n' +
    'NOW\n' +
    'Core: Rename target\n' +
    'Lane-less target\n' +
    'Core: Note-less target\n' +
    'Core: Status-less target\n' +
    '\n' +
    'NEXT\n' +
    'Core: Existing next item\n');
  await p.waitForTimeout(700);

  const rowOf = title => roadmapCard(p, title);
  const tapCard = async title => {
    await tapCardMenu(p, rowOf(title).locator('rect[data-hit]'));
  };
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const baseline = await sourceBaseline(p, 'roadmap-src');

  // ---- rename via the card's title field ----
  await p.locator('[data-edit=\"title\"][data-raw=\"Rename target\"]').first().click();
  await p.locator('.eip-input').fill('Renamed OK');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRename => (tRename.includes('Core: Renamed OK') && !tRename.includes('Rename target')));
  check('board: title edit lands in the source',
    tRename.includes('Core: Renamed OK') && !tRename.includes('Rename target'));
  await undo();
  check('board: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- the lane tag on a laneless card (setLane) ----
  await tapCard('Lane-less target');
  await p.getByRole('menuitem',{name:'Lane…',exact:true}).click();
  await p.locator('.eip-input').fill('Growth');
  await p.keyboard.press('Enter');
  const tLane = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tLane => (tLane.includes('Growth: Lane-less target')));
  check('board: lane-tag edit adds "Lane: " to a laneless card', tLane.includes('Growth: Lane-less target'));
  await undo();
  check('board: one undo restores the pre-lane baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Edit note… keeps an empty card free of ghost controls (addNote) ----
  await tapCard('Note-less target');
  await p.locator('.eip-pop button', {hasText: 'Edit note…'}).click();
  await p.locator('.eip-input').fill('first note');
  await p.keyboard.press('Enter');
  const tNote = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tNote => (tNote.includes('Core: Note-less target -- first note')));
  check('board: Edit note… adds " -- " to a note-less card', tNote.includes('Core: Note-less target -- first note'));
  await undo();
  check('board: one undo restores the pre-note baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Status… keeps an empty card free of ghost controls (addStatus) ----
  await tapCard('Status-less target');
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  await p.locator('.eip-pop button', {hasText: 'risk'}).click();
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tStatus => (tStatus.includes('Core: Status-less target [risk]')));
  check('board: Status… adds "[status]" to a status-less card', tStatus.includes('Core: Status-less target [risk]'));
  await undo();
  check('board: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- "＋ add to Later": Later is an EMPTY, HEADERLESS column (no header
  // line anywhere in the source) — proves ensureHorizonHeader is wired into
  // the board's +add path too, not just register's. Pre-fix this would
  // misfile the item into NEXT (the last WRITTEN header) instead of creating
  // Later's header — a silent no-op the same shape A4 fixed. ----
  const preAdd = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('board: baseline is restored and Later has no literal header yet',
    preAdd === baseline && !preAdd.includes('Later'));
  await p.locator('[data-edit="additem"][data-col="Later"]').click();
  await p.locator('.eip-input').fill('New headerless card');
  await p.keyboard.press('Enter');
  const tAdd = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tAdd => (/Later\s*\nNew headerless card/.test(tAdd)));
  check('board: the missing Later header is created and the item lands right after it',
    /Later\s*\nNew headerless card/.test(tAdd));
  check('board: the new item renders as a card, filed under Later (not lost)',
    (await rowOf('New headerless card').count()) === 1);
  await undo();
  check('board: one undo removes BOTH the synthesised header and the item (one transaction)',
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  check('board: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: FOCUS — the live lens (Task 6). A quarterly doc so the rail
   carries a WRITTEN horizon (Q4 2026, with items), a WRITTEN empty horizon
   (Q1 2027, "Nothing scheduled" + add row) and a HEADERLESS horizon (Q2 2027,
   no header line anywhere in the source) — the same headerless-horizon shape
   A4 fixed for register/board, now proven on focus's own +add path. No
   `focus:` key is written, so focusHeroIndex falls back to the first
   NON-EMPTY horizon (Q3 2026) — the hero. Density is Matt's 2026-07-15 call
   (see render-focus.js): the HERO card gets full inline edit targets
   (title/note/status/lane), the RAIL row stays a clean ranked index (rename
   only) with status reachable through a card-menu "Status…" submenu instead.
   Rows/cards resolved by TITLE, never data-line. Each action gets its own
   round trip: commit, assert, ONE Meta+z, assert full revert to the
   pre-action baseline before the next action starts clean. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText(
    'title: Focus test\n' +
    'style: focus\n' +
    'horizons: quarterly from Q3 2026 x4\n' +
    '\n' +
    'Q3 2026\n' +
    'Core: Hero rename target\n' +
    'Lane-less hero target\n' +
    'Core: Note-less hero target\n' +
    'Core: Status-less hero target\n' +
    '\n' +
    'Q4 2026\n' +
    'Core: Rail rename target\n' +
    'Core: Rail status target\n' +
    '\n' +
    'Q1 2027\n');
  await p.waitForTimeout(700);

  const cardOf = title => roadmapCard(p, title);
  const tapCard = async title => {
    await tapCardMenu(p, cardOf(title).locator('rect[data-hit]'));
  };
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const baseline = await sourceBaseline(p, 'roadmap-src');

  // ================= HERO: full inline edit targets =================

  // ---- rename via the hero card's title ----
  await p.locator('[data-edit=\"title\"][data-raw=\"Hero rename target\"]').first().click();
  await p.locator('.eip-input').fill('Hero renamed OK');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRename => (tRename.includes('Core: Hero renamed OK') && !tRename.includes('Hero rename target')));
  check('focus hero: title-cell rename lands in the source',
    tRename.includes('Core: Hero renamed OK') && !tRename.includes('Hero rename target'));
  await undo();
  check('focus hero: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- tap the hero card's lane tag → set a lane (setLane) ----
  await tapCard('Lane-less hero target');
  await p.getByRole('menuitem',{name:'Lane…',exact:true}).click();
  await p.locator('.eip-input').fill('Growth');
  await p.keyboard.press('Enter');
  const tLane = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tLane => (tLane.includes('Growth: Lane-less hero target')));
  check('focus hero: lane-tag edit adds "Lane: " to a laneless hero card', tLane.includes('Growth: Lane-less hero target'));
  await undo();
  check('focus hero: one undo restores the pre-lane baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Edit note… keeps an empty hero free of ghost controls (addNote) ----
  await tapCard('Note-less hero target');
  await p.locator('.eip-pop button', {hasText: 'Edit note…'}).click();
  await p.locator('.eip-input').fill('first note');
  await p.keyboard.press('Enter');
  const tNote = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tNote => (tNote.includes('Core: Note-less hero target -- first note')));
  check('focus hero: Edit note… adds " -- " to a note-less hero card', tNote.includes('Core: Note-less hero target -- first note'));
  await undo();
  check('focus hero: one undo restores the pre-note baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- Status… keeps an empty hero free of ghost controls (addStatus) ----
  await tapCard('Status-less hero target');
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  await p.locator('.eip-pop button', {hasText: 'risk'}).click();
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tStatus => (tStatus.includes('Core: Status-less hero target [risk]')));
  check('focus hero: Status… adds "[status]" to a status-less hero card', tStatus.includes('Core: Status-less hero target [risk]'));
  await undo();
  check('focus hero: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ================= RAIL: clean index (rename only) + Status… submenu =================

  // ---- rename via the rail row's title ----
  await p.locator('[data-edit=\"title\"][data-raw=\"Rail rename target\"]').first().click();
  await p.locator('.eip-input').fill('Rail renamed OK');
  await p.keyboard.press('Enter');
  const tRailRename = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRailRename => (tRailRename.includes('Core: Rail renamed OK') && !tRailRename.includes('Rail rename target')));
  check('focus rail: title-cell rename lands in the source',
    tRailRename.includes('Core: Rail renamed OK') && !tRailRename.includes('Rail rename target'));
  await undo();
  check('focus rail: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- the clean rail: no inline status/lane/note target on a rail row ----
  const railLine = await cardOf('Rail status target').getAttribute('data-line');
  check('focus rail: no inline status target on a rail row (clean index)',
    (await p.locator('[data-line="' + railLine + '"][data-edit="status"]').count()) === 0);
  check('focus rail: an authored lane remains directly editable on desktop',
    (await p.locator('[data-line="' + railLine + '"][data-edit="lane"]').count()) === 1);
  check('focus rail: no inline note target on a rail row (clean index)',
    (await p.locator('[data-line="' + railLine + '"][data-edit="note"]').count()) === 0);

  // ---- the rail row's card menu → Status… submenu → "At risk" (the submenu commit path) ----
  await tapCard('Rail status target');
  check('focus rail: the card menu offers a Status… submenu row (no inline status target to open)', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).includes('Status…'))));
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('focus rail: Status… offers the same four values as other items', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'done|doing|risk|blocked')));
  await p.getByRole('button', {name:'risk',exact:true}).click();
  const tRailStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tRailStatus => (tRailStatus.includes('Core: Rail status target [risk]')));
  check('focus rail: Status… → At risk commits "[risk]" onto the rail item\'s own line (submenu commit path)',
    tRailStatus.includes('Core: Rail status target [risk]'));
  await undo();
  check('focus rail: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ================= LENS: a rail header commits focus: and re-heros =================

  // ---- click a rail header → focus: <horizon> is written, and that horizon's
  // items become hero cards (full inline edit targets, e.g. a "+ note" ghost
  // that a rail row never carries) ----
  check('focus lens: baseline has no focus: key yet', !baseline.includes('focus:'));
  const supportingWidth=(await cardOf('Rail rename target').boundingBox()).width;
  await p.locator('[data-lens="Q4 2026"]').click();
  const tLens = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tLens => (/focus:\s*Q4 2026/.test(tLens)));
  check('focus lens: clicking a rail header writes focus: <horizon>', /focus:\s*Q4 2026/.test(tLens));
  check('focus lens: the newly-focused horizon gains the wider featured composition',
    (await cardOf('Rail rename target').boundingBox()).width > supportingWidth);
  await undo();
  check('focus lens: one undo restores the pre-lens baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- keyboard path: focus (Tab-equivalent) a rail header, then press Enter — same commit ----
  await p.locator('[data-lens="Q1 2027"]').focus();
  await p.keyboard.press('Enter');
  const tLensKb = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tLensKb => (/focus:\s*Q1 2027/.test(tLensKb)));
  check('focus lens: Enter on a focused rail header also commits focus: (keyboard path)',
    /focus:\s*Q1 2027/.test(tLensKb));
  await undo();
  check('focus lens: one undo restores the pre-keyboard-lens baseline', (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  // ---- "＋ add" into a HEADERLESS rail horizon (Q2 2027 has no header line
  // anywhere in the source) — proves ensureHorizonHeader is wired into
  // focus's own +add path too, not just register/board's ----
  const preAdd = await p.evaluate(() => localStorage.getItem('roadmap-src'));
  check('focus rail: baseline is restored and Q2 2027 has no literal header yet',
    preAdd === baseline && !preAdd.includes('Q2 2027'));
  await p.locator('[data-edit="additem"][data-col="Q2 2027"]').click();
  await p.locator('.eip-input').fill('New headerless rail item');
  await p.keyboard.press('Enter');
  const tAdd = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    tAdd => (/Q2 2027\s*\nNew headerless rail item/.test(tAdd)));
  check('focus rail: the missing Q2 2027 header is created and the item lands right after it',
    /Q2 2027\s*\nNew headerless rail item/.test(tAdd));
  check('focus rail: the new item renders as a rail row, filed under Q2 2027 (not lost)',
    (await cardOf('New headerless rail item').count()) === 1);
  await undo();
  check('focus rail: one undo removes BOTH the synthesised header and the item (one transaction)',
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline);

  check('focus: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- roadmap: the Lane… row must NOT appear on a plain now/next/later CHART
   doc (no style: line → the chart, the default working surface). The chart has
   no data-edit="lane" target at all, so an `opens` row there would resolve to
   nothing (A10's negative case). This also guards the default: board-live's
   Lane… row must NOT leak onto a plain doc — it appears only on explicit
   style:board. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('NOW\nCore: Ship it\n');
  await p.waitForTimeout(700);

  const line = await p.locator('#preview svg g[data-edit="cardmenu"]')
    .filter({hasText: 'Ship it'}).first().getAttribute('data-line');
  await tapCardMenu(p, p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]'), line);
  check('roadmap: the Lane… row does not appear on a chart (now/next/later) doc', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Show in source|Edit note…|Status…|Needs…|Fixed date…|Owner…|Key…|Move to…|Plan this item|Inspect item|Remove item')));

  check('roadmap: no console/page errors (chart Lane… absence)', errs.length === 0);
  await p.close();
}

/* ---- roadmap: Needs… on the card menu is a checklist of the other items. One undoable source
   edit writes or removes the [needs: …] tags; references that match nothing are listed with a
   remove control; an item that would close a loop is disabled with the reason; a long list is
   searchable; rows are 44px on a phone. ---- */
if(scope.wants("roadmap")){
  for(const phone of [false, true]){
  const p = await browser.newPage({viewport: phone ? {width: 390, height: 900} : {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const tag = phone ? ' (phone)' : '';
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  const doc = 'NOW\nCore: Sync engine\nNEXT\nCore: Offline downloads [at risk] -- n\n';
  await p.keyboard.insertText(doc);
  await p.waitForTimeout(700);
  const src = () => p.evaluate(() => localStorage.getItem('roadmap-src'));
  const baseline = await untilValue(src, v => v && v.includes('Offline downloads'));
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const setDoc = async text => { await focusRoadmapSource(p); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Delete'); await p.keyboard.insertText(text); await p.waitForTimeout(700); return untilValue(src, v => v && v.includes(text.split('\n')[1].slice(0, 12))); };
  const tap = async (title = 'Offline downloads') => {
    const line = await p.locator('#preview svg g[data-edit="cardmenu"][data-item-title="' + title + '"]').first().getAttribute('data-line');
    await tapCardMenu(p, p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]'), line);
    await p.locator('.eip-pop button', {hasText: 'Needs…'}).click();
    await p.locator('.eip-needs').waitFor();
  };

  // (a) tick: the other item is a row with lane and horizon beneath; ticking writes one tag and the card says what it needs
  await tap();
  check('roadmap: Needs… opens a checklist of the other items' + tag, await until(async () => (await p.locator('.eip-needs button.need-row').allInnerTexts()).join('|').replace(/\s+/g, ' ') === 'Sync engine Core · Now'));
  check('roadmap: no search box on a short list' + tag, await p.locator('.eip-needs input').count() === 0);
  if(phone) check('roadmap: checklist rows are at least 44px tall on a phone', (await p.locator('.eip-needs button.need-row').evaluateAll(els => els.map(e => e.getBoundingClientRect().height))).every(h => h >= 44));
  await p.locator('.eip-needs button.need-row', {hasText: 'Sync engine'}).click();
  const tWrite = await untilValue(src, v => v.includes('[needs: Sync engine]'));
  check('roadmap: ticking writes [needs: …] after the status, before the note' + tag, tWrite.includes('Offline downloads [at risk] [needs: Sync engine] -- n'));
  check('roadmap: the card now says what it needs, and the other says who waits' + tag, await until(async () => {
    const t = await p.locator('#preview svg').textContent();
    return t.includes('needs Sync engine') && t.includes('1 waits on this');
  }));
  await undo();
  check('roadmap: one undo reverts the needs edit' + tag, (await src()) === baseline);

  // (b) untick, and the unresolved reference listed at the top with a remove control
  const withTwo = await setDoc(doc.replace('[at risk]', '[at risk] [needs: Sync engine] [needs: Nothing like it]'));
  await tap();
  check('roadmap: a reference that matches nothing is listed first, with a remove control' + tag, await until(async () => (await p.locator('.eip-needs button.need-row').first().innerText()).includes('Remove “Nothing like it”')));
  check('roadmap: the matched item is ticked' + tag, await p.locator('.eip-needs button.need-row.on', {hasText: 'Sync engine'}).count() === 1);
  await p.locator('.eip-needs button.need-row', {hasText: 'Remove “Nothing like it”'}).click();
  const tRemoved = await untilValue(src, v => !v.includes('Nothing like it'));
  check('roadmap: removing it leaves the other tag and the rest of the line' + tag, tRemoved.includes('[at risk] [needs: Sync engine] -- n'));
  await undo();
  check('roadmap: one undo restores the removed reference' + tag, (await src()) === withTwo);
  await tap();
  await p.locator('.eip-needs button.need-row.on', {hasText: 'Sync engine'}).click();
  const tUnticked = await untilValue(src, v => !v.includes('[needs: Sync engine]'));
  check('roadmap: unticking removes only that tag' + tag, tUnticked.includes('[at risk] [needs: Nothing like it] -- n'));
  await undo();

  // (c) a loop is disabled, with the reason
  await setDoc('NOW\nCore: Sync engine [needs: Offline downloads]\nNEXT\nCore: Offline downloads -- n\n');
  await tap();
  const loopRow = p.locator('.eip-needs button.need-row', {hasText: 'Sync engine'});
  check('roadmap: an item that would close a loop is disabled and says why' + tag, (await loopRow.getAttribute('aria-disabled')) === 'true' && (await loopRow.innerText()).includes('makes a loop'));

  // (d) a long list is searchable
  const many = ['NOW', ...Array.from({length: 9}, (_, i) => 'Lane' + (i % 3) + ': Item number ' + i), 'NEXT', 'Core: Offline downloads -- n', ''].join('\n');
  await setDoc(many);
  await tap();
  check('roadmap: a list of more than eight has a search box' + tag, await p.locator('.eip-needs input[type=search]').count() === 1);
  await p.locator('.eip-needs input').fill('number 7');
  check('roadmap: searching narrows the rows' + tag, await until(async () => (await p.locator('.eip-needs button.need-row:visible').count()) === 1));
  await p.keyboard.press('Escape');
  // (e) the checklist stays open: three ticks in one visit are three undoable edits, focus stays on the row ticked,
  // and Done, Escape or a tap outside closes it
  const three = 'NOW\nCore: Alpha\nCore: Beta\nCore: Gamma\nNEXT\nCore: Offline downloads -- n\n';
  const threeBase = await setDoc(three);
  await tap();
  await p.locator('.eip-needs button.need-row', {hasText: 'Alpha'}).click();
  await untilValue(src, v => v.includes('[needs: Alpha]'));
  check('roadmap: the checklist is still open after a tick' + tag, await p.locator('.eip-needs').count() === 1);
  check('roadmap: the ticked row is marked and keeps focus' + tag, await until(async () => (await p.locator('.eip-needs button.need-row.on', {hasText: 'Alpha'}).count()) === 1 &&
    (await p.evaluate(() => document.activeElement && document.activeElement.textContent.includes('Alpha')))));
  await p.locator('.eip-needs button.need-row', {hasText: 'Gamma'}).click();
  const twoTags = await untilValue(src, v => v.includes('[needs: Gamma]'));
  check('roadmap: a second tick adds to the first, on the same line' + tag, twoTags.includes('Offline downloads [needs: Alpha] [needs: Gamma] -- n'));
  await p.locator('.eip-needs button.need-row.on', {hasText: 'Alpha'}).click();
  const unticked = await untilValue(src, v => !v.includes('[needs: Alpha]'));
  check('roadmap: unticking in the open checklist removes only that tag' + tag, unticked.includes('Offline downloads [needs: Gamma] -- n'));
  await p.locator('.eip-needs button.need-done').click();
  check('roadmap: Done closes the checklist' + tag, await until(async () => (await p.locator('.eip-needs').count()) === 0));
  await undo();
  check('roadmap: one undo reverts one tick, not the whole visit' + tag, await until(async () => (await src()).includes('[needs: Alpha] [needs: Gamma]')));
  await setDoc(three);
  await tap();
  await p.locator('.eip-needs button.need-row', {hasText: 'Beta'}).click();
  await untilValue(src, v => v.includes('[needs: Beta]'));
  await p.keyboard.press('Escape');
  check('roadmap: Escape closes the checklist' + tag, await until(async () => (await p.locator('.eip-needs').count()) === 0));
  await tap();
  await p.mouse.click(5, 5);
  check('roadmap: a tap outside closes the checklist' + tag, await until(async () => (await p.locator('.eip-needs').count()) === 0));
  // (f) an item with a tracker key is ticked in by that key (it survives a rename); one without by its title; unticking removes either
  const keyed = 'NOW\nCore: Alpha [key: LAN-1]\nCore: Beta\nNEXT\nCore: Offline downloads -- n\n';
  const keyedBase = await setDoc(keyed);
  await tap();
  await p.locator('.eip-needs button.need-row', {hasText: 'Alpha'}).click();
  await p.locator('.eip-needs button.need-row', {hasText: 'Beta'}).click();
  const keyedWrite = await untilValue(src, v => v.includes('[needs: Beta]'));
  check('roadmap: Needs… writes the key for a keyed item and the title for the rest' + tag, keyedWrite.includes('Offline downloads [needs: LAN-1] [needs: Beta] -- n'));
  await p.locator('.eip-needs button.need-row.on', {hasText: 'Alpha'}).click();
  const keyedOff = await untilValue(src, v => !v.includes('LAN-1]  ') && !v.includes('[needs: LAN-1]'));
  check('roadmap: unticking a keyed item removes the key form' + tag, keyedOff.includes('Offline downloads [needs: Beta] -- n'));
  await p.keyboard.press('Escape');
  await setDoc(keyedBase);

  // (g) renaming an item rewrites the [needs: …] tags that named it by title, in the same undoable edit; a key reference stays
  const ren = 'NOW\nCore: Alpha [key: LAN-1]\nNEXT\nCore: Offline downloads [needs: Alpha] -- n\nCore: Search [needs: LAN-1]\n';
  const renBase = await setDoc(ren);
  const alphaLine = await p.locator('#preview svg g[data-edit="cardmenu"][data-item-title="Alpha"]').first().getAttribute('data-line');
  await tapCardMenu(p, p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + alphaLine + '"] rect[data-hit]'), alphaLine);
  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  await p.locator('.eip-input').fill('Omega');
  await p.keyboard.press('Enter');
  const renamed = await untilValue(src, v => v.includes('Core: Omega'));
  check('roadmap: renaming an item rewrites the needs that named it by title, and leaves a key reference alone' + tag,
    renamed.includes('Offline downloads [needs: Omega] -- n') && renamed.includes('Search [needs: LAN-1]'));
  check('roadmap: after the rename no dependent is left unresolved' + tag, await p.locator('#warns li').count() === 0);
  await undo();
  check('roadmap: one undo restores the rename and its dependents together' + tag, (await src()) === renBase);
  check('roadmap: no console/page errors (Needs…)' + tag, errs.length === 0);
  await p.close();
  }
}

/* ---- roadmap: Fixed date… on the card menu. Typed any readable way, written back as ISO;
   one undo reverts; empty removes; a value that is not a date is refused and writes nothing. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  const doc = 'NOW\nCore: Sync engine\nNEXT\nCore: Offline downloads [at risk] -- n\n';
  await p.keyboard.insertText(doc);
  await p.waitForTimeout(700);
  const src = () => p.evaluate(() => localStorage.getItem('roadmap-src'));
  const baseline = await untilValue(src, v => v && v.includes('Offline downloads'));
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const tap = async () => {
    const line = await p.locator('#preview svg g[data-edit="cardmenu"]').filter({hasText: 'Offline downloads'}).first().getAttribute('data-line');
    await tapCardMenu(p, p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]'), line);
    await p.locator('.eip-pop button', {hasText: 'Fixed date…'}).click();
  };

  await tap();
  check('roadmap: Fixed date… on an item with none opens an EMPTY input', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('30 Nov 2027');
  await p.keyboard.press('Enter');
  const tWrite = await untilValue(src, v => v.includes('[fixed:'));
  check('roadmap: Fixed date… writes ISO after the status, before the note', tWrite.includes('Offline downloads [at risk] [fixed: 2027-11-30] -- n'));
  check('roadmap: the card now shows the date', await until(async () => (await p.locator('#preview svg').textContent()).includes('Fixed 30 Nov 2027')));
  await undo();
  check('roadmap: one undo reverts the fixed-date edit', (await src()) === baseline);

  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Delete');
  await p.keyboard.insertText(doc.replace('[at risk]', '[at risk] [fixed: 2027-11-30]'));
  await p.waitForTimeout(700);
  const withDate = await untilValue(src, v => v.includes('[fixed: 2027-11-30]'));
  await tap();
  check('roadmap: Fixed date… is prefilled with the written date', await until(async () => (await p.locator('.eip-input').inputValue()) === '2027-11-30'));
  await p.locator('.eip-input').fill('not a date');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  check('roadmap: a value that is not a date writes nothing', (await src()) === withDate);
  await p.keyboard.press('Escape');

  await tap();
  await p.locator('.eip-input').fill('');
  await p.keyboard.press('Enter');
  const tGone = await untilValue(src, v => !v.includes('fixed:'));
  check('roadmap: clearing the field removes the tag and nothing else', tGone === baseline);
  await undo();
  check('roadmap: one undo restores the removed date', (await src()) === withDate);

  check('roadmap: no console/page errors (Fixed date…)', errs.length === 0);
  await p.close();
}

/* ---- roadmap: Owner… and Key… on the card menu, both set where nothing is written yet. One undo each;
   empty removes; a key with a space is refused; the card shows the quiet line and the key links via links:. ---- */
if(scope.wants("roadmap")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  const doc = 'links: https://tracker.example.com/browse/\nNOW\nCore: Sync engine\nNEXT\nCore: Offline downloads [at risk] -- n\n';
  await p.keyboard.insertText(doc);
  await p.waitForTimeout(700);
  const src = () => p.evaluate(() => localStorage.getItem('roadmap-src'));
  const baseline = await untilValue(src, v => v && v.includes('Offline downloads'));
  const undo = () => undoStep(p, () => focusRoadmapSource(p));
  const tap = async row => {
    const line = await p.locator('#preview svg g[data-edit="cardmenu"]').filter({hasText: 'Offline downloads'}).first().getAttribute('data-line');
    await tapCardMenu(p, p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]'), line);
    await p.locator('.eip-pop button', {hasText: row}).click();
  };
  await tap('Owner…');
  check('roadmap: Owner… on an item with none opens an empty input', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('Priya');
  // An edit that makes the card taller resizes the artefact. That resize must not paint it a second time.
  await p.evaluate(() => { window.__paints = 0; new MutationObserver(() => { window.__paints++; }).observe(document.getElementById('preview'), {childList: true}); });
  await p.keyboard.press('Enter');
  const o = await untilValue(src, v => v.includes('[owner:'));
  await p.waitForTimeout(600);
  check('roadmap: an edit that changes the card height paints the artefact once', await p.evaluate(() => window.__paints) === 1);
  check('roadmap: Owner… writes the tag after the status, before the note', o.includes('Offline downloads [at risk] [owner: Priya] -- n'));
  await tap('Key…');
  await p.locator('.eip-input').fill('LAN 1');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  check('roadmap: a key with a space writes nothing', (await src()) === o);
  await p.keyboard.press('Escape');
  await tap('Key…');
  await p.locator('.eip-input').fill('LAN-114');
  await p.keyboard.press('Enter');
  const k = await untilValue(src, v => v.includes('[key: LAN-114]'));
  check('roadmap: Key… writes the tag beside the owner', k.includes('[owner: Priya] [key: LAN-114] -- n'));
  check('roadmap: the card shows the quiet line, and the key links through links:', await until(async () => /LAN-114\s*· Priya/.test(await p.locator('#preview svg').textContent()) &&
    (await p.locator('#preview svg a[href="https://tracker.example.com/browse/LAN-114"]').count()) === 1));
  await tap('Owner…');
  check('roadmap: Owner… is prefilled with the written owner', await until(async () => (await p.locator('.eip-input').inputValue()) === 'Priya'));
  await p.locator('.eip-input').fill('');
  await p.keyboard.press('Enter');
  const gone = await untilValue(src, v => !v.includes('owner:'));
  check('roadmap: clearing Owner… removes the tag and nothing else', gone.includes('Offline downloads [at risk] [key: LAN-114] -- n'));
  await undo(); await undo(); await undo();
  check('roadmap: undo steps back through each edit to the start', await until(async () => (await src()) === baseline));
  check('roadmap: no console/page errors (Owner…, Key…)', errs.length === 0);
  await p.close();
}

/* ---- roadmap: with the rail open in a 600px pane, Spotlight and Register lay themselves out for the pane (the phone's single
   column) and a change paints the artefact ONCE: one character typed in the source, and one step of the window's width. ---- */
if(scope.wants("roadmap")){
  const doc = 'title: Reading app roadmap\nhorizons: quarterly from Q1 2027 x4, Later\nQ1 2027\nPlatform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya]\nSocial: Reading streaks [risk] [key: LAN-152] [owner: Sam]\nQ2 2027\nReading: Offline reading [key: LAN-114] [owner: Sam]\nLater\nPublishers: Publisher data export [key: LAN-120] [owner: Ana] [blocked]\n';
  for(const style of ['focus', 'register', 'board']){
    const p = await browser.newPage({viewport: {width: 1116, height: 900}, reducedMotion: 'reduce'});
    const errs = trackErrors(p);
    await p.goto(BASE.replace('/tree/', '/roadmap/') + '#' + Buffer.from('style: ' + style + '\n' + doc, 'utf8').toString('base64'), {waitUntil: 'networkidle'});
    await focusRoadmapSource(p);
    await p.waitForTimeout(700);
    const paints = async act => {
      await p.evaluate(() => { window.__paints = 0; window.__mo?.disconnect(); window.__mo = new MutationObserver(() => { window.__paints++; }); window.__mo.observe(document.getElementById('preview'), {childList: true}); });
      await act();
      await p.waitForTimeout(900);
      return p.evaluate(() => window.__paints);
    };
    /* a title every view shows (the first horizon with work is the Board's and Spotlight's first screen) gains a letter */
    const typed = await paints(async () => { await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.insertText('style: ' + style + '\n' + doc.replace('Sync engine rewrite', 'Sync engine rewrites')); });
    check('roadmap ' + style + ', rail open, 600px pane: a source edit paints the artefact once (' + typed + ')', typed === 1);
    const resized = await paints(async () => { await p.setViewportSize({width: 1076, height: 900}); });
    check('roadmap ' + style + ', rail open: a 40px change of the window paints the artefact once (' + resized + ')', resized === 1);
    check('roadmap ' + style + ', rail open: the pane does not scroll sideways', await p.evaluate(() => { const pv = document.getElementById('preview'); return pv.scrollWidth - pv.clientWidth <= 1; }));
    check('roadmap ' + style + ', rail open: no console/page errors', errs.length === 0);
    await p.close();
  }
}

/* ---- roadmap: narrow Register preserves its own editing surface. It no
   longer falls back to the generic chart: its lane target remains real, while
   the card menu provides the same action for a concise resting artifact. ---- */
if(scope.wants("roadmap")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const p = await mctx.newPage();
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('style: register\n\nNOW\nShip it\n');
  await p.waitForTimeout(700);

  const line = await p.locator('#preview svg g[data-edit="cardmenu"]')
    .filter({hasText: 'Ship it'}).first().getAttribute('data-line');
  check('roadmap narrow-register: the whole card owns touch editing with its authored lane value',
    (await p.locator('#preview svg [data-edit="lane"][data-line="' + line + '"]').count()) === 0 &&
    await roadmapCard(p,'Ship it').getAttribute('data-lane-raw') === '');

  const cardLocator = p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  await cardLocator.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const cardBox = await cardLocator.boundingBox();
  await tapCardMenu(p, cardBox, line);
  check('roadmap narrow-register: the menu still offers Lane… (the MODEL is register-styled)', await until(async () => (await p.locator('.eip-pop button', {hasText: 'Lane…'}).count() === 1)));

  const baseline = await sourceBaseline(p, 'roadmap-src');
  await p.locator('.eip-pop button', {hasText: 'Lane…'}).click();
  check('roadmap narrow-register: Lane… opens an EMPTY input (not silence)', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('Core');
  await p.keyboard.press('Enter');
  const after = await untilValue(() => p.evaluate(() => localStorage.getItem('roadmap-src')),
    after => (/^Core: Ship it$/m.test(after)));
  check('roadmap narrow-register: commit sets the "Lane: " prefix on the item’s own line', /^Core: Ship it$/m.test(after));
  await focusRoadmapSource(p);
  await p.keyboard.press('ControlOrMeta+z');
  check('roadmap narrow-register: one undo reverts the lane-set edit', await until(async () => ((await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline)));

  check('roadmap narrow-register: no console/page errors', errs.length === 0);
  await mctx.close();
}

/* ---- roadmap narrow (mobile-emulated): card menu away-listener leak proof —
   tap a card, open Rename, then tap INTO the input itself; the popover's
   away-pointerdown listener must not treat that as an outside click ---- */
if(scope.wants("roadmap")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  const merrors = trackErrors(mpage);
  await mpage.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await openRoadmapSource(mpage);
  await openExamples(mpage); await mpage.getByRole('button', {name: 'Reading app roadmap'}).click();
  await mpage.waitForTimeout(600);

  /* coarse menu-first redirect: tap the CENTRE of the title text itself — a
     [data-edit="title"] field that shares the card's own srcLine (unlike
     map's readout panel, which lives elsewhere). Fix 1's data-menu redirect
     must catch that tap on the field and open the card menu instead of the
     title editor (proving the redirect, not just the always-menu top-left
     tap the rest of this block uses). */
  /* resolved from the card's TITLE, not a hard-coded srcLine — see the desktop
     block above: pinning the shipped example's line numbers makes this suite a
     hostage of that example's content. */
  const mLine = await roadmapCard(mpage, 'Resume where you left off').getAttribute('data-line');
  {
    const titleField = roadmapCard(mpage,'Resume where you left off').locator('text').first();
    await titleField.scrollIntoViewIfNeeded();
    await mpage.waitForTimeout(300);
    const titleBox = await titleField.boundingBox();
    await mpage.mouse.click(titleBox.x + titleBox.width / 2, titleBox.y + titleBox.height / 2);
    check('roadmap: a touch on title text opens the whole-card menu', await until(async () => (await mpage.locator('.eip-pop').count() === 1)));
    await mpage.keyboard.press('Escape');
    await mpage.waitForTimeout(200);
  }

  const mCardBody = mpage.locator('#preview svg g[data-edit="cardmenu"][data-line="' + mLine + '"] rect[data-hit]');
  /* tap the top-left padding sliver, not settledTap's centre: the card paints
     its title over the hit rect and the centre lands on that text on Linux (same
     off-glyph concern the map-narrow block below handles manually). */
  await mCardBody.scrollIntoViewIfNeeded();
  await mpage.waitForTimeout(300);
  const mCardBox = await mCardBody.boundingBox();
  await mpage.mouse.click(mCardBox.x + 8, mCardBox.y + 4);
  check('roadmap narrow: tap opens the card menu', await until(async () => (await mpage.locator('.eip-pop').count() === 1)));
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Rename…'}));
  check('roadmap narrow: menu Rename opens the input', await until(async () => (await mpage.locator('.eip-input').count() === 1)));

  const ib = await mpage.locator('.eip-input').boundingBox();
  await mpage.touchscreen.tap(ib.x + ib.width / 2, ib.y + ib.height / 2);
  check('roadmap narrow: a touch INTO the input does not dismiss it (away-listener leak)', await until(async () => (await mpage.locator('.eip-input').count() === 1)));

  await mpage.locator('.eip-input').fill('Resume point');
  await mpage.keyboard.press('Enter');
  check('roadmap narrow: commit lands after the away-tap proof', await until(async () => ((await mpage.evaluate(() => localStorage.getItem('roadmap-src'))).includes('Resume point [doing]'))));
  check('roadmap narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}

/* roadmap at 390: the narrow chart's card menu opens (a sample of the
   narrow-relayout tools keeping their tap-to-edit entry point) */
if(scope.wants("roadmap")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const sliverTap = async (p, loc) => {   // top-left padding sliver — same dodge-the-text trick as the desktop blocks
    await loc.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    const box = await loc.boundingBox();
    await tapCardMenu(p, box);
  };
  const p = await mctx.newPage();
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/roadmap/'), {waitUntil: 'networkidle'});
  await focusRoadmapSource(p);
await openExamples(p); await p.getByRole('button', {name: 'Reading app roadmap'}).click();
await p.locator('#stylepicker [data-style="grid"]').click();
  /* This 700ms settle stays a sleep. Twice now a poll has been put here and twice it
     broke: it must cover the example's text reaching localStorage through the
     editor's debounce AND the narrow chart re-rendering its tap targets, and no
     cheap predicate covers both — polling the source for two equal reads returns
     during the pre-write window, so the baseline captures the PREVIOUS document and
     every check comparing against it fails. The confused predicate this replaced
     (a copy of the check below, requiring a popover not yet opened) only worked by
     accident, because running out its 4000ms ceiling happened to wait long enough. */
  await p.waitForTimeout(700);
  const baseline = await sourceBaseline(p, 'roadmap-src');
  await sliverTap(p, p.locator('#preview svg g[data-edit="cardmenu"] rect[data-hit]').first());
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('phone roadmap: narrow-chart card tap opens the menu, commits nothing', await until(async () => (await p.locator('.eip-pop').count() === 1 &&
    (await p.evaluate(() => localStorage.getItem('roadmap-src'))) === baseline)));
  await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})));
  await p.waitForTimeout(250);
  check('phone roadmap: no console/page errors', errs.length === 0);
  await p.close();
  await mctx.close();
}
