/* Edit-in-place browser checks: bets. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {trackErrors, until, untilValue, sourceBaseline, openExamples} from '../_harness.mjs';
import {scope, browser, check, undoStep, settledTap, tapCardMenu} from './_shared.mjs';

/* ---- mobile-input STAGE (bets): the narrow board's cards are the control.
   Tap a card → Rename/values/kill/Remove menu (no silent commit); ＋ Add bet
   capsules close each group and ＋ Add group closes the board. Same
   round-trip contract as the timeline pilot block above: commit, assert,
   ONE touch-Undo, assert full revert before the next action. ---- */
if(scope.wants("bets")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  await mpage.setViewportSize({width: 390, height: 844});
  const merrors = trackErrors(mpage);
  const touchUndo = async () => {
    await settledTap(mpage, mpage.locator('.stage .actions .touch-undo'));
    await mpage.waitForTimeout(600);
  };
  await mpage.goto((process.env.BASE || 'http://localhost:8087') + '/bets/', {waitUntil: 'networkidle'});
  await openExamples(mpage); await mpage.getByRole('button', {name: 'Lantern portfolio'}).click();
  await mpage.waitForTimeout(800);   // stays — see the timeline block: render precedes the localStorage write
  const btNarrow = await untilValue(() => mpage.evaluate(() => ({
    narrow: !!document.querySelector('#preview svg [data-narrow]'),
    menus: document.querySelectorAll('#preview svg g[data-edit="cardmenu"][data-menu]').length,
    addbets: document.querySelectorAll('#preview svg [data-edit="addbet"]').length,
    addgroups: document.querySelectorAll('#preview svg [data-edit="addgroup"]').length,
  })),
    /* poll for the FULL assertion — see the timeline block: data-narrow can precede
       the cardmenus, and menus/addbets/addgroups are read from this snapshot. */
    btNarrow => (btNarrow.narrow && btNarrow.menus === 5 && btNarrow.addbets === 2 && btNarrow.addgroups === 1));
  check('bets narrow: the phone preview is the narrow relayout (data-narrow)', btNarrow.narrow);
  check('bets narrow: every bet card is a data-menu cardmenu', btNarrow.menus === 5);
  check('bets narrow: a ＋ Add bet capsule per group + one ＋ Add group at the foot',
    btNarrow.addbets === 2 && btNarrow.addgroups === 1);

  const btHit = line => mpage.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const btTapCard = async line => {
    const h = btHit(line);
    await h.scrollIntoViewIfNeeded();
    await mpage.waitForTimeout(300);   // stays — see tlTapCard: existence is not stability
    const b = await h.boundingBox();
    await mpage.mouse.click(b.x + 10, b.y + 6);   // the card's top padding sliver
    await mpage.waitForTimeout(300);
  };
  const btSrc = () => sourceBaseline(mpage, 'bets-src');
  const btBase = await btSrc();

  /* The visible odds glyph itself—not the hidden menu plane—must route to
     the coarse row menu. This guards the 44px menu-first contract against a
     later direct-value target or SVG hit-order regression. */
  await settledTap(mpage, mpage.locator('#preview svg g[data-row="bet"]').filter({hasText: 'Referral flow v2'}).getByText('40–60%', {exact: true}));
  check('bets narrow: visible odds tap opens the coarse menu, not a direct field',
    await mpage.locator('.eip-pop').count() === 1 && await mpage.locator('.eip-input').count() === 0);
  await new Promise(r => setTimeout(r, 250));
  check('bets narrow: visible odds tap commits NOTHING on its own', (await btSrc()) === btBase);
  await mpage.keyboard.press('Escape');

  // Referral flow v2 (srcLine 5): the full six-row menu, no silent commit
  await btTapCard(5);
  check('bets narrow: card tap opens the menu with the expected rows (one popover)',
    (await mpage.locator('.eip-pop button').allInnerTexts()).join('|') ===
      'Rename…|Edit stake…|Edit odds…|Edit payoff…|Edit kill criterion…|Remove bet' &&
    await mpage.locator('.eip-pop').count() === 1);
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('bets narrow: a coarse card tap commits NOTHING on its own (menu-first)', (await btSrc()) === btBase);

  // Rename… routes to the name target's input, prefilled; commit rewrites only the name
  await mpage.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('bets narrow: Rename… opens prefilled with the bet name', await until(async () => (await mpage.locator('.eip-input').inputValue() === 'Referral flow v2')));
  await mpage.locator('.eip-input').fill('Referral spine');
  await mpage.keyboard.press('Enter');
  check('bets narrow: Rename commits — attrs survive the rewrite', await until(async () => (/^  Referral spine: stake 80, odds 40-60%, payoff 300-500$/m.test(await btSrc()))));
  await touchUndo();
  check('bets narrow: one Undo reverts the rename', (await btSrc()) === btBase);

  // ＋ Add bet into Growth bets (the capsule carries the GROUP's srcLine, 4):
  // lands after the group's last bet block, typed name replaces the placeholder
  await settledTap(mpage, mpage.locator('#preview svg g[data-edit="addbet"][data-line="4"]'));
  await mpage.locator('.eip-input').fill('Pen test');
  await mpage.keyboard.press('Enter');
  check('bets narrow: ＋ Add bet inserts a parseable placeholder into the group', await until(async () => ((await btSrc()).split(/\r?\n/)[8] === '  Pen test: stake 50, odds 40-60%, payoff 100-200')));
  check('bets narrow: coarse-pointer add opts OUT of editor focus', await mpage.evaluate(() =>
    !document.activeElement || !document.activeElement.closest('.cm-editor')));
  check('bets narrow: focus lands on the fresh bet\'s own 44px menu route (positive assertion)',
    await until(() => mpage.evaluate(() => {
      const el = document.activeElement;
      return !!el && el.dataset && el.dataset.edit === 'cardmenu' && el.dataset.line === '9';
    })));
  await touchUndo();
  check('bets narrow: one Undo removes the added bet', (await btSrc()) === btBase);

  // ＋ Add group closes the board
  await settledTap(mpage, mpage.locator('#preview svg g[data-edit="addgroup"]'));
  await mpage.locator('.eip-input').fill('Ops bets');
  await mpage.keyboard.press('Enter');
  check('bets narrow: ＋ Add group appends a heading at the foot', await until(async () => (/\nOps bets\s*$/.test(await btSrc()))));
  await touchUndo();
  check('bets narrow: one Undo removes the added group', (await btSrc()) === btBase);

  // Remove bet: the danger action deletes the bet line AND its kill child
  await btTapCard(5);
  await mpage.locator('.eip-pop button.danger', {hasText: 'Remove bet'}).click();
  await mpage.waitForTimeout(600);
  const btRemoved = await btSrc();
  check('bets narrow: Remove bet drops the line and its kill child',
    !/Referral flow v2/.test(btRemoved) && !/Signups per referral/.test(btRemoved));
  await touchUndo();
  check('bets narrow: one Undo restores the removed bet', (await btSrc()) === btBase);

  // a value edit still works through the menu (the stage didn't regress values)
  await btTapCard(5);
  await mpage.locator('.eip-pop button', {hasText: 'Edit odds…'}).click();
  await mpage.locator('.eip-input').fill('35-55');
  await mpage.keyboard.press('Enter');
  check('bets narrow: menu value edit still commits', await until(async () => ((await btSrc()).includes('odds 35-55%'))));
  await touchUndo();
  check('bets narrow: one Undo reverts the value edit', (await btSrc()) === btBase);

  check('bets narrow: no h-scroll with the capsules + targets added', await mpage.evaluate(() => {
    const pv = document.getElementById('preview');
    return pv.scrollWidth <= pv.clientWidth + 1;
  }));
  check('bets narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}

/* ---- bets: direct odds/kill cell edits + undo, and the coarse-pointer card
   menu (edit-stake via menu; Kill criterion… re-opens an existing kill field
   or inserts a fresh child line for a bet with none) — mirrors roadmap's
   card-menu shape (tap the row's data-hit rect, ONE undo per action, back
   to a captured baseline before the next action starts clean). ---- */
if(scope.wants("bets")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto((process.env.BASE || 'http://localhost:8087') + '/bets/', {waitUntil: 'networkidle'});
  await openExamples(p); await p.getByRole('button', {name: 'Lantern portfolio'}).click();
  await p.waitForTimeout(500);
  // Readable chart text can now fold the rail at this width. Open it before
  // editing so the undo target is visible without a mid-edit blur.
  if (await p.locator('#railtab').getAttribute('aria-expanded') !== 'true') await p.locator('#railtab').click();
  await p.locator('.cm-content').waitFor({state:'visible'});
  const baseline = await sourceBaseline(p, 'bets-src');
  const undo = () => undoStep(p);

  // direct odds edit on "Referral flow v2" (srcLine 5): commits + re-renders
  await p.locator('[data-edit="odds"][data-line="5"]').click();
  check('bets: odds cell opens prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === '40–60%')));
  await p.locator('.eip-input').fill('35-55');
  await p.keyboard.press('Enter');
  const tOdds = await untilValue(() => p.evaluate(() => localStorage.getItem('bets-src')),
    tOdds => (tOdds.includes('odds 35-55%') && !tOdds.includes('odds 40-60%')));
  check('bets: odds edit commits to the editor text', tOdds.includes('odds 35-55%') && !tOdds.includes('odds 40-60%'));
  check('bets: board re-renders the new odds', (await p.locator('#preview svg').innerHTML()).includes('35–55%'));
  await undo();
  check('bets: one undo restores the pre-odds-edit baseline', (await p.evaluate(() => localStorage.getItem('bets-src'))) === baseline);

  // direct kill edit on the same bet's kill child (srcLine 6): an empty value REMOVES the line
  await p.locator('[data-edit="kill"][data-line="6"]').click();
  check('bets: kill field opens prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Signups per referral stay under 0.3 by 2026-09-15')));
  await p.locator('.eip-input').fill('');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(600);
  const tKill = await p.evaluate(() => localStorage.getItem('bets-src'));
  check('bets: empty kill value removes the kill line', !/kill:.*Signups per referral/.test(tKill));
  check('bets: the bet now reads NO KILL CRITERION', (await p.locator('#preview svg').innerHTML()).includes('NO KILL CRITERION'));
  await undo();
  check('bets: one undo restores the removed kill line', (await p.evaluate(() => localStorage.getItem('bets-src'))) === baseline);

  // coarse-pointer card menu: tap the row's own hit rect (not a sub-cell) on
  // "Paid acquisition push" (srcLine 7) — the top-left padding sliver, same
  // dodge-the-text-element trick roadmap's suite uses
  const cardBody = line => p.locator('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"] rect[data-hit]');
  const tapCard = async line => {
    await tapCardMenu(p, cardBody(line), line);
  };
  await tapCard(7);
  check('bets: card menu shows the six rows (Rename + values + dynamic kill + Remove)', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
      'Rename…|Edit stake…|Edit odds…|Edit payoff…|Edit kill criterion…|Remove bet')));

  // Rename… routes to the wide ledger's (edit-gated) name target
  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('bets: menu Rename opens the name input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Paid acquisition push')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  await tapCard(7);
  await p.locator('.eip-pop button', {hasText: 'Edit stake…'}).click();
  check('bets: menu Edit stake opens the stake input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === '220')));
  await p.locator('.eip-input').fill('200');
  await p.keyboard.press('Enter');
  const tStake = await untilValue(() => p.evaluate(() => localStorage.getItem('bets-src')),
    tStake => (tStake.includes('stake 200,') && !tStake.includes('stake 220,')));
  check('bets: menu Edit stake commits the new value', tStake.includes('stake 200,') && !tStake.includes('stake 220,'));
  await undo();
  check('bets: one undo restores the pre-menu-edit baseline', (await p.evaluate(() => localStorage.getItem('bets-src'))) === baseline);

  // menu Edit kill criterion… re-opens the EXISTING kill field for a bet that has one
  await tapCard(7);
  await p.locator('.eip-pop button', {hasText: 'Edit kill criterion…'}).click();
  check('bets: menu Edit kill criterion reopens the existing kill field', await until(async () => (await p.locator('.eip-input').inputValue() === 'CAC exceeds £40 for two consecutive months')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  // menu Add kill criterion… on a bare bet ("Sync engine rewrite", srcLine 11 —
  // NO KILL CRITERION today, so the label flips) inserts a fresh child line
  await tapCard(11);
  await p.locator('.eip-pop button', {hasText: 'Add kill criterion…'}).click();
  const tNewKill = await untilValue(() => p.evaluate(() => localStorage.getItem('bets-src')),
    tNewKill => (tNewKill.split(/\r?\n/).includes('    kill: reason')));
  check('bets: menu Kill criterion on a bare bet inserts a fresh kill child line',
    tNewKill.split(/\r?\n/).includes('    kill: reason'));
  await undo();
  check('bets: one undo removes the inserted kill placeholder', (await p.evaluate(() => localStorage.getItem('bets-src'))) === baseline);

  /* ---- Escape on the kill default-insert: the wave-2A contract. Escape must
     leave the doc EXACTLY at baseline (a clean undo() pop, not a forward
     removeLine dispatch), and — the regression this actually guards against —
     a SUBSEQUENT undo must never resurrect the cancelled placeholder (which a
     forward removeLine would have left sitting on the undo stack for Ctrl+Z
     to reverse). ---- */
  await tapCard(11);
  await p.locator('.eip-pop button', {hasText: 'Add kill criterion…'}).click();
  const midInsert = await untilValue(() => p.evaluate(() => localStorage.getItem('bets-src')),
    midInsert => (midInsert.split(/\r?\n/).includes('    kill: reason')));
  check('bets: kill default-insert lands the placeholder before Escape',
    midInsert.split(/\r?\n/).includes('    kill: reason'));
  /* The source write and openAt() are deliberately separate phases: the latter
     waits for the debounced render to expose the fresh kill target. Storage can
     therefore contain the placeholder before the input exists, especially when
     parallel suites delay rAF. Escape is an input contract, so synchronize on
     that input instead of racing it from the earlier source-write witness. */
  check('bets: kill default-insert opens its cancellable input before Escape',
    await until(async () => (await p.locator('.eip-input').inputValue() === 'reason')));
  await p.keyboard.press('Escape');
  const afterEscape = await untilValue(() => p.evaluate(() => localStorage.getItem('bets-src')),
    afterEscape => (afterEscape === baseline));
  check('bets: Escape on the kill default-insert restores the exact baseline', afterEscape === baseline);
  await undo();
  const afterSubsequentUndo = await p.evaluate(() => localStorage.getItem('bets-src'));
  check('bets: a subsequent undo after Escape-cancel does not resurrect the placeholder',
    !afterSubsequentUndo.split(/\r?\n/).includes('    kill: reason'));

  check('bets: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- bets: desktop (fine-pointer) addbet variant — the same ＋ Add bet flow
   at a narrow (<520px) width but via a REAL mouse click with no touch
   emulation, proving the narrow relayout's add affordance works without a
   touch device attached. Also the positive focus assertion: after add,
   document.activeElement IS the fresh bet's own rendered name field, not
   merely "something outside CodeMirror". ---- */
if(scope.wants("bets")){
  const dp = await browser.newPage({viewport: {width: 420, height: 900}});
  const derrs = trackErrors(dp);
  await dp.goto((process.env.BASE || 'http://localhost:8087') + '/bets/', {waitUntil: 'networkidle'});
  await openExamples(dp); await dp.getByRole('button', {name: 'Lantern portfolio'}).click();
  check('bets desktop-narrow: a fine-pointer narrow viewport still relayouts (data-narrow)', await until(async () => (await dp.evaluate(() => !!document.querySelector('#preview svg [data-narrow]')))));
  await dp.locator('#preview svg g[data-edit="addbet"][data-line="4"]').click();
  await dp.locator('.eip-input').fill('Fine pointer add');
  await dp.keyboard.press('Enter');
  const dAfter = await untilValue(() => dp.evaluate(() => localStorage.getItem('bets-src')),
    dAfter => (dAfter.split(/\r?\n/).some(l => l.trim() === 'Fine pointer add: stake 50, odds 40-60%, payoff 100-200')));
  check('bets desktop-narrow: ＋ Add bet (mouse click, no touch) inserts a parseable placeholder',
    dAfter.split(/\r?\n/).some(l => l.trim() === 'Fine pointer add: stake 50, odds 40-60%, payoff 100-200'));
  check('bets desktop-narrow: focus lands on the fresh bet\'s OWN rendered field (positive assertion)',
    await until(() => dp.evaluate(() => {
      const el = document.activeElement;
      return !!el && el.dataset && el.dataset.edit === 'name' && el.dataset.raw === 'Fine pointer add';
    })));
  check('bets desktop-narrow: no console/page errors', derrs.length === 0);
  await dp.close();
}

/* ---- bets: engine audit (BT-7, BT-23). Authored inputs print as written and the
   edit field is prefilled with the authored text, so editing one end of
   "stake 0.5-2.5" never rewrites the other; and a snapshot saved in another unit
   draws no ghost band on the live ruler and says why. Both assert the positive
   case first (the authored text is there; the ghost IS drawn for the same unit),
   so the negative that follows cannot be a silent absence. ---- */
if(scope.wants("bets")){
  const ap = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const aerrs = trackErrors(ap);
  const aurl = (process.env.BASE || 'http://localhost:8087') + '/bets/';
  const FRACTION = 'title: Fractions\nunit: £m\n\nG\n  Small bet: stake 0.5-2.5, odds 40-60%, payoff 19.4\n    kill: stop when it stalls';
  await ap.goto(aurl, {waitUntil: 'networkidle'});
  await ap.evaluate(src => localStorage.setItem('bets-src', src), FRACTION);
  await ap.goto(aurl, {waitUntil: 'networkidle'});
  await until(async () => (await ap.locator('#preview svg').innerHTML()).includes('Small bet'));
  const board = await ap.locator('#preview svg').innerHTML();
  check('bets authored: the board prints the stake as written (0.5–2.5), not rounded to 1–3', board.includes('>0.5–2.5<') && !board.includes('>1–3<'));
  check('bets authored: the board prints the payoff as written (19.4)', board.includes('>19.4<'));
  await ap.locator('[data-edit="stake"][data-line="5"]').click();
  check('bets authored: the stake field opens prefilled with the authored text', await until(async () => (await ap.locator('.eip-input').inputValue() === '0.5–2.5')));
  /* edit the way a person does: keep the prefilled bottom bound, change only the top */
  const prefilled = await ap.locator('.eip-input').inputValue();
  await ap.locator('.eip-input').fill(prefilled.split('–')[0] + '-4');
  await ap.keyboard.press('Enter');
  const edited = await untilValue(() => ap.evaluate(() => localStorage.getItem('bets-src')), v => v.includes('stake 0.5-4,'));
  check('bets authored: editing only the top bound keeps the authored bottom bound (0.5)', edited.includes('stake 0.5-4,') && !edited.includes('stake 1-4'));
  check('bets authored: the other inputs on the line are untouched', edited.includes('odds 40-60%, payoff 19.4'));

  // BT-23: a snapshot in the same unit draws the ghost; in a different unit it does not
  const KILO = 'title: Units\nunit: £k\n\nG\n  Bet: stake 10, odds 50%, payoff 30\n    kill: stop';
  await ap.evaluate(src => { localStorage.setItem('bets-src', src); localStorage.removeItem('bets-snaps'); }, KILO);
  await ap.goto(aurl, {waitUntil: 'networkidle'});
  await until(async () => (await ap.locator('#preview svg').innerHTML()).includes('Bet'));
  await ap.getByText('History', {exact: true}).click();
  await ap.locator('#snap').click();
  await until(async () => (await ap.locator('#snapsel option').count()) > 1);
  await ap.locator('#snapsel').selectOption({index: 1});
  check('bets unit: same-unit snapshot draws its ghost band (positive control)',
    await until(async () => (await ap.locator('#preview svg').innerHTML()).includes('SNAPSHOT P10–P90')));
  await ap.evaluate(src => localStorage.setItem('bets-src', src), KILO.replace('£k', '£m'));
  await ap.goto(aurl, {waitUntil: 'networkidle'});
  await ap.getByText('History', {exact: true}).click();
  await until(async () => (await ap.locator('#snapsel option').count()) > 1);
  await ap.locator('#snapsel').selectOption({index: 1});
  check('bets unit: the comparison line says the snapshot was in another unit',
    await until(async () => /The snapshot was in £k, so its outcome band is not\s+drawn\./.test((await ap.evaluate(() => [...document.querySelectorAll('#preview svg text')].map(t => t.textContent).join(' '))).replace(/\s+/g, ' '))));
  check('bets unit: no ghost band is drawn on the live ruler for a snapshot in another unit',
    !(await ap.locator('#preview svg').innerHTML()).includes('SNAPSHOT P10–P90'));
  await ap.evaluate(() => localStorage.removeItem('bets-snaps'));
  check('bets authored/unit: no console/page errors', aerrs.length === 0);
  await ap.close();
}
