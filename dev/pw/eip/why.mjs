/* Edit-in-place browser checks: why. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {trackErrors, until, untilValue, settled, sourceBaseline, openExamples} from '../_harness.mjs';
import {menuLabels} from '../../../timeline/menu-labels.js';
import {scope, BASE, browser, check, undoStep, settledTap, tapCardMenu} from './_shared.mjs';

/* ---- why: popover status + cycle assumption ---- */
if(scope.wants("why")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Reading retention'}).click();
  /* Status owns one canonical hit target. The visible label is no longer also
     an edit target, so exercise the actual SVG affordance rather than relying
     on a particular element type. */
  await p.locator('[data-edit="status"][data-raw="testing"]').first().click();
  check('why: status popover opens', await until(async () => (await p.locator('.eip-pop').count() === 1)));
  await p.locator('.eip-pop button', {hasText: 'delivering'}).click();
  const t1 = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    t1 => (t1.includes('Reading reminders [delivering]')));
  check('why: popover commit rewrites tag', t1.includes('Reading reminders [delivering]'));
  const a0 = await p.locator('[data-edit="astatus"][data-raw="untested"]').first();
  await a0.click();
  const t2 = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    t2 => (t2.includes('? readers will invite friends [testing]')));
  check('why: assumption cycles untested→testing', t2.includes('? readers will invite friends [testing]'));
  /* two setup edits landed back to back with no undo between them (t1, t2) — CodeMirror's
     history groups same-source edits dispatched within its newGroupDelay (500ms) into ONE
     undo step. `baseline` below is captured AFTER both; without a real gap here, the first
     round-trip edit below could merge backward into t2 (or t1+t2), and one undo would revert
     past `baseline`. Fast polling closed the natural gap the old fixed sleeps used to leave —
     restore it explicitly rather than relying on incidental Playwright latency. */
  await p.waitForTimeout(700);

  /* ---- card menu: tap the card BODY (the invisible-fill data-hit rect, which
     IS the card rect itself here — why is a drop-in, no wrapper <g>) opens
     Rename/Status/Add/Remove. "Reading reminders" (srcLine 5, a solution) carries
     both a label and a status pill so every row is live; each action gets its
     own round trip: commit, assert, ONE Meta+z, assert full revert back to the
     pre-menu baseline before the next action starts clean. ---- */
  const cardBody = line => p.locator('#preview svg rect[data-edit^="cardmenu"][data-line="' + line + '"][data-hit]');
  /* solution cards stack label + status pill + assumption rows, so the card's
     geometric centre (Playwright's default .click() target) usually lands on
     assumption text painted on top of the rect — tap the top-left padding
     sliver instead, above every card kind's first text baseline. */
  const tapCard = async line => {
    const body = cardBody(line);
    await body.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await tapCardMenu(p, await body.boundingBox(), line);
  };
  const baseline = await sourceBaseline(p, 'why-src');
  const undo = () => undoStep(p);

  /* "Reading reminders" (srcLine 5) carries two assumptions (srcLine 6 "readers
     want a nudge mid-commute" [testing], srcLine 7 "reading time is
     detectable" [holds]) — the dynamic solutionMenu composer inserts one
     submenu row per assumption, in source order, between ＋ Add assumption
     and Remove branch. */
  await tapCard(5);
  check('why: solution card tap opens the menu with base rows + one row per assumption, in order', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
    'Inspect…|Rename…|Status…|＋ Add assumption|? readers want a nudge mid-commute · testing|? reading time is detectable · holds|Remove branch')));

  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('why: menu Rename opens the label input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Reading reminders')));
  await p.locator('.eip-input').fill('Smart nudges');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tRename => (tRename.includes('Smart nudges') && !tRename.includes('Reading reminders')));
  check('why: menu Rename commits the new label', tRename.includes('Smart nudges') && !tRename.includes('Reading reminders'));
  await undo();
  check('why: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  await tapCard(5);
  await p.locator('.eip-pop button', {hasText: 'Status…'}).click();
  check('why: menu Status opens the status options popover', await until(async () => (await p.locator('.eip-pop button', {hasText: 'delivering'}).count() === 1)));
  await p.locator('.eip-pop button', {hasText: 'shipped'}).click();   // current is 'delivering' (set above) — pick a distinct value so this is a real commit
  const tStatus = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tStatus => (tStatus.includes('Reading reminders [shipped]')));
  check('why: menu Status pick commits the new status', tStatus.includes('Reading reminders [shipped]'));
  await undo();
  check('why: one undo restores the pre-status baseline', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  await tapCard(5);
  await p.locator('.eip-pop button', {hasText: 'Add assumption'}).click();
  const tAdd = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tAdd => (tAdd.includes('New assumption')));
  check('why: menu Add assumption inserts a new assumption line', tAdd.includes('New assumption'));
  await undo();
  check('why: one undo restores the pre-add baseline', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  /* ---- action-menu keyboard semantics (ledger 34): role=menu/menuitem, plus
     ArrowUp/ArrowDown roving focus (wrapping) and Home/End to first/last, on
     top of the existing Tab trap + Escape-to-close. Read-only — commits
     nothing, closes via Escape. ---- */
  await tapCard(5);
  check('why: card menu popover carries role=menu with menuitem rows', await until(async () => ((await p.locator('.eip-pop').getAttribute('role')) === 'menu' &&
    (await p.locator('.eip-pop button').first().getAttribute('role')) === 'menuitem')));
  const menuLabels = await p.locator('.eip-pop button').allInnerTexts();
  const focusedLabel = () => p.evaluate(() => document.activeElement && document.activeElement.textContent);
  check('why: menu opens with focus on the first row', (await focusedLabel()) === menuLabels[0]);
  await p.keyboard.press('ArrowDown');
  check('why: ArrowDown moves roving focus to the second row', (await focusedLabel()) === menuLabels[1]);
  await p.keyboard.press('End');
  check('why: End jumps roving focus to the last row', (await focusedLabel()) === menuLabels[menuLabels.length - 1]);
  await p.keyboard.press('ArrowDown');
  check('why: ArrowDown wraps from the last row back to the first', (await focusedLabel()) === menuLabels[0]);
  await p.keyboard.press('Home');
  check('why: Home jumps roving focus back to the first row (no-op here, already first)', (await focusedLabel()) === menuLabels[0]);
  await p.keyboard.press('ArrowUp');
  check('why: ArrowUp wraps from the first row to the last', (await focusedLabel()) === menuLabels[menuLabels.length - 1]);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  check('why: Escape closes the popover without committing', await p.locator('.eip-pop').count() === 0);

  /* ---- assumption sub-menu: tap an assumption row → a nested popover with
     the four ASSUMPTION_CYCLE states (current one carries .on) plus a danger
     "Remove assumption", targeting the ASSUMPTION's own srcLine — the
     solution's line must stay untouched. ---- */
  await tapCard(5);
  await p.waitForTimeout(200);
  await p.locator('.eip-pop button', {hasText: 'readers want a nudge mid-commute'}).click();
  check('why: assumption sub-popover lists the four cycle states plus a danger Remove', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'untested|testing|holds|broken|Remove assumption')));
  check('why: assumption sub-popover marks the current status with .on',
    (await p.locator('.eip-pop button.on').innerText()) === 'testing');
  check('why: only one state is marked current', await p.locator('.eip-pop button.on').count() === 1);

  await p.locator('.eip-pop button', {hasText: 'holds'}).click();
  const tAstatus = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tAstatus => (tAstatus.includes('? readers want a nudge mid-commute [holds]')));
  check('why: picking a different state rewrites the ASSUMPTION line',
    tAstatus.includes('? readers want a nudge mid-commute [holds]'));
  check("why: the solution's own line is untouched by the assumption edit",
    /Reading reminders \[\w+\]/.test(tAstatus) && tAstatus.match(/Reading reminders \[(\w+)\]/)[1] ===
    baseline.match(/Reading reminders \[(\w+)\]/)[1]);
  await undo();
  check('why: one undo restores the pre-status baseline (assumption)', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  await tapCard(5);
  await p.waitForTimeout(200);
  await p.locator('.eip-pop button', {hasText: 'readers want a nudge mid-commute'}).click();
  await p.locator('.eip-pop button.danger', {hasText: 'Remove assumption'}).click();
  const tRemoveA = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tRemoveA => (!tRemoveA.includes('readers want a nudge mid-commute') &&
    tRemoveA.includes('reading time is detectable') && tRemoveA.includes('Reading reminders')));
  check('why: Remove assumption drops just that assumption line',
    !tRemoveA.includes('readers want a nudge mid-commute') &&
    tRemoveA.includes('reading time is detectable') && tRemoveA.includes('Reading reminders'));
  await undo();
  check('why: one undo restores the removed assumption', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  /* zero-assumption solution: exactly the four base rows (no submenu rows) */
  await tapCard(12);   // "Curated shelves [shipped]" — no assumption children
  check('why: a zero-assumption solution shows exactly the four base rows', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Inspect…|Rename…|Status…|＋ Add assumption|Remove branch')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  await tapCard(5);
  await p.locator('.eip-pop button.danger', {hasText: 'Remove branch'}).click();
  await p.waitForTimeout(600);
  const tRemove = await p.evaluate(() => localStorage.getItem('why-src'));
  check('why: menu Remove branch drops the solution (and its assumptions)',
    !tRemove.includes('Reading reminders') && !tRemove.includes('readers want a nudge mid-commute'));
  await undo();
  check('why: one undo restores the removed branch', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  /* ---- outcome + opportunity cards: these have no status field, so their
     menus must not offer a dead Status… row. Add inserts a default then opens
     the NEW label inside the artefact (not the DSL); Escape removes that exact
     untouched default. ---- */
  await tapCard(1);   // outcome: "Improve 90-day retention"
  check('why: outcome card menu carries only real actions', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Inspect…|Rename…|＋ Add opportunity|Remove branch')));
  await p.locator('.eip-pop button', {hasText: 'Add opportunity'}).click();
  const tOutAdd = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    async tOutAdd => (tOutAdd.includes('New opportunity') && await p.locator('.eip-input').inputValue() === 'New opportunity' &&
    !(await p.evaluate(() => !!document.activeElement?.closest('.cm-editor')))));
  check('why: outcome Add opens the fresh inline artifact field, not the DSL',
    tOutAdd.includes('New opportunity') && await p.locator('.eip-input').inputValue() === 'New opportunity' &&
    !(await p.evaluate(() => !!document.activeElement?.closest('.cm-editor'))));
  await p.keyboard.press('Escape'); check('why: Escape cancels the untouched default opportunity', await until(async () => ((await p.evaluate(() => localStorage.getItem('why-src'))) === baseline)));
  await tapCard(1);
  await p.locator('.eip-pop button', {hasText: 'Add opportunity'}).click();
  await p.locator('.eip-input').fill('Retention value is unclear');
  await p.keyboard.press('Enter'); check('why: Enter commits the in-place opportunity name', await until(async () => ((await p.evaluate(() => localStorage.getItem('why-src'))).includes('Retention value is unclear'))));
  await undo();   // ONE undo: reverts the rename, the add itself remains
  /* hash coherence: after add → rename → undo, location.hash (400ms debounce)
     must decode to a model that round-trips this exact source — a fresh page
     loading that same URL should land on the identical document, not the
     stale pre-undo (or pre-add) state. */
  /* Poll only for what is knowable HERE: the source has settled away from baseline.
     This predicate used to also reference hashDoc, which is const-declared four lines
     BELOW — so every iteration threw a TDZ ReferenceError that untilValue's catch
     swallowed, and the "wait" was a silent 4s run to the ceiling that never evaluated
     its condition once. The hashDoc comparison belongs to the check() below, which
     still makes it. */
  const afterAddUndo = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    v => v !== baseline);
  /* This 700ms SLEEP stays, and no poll replaces it. The precondition is location.hash
     having been rewritten behind its own 400ms debounce (see the comment above), and
     every cheap predicate for that is already true before the debounce fires: two equal
     href reads agree instantly precisely BECAUSE the rewrite has not started, which
     hands the fresh page below a stale hash and fails this check for the wrong reason
     (tried, and it failed exactly that way). The predicate that used to sit here
     referenced a const declared four lines below it, threw TDZ every iteration, and was
     swallowed by untilValue's catch — so this wait was an accidental 4s ceiling run all
     along. 700ms is the honest version of it. */
  await p.waitForTimeout(700);
  const hrefAfterAddUndo = await p.evaluate(() => location.href);
  const hashPage = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  await hashPage.goto(hrefAfterAddUndo);
  const hashDoc = await untilValue(() => sourceBaseline(hashPage, 'why-src'),   // the link's document is shown, not saved, until it changes
    hashDoc => (hashDoc === afterAddUndo && afterAddUndo !== baseline));
  check('why: location.hash after add→rename→undo decodes a model that round-trips the source',
    hashDoc === afterAddUndo && afterAddUndo !== baseline);
  await hashPage.close();
  await undo();   // the second undo: removes the add itself, back to baseline
  check('why: two undo steps restore the named add (rename, then creation)', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  await tapCard(16);   // opportunity leaf "Progress feels invisible" — no children, safe to remove alone
  check('why: opportunity card menu carries no dead Status action', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'Inspect…|Rename…|＋ Add solution|Remove branch')));
  await p.locator('.eip-pop button.danger', {hasText: 'Remove branch'}).click();
  await p.waitForTimeout(600);
  const tOppRemove = await p.evaluate(() => localStorage.getItem('why-src'));
  check('why: opportunity menu Remove branch drops the opportunity', !tOppRemove.includes('Progress feels invisible'));
  await undo();
  check('why: one undo restores the removed opportunity', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  check('why: export render has no edit affordances', await p.evaluate(async () => {
    const [{parse}, {project}, {renderCausalField}] = await Promise.all([
      import('/why/parse.js'), import('/why/project.js'), import('/why/render-causal-field.js')]);
    const m = parse(localStorage.getItem('why-src'));
    const svg = renderCausalField(m, project(m), {colors: {}, measure: () => 50, dark: false});
    return !svg.includes('cardmenu-') && !svg.includes('removeassump');
  }));
  check('why: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- why: the visible stacked copy must not eclipse its own hit geometry.
   Click a wrapped solution's SECOND painted label line and its visible state
   word — not a transparent corner rect — and prove each opens its intended
   non-writing control. ---- */
if(scope.wants("why")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const source = 'title: Hit geometry\noutcome: Retention\n  Losing your place\n    A deliberately long solution label that wraps across the Field rail for direct hit testing [testing]';
  const seed = {t: source, v: 'ost', e: 1};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  await p.goto(BASE.replace('/tree/', '/why/#') + hash, {waitUntil: 'networkidle'});
  await p.waitForTimeout(700);
  const baseline = await sourceBaseline(p, 'why-src');
  const secondLine = p.locator('#preview svg g[data-causal-node="3"] text:not([data-edit]):not([data-causal-state])').first();
  const secondBox = await secondLine.boundingBox();
  await p.mouse.click(secondBox.x + secondBox.width / 2, secondBox.y + secondBox.height / 2);
  const opened = await until(async () =>
    (await p.locator('.eip-pop').count() === 1 && (await sourceBaseline(p, 'why-src')) === baseline));
  const saw = opened ? '' : ' — ' + JSON.stringify(await p.evaluate(({x, y, width, height}) => {
    const hit = document.elementFromPoint(x + width / 2, y + height / 2), now = document.querySelectorAll('#preview svg g[data-causal-node="3"] text')[1]?.getBoundingClientRect();
    return {hit: hit?.outerHTML.slice(0, 160), menus: document.querySelectorAll('.eip-pop').length, clicked: [x, y, width, height].map(Math.round), now: now && [now.x, now.y, now.width, now.height].map(Math.round)};
  }, secondBox)) + ((await sourceBaseline(p, 'why-src')) === baseline ? '' : ' and the source changed');
  check('why: visible second Field label line opens its row menu without a source write' + saw, opened);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  const state = p.locator('#preview svg [data-causal-state="testing"]');
  const stateBox = await state.boundingBox();
  await p.mouse.click(stateBox.x + stateBox.width / 2, stateBox.y + stateBox.height / 2);
  check('why: visible Field state word opens its marked status picker without a source write', await until(async () =>
    (await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'candidate|testing|delivering|shipped|parked' &&
    (await sourceBaseline(p, 'why-src')) === baseline));
  await p.close();
}

/* ---- why: source-warning notes and every other word stay inside their node.
   The production repro document (natural status words, a long unknown one, a stray
   assumption) at desktop and phone width, in both lenses. Text boxes are measured in
   SVG user space against the card rect; a note that wraps mid-word or runs past the
   border fails here. ---- */
if(scope.wants("why")){
  const doc = ['outcome: Readers finish more books',
    '  Opportunity: People forget where they stopped reading across their devices',
    '    Sync reading position across phone tablet and web automatically [building]',
    '      ? Readers actually switch devices in the middle of a single book',
    '    Send a gentle reminder when a book has been idle for a week [mystery-status-with-a-very-long-word]',
    '  Opportunity: Starting the next book takes too long',
    '    Recommend a next book on the last page [shipped]',
    '  Orphan need',
    '    ? A stray assumption with a fairly long sentence under a need'].join('\n');
  for(const [name, ctxOpts] of [['1280', {viewport: {width: 1280, height: 900}}], ['375', {...devices['iPhone 13']}]]){
    for(const view of ['ost', 'map']){
      const ctx = await browser.newContext({...ctxOpts, reducedMotion: 'reduce'});
      const p = await ctx.newPage();
      const errs = trackErrors(p);
      const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify({t: doc, v: view, e: 1}))), 'binary').toString('base64');
      await p.goto(BASE.replace('/tree/', '/why/#') + hash, {waitUntil: 'networkidle'});
      await p.reload({waitUntil: 'networkidle'});
      await until(async () => (await p.locator('#preview svg text').count()) > 5);
      const r = await p.evaluate(view => {
        const bad = []; let texts = 0, notes = 0;
        const inside = (box, g) => { for(const t of g.querySelectorAll('text')){
          const b = t.getBBox(); if(!b.width) continue; texts++;
          if(t.hasAttribute('data-causal-diagnostic-line')){ notes++; const shown = [...t.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''); if(!/^SOURCE WARNING · line \d+$/.test(shown)) bad.push('long note: ' + shown); }
          if(b.x < box.x - 0.5 || b.x + b.width > box.x + box.w + 0.5 || b.y < box.y - 0.5 || b.y + b.height > box.y + box.h + 0.5)
            bad.push(t.textContent + ' @' + Math.round(b.x - box.x) + ',' + Math.round(box.x + box.w - b.x - b.width)); } };
        if(view === 'ost') for(const g of document.querySelectorAll('#preview svg g[data-causal-card]')){
          const r = g.querySelector('rect'); inside({x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height')}, g); }
        else for(const g of document.querySelectorAll('#preview svg g[data-readiness-node]')){
          const r = g.querySelector('rect[data-hit]'); inside({x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height')}, g); }
        return {bad, texts, notes};
      }, view);
      check('why ' + view + ' @' + name + ': text stays inside its node (' + r.texts + ' texts)' + (r.bad.length ? ' ' + JSON.stringify(r.bad) : ''), r.texts > 8 && r.bad.length === 0);
      if(view === 'ost') check('why ost @' + name + ': warned nodes carry a short source-warning note', r.notes >= 2);
      check('why ' + view + ' @' + name + ': no console/page errors', errs.length === 0);
      await ctx.close();
    }
  }
}

/* ---- why: a source-warning note leads somewhere. Its full sentence is the tooltip / accessible name,
   and clicking it (or Enter on it) opens the collapsed source editor with that line selected. ---- */
if(scope.wants("why")){
  const doc = ['outcome: Readers finish more books', '  Opportunity: People forget where they stopped',
    '    Sync reading position across phone tablet and web [mystery-status]', '      ? Readers actually switch devices',
    '    Send a gentle reminder [building]'].join('\n');
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  const errs = trackErrors(p);
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify({t: doc, v: 'ost'}))), 'binary').toString('base64');
  await p.goto(BASE.replace('/tree/', '/why/#') + hash, {waitUntil: 'networkidle'});
  await p.reload({waitUntil: 'networkidle'});
  const note = p.locator('#preview svg rect[data-warn-source="2"]');
  await note.waitFor();
  check('why: the note carries the full warning sentence as its tooltip and accessible name',
    (await note.locator('title').textContent()).includes('unknown status [mystery-status]. It is read as candidate') &&
    (await note.getAttribute('aria-label')).includes('unknown status [mystery-status]'));
  check('why: the source editor starts collapsed', await p.locator('#workspace.collapsed').count() === 1);
  await note.click();
  check('why: clicking the note opens the source editor with that line selected', await until(async () =>
    await p.locator('#workspace.collapsed').count() === 0 &&
    await p.evaluate(() => document.getSelection().toString().trim() === 'Sync reading position across phone tablet and web [mystery-status]')));
  await p.locator('#editsource, [aria-label="Hide source"], button:has-text("Hide")').first().click({timeout: 1500}).catch(() => {});
  await p.reload({waitUntil: 'networkidle'});
  await p.locator('#preview svg rect[data-warn-source="2"]').focus();
  await p.keyboard.press('Enter');
  check('why: Enter on the focused note does the same', await until(async () =>
    await p.locator('#workspace.collapsed').count() === 0 &&
    await p.evaluate(() => document.getSelection().toString().includes('mystery-status'))));
  check('why: no console/page errors (note to source)', errs.length === 0);
  await ctx.close();
}

/* ---- why: Delivery Lens keeps the Causal Field's truthful per-kind menus.
   A solution carries Rename/Status/Add-assumption; an unaddressed opportunity
   carries Rename/Add-solution and never a false solution-status picker. ---- */
if(scope.wants("why")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Reading retention'}).click();
  await p.locator('#viewmap').click();
  await p.waitForTimeout(500);

  const cardBody = line => p.locator('#preview svg rect[data-edit="cardmenu-solution"][data-line="' + line + '"][data-hit]');
  const tapCard = async line => {
    const body = cardBody(line);
    await body.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await tapCardMenu(p, await body.boundingBox(), line);
  };
  const baseline = await sourceBaseline(p, 'why-src');
  const undo = () => undoStep(p);

  await tapCard(5);
  check('why Delivery Lens: solution row keeps the complete solution menu', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
    'Inspect…|Rename…|Status…|＋ Add assumption|? readers want a nudge mid-commute · testing|? reading time is detectable · holds|Remove branch')));

  await p.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('why Delivery Lens: menu Rename opens the label input prefilled', await until(async () => (await p.locator('.eip-input').inputValue() === 'Reading reminders')));
  await p.locator('.eip-input').fill('Smart nudges');
  await p.keyboard.press('Enter');
  const tRename = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
    tRename => (tRename.includes('Smart nudges') && !tRename.includes('Reading reminders')));
  check('why Delivery Lens: menu Rename commits the source label', tRename.includes('Smart nudges') && !tRename.includes('Reading reminders'));
  await undo();
  check('why Delivery Lens: one undo restores the pre-rename baseline', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  await tapCard(5);
  await p.locator('.eip-pop button.danger', {hasText: 'Remove branch'}).click();
  await p.waitForTimeout(600);
  const tRemove = await p.evaluate(() => localStorage.getItem('why-src'));
  check('why Delivery Lens: menu Remove branch drops the solution (and its assumptions)',
    !tRemove.includes('Reading reminders') && !tRemove.includes('readers want a nudge mid-commute'));
  await undo();
  check('why Delivery Lens: one undo restores the removed branch', (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);

  const opportunity = p.locator('#preview svg rect[data-edit="cardmenu-opportunity"][data-line="16"][data-hit]');
  await tapCardMenu(p, await opportunity.boundingBox(), 16);
  check('why Delivery Lens: an unaddressed opportunity has only opportunity actions', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
    'Inspect…|Rename…|＋ Add solution|Remove branch')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  /* Both views retain their distinct reading geometry but share the same
     per-kind source actions. Switch back and confirm a Causal Field solution
     still shows its full
     dynamic Rename/Status/Add/assumptions/Remove set (the OST block above
     already exercises each row end to end; this just proves the two views
     coexist on one page load without one clobbering the other). Nothing in
     this map-view block permanently mutated "Reading reminders"'s two
     assumptions, so both submenu rows still show their original statuses. */
  await p.locator('#viewost').click();
  await p.waitForTimeout(500);
  const causalCardBody = p.locator('#preview svg rect[data-edit="cardmenu-solution"][data-line="5"][data-hit]');
  await tapCardMenu(p, await causalCardBody.boundingBox(), 5);
  check('why Delivery Lens: switching back to Causal Field retains the full solution menu', await until(async () => ((await p.locator('.eip-pop button').allInnerTexts()).join('|') ===
    'Inspect…|Rename…|Status…|＋ Add assumption|? readers want a nudge mid-commute · testing|? reading time is detectable · holds|Remove branch')));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  check('why Delivery Lens: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- why narrow (mobile-emulated): coarse menu-first redirect ---- */
if(scope.wants("why")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const mpage = await mctx.newPage();
  const merrors = trackErrors(mpage);
  await mpage.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  await mpage.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(mpage); await mpage.getByRole('button', {name: 'Reading retention'}).click();
  await mpage.waitForTimeout(600);

  /* "Reading reminders" (srcLine 5) is a solution card: tap its LABEL text
     (a [data-edit="label"] field that shares the card's own srcLine — unlike
     its assumption rows, which are authored on THEIR OWN line and correctly
     stay direct, same as map's readout panel). The label sits fully inside
     the card rect's hit area, so the redirect must find the same-line
     data-menu rect and open the card menu instead of the label editor. */
  const labelField = mpage.locator('#preview svg [data-edit="label"][data-line="5"]').first();
  await labelField.scrollIntoViewIfNeeded();
  await mpage.waitForTimeout(300);
  const labelBox = await labelField.boundingBox();
  await mpage.mouse.click(labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height / 2);
  check('why: coarse label-field tap opens the menu, not the label editor', await until(async () => (await mpage.locator('.eip-pop').count() === 1)));
  await mpage.keyboard.press('Escape');
  await mpage.waitForTimeout(200);
  check('why narrow: no console/page errors', merrors.length === 0);
  await mctx.close();
}

/* ---- PHONE gate (coarse pointer, mobile-input Stage 0). Rule 1: a bare tap
   on the diagram must NEVER commit a text change silently — a multi-value
   cycle opens a marked options popover, a ['×'] remove cycle opens a danger
   confirm, and the card-menu redirect keeps winning where a data-menu sibling
   covers the tap. Rule 2: the ↶ touch Undo button reverts a real commit
   through the editor's history. This is the behavioural check that would have
   caught the original /why silent [testing]→[holds] rewrite. Fine-pointer
   behaviour is locked by the desktop blocks above (they click cycle targets
   and expect the INSTANT step). ---- */
/* why: the astatus multi-value cycle (the original trap) */
if(scope.wants("why")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const sliverTap = async (p, loc) => {   // top-left padding sliver — same dodge-the-text trick as the desktop blocks
    await loc.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    const box = await loc.boundingBox();
    await tapCardMenu(p, box);
  };
  const p = await mctx.newPage();
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Reading retention'}).click();
  await p.waitForTimeout(700);
  const baseline = await sourceBaseline(p, 'why-src');
  await settledTap(p, p.locator('[data-edit="astatus"][data-raw="testing"]').first());
  check('phone why: astatus tap opens the cycle popover — no instant commit', await until(async () => (await p.locator('.eip-pop').count() === 1)));
  check('phone why: doc text UNCHANGED while the popover is open',
    (await sourceBaseline(p, 'why-src')) === baseline);
  check('phone why: popover lists the four states with the current one marked',
    (await p.locator('.eip-pop button').allInnerTexts()).join('|') === 'untested|testing|holds|broken' &&
    (await p.locator('.eip-pop button.on').innerText()) === 'testing');
  await p.locator('.eip-pop button', {hasText: 'holds'}).click();
  const picked = await untilValue(() => p.evaluate(() => localStorage.getItem('why-src')),
  picked => (picked.includes('? readers want a nudge mid-commute [holds]')));
  check('phone why: picking commits EXACTLY the picked value (not "next in cycle")',
    picked.includes('? readers want a nudge mid-commute [holds]'));
  /* Rule 2: the touch Undo button reverts through the editor's history */
  await settledTap(p, p.locator('.actions .touch-undo'));
  check('phone why: ↶ Undo reverts the popover commit', await until(async () => ((await p.evaluate(() => localStorage.getItem('why-src'))) === baseline)));
  /* the data-menu redirect still wins where a menu sibling covers the tap */
  await sliverTap(p, p.locator('#preview svg rect[data-edit^="cardmenu"][data-hit]').first());
  check('phone why: card-body tap opens exactly ONE menu popover (redirect wins, nothing double-fires)', await until(async () => (await p.locator('.eip-pop').count() === 1 &&
    await p.locator('.eip-pop button', {hasText: 'Rename…'}).count() === 1)));
  /* the negative half of this assertion needs the write debounce to ELAPSE: polling returns a frame after the action, so "nothing was written" would be read before a regressive late write could land. 250ms > the editor's 120ms debounce. */
  await new Promise(r => setTimeout(r, 250));
  check('phone why: menu open commits nothing',
    (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline);
  /* away-dismiss: a pointerdown anywhere outside the popover closes it.
     Synthetic on body — a coordinate tap risks hitting the crumb link or
     another [data-edit] target, and a locator click scroll-closes first. */
  await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})));
  check('phone why: away pointerdown dismisses the popover without a commit', await until(async () => (await p.locator('.eip-pop').count() === 0 &&
    (await p.evaluate(() => localStorage.getItem('why-src'))) === baseline)));
  check('phone why: no console/page errors', errs.length === 0);
  await p.close();
  await mctx.close();
}

/* focus fix (Matt's report, 2026-07-16): a coarse add-from-diagram or touch Undo
   must NOT pull focus into the DSL editor — that raises the soft keyboard over the
   artefact you're editing in place. why adds through the SHARED insertAndSelect
   default (unlike wardley, which opts out explicitly), so it's the honest guard for
   the shared path. The wardley coarse block above only proves wardley's own opt-out. */
if(scope.wants("why")){
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const sliverTap = async (p, loc) => {   // top-left padding sliver — same dodge-the-text trick as the desktop blocks
    await loc.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    const box = await loc.boundingBox();
    await tapCardMenu(p, box);
  };
  const p = await mctx.newPage();
  const errs = trackErrors(p);
  await p.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  await p.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(p); await p.getByRole('button', {name: 'Reading retention'}).click();
  await p.waitForTimeout(700);
  const inCm = () => p.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.cm-editor')));
  await sliverTap(p, p.locator('#preview svg rect[data-edit^="cardmenu"][data-hit]').first());
  await p.locator('.eip-pop button', {hasText: /Add/}).first().click();
  await p.waitForTimeout(600);
  check('phone why: coarse add-from-diagram does NOT focus the DSL editor (no soft-keyboard jump)', !(await inCm()));
  await settledTap(p, p.locator('.actions .touch-undo'));
  await p.waitForTimeout(600);
  check('phone why: coarse ↶ Undo does NOT focus the DSL editor', !(await inCm()));
  check('phone why (focus block): no console/page errors', errs.length === 0);
  await p.close();
  await mctx.close();
}
