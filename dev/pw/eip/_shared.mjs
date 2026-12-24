/* What every edit-in-place file shares: one browser, one list of results and the tapping and undo helpers.
   dev/pw/check-eip.mjs runs the files one after another. */
import {chromium} from 'playwright';
import {openRoadmapSource} from '../_harness.mjs';
import {scopeFor} from '../_scope.mjs';
export const scope = scopeFor('check-eip.mjs');
export const BASE = (process.env.BASE || 'http://localhost:8087') + '/tree/';
export const browser = await chromium.launch();
export const results = [];
export const check = (name, ok) => {
  scope.checked();
  const result = (ok ? 'PASS ' : 'FAIL ') + name;
  results.push(result);
  if(!ok) console.error(result); // keep actionable failures visible in long CI logs
};

/* ONE undo, waited for by condition rather than by 500ms — 2026-08-18.

   Eleven blocks defined this same three-line shape and 67 call sites each paid a
   flat half-second for it, which is ~34s of the suite that caps every parallel run.

   The wait is "the doc has LEFT the state the edit put it in", never "the doc has
   arrived at the baseline": arrival is exactly what the check() after every call
   asserts, so polling for it would be polling the assertion. An undo writes the
   whole document in one setItem, so there is no intermediate value to catch — the
   write this poll observes IS the write the assertion then reads.

   A stuck undo therefore costs 4s and fails the caller's own check by name, rather
   than passing on a doc that never moved. */
/* One shape for the thirteen copies this replaced. The dedup was worth having; the
   SPEEDUP that came with it was not, and is withdrawn here.

   The trailing 500ms is NOT a settle and must never be converted to a poll: it is
   CodeMirror's newGroupDelay boundary. Without it the next edit merges into the
   undo's history group, so a LATER single undo pops more than the test expects and
   lands somewhere other than the baseline it compares against. Replacing it with
   `untilValue(v => v !== was)` returns after the ~120ms write debounce — four times
   too early — which passed locally twice AND passed a full 13-suite gate, then
   failed on CI: `bets: Escape on the kill default-insert restores the exact
   baseline`, 597 PASS / 1 FAIL, run 32203358738. Slower hardware widened the window.
   check-eip is the one suite neither the author nor the review re-ran, and this is
   what was hiding in it. Cost of honesty: ~190s → ~212s.

   There is NO storage poll here, and adding one is the second thing CI rejected.
   The review suggested reading a `was` baseline after the click as a free hardening;
   it is not free. Any await between the .cm-content click and Ctrl+Z is a page
   round-trip, and that click can commit an open edit-in-place input — give the
   commit time to land and Ctrl+Z pops the BLUR-COMMIT instead of the edit under
   test. Fast and serial, the round-trip is too quick to matter; loaded or on CI it
   is not. Measured: with the poll, `bets: Escape on the kill default-insert restores
   the exact baseline` failed on CI (isolated shard) and on both local 3-lane runs,
   while main passed 598/0 under the identical load. Without it, this helper is
   behaviourally identical to the thirteen copies it replaced — a pure dedup, which
   is all it was ever worth. */
export async function undoStep(pg, focus){
  const focused = focus && await focus();
  if(!focused) await pg.locator('.cm-content').click();
  await pg.keyboard.press('ControlOrMeta+z');
  await pg.waitForTimeout(500);
}

/* Roadmap deliberately folds its source while the reading surface has room to
   breathe. Tests that return to source must use the same visible control as an
   author, rather than force a click on an intentionally hidden editor. */
export async function focusRoadmapSource(pg){
  await openRoadmapSource(pg);
  /* a forced click skips the wait for a settled layout, so one made while the rail is still opening can find the editor
     outside the viewport (seen under a loaded gate, 2026-12-07): try again once the layout has had time to settle */
  for(let i = 0; ; i++){
    try{ await pg.locator('.cm-content').click({force:true}); break; }
    catch(e){ if(i >= 3 || !/outside of the viewport/.test(String(e))) throw e; await pg.waitForTimeout(300); }
  }
  return true;
}

/* Card titles can wrap in the final layouts, so their rendered text is not a
   stable selector. `data-raw` is the authored identity exposed for the edit
   target; use it to find the card independently of its line breaks. */
export const roadmapCard = (pg, title) => pg.getByRole('button', {name:'More options: '+title, exact:true});

/* Mobile-emulated contexts: locator.click() scrolls-then-clicks as one step, and a
   trailing scroll-settle event can still land AFTER the click dispatches — racing
   edit-in-place's own scroll-closes-the-popover guard shut before we ever act on it.
   Scrolling first and waiting it out, then clicking raw coordinates, avoids the race
   (real touches never fight their own just-finished scroll this way). */
export async function settledTap(page, loc){
  await loc.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await loc.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  return box;
}

/* Tap a point inside `box` that really belongs to the card-menu target.
   Was a fixed +8/+4 "top-left padding sliver", which is a CLIENT-pixel offset —
   so it silently changed meaning the moment the artefact's fit-scale changed
   (Swiss 6b's metrics row shortened the stage, the SVG fitted smaller, and 8
   client px reached past the padding onto the nested rename target). Scan a few
   candidate points instead and take the first whose top element still resolves
   to the cardmenu — scale-independent, and it fails loudly if none does. */
export async function tapCardMenu(p, box, line = null){
  if(typeof box.scrollIntoViewIfNeeded === 'function'){
    await box.scrollIntoViewIfNeeded();
    // Native scroll events close EIP popovers; let that scroll finish before opening one.
    await p.waitForTimeout(300);
    box = await box.boundingBox();
  }
  const pts = [[4, 3], [8, 4], [3, 2], [box.width - 6, 4], [box.width / 2, 3]];
  for(const [dx, dy] of pts){
    const x = box.x + dx, y = box.y + dy;
    const onMenu = await p.evaluate(([x, y, line]) => {
      const el = document.elementFromPoint(x, y);
      const g = el && el.closest('[data-edit^="cardmenu"]');
      const own = el && el.closest('[data-edit]');
      if(!g || own !== g) return false;
      return line == null || g.getAttribute('data-line') === String(line);
    }, [x, y, line]);
    if(onMenu){ await p.mouse.click(x, y); return; }
  }
  throw new Error('tapCardMenu: no point inside the card resolved to the cardmenu target (line ' + line + ')');
}
