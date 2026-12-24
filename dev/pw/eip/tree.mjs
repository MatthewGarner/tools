/* Edit-in-place browser checks: tree. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {readFileSync} from 'node:fs';
import {encodeHash} from '../../../assets/series.js';
import {sourceRoundTrip} from '../_source-link.mjs';
import {trackErrors, until, untilValue, sourceBaseline, openExamples, openExportMenu} from '../_harness.mjs';
import {scope, BASE, browser, check, undoStep} from './_shared.mjs';

if(scope.wants('tree')) await sourceRoundTrip(browser, BASE, 'tree', check);

if(scope.wants('tree')){
  const page = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
await page.goto(BASE, {waitUntil: 'networkidle'});
await openExamples(page); await page.getByRole('button', {name: 'Bid or no bid'}).click();
await page.waitForTimeout(500);
const before = await sourceBaseline(page, 'tree-src');
const rec0 = (await page.locator('#preview svg').innerHTML()).includes('Submit bid');

/* B3 (I-7): Win's own probability is now a HOT (load-bearing) number — the priced-insistence
   walk supersedes this popover on it (a tap binds the slider instead, checked below). So the
   plain edit-in-place popover flows below now target Lose's probability ("p=rest"), which
   loadBearing() never marks hot (a "rest" share is never a real, draggable range) — a stable,
   always-non-hot target regardless of which numbers happen to be load-bearing in this fixture. */
await page.locator('[data-edit="prob"][data-raw="rest"]').first().click();
check('overlay opens prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === 'rest')));
await page.locator('.eip-input').fill('0.5');
await page.keyboard.press('Enter');
const after = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    after => (after.includes('(p=0.5)') && !after.includes('(p=rest)')));
check('editor text updated', after.includes('(p=0.5)') && !after.includes('(p=rest)'));
const svg = await page.locator('#preview svg').innerHTML();
check('recommendation recomputes (Submit bid still leads on these numbers)',
  /Choose Submit bid/.test(svg) && !svg.includes('VERDICT'));
check('one undo reverts the edit', await (async () => {
  await undoStep(page);
  return (await page.evaluate(() => localStorage.getItem('tree-src'))) === before;
})());

// invalid input shakes and stays open
await page.locator('[data-edit="prob"][data-raw="rest"]').first().click();
await page.locator('.eip-input').fill('7');
await page.keyboard.press('Enter');
check('invalid input stays open with .invalid', await until(async () => (await page.locator('.eip-input.invalid').count() === 1)));
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
check('escape closes', await page.locator('.eip-input').count() === 0);

// B3 (I-2): a HOT number's tap supersedes the popover entirely — it binds the persistent
// slider instead, never a second overlay.
await page.locator('[data-edit="prob"][data-hot]').first().click();
await page.waitForTimeout(200);
check('tree: a hot number does not open the text popover',
  await page.locator('.eip-input').count() === 0 && await page.locator('.eip-pop').count() === 0);
check('tree: a hot number binds the persistent slider instead', await page.locator('#explorebar').isVisible());

// label edit
await page.locator('[data-edit="label"]', {hasText: 'No bid'}).click();
await page.locator('.eip-input').fill('Walk away');
await page.keyboard.press('Enter');
check('label rename lands in text and diagram', await until(async () => ((await page.evaluate(() => localStorage.getItem('tree-src'))).includes('Walk away') &&
  (await page.locator('#preview svg').innerHTML()).includes('Walk away'))));

