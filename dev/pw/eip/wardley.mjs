/* Edit-in-place browser checks: wardley. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {trackErrors, until, untilValue} from '../_harness.mjs';
import {scope, browser, check, settledTap} from './_shared.mjs';

/* ---- wardley: name edit, stage cycle, drag writes text, vertical no-op ---- */
if(scope.wants("wardley")){
  const wpage = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const werrors = trackErrors(wpage);
  await wpage.goto((process.env.BASE || 'http://localhost:8087') + '/wardley/', {waitUntil: 'networkidle'});
  await wpage.getByRole('button', {name: 'Edit source', exact: true}).click();
  await wpage.waitForTimeout(500);
  const focusWardleySource = async () => {
    if(!(await wpage.locator('.cm-content').isVisible()))
      await wpage.getByRole('button', {name: 'Edit source', exact: true}).click();
    await wpage.locator('.cm-content').click();
  };
  const openWideWardleyMenu = async raw => {
    const menu = wpage.locator('[data-edit="componentmenu"][data-raw="' + raw + '"]').first();
    /* Desktop menus are deliberately quiet while a claim is being read. The
       claim's visible title is the real hover corridor; the ensuing click
       still lands on the isolated 44px menu target, never an invisible live
       plane. The bridge simply keeps the pair's hover envelope continuous. */
    await wpage.locator('[data-title-hit][data-raw="' + raw + '"]').first().hover();
    await menu.click();
  };

  // name edit commits to the editor text and every edge mention
  await wpage.locator('[data-edit="name"][data-raw="Catalogue DB"]').first().click();
  check('wardley: name editor opens prefilled', await until(async () => (await wpage.locator('.eip-input').inputValue() === 'Catalogue DB')));
  await wpage.locator('.eip-input').fill('Postgres');
  await wpage.keyboard.press('Enter');
  const wsrc = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc => (wsrc.includes('Postgres @ commodity') && wsrc.includes('-> Postgres') && !wsrc.includes('Catalogue DB')));
  check('wardley: rename hits declaration + edges', wsrc.includes('Postgres @ commodity') && wsrc.includes('-> Postgres') && !wsrc.includes('Catalogue DB'));

  // stage cycle: click the pill rect steps custom -> product
  // the text element covers the pill centre (that's the name target) — cycle stage from the capsule's edge
  await wpage.locator('rect[data-edit="stage"][data-raw="custom"]').first().click({position: {x: 8, y: 13}});
  const wsrc2 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc2 => (wsrc2.includes('Recommendations @ product')));
  check('wardley: stage cycle writes the next stage word', wsrc2.includes('Recommendations @ product'));

  // real mouse drag writes a numeric position; Cmd+Z restores it
  const pill = wpage.locator('#preview svg g[data-drag="evo"]', {hasText: 'Library'}).first();
  const box = await pill.boundingBox();
  await wpage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wpage.mouse.down();
  await wpage.mouse.move(box.x + box.width / 2 - 180, box.y + box.height / 2, {steps: 8});
  await wpage.mouse.up();
  const wsrc3 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc3 => (/Library @ 0\.\d+/.test(wsrc3)));
  check('wardley: drag writes @ 0.NN', /Library @ 0\.\d+/.test(wsrc3));
  await focusWardleySource();
  await wpage.keyboard.press('ControlOrMeta+z');
  const wsrc4 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc4 => (wsrc4.includes('Library @ product')));
  check('wardley: Cmd+Z undoes the drag', wsrc4.includes('Library @ product'));

  // vertical drag leaves the text untouched
  const pill2 = wpage.locator('#preview svg g[data-drag="evo"]', {hasText: 'Recommendations'}).first();
  const box2 = await pill2.boundingBox();
  await wpage.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await wpage.mouse.down();
  await wpage.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2 + 140, {steps: 6});
  await wpage.mouse.up();
  const wsrc5 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc5 => (wsrc5 === wsrc4));
  check('wardley: vertical drag is a no-op on the text', wsrc5 === wsrc4);

  // add zone: the Field keeps desktop add controls quiet until their row is
  // engaged; hover activates the real stage-specific 44px plane, then a click
  // opens an empty EIP input → type Cache → Enter. This must not regress to an
  // always-live invisible control that steals a normal field click.
  const customAdd = wpage.locator('[data-edit="additem"][data-stage="custom"]').first();
  await wpage.locator('[data-strategic-add-row] [data-add-bridge]').hover();
  await customAdd.click();
  check('wardley: add zone opens the eip-input', await until(async () => (await wpage.locator('.eip-input').count() === 1)));
  await wpage.locator('.eip-input').fill('Cache');
  await wpage.keyboard.press('Enter');
  await wpage.waitForTimeout(500);
  const wsrc7 = await wpage.evaluate(() => localStorage.getItem('wardley-src'));
  const lines7 = wsrc7.split(/\r?\n/);
  const cacheIdx = lines7.findIndex(l => l.trim() === 'Cache @ custom');
  const firstEdgeIdx7 = lines7.findIndex(l => l.includes('->'));
  check('wardley: add zone inserts the component before the edge block (only blanks between)',
    cacheIdx >= 0 && firstEdgeIdx7 > cacheIdx &&
    lines7.slice(cacheIdx + 1, firstEdgeIdx7).every(l => l.trim() === ''));
  check('wardley: added component renders in the map',
    (await wpage.locator('#preview svg').innerHTML()).includes('Cache'));
  check('wardley: pre-entry add returns focus to the fresh artifact component, not the editor', await wpage.evaluate(() =>
    document.activeElement?.dataset.edit === 'name' &&
    document.activeElement?.dataset.raw === 'Cache' &&
    !document.activeElement.closest('.cm-editor')));

  // component menu: tap Cache's ⋯ → danger row removes the declaration + any edge mentions
  await openWideWardleyMenu('Cache');
  check('wardley: component menu exposes an accessible evolution alternative before dependency and danger actions', await until(async () => ((await wpage.locator('.eip-pop button').allInnerTexts()).join('|') === 'Evolution…|Needs…|Inspect…|Remove component')));
  await wpage.locator('.eip-pop button.danger', {hasText: 'Remove component'}).click();
  await wpage.waitForTimeout(500);
  const wsrc8 = await wpage.evaluate(() => localStorage.getItem('wardley-src'));
  check('wardley: remove component drops the declaration', !wsrc8.includes('Cache @ custom'));
  check('wardley: remove component leaves no edge remnant', !wsrc8.includes('-> Cache'));

  // CM keymaps need focus first (this section's existing pattern); ONE undo
  // must round-trip the whole removal (applyLineOps' single-dispatch proof)
  await focusWardleySource();
  await wpage.keyboard.press('ControlOrMeta+z');
  const wsrc9 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc9 => (wsrc9 === wsrc7));
  check('wardley: one undo restores the full pre-removal text (applyLineOps one history event)', wsrc9 === wsrc7);

  // remove a LINKED component (Recommendations sits in two chains) — this is the
  // multi-op removal (declaration delete + edge splices/deletes) that
  // applyLineOps exists for; the earlier Cache remove was single-op
  await openWideWardleyMenu('Recommendations');
  await wpage.waitForTimeout(200);
  await wpage.locator('.eip-pop button.danger', {hasText: 'Remove component'}).click();
  await wpage.waitForTimeout(500);
  const wsrc10 = await wpage.evaluate(() => localStorage.getItem('wardley-src'));
  check('wardley: linked remove splices the chains (no -> Recommendations, no Recommendations ->, no declaration)',
    !/->\s*recommendations|recommendations\s*->|recommendations\s*@/i.test(wsrc10));
  // the 3-chain "… -> Library -> Recommendations -> <end>" must splice to
  // "… -> Library -> <end>" — endpoint name is whatever earlier steps
  // renamed it to, so assert the join, not the name
  check('wardley: the 3-chain kept its ends after the splice', /reading\s*->\s*library\s*->\s*\S/i.test(wsrc10));
  await wpage.locator('.cm-content').click();
  await wpage.keyboard.press('ControlOrMeta+z');
  check('wardley: one undo restores the multi-op removal (single dispatch)', await until(async () => ((await wpage.evaluate(() => localStorage.getItem('wardley-src'))) === wsrc9)));

  // narrow: a TAP on the ghost's strip places it, comment kept before //
  await wpage.setViewportSize({width: 430, height: 900});
  await wpage.waitForTimeout(600);
  const ghostTrack = wpage.locator('#preview svg g[data-strip=""]', {has: wpage.locator('circle[stroke-dasharray]')}).first().locator('[data-track]');
  await ghostTrack.scrollIntoViewIfNeeded();
  await wpage.waitForTimeout(200);
  const gb = await ghostTrack.boundingBox();
  await wpage.mouse.click(gb.x + gb.width * 0.6, gb.y + gb.height / 2);
  const wsrc6 = await untilValue(() => wpage.evaluate(() => localStorage.getItem('wardley-src')),
    wsrc6 => (/Analytics pipeline @ 0\.\d+\s+\/\//.test(wsrc6)));
  check('wardley: tap-to-place writes @ before the trailing comment', /Analytics pipeline @ 0\.\d+\s+\/\//.test(wsrc6));
  check('wardley: no console/page errors', werrors.length === 0);
  await wpage.close();
}

/* ---- wardley narrow (mobile-emulated): add-card, focus opt-out, tap-to-place,
   remove — a 430px DESKTOP viewport (above) still reports pointer:fine, so the
   focus-opt-out assertion needs a real touch-emulated context. ---- */
if(scope.wants("wardley")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  const merrors = trackErrors(mpage);
  const touchUndo = async () => {
    await settledTap(mpage, mpage.locator('.stage .actions .touch-undo'));
    await mpage.waitForTimeout(600);
  };
  await mpage.goto((process.env.BASE || 'http://localhost:8087') + '/wardley/', {waitUntil: 'networkidle'});
  await mpage.waitForTimeout(600);

  /* The narrow ledger's evolution strip is a precise direct manipulation
     target; the row title and its contextual menu are different controls.
     Keep this as a real coarse-pointer event-topology check: either tap must
     open its intended EIP route without moving the ruler or writing source. */
  const sourceBeforePhoneControl = () => mpage.evaluate(() => localStorage.getItem('wardley-src'));
  const titleBeforePhoneControl = await sourceBeforePhoneControl();
  await settledTap(mpage, mpage.locator('[data-title-hit][data-edit="name"][data-raw="Library"]').first());
  check('wardley narrow: visible title opens Rename without placing the ruler', await until(async () =>
    (await mpage.locator('.eip-input').count() === 1 && await mpage.locator('.eip-input').inputValue() === 'Library')));
  await new Promise(r => setTimeout(r, 250));
  check('wardley narrow: title tap writes nothing', (await sourceBeforePhoneControl()) === titleBeforePhoneControl);
  await mpage.keyboard.press('Escape');
  const menuBeforePhoneControl = await sourceBeforePhoneControl();
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Library"]').first());
  check('wardley narrow: visible menu opens without placing the ruler', await until(async () =>
    (await mpage.locator('.eip-pop button', {hasText: 'Needs…'}).count() === 1)));
  await new Promise(r => setTimeout(r, 250));
  check('wardley narrow: menu tap writes nothing', (await sourceBeforePhoneControl()) === menuBeforePhoneControl);
  await mpage.keyboard.press('Escape');

  // tap the "+ Add component" card (no data-stage on narrow) → type Inbox → Enter
  await settledTap(mpage, mpage.locator('[data-edit="additem"]').first());
  await mpage.locator('.eip-input').fill('Inbox');
  await mpage.keyboard.press('Enter');
  const msrc = await untilValue(() => mpage.evaluate(() => localStorage.getItem('wardley-src')),
    msrc => (/^Inbox$/m.test(msrc)));
  check('wardley narrow: add-card inserts Inbox as an unplaced ghost (no stage)', /^Inbox$/m.test(msrc));
  check('wardley narrow: coarse-pointer add opts OUT of editor focus', await mpage.evaluate(() =>
    !document.activeElement || !document.activeElement.closest('.cm-editor')));

  // tap Inbox's ghost strip at ~70% along its track
  const inboxTrack = mpage.locator('#preview svg g[data-strip=""][data-name="Inbox"] [data-track]');
  await inboxTrack.scrollIntoViewIfNeeded();
  await mpage.waitForTimeout(300);
  const itb = await inboxTrack.boundingBox();
  await mpage.mouse.click(itb.x + itb.width * 0.7, itb.y + itb.height / 2);
  const msrc2 = await untilValue(() => mpage.evaluate(() => localStorage.getItem('wardley-src')),
    msrc2 => (/Inbox @ 0\.(6[89]|7[01]?)\b/.test(msrc2)));
  check('wardley narrow: tap-to-place at ~70% writes @ 0.68-0.71', /Inbox @ 0\.(6[89]|7[01]?)\b/.test(msrc2));

  // remove Inbox via the card's ⋯ menu
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Inbox"]').first());
  await mpage.waitForTimeout(200);
  await settledTap(mpage, mpage.locator('.eip-pop button.danger', {hasText: 'Remove component'}));
  await mpage.waitForTimeout(600);
  const msrc3 = await mpage.evaluate(() => localStorage.getItem('wardley-src'));
  check('wardley narrow: remove via the card menu drops Inbox', !/\bInbox\b/.test(msrc3));

  /* ---- mobile-input wardley stage: EDGES become phone-editable. The ⋯ menu
     grows a Needs… submenu — every OTHER component as a marked toggle row
     (on = "this -> that" exists); a tap toggles the edge via addEdge/removeEdge,
     the chain-splitting rewrite. State here is the pristine Lantern example
     (the Inbox add/place/remove round-tripped). ---- */
  const wSrc = () => mpage.evaluate(() => localStorage.getItem('wardley-src'));
  // open Library's ⋯ → the menu carries Needs… above the danger Remove
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Library"]').first());
  check('wardley needs: the ⋯ menu shows a keyboard evolution operation, Needs… and Remove', await until(async () => (await mpage.locator('.eip-pop button', {hasText: 'Evolution…'}).count() === 1 &&
    await mpage.locator('.eip-pop button', {hasText: 'Needs…'}).count() === 1 &&
    await mpage.locator('.eip-pop button.danger', {hasText: 'Remove component'}).count() === 1)));
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Evolution…'}));
  check('wardley evolution: menu offers every named ruler position', await until(async () =>
    (await mpage.locator('.eip-pop button').allInnerTexts()).join('|') === 'Genesis|Custom|Product|Commodity'));
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Custom'}));
  check('wardley evolution: keyboard/menu choice writes the selected evolution claim', await until(async () =>
    (await wSrc()).includes('Library @ custom')));
  await settledTap(mpage, mpage.locator('.stage .actions .touch-undo'));
  check('wardley evolution: one touch undo restores the selected evolution claim', await until(async () => (await wSrc()) === msrc3));
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Library"]').first());
  // open the checklist: 6 other components, existing deps marked, anchor + self absent
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Needs…'}));
  check('wardley needs: checklist lists every OTHER component (anchor + self absent)', await until(async () => (await mpage.locator('.eip-pop button').count() === 7 &&   /* six components and Done */
    await mpage.locator('.eip-pop button', {hasText: 'Library'}).count() === 0 &&
    await mpage.locator('.eip-pop button', {hasText: 'Reading'}).count() === 0)));
  check('wardley needs: exactly the existing deps are marked on',
    (await mpage.locator('.eip-pop button.on').allInnerTexts()).sort().join('|') ===
    'Notification service|Recommendations');
  check('wardley needs: the checklist ends with Done', (await mpage.locator('.eip-pop button').last().innerText()) === 'Done');
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('wardley needs: opening menu + checklist commits NOTHING (no silent commit)',
    (await wSrc()) === msrc3);
  check('wardley needs: no page h-scroll with the checklist open', await mpage.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));

  // toggle OFF the MID-CHAIN pair: Library -> Recommendations sits in the
  // middle of "Reading -> Library -> Recommendations -> Catalogue DB" —
  // the split must leave both halves as their own chains
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Recommendations'}));
  const wsrc1 = await untilValue(() => wSrc(),
    wsrc1 => (/^Reading -> Library$/m.test(wsrc1) &&
    /^Recommendations -> Catalogue DB$/m.test(wsrc1) &&
    !/Library\s*->\s*Recommendations/.test(wsrc1)));
  check('wardley needs: mid-chain toggle OFF splits the chain into two 2-node chains',
    /^Reading -> Library$/m.test(wsrc1) &&
    /^Recommendations -> Catalogue DB$/m.test(wsrc1) &&
    !/Library\s*->\s*Recommendations/.test(wsrc1));
  check('wardley needs: the checklist stays open after a toggle, with the mark updated and focus on the row', await until(async () =>
    (await mpage.locator('.eip-pop button.on').allInnerTexts()).join('|') === 'Notification service' &&
    await mpage.evaluate(() => (document.activeElement?.textContent || '') === 'Recommendations')));
  /* Phone is a source-order ledger, not the wide Field's metric header. Prove
     the redraw through the factual dependency rows it is designed to expose. */
  check('wardley needs: the phone ledger redraws the removed dependency facts',
    await until(async () => {
      const library = await mpage.locator('#preview svg g[data-drag][data-name="Library"]').textContent();
      const recommendations = await mpage.locator('#preview svg g[data-drag][data-name="Recommendations"]').textContent();
      return library.includes('NEEDS · Notification service') && !library.includes('Recommendations') &&
        recommendations.includes('NEEDED BY · Book clubs');
    }));
  check('wardley needs: coarse toggle does NOT focus the editor', await mpage.evaluate(() =>
    !document.activeElement || !document.activeElement.closest('.cm-editor')));
  await settledTap(mpage, mpage.locator('.stage .actions .touch-undo'));
  check('wardley needs: ONE ↶ Undo restores the split chain (single dispatch)', await until(async () => ((await wSrc()) === msrc3)));

  // toggle ON: Book clubs gains "needs Catalogue DB" — a fresh 2-node line appends
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Book clubs"]').first());
  await mpage.waitForTimeout(200);
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Needs…'}));
  await mpage.waitForTimeout(200);
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Catalogue DB'}));
  const wsrc2 = await untilValue(() => wSrc(),
    wsrc2 => (/^Book clubs -> Catalogue DB$/m.test(wsrc2)));
  check('wardley needs: toggle ON appends the edge as its own line',
    /^Book clubs -> Catalogue DB$/m.test(wsrc2));
  check('wardley needs: the phone ledger redraws the added dependency fact',
    await until(async () => {
      const bookClubs = await mpage.locator('#preview svg g[data-drag][data-name="Book clubs"]').textContent();
      return /NEEDS · [\s\S]*Catalogue DB(?=NEEDED BY ·)/.test(bookClubs) && !bookClubs.includes('NEEDED BY · Catalogue DB');
    }));

  // WIDE map, still coarse (tablet-shaped): the added edge is a drawn arrow,
  // and the same menu path removes it — the single-edge-line case in browser
  await mpage.setViewportSize({width: 1194, height: 834});
  check('wardley needs: the wide map draws the added edge (10 arrows)', await until(async () => (await mpage.locator('#preview svg .edge').count() === 10)));
  await settledTap(mpage, mpage.locator('[data-edit="componentmenu"][data-raw="Book clubs"]').first());
  await mpage.waitForTimeout(200);
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Needs…'}));
  check('wardley needs: wide checklist marks the just-added dep on', await until(async () => (await mpage.locator('.eip-pop button.on', {hasText: 'Catalogue DB'}).count() === 1)));
  await settledTap(mpage, mpage.locator('.eip-pop button', {hasText: 'Catalogue DB'}));
  check('wardley needs: wide toggle OFF deletes the whole single-edge line (back to baseline)', await until(async () => ((await wSrc()) === msrc3 &&
    await mpage.locator('#preview svg .edge').count() === 9)));
  await mpage.setViewportSize({width: 390, height: 844});   // back to phone for the blocks below
  await mpage.waitForTimeout(600);
  check('wardley narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}