/* card menu: tap a node marker (the invisible >=44px data-hit rect, not the
   ~7px visible mark) → menu → Rename/Edit value or probability/Add/Remove
   each commit a real source change, one undo apiece; a node tap opens the
   NEW menu, not the old node-<kind> add/remove-only popover (superseded, no
   longer emitted at all). "Submit bid" (decision, srcLine 4) carries a
   value; "Outcome" (chance, srcLine 5) carries neither a value of its own
   nor an incoming probability — its own PARENT ("Submit bid") is
   decision-kind, so there is nothing for a p= annotation to mean on this
   node's own line (parse.js only assigns p to children of a chance parent),
   and its "Edit probability…" row is OMITTED outright (the unset-edit fix
   batch, Part 2 — an honest omission, not a dead click); its Rename/Add/
   Remove are still live. "Win" (leaf, srcLine 6) carries both a probability
   and a value on its own line — every row is live. Each action gets its own
   round trip: commit, assert, ONE Meta+z, assert full revert to the
   pre-menu baseline before the next action starts clean. */
{
  check('tree: the old node-<kind> popover target is gone',
    (await page.evaluate(() => document.querySelectorAll('#preview svg [data-edit^="node-"]').length)) === 0);

  const marker = line => page.locator('#preview svg g[data-edit^="cardmenu-"][data-line="' + line + '"] rect[data-hit]');
  /* The figures arrive from the worker and repaint the picture a moment after the first paint, so a marker found in the pending
     picture can be replaced before the tap (its box then reads null). Wait on the page's own signal, #preview[data-sim=final]
     (assets/sim-pending.js), and take the box from the final picture. */
  const tapMarker = async line => {
    let box = null;
    for(let i = 0; i < 40 && !box; i++){
      await page.locator('#preview[data-sim="final"]').waitFor();
      // The final branch can be outside the pane now that Fit protects
      // 12px labels. Exercise the same pan available to the reader.
      await marker(line).scrollIntoViewIfNeeded();
      box = await marker(line).boundingBox();
      if(!box) await page.waitForTimeout(25);
    }
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const t0 = await sourceBaseline(page, 'tree-src');
  const undo = () => undoStep(page);

  // decision node ("Submit bid", srcLine 4): Rename, Edit value, Add option, Remove branch
  await tapMarker(4);
  check('tree: decision marker tap opens the menu with the expected rows', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Edit value…|Explore payoff…|Show in source|＋ Add option|Remove branch')));

  await page.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('tree: decision menu Rename opens the label input prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === 'Submit bid')));
  await page.locator('.eip-input').fill('Place bid');
  await page.keyboard.press('Enter');
  const tRename = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tRename => (tRename.includes('Place bid: -150k') && !tRename.includes('Submit bid: -150k')));
  check('tree: decision menu Rename commits the new label', tRename.includes('Place bid: -150k') && !tRename.includes('Submit bid: -150k'));
  await undo();
  check('tree: one undo restores the pre-rename baseline (decision)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(4);
  await page.locator('.eip-pop button', {hasText: 'Edit value…'}).click();
  check('tree: decision menu Edit value opens the value input prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === '-150k')));
  await page.locator('.eip-input').fill('-200k');
  await page.keyboard.press('Enter');
  const tValue = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tValue => (tValue.includes('Submit bid: -200k')));
  check('tree: decision menu Edit value commits the new value', tValue.includes('Submit bid: -200k'));
  await undo();
  check('tree: one undo restores the pre-value baseline (decision)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(4);
  await page.locator('.eip-pop button', {hasText: 'Add option'}).click();
  const tAdd = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tAdd => (tAdd.includes('New option: 0')));
  check('tree: decision menu Add option inserts a new option line', tAdd.includes('New option: 0'));
  await undo();
  check('tree: one undo restores the pre-add baseline (decision)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(4);
  await page.locator('.eip-pop button.danger', {hasText: 'Remove branch'}).click();
  await page.waitForTimeout(600);
  const tDecRemove = await page.evaluate(() => localStorage.getItem('tree-src'));
  check('tree: decision menu Remove branch drops the option and its whole subtree',
    !tDecRemove.includes('Submit bid') && !tDecRemove.includes('Outcome') && !tDecRemove.includes('Win (p='));
  await undo();
  check('tree: one undo restores the removed option (decision)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  // chance node ("Outcome", srcLine 5): its own PARENT ("Submit bid") is
  // decision-kind, so "Edit probability…" is omitted outright (Part 2, the
  // unset-edit fix batch) — Rename and Remove branch still work.
  await tapMarker(5);
  check('tree: chance marker tap opens the menu WITHOUT Edit probability… (its parent is decision-kind, not chance)', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Show in source|＋ Add outcome|Remove branch')));

  await page.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('tree: chance menu Rename opens the label input prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === 'Outcome')));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await tapMarker(5);
  await page.locator('.eip-pop button.danger', {hasText: 'Remove branch'}).click();
  await page.waitForTimeout(600);
  const tChanceRemove = await page.evaluate(() => localStorage.getItem('tree-src'));
  check('tree: chance menu Remove branch drops the whole subtree', !tChanceRemove.includes('Win') && !tChanceRemove.includes('Lose'));
  await undo();
  check('tree: one undo restores the removed subtree (chance)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  // leaf node ("Win", srcLine 6): Rename, Edit value, Add outcome, Remove — every row live
  await tapMarker(6);
  check('tree: leaf marker tap opens the menu with the expected rows', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') ===
      'Rename…|Edit value…|Edit probability…|Explore odds…|Explore payoff…|Show in source|＋ Add outcome|Remove')));

  await page.locator('.eip-pop button', {hasText: 'Rename…'}).click();
  check('tree: leaf menu Rename opens the label input prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === 'Win')));
  await page.locator('.eip-input').fill('Won');
  await page.keyboard.press('Enter');
  const tLeafRename = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tLeafRename => (tLeafRename.includes('Won (p=0.3-0.45)') && !tLeafRename.includes('Win (p=0.3-0.45)')));
  check('tree: leaf menu Rename commits the new label', tLeafRename.includes('Won (p=0.3-0.45)') && !tLeafRename.includes('Win (p=0.3-0.45)'));
  await undo();
  check('tree: one undo restores the pre-rename baseline (leaf)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(6);
  await page.locator('.eip-pop button', {hasText: 'Edit value…'}).click();
  check('tree: leaf menu Edit value opens the value input prefilled', await until(async () => (await page.locator('.eip-input').inputValue() === '2M to 5M')));
  await page.locator('.eip-input').fill('3M to 6M');
  await page.keyboard.press('Enter');
  const tLeafValue = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tLeafValue => (tLeafValue.includes('Win (p=0.3-0.45): 3M to 6M')));
  check('tree: leaf menu Edit value commits the new value', tLeafValue.includes('Win (p=0.3-0.45): 3M to 6M'));
  await undo();
  check('tree: one undo restores the pre-value baseline (leaf)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(6);
  await page.locator('.eip-pop button', {hasText: 'Add outcome'}).click();
  const tLeafAdd = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tLeafAdd => (tLeafAdd.includes('New outcome')));
  check('tree: leaf menu Add outcome grows a first child under the leaf', tLeafAdd.includes('New outcome'));
  await undo();
  check('tree: one undo restores the pre-add baseline (leaf)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  await tapMarker(6);
  await page.locator('.eip-pop button.danger', {hasText: 'Remove'}).click();
  await page.waitForTimeout(600);
  const tLeafRemove = await page.evaluate(() => localStorage.getItem('tree-src'));
  check('tree: leaf menu Remove drops the node', !tLeafRemove.includes('Win (p=0.3-0.45)'));
  await undo();
  check('tree: one undo restores the removed leaf', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  /* regression: the >=44px marker hit rect must NOT swallow this node's own
     short label/value/prob text. drawEdge places the label/value/prob band
     just above-left of the marker; a box centred on the marker stole the tap
     for a bare "0" value (Lose srcLine 7, No bid srcLine 8), so the direct
     field editor never opened. Assert elementFromPoint at each field centre
     resolves to the FIELD, not the cardmenu hit rect — the geometry the bug
     turned on — then that tapping it opens the input, not the menu. */
  for(const line of [7, 8]){
    const hit = await page.evaluate(l => {
      const t = document.querySelector('#preview svg [data-edit="value"][data-line="' + l + '"]');
      if(!t) return 'no-tspan';
      const r = t.getBoundingClientRect();
      const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const e = el && el.closest('[data-edit]');
      return e ? e.getAttribute('data-edit') : 'none';
    }, line);
    check('tree: bare "0" value at line ' + line + ' is directly tappable (marker hit rect does not steal it)', hit === 'value');
  }
  {
    const box = await page.locator('#preview svg [data-edit="value"][data-line="8"]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check('tree: tapping the bare "0" value binds the persistent slider (it is load-bearing), not the value editor', await until(async () => (await page.locator('.eip-pop').count() === 0 && await page.locator('.eip-input').count() === 0 &&
      await page.locator('#explorebar').isVisible())));
    check('tree: the bound slider carries a real min/max track for this value', await page.evaluate(() => {
      const r = document.getElementById('exploreRange');
      return isFinite(parseFloat(r.min)) && isFinite(parseFloat(r.max)) && parseFloat(r.max) > parseFloat(r.min);
    }));
    await page.locator('#exploreClose').click();
    await page.waitForTimeout(150);
    check('tree: closing the slider hides the explore bar', !(await page.locator('#explorebar').isVisible()));
  }

  /* root node ("Bid decision", srcLine 3 — a DECISION root here): the explicit
     root shows Add and source navigation — no Rename/Edit/Remove. Remove is
     the whole-tree-deletion hazard (the root IS the tree); Rename/Edit were
     dead rows (the root marker has no incoming edge, so no label/value/prob
     tspan exists for it). The root's ＋ Add is the only way to add a top-level
     node anywhere in the tool, so Add must still work exactly as before. The
     label's noun tracks the root's kind (decision → option, chance/leaf →
     outcome), matching what childLineFor actually inserts. */
  await tapMarker(3);
  check('tree: explicit decision root can open its source or add an option', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === '＋ Add option|Show in source')));
  check('tree: root menu offers no Remove (whole-tree deletion hazard closed)',
    await page.locator('.eip-pop button.danger').count() === 0);

  await page.locator('.eip-pop button', {hasText: 'Add option'}).click();
  const tRootAdd = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tRootAdd => (tRootAdd === t0 + '\n  New option: 0'));
  check('tree: decision-root menu Add option appends a new top-level option after the whole subtree',
    tRootAdd === t0 + '\n  New option: 0');
  await undo();
  check('tree: one undo restores the pre-add baseline (decision root)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === t0);

  // a non-root node still gets its full menu — the root change is scoped to the root only
  await tapMarker(4);
  check('tree: a non-root (decision) marker still opens its full unchanged menu', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'Rename…|Edit value…|Explore payoff…|Show in source|＋ Add option|Remove branch')));
  await page.keyboard.press('Escape');

  /* non-decision root: a FRESH single-line root ("Just a number: 5") parses as
     LEAF-kind — this is the primary mobile build-a-tree starting point. Its
     Add row must read "＋ Add outcome" (NOT "option"), because childLineFor on
     a leaf/chance root inserts "New outcome (p=…)"; the label must match the
     insertion. Rewrite the whole editor to that one line, then round-trip. */
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type('Just a number: 5');
  const tLeafRoot = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    async tLeafRoot => (tLeafRoot === 'Just a number: 5' &&
    (await page.locator('#preview svg g[data-edit="cardmenu-root-leaf"][data-line="0"]').count()) === 1));
  check('tree: fresh single-line root really is a leaf-kind root at line 0',
    tLeafRoot === 'Just a number: 5' &&
    (await page.locator('#preview svg g[data-edit="cardmenu-root-leaf"][data-line="0"]').count()) === 1);

  await tapMarker(0);
  check('tree: explicit leaf root can open its source or add an outcome', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === '＋ Add outcome|Show in source')));
  check('tree: leaf-root menu offers no Remove',
    await page.locator('.eip-pop button.danger').count() === 0);

  await page.locator('.eip-pop button', {hasText: 'Add outcome'}).click();
  const tLeafRootAdd = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tLeafRootAdd => (tLeafRootAdd === tLeafRoot + '\n  New outcome (p=rest): 0'));
  check('tree: leaf-root menu Add outcome inserts an OUTCOME line (label matches insertion)',
    tLeafRootAdd === tLeafRoot + '\n  New outcome (p=rest): 0');
  await undo();
  check('tree: one undo restores the pre-add baseline (leaf root)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === tLeafRoot);

  /* two-undo add+rename sequence (mirrors why's own coverage): rename the
     fresh label after Add outcome, then two undos restore the exact pre-add
     baseline — proves the insert lands as its own isolated undo group even
     when a rename follows it immediately (wave 2A: insertAndSelect now tags
     its dispatch so it can never merge into a preceding edit). */
  await tapMarker(0);
  await page.locator('.eip-pop button', {hasText: 'Add outcome'}).click();
  check('tree: Add outcome opens the fresh inline label field, prefilled', await until(async () => ((await page.locator('.eip-input').inputValue()).includes('New outcome'))));
  await page.locator('.eip-input').fill('Renamed outcome');
  await page.keyboard.press('Enter');
  check('tree: Enter commits the renamed outcome label', await until(async () => ((await page.evaluate(() => localStorage.getItem('tree-src'))).includes('Renamed outcome'))));
  await undo();
  await undo();
  check('tree: two undo steps restore the pre-add baseline (leaf root, rename then creation)',
    (await page.evaluate(() => localStorage.getItem('tree-src'))) === tLeafRoot);

  /* IMPLICIT root: two top-level lines that carry (p=…) parse (zero warnings)
     to a synthetic wrapper of kind='chance' at line -1. It DISPLAYS as chance,
     but childLineFor(-1) is kind-blind and always inserts a top-level
     "New option: 0" — so the label must be pinned to "＋ Add option", not the
     "outcome" the chance kind would otherwise imply. This is the case the
     explicit-leaf test missed. */
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type('Option A (p=0.5): 10\nOption B (p=rest): 20');
  const tImplicit = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    async tImplicit => (tImplicit === 'Option A (p=0.5): 10\nOption B (p=rest): 20' &&
    (await page.locator('#preview svg g[data-edit="cardmenu-root-decision"][data-line="-1"]').count()) === 1));
  check('tree: two (p=…) tops parse to an implicit chance root, but its menu kind is pinned to root-decision at line -1',
    tImplicit === 'Option A (p=0.5): 10\nOption B (p=rest): 20' &&
    (await page.locator('#preview svg g[data-edit="cardmenu-root-decision"][data-line="-1"]').count()) === 1);

  await tapMarker(-1);
  check('tree: implicit-root marker tap opens an Add-only menu reading exactly "＋ Add option" (NOT outcome, despite the chance kind)', await until(async () => ((await page.locator('.eip-pop button').allInnerTexts()).join('|') === '＋ Add option')));
  check('tree: implicit-root menu offers no Remove',
    await page.locator('.eip-pop button.danger').count() === 0);

  await page.locator('.eip-pop button', {hasText: 'Add option'}).click();
  const tImplicitAdd = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')),
    tImplicitAdd => (tImplicitAdd === tImplicit + '\nNew option: 0'));
  check('tree: implicit-root menu Add option inserts an OPTION line (label matches childLineFor(-1) insertion)',
    tImplicitAdd === tImplicit + '\nNew option: 0');
  await undo();
  check('tree: one undo restores the pre-add baseline (implicit root)', (await page.evaluate(() => localStorage.getItem('tree-src'))) === tImplicit);
}

check('no console/page errors', errors.length === 0);
}

/* ---- engine-audit fixes (TR-14, TR-4, TR-5): the words on a losing outcome's menu and slider, a probability
   commit that carries its siblings, and an exported picture that says what the page says ---- */
if(scope.wants('tree')){
  const origin = process.env.BASE || 'http://localhost:8087';
  const open = async src => {
    const page = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
    const errs = trackErrors(page);
    await page.goto(origin + '/tree/#' + await encodeHash({t: src}), {waitUntil: 'networkidle'});
    await page.locator('#preview svg').waitFor();
    await page.waitForTimeout(500);
    return {page, errs};
  };
  const tapMarker = async (page, line) => {
    const box = await page.locator('#preview svg g[data-edit^="cardmenu-"][data-line="' + line + '"] rect[data-hit]').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };

  /* TR-14: Reject is a LOSING outcome; its menu row and slider call its probability "odds" */
  {
    const {page, errs} = await open('title: Odds check\nR\n  Pilot\n    Adopt (p=0.3): 1M\n    Reject (p=0.7): 0\n  Wait: 350k');
    await tapMarker(page, 4);
    check('tree: a losing outcome\'s menu says "Explore odds…" (not "success odds")', await until(async () => {
      const rows = (await page.locator('.eip-pop button').allInnerTexts());
      return rows.includes('Explore odds…') && !rows.some(r => /success odds/.test(r));
    }));
    await page.locator('.eip-pop button', {hasText: 'Explore odds…'}).click();
    check('tree: the slider on a losing outcome reads "Reject: odds"', await until(async () => (await page.locator('#exploreLabel').innerText()) === 'Reject: odds'));
    check('tree: the slider\'s accessible name says odds, never success odds',
      await page.locator('#exploreRange').getAttribute('aria-label') === 'Reject odds');

    /* TR-4: Adopt (0.3) and Reject (0.7) have no rest sibling. Moving Adopt to 0.4 rewrites Reject to 0.6 in
       the SAME undoable edit, so the text says what the slider said */
    await page.locator('#exploreClose').click();
    const before = await sourceBaseline(page, 'tree-src');
    await page.locator('[data-edit="prob"][data-line="3"]').first().click();
    await page.locator('#exploreRange').waitFor({state: 'visible'});
    await page.locator('#exploreRange').evaluate(el => {
      el.value = '0.4';
      el.dispatchEvent(new Event('input', {bubbles: true}));
      el.dispatchEvent(new Event('change', {bubbles: true}));
    });
    check('tree: committing the slider on an outcome with no rest sibling rewrites its sibling too (0.4 / 0.6)', await until(async () => {
      const t = await page.evaluate(() => localStorage.getItem('tree-src'));
      return /Adopt \(p=0\.4\)/.test(t) && /Reject \(p=0\.6\)/.test(t);
    }));
    await undoStep(page);
    check('tree: ONE undo restores both lines', (await page.evaluate(() => localStorage.getItem('tree-src'))) === before);
    check('tree: odds checks leave no console/page errors', errs.length === 0);
    await page.close();
  }

  /* The list under the picture: ranked, each row opens that input's slider, and it follows an edit and goes when nothing is a range */
  {
    const {page, errs} = await open('title: Worth check\nR\n  Launch: -150\n    Demand\n      Strong (p=20%-60%): 10-1000\n      Weak (p=rest): 0\n  Do nothing: 0');
    const rows = page.locator('#findout button');
    check('tree: what is worth finding out is listed, the most valuable first', await until(async () => {
      const text = await rows.allInnerTexts();
      return text.length === 2 && /Strong · Launch payoff/.test(text[0]) && /Strong · Launch odds/.test(text[1]);
    }));
    await rows.nth(1).click();
    check('tree: a row opens the slider for its own input', await until(async () => (await page.locator('#exploreLabel').innerText()) === 'Strong: odds'));
    await page.locator('#exploreClose').click();
    const fixed = await open('title: Fixed check\nR\n  A: 90\n  B: 10');
    check('tree: a tree with no ranges has no list', await fixed.page.locator('#findout').isHidden());
    const bare = await open('title: Names only\nR\n  A\n    X (p=0.2-0.4)\n    Y (p=rest)\n  B');
    check('tree: a tree with no payoffs yet has no list', await bare.page.locator('#findout').isHidden());
    check('tree: worth finding out leaves no console/page errors', errs.length + fixed.errs.length + bare.errs.length === 0);
    await fixed.page.close(); await bare.page.close(); await page.close();
  }

  /* TR-5: the pick at average values and the simulation disagree (odds that do not sum to one are scaled in every run): the
     page says so, and so does the exported picture, whose flip list says it stands on average values */
  {
    const {page, errs} = await open('title: Seam check\nR\n  Bold\n    Hit (p=0.05-0.9): 1M\n    Miss (p=0.5): 0\n  Safe: 470k');
    const seam = 'At average values, Bold is ahead. Across the full ranges, Safe is ahead.';
    check('tree: the page shows the seam line', (await page.locator('#seam').innerText()).trim() === seam);
    await openExportMenu(page);
    const download = page.waitForEvent('download');
    await page.locator('#dlsvg').click();
    const file = await download;
    const svg = readFileSync(await file.path(), 'utf8');
    check('tree: the exported SVG carries the seam line', svg.includes('At average values, Bold is ahead'));
    check('tree: the exported flip list is labelled as standing on average values', svg.includes('Flip points at average values'));
    check('tree: seam checks leave no console/page errors', errs.length === 0);
    await page.close();
  }

  /* Names typed before numbers: the page recommends nothing, states no expected value, shows each unvalued outcome as
     "no value", and the outcome stays the place a value is typed. Visible text only (innerText), at 1280 and on a phone. */
  {
    const BARE = 'Build or buy\n  Build in house\n  Buy a licence\n  Wait a quarter';
    const BANNED = /RECOMMENDED PATH|EXPECTED|ALTERNATIVE|CHOSEN|too close to call|higher expected value|Choose |\bEV\b|£0/;
    const NOTICE = 'No values yet. Give each outcome a value to compare the options.';
    const drive = async (label, pagePromise, editRow) => {
      const page = await pagePromise;
      const errs = trackErrors(page);
      await page.goto(origin + '/tree/#' + await encodeHash({t: BARE}), {waitUntil: 'networkidle'});
      await page.locator('#preview svg').waitFor();
      const shown = async () => (await page.locator('#preview').innerText()).replace(/\s+/g, ' ');
      check('tree unvalued (' + label + '): the verdict says there are no values yet', await until(async () => (await shown()).includes(NOTICE)));
      const text = await shown();
      check('tree unvalued (' + label + '): nothing names a choice or states an expected value: ' + (text.match(BANNED) || ['clean'])[0], !BANNED.test(text));
      check('tree unvalued (' + label + '): each of the three outcomes shows "no value"', (text.match(/no value/g) || []).length === 3);
      check('tree unvalued (' + label + '): the picture carries no EV figure', !/\bEV\b/.test(await page.locator('#preview').innerText()));
      await editRow(page);
      const src = await untilValue(() => page.evaluate(() => localStorage.getItem('tree-src')), t => t.includes('Build in house: 40k'));
      check('tree unvalued (' + label + '): typing 40k writes "Build in house: 40k" into the source', /\n  Build in house: 40k\n/.test(src));
      check('tree unvalued (' + label + '): the artefact then recommends normally', await until(async () => /Choose Build in house/.test(await shown())));
      check('tree unvalued (' + label + '): leaves no console/page errors', errs.length === 0);
      await page.close();
    };
    await drive('1280', browser.newPage({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'}), async page => {
      await page.locator('#preview svg [data-edit="value"][data-line="1"]').click();
      await page.locator('.eip-input').waitFor();
      check('tree unvalued (1280): clicking "no value" opens the value editor, empty', await page.locator('.eip-input').inputValue() === '');
      await page.locator('.eip-input').fill('40k');
      await page.keyboard.press('Enter');
    });
    const phoneCtx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
    await drive('iPhone 13', phoneCtx.newPage(), async page => {
      const box = await page.locator('#preview svg g[data-edit="cardmenu-leaf"][data-line="1"] rect[data-hit]').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.locator('.eip-pop button', {hasText: 'Edit value…'}).click();
      await page.locator('.eip-input').waitFor();
      await page.locator('.eip-input').fill('40k');
      await page.keyboard.press('Enter');
    });
    await phoneCtx.close();
  }
}

/* ---- tree: cardmenu-decision "Edit value…" on a node with NO value yet
   (the unset-edit fix batch, Part 2) — a decision node's own line carries no
   trailing money amount when every branching happens further down the tree.
   render.js emits no inline data-edit="value" target at all in that case, so
   the row must fall back to opening the same interaction anchored at the
   card-menu trigger (assets/edit-in-place.js's opens-row fallback, Part 1),
   landing in a fresh empty input rather than doing nothing. ---- */
if(scope.wants("tree")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await p.locator('.cm-content').click();
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('Root\n  Branch A\n    Sub1: 10\n    Sub2: 20\n  Branch B: 5');
  await p.waitForTimeout(700);
  const before = await sourceBaseline(p, 'tree-src');
  // "Branch A" is srcLine 1 by construction (line 0 is the root) — the
  // card-menu <g> itself carries no label text (unlike roadmap's single-
  // group card markup), so tree tests key off the known line, same idiom
  // as tapMarker above.
  const line = 1;
  check('tree: "Branch A" has no inline value target (no value authored yet)',
    (await p.locator('#preview svg [data-edit="value"][data-line="' + line + '"]').count()) === 0);

  const box = await p.locator('#preview svg g[data-edit^="cardmenu-"][data-line="' + line + '"] rect[data-hit]').boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.locator('.eip-pop button', {hasText: 'Edit value…'}).click();
  check('tree: Edit value… on a valueless decision node opens an EMPTY input (not silence)', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('8k');
  await p.keyboard.press('Enter');
  const after = await untilValue(() => p.evaluate(() => localStorage.getItem('tree-src')),
    after => (after.includes('Branch A: 8k') && !after.includes('Branch B: 8k')));
  check('tree: commit appends the value annotation, keeping the rest of the line intact',
    after.includes('Branch A: 8k') && !after.includes('Branch B: 8k'));
  await p.locator('.cm-content').click();
  await p.keyboard.press('ControlOrMeta+z');
  check('tree: one undo reverts the value-set edit', await until(async () => ((await p.evaluate(() => localStorage.getItem('tree-src'))) === before)));
  check('tree valueless-decision: no console/page errors', errs.length === 0);
  await p.close();
}

/* ---- tree: prob set-when-unset through the NORMAL INLINE target, not the
   fallback (review pass, unset-edit fix batch) — a chance parent with two or
   more children lacking p= gets each one defaulted to p={0,0} WITH A WARNING
   (parse.js's finalise()): a real, editable p but no "(p=...)" text on the
   line yet, so the rendered target's own data-raw is already "" — no missing
   target here, the fallback never engages. The sibling under test carries a
   colon INSIDE ITS LABEL ("Note: sub label") specifically to lock the P1 fix
   (applies.prob must anchor on the true value colon, not the label's own). ---- */
if(scope.wants("tree")){
  const p = await browser.newPage({viewport: {width: 1500, height: 1000}, reducedMotion: 'reduce'});
  const errs = trackErrors(p);
  await p.goto(BASE, {waitUntil: 'networkidle'});
  await p.locator('.cm-content').click();
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.press('Delete');
  await p.keyboard.insertText('Chance\n  A (p=0.4): 10\n  Note: sub label: 20\n  B: 30');
  await p.waitForTimeout(700);
  const before = await sourceBaseline(p, 'tree-src');

  // srcLine 2 = "  Note: sub label: 20" — real p (defaulted 0), no annotation yet
  check('tree: the parse-defaulted sibling already carries an inline prob target with an empty raw',
    await p.locator('#preview svg [data-edit="prob"][data-line="2"][data-raw=""]').count() === 1);
  await p.locator('#preview svg [data-edit="prob"][data-line="2"]').click();
  check('tree: clicking it opens the plain input, prefilled empty (not the slider, not silence)', await until(async () => (await p.locator('.eip-input').count() === 1 && await p.locator('.eip-input').inputValue() === '')));
  await p.locator('.eip-input').fill('0.25');
  await p.keyboard.press('Enter');
  const after = await untilValue(() => p.evaluate(() => localStorage.getItem('tree-src')),
    after => (after.includes('Note: sub label (p=0.25): 20')));
  check('tree: the annotation lands right before the TRUE value colon — the label’s own colon is untouched',
    after.includes('Note: sub label (p=0.25): 20'));
  await p.locator('.cm-content').click();
  await p.keyboard.press('ControlOrMeta+z');
  check('tree: one undo reverts the prob-set edit', await until(async () => ((await p.evaluate(() => localStorage.getItem('tree-src'))) === before)));
  check('tree prob set-when-unset (inline): no console/page errors', errs.length === 0);
  await p.close();
}
