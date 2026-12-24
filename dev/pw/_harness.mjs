/* Shared Playwright-suite helpers. `trackErrors` is the important one: it
   watches BOTH uncaught exceptions (pageerror) AND console.error output and
   returns a growing array — the suites assert it stays empty. It exists
   because the per-suite `page.on('pageerror', …)` watcher was copy-pasted
   ~12 times and two suites (layout, check-eip) drifted to watching only
   pageerror, so a console.error during a workspace-zoom or edit-in-place flow
   passed silently there though the identical bug failed in smoke. One helper,
   one behaviour. */

/* Attach error listeners to a page; returns the array they push into.
   Format mirrors smoke.mjs's original: 'pageerror: …' / 'console: …'. */
export function trackErrors(page){
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}

/* Empty paint attributes in the LIVE DOM — `fill=""` / `stroke=""`.

   getComputedStyle().getPropertyValue() returns '' for a token that doesn't exist,
   with no throw and no warning, and themeColors() feeds those values straight into
   ctx.colors for every renderer. So a renamed or dropped design token blanks the
   paint on every mark, in the browser only: dev/golden.mjs renders with invented
   colours rather than tokens, so the goldens stay byte-identical, and the node-side
   dev/tokens.test.mjs can only catch the shapes its regexes recognise — a review
   demonstrated it can be made blind by one extra level of indirection.

   This is the backstop that does not care HOW the token went missing. Returns the
   offending elements so a failure names them. */
export async function emptyPaint(page){
  return page.evaluate(() => {
    const out = [];
    for(const el of document.querySelectorAll('svg [fill], svg [stroke], svg[fill], svg[stroke]'))
      for(const attr of ['fill', 'stroke']){
        const v = el.getAttribute(attr);
        if(v !== null && v.trim() === '') out.push(el.tagName + '[' + attr + ']');
      }
    return out;
  });
}

/* Look an example up by name rather than by array index. An index (EXAMPLES[1])
   silently rebinds to the wrong example the moment the source list is reordered —
   the exact staleness class this exists to close off (2026-08-15: a stale example
   name/content literal in a suite failed as a mystery Playwright timeout, which
   reads like flake, not a rename). Throws loud and immediately, naming what was
   asked for and what's actually on offer, so a suite fails at lookup time with a
   clear message instead of timing out waiting for a button that no longer exists. */
export function pickExample(list, name){
  const found = list.find(e => e.name === name);
  if(!found) throw new Error(`pickExample: no example named '${name}' — available: ${list.map(e => e.name).join(', ')}`);
  return found;
}

/* Condition polling for the browser suites, replacing fixed waitForTimeout padding.

   `until(fn)` polls until fn() is truthy; `untilValue(read, ok)` polls read() until
   ok(value) holds and returns the LAST value read either way, so a conversion changes
   only the WAIT and leaves the caller's check(...) byte-identical.

   Three properties, each of which cost something to learn (2026-08-17):

   1. TIMEOUT RETURNS, it does not throw — a stuck condition becomes the caller's own
      clean FAIL rather than an anonymous crash. EXCEPT when no call ever completed:
      then the last error is rethrown, because returning undefined there just moves the
      crash to the caller's next property access and throws away the only diagnostic.
      A predicate referencing a `const` declared below it threw TDZ on every iteration,
      was swallowed, and read as a silent 4-second sleep that never tested anything.
   2. A THROW IS TREATED AS "not ready yet" — a target that does not exist YET behaves
      like one that returns null. That is deliberate and must stay: reads such as
      (await getItem()).includes(...) throw a real TypeError before the first write and
      resolve moments later, so erroring on the first throw would break working sites.
      Rule 1 is what stops that leniency hiding a permanent fault.
   3. THE DEADLINE IS RACED, not merely checked between calls. Playwright's own action
      timeout is 30s and many locator reads (inputValue, innerText, boundingBox…) block
      that long on a zero match, so a deadline tested only after `await fn()` is a floor,
      not a ceiling: one such call turns a 4s budget into 30s. That shipped once already. */
const POLL_TIMED_OUT = Symbol('poll-timed-out');

async function raceDeadline(promise, ms){
  let timer;
  const guard = new Promise(resolve => { timer = setTimeout(() => resolve(POLL_TIMED_OUT), ms); });
  try { return await Promise.race([promise, guard]); }
  finally { clearTimeout(timer); }
}

async function poll(step, deadline, attempt){
  let last, lastError, everCompleted = false;
  for(;;){
    const left = deadline - Date.now();
    if(left <= 0) break;
    /* the racer may abandon this call; keep a catch on it so a late rejection
       cannot surface as an unhandled rejection and kill the process */
    const call = Promise.resolve().then(attempt);
    call.catch(() => {});
    try {
      const outcome = await raceDeadline(call, left);
      if(outcome === POLL_TIMED_OUT) break;          // the budget went inside one call
      everCompleted = true;
      last = outcome.value;
      if(outcome.done) return last;
    } catch(err){ lastError = err; }                 // not ready yet — see property 2
    await new Promise(r => setTimeout(r, Math.min(step, Math.max(0, deadline - Date.now()))));
  }
  if(!everCompleted && lastError) throw lastError;   // see property 1
  return last;
}

export function until(fn, {timeout = 4000, step = 25} = {}){
  return poll(step, Date.now() + timeout, async () => {
    const value = await fn();
    return {value, done: !!value};
  });
}

export function untilValue(read, ok, {timeout = 4000, step = 25} = {}){
  return poll(step, Date.now() + timeout, async () => {
    const value = await read();
    return {value, done: !!(await ok(value))};
  });
}

/* Wait for the page to stop changing, instead of sleeping for a guessed time.

   `networkidle` always costs half a second after the last request, and the sleep that usually followed it was sized for the
   slowest machine it ever ran on. Together they were about three quarters of layout.mjs and untouched.mjs (2026-12-24).
   This returns once nothing has happened for `quiet` ms: no request in flight, no DOM change, no running transition, the
   same address and the same boxes for the artefact, the rail and the page. A busy machine cannot pass early, because
   several drawn frames must also agree.

   `quiet` must outlast the timer being waited for. 250 covers the editor's 120ms debounce. Use HASH_QUIET after anything
   that should reach the URL, which is written about 400ms after a render. To prove that something never happens, keep a
   fixed wait: a quiet page is not evidence that a late write is not coming. A page that never settles returns after
   `timeout`, as a fixed wait would have, and leaves the caller's own check to fail. */
export const HASH_QUIET = 600;
const inFlight = new WeakMap();
function watchRequests(page){
  if(inFlight.has(page)) return;
  const open = new Set(), net = {open, last: Date.now()};
  inFlight.set(page, net);
  page.on('request', r => { open.add(r); net.last = Date.now(); });
  for(const event of ['requestfinished', 'requestfailed']) page.on(event, r => { open.delete(r); net.last = Date.now(); });
  // A navigation abandons whatever the old document was still loading.
  page.on('framenavigated', frame => { if(frame === page.mainFrame()) open.clear(); });
}
export async function settled(page, {quiet = 250, timeout = 8000} = {}){
  watchRequests(page);
  const net = inFlight.get(page), deadline = Date.now() + timeout;
  while(Date.now() < deadline){
    await page.evaluate(({quiet, budget}) => new Promise(resolve => {
      const began = performance.now();
      let since = began, frames = 0, before = '';
      const changed = () => { since = performance.now(); frames = 0; };
      const seen = new MutationObserver(changed);
      seen.observe(document, {subtree: true, childList: true, attributes: true, characterData: true});
      const shape = () => location.href + ['#preview svg', '#preview', '.rail', 'main', 'body'].map(s => {
        const b = document.querySelector(s)?.getBoundingClientRect();
        return b ? [b.x, b.y, b.width, b.height].join() : '-';
      }).join('|');
      const moving = () => document.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
      document.fonts.ready.then(function frame(){
        const now = performance.now(), next = shape();
        if(next !== before || moving()){ before = next; changed(); }
        else frames++;
        if((frames >= 5 && now - since >= quiet) || now - began >= budget){ seen.disconnect(); resolve(); }
        else requestAnimationFrame(frame);
      });
    }), {quiet, budget: Math.max(0, deadline - Date.now())});
    if(!net.open.size && Date.now() - net.last >= quiet) return;
    await new Promise(r => setTimeout(r, 25));
  }
}
/* Open an address and wait for it to settle. */
export async function visit(page, url, options){
  watchRequests(page);
  await page.goto(url, {waitUntil: 'load'});
  await settled(page, options);
}

/* A speed limit measured in real milliseconds. Going over it is reported, never failed (Matthew, 2026-12-24): GitHub's
   machines slow down for reasons this repository does not control, and a random red run teaches people to ignore red runs.
   run.mjs copies the SLOW line to the run as a warning. The work itself still has to finish correctly, in its own check. */
export function speedLimit(name, within){
  const line = (within ? 'PASS ' : 'SLOW ') + name;
  if(!within) console.log(line);
  return line;
}

/* PASS/FAIL counts from a results array (raw error lines that are neither are
   ignored). */
export function tally(results){
  return {
    pass: results.filter(r => r.startsWith('PASS')).length,
    fail: results.filter(r => r.startsWith('FAIL')).length,
  };
}

/* Print the summary line and exit. `min` is a FLOOR on real checks run: a suite
   that ran far fewer than usual almost certainly crashed or drew an empty
   driving list (the 'PASS=0 FAIL=0 looks green' trap) — fail loud instead of a
   silent exit 0. Every verify
   suite ends with this so the exit convention lives in one place.

   Also the ONE place every suite ends (2026-08-17), so it's the one place that
   can measure the suite's own wall-clock time without every suite file having to
   do it — `process.uptime()` is the age of THIS node process, and each suite runs
   as its own `node suite.mjs` child (see run.mjs / CI), so it's the suite's real
   elapsed time, not a shared clock. The timing is APPENDED to the existing PASS/FAIL
   prefix, never inserted before or into it — checked nothing parses that text (only
   exit codes are read downstream: run.mjs reads `code` from spawn, CI does
   `node "$s" || exit 1`), but keeping the prefix byte-identical costs nothing and
   protects any future parser too. */
export function report(name, {pass, fail, min}){
  const elapsed = Math.round(process.uptime());
  console.log(`\n${name}: ${pass} PASS, ${fail} FAIL (floor ${min}) in ${elapsed}s`);
  if(pass + fail < min){
    console.log(`FAIL ${name}: only ${pass + fail} checks ran (floor ${min}) — suite likely crashed or a driving list was empty`);
    process.exit(1);
  }
  process.exit(fail ? 1 : 0);
}


/* Source readiness is the editor itself; examples have a separate disclosure. */
export async function openRoadmapSource(page){
  const closed=await page.locator('#workspace').evaluate(el=>el.classList.contains('collapsed')||el.classList.contains('focus-artefact')||el.classList.contains('reading-pending'));
  if(closed)await page.getByRole('button',{name:'Edit source',exact:true}).click();
  await page.locator('.cm-content').waitFor({state:'visible'});
}

/* Stamped-shell pages keep New, Examples, Your work, Save a copy and the rest in
   the File menu of the header; every other page injects its own controls. */
import {SHELL_MANIFEST} from '../shell-manifest.mjs';
export const isShellPage = page => page.locator('[data-tool-header] [data-shell-row]').count().then(n => n > 0);
export async function openFileMenu(page){
  const file = page.locator('[data-shell-file]');
  if(!(await file.evaluate(el => el.open))) await file.locator('summary').click();
  await page.locator('[data-shell-file] .tool-menu').waitFor();
}
/* Click a File menu item by its visible name (the menu closes after the action). */
export async function fileItem(page, name){
  await openFileMenu(page);
  await page.locator('[data-shell-file]').getByRole('button', {name, exact: true}).click();
}
/* Page-ready signal for the saved-copy and share controls: the stamped shell sets data-shell-ready once wired. */
export const recentReady = page => page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
export const openSaveCopy = page => fileItem(page, 'Save a copy…');

/* What went wrong while a page loaded, so a timeout waiting on the page can name its cause: uncaught errors, failed requests
   and HTTP errors, kept from the moment this is called (call it before goto), plus anything the page's own resource timing
   shows failed before that. `note(text)` adds a line the suite knows about, such as a goto error it chose to swallow. */
const trouble = new WeakMap();
export function watchTrouble(page){
  if(trouble.has(page)) return trouble.get(page);
  const lines = [], watch = {lines, note: text => lines.push(text)};
  page.on('pageerror', e => lines.push('pageerror: ' + e.message));
  page.on('requestfailed', r => lines.push('request failed: ' + r.url() + ' (' + (r.failure()?.errorText ?? 'no reason') + ')'));
  page.on('response', r => { if(r.status() >= 400) lines.push('HTTP ' + r.status() + ': ' + r.url()); });
  trouble.set(page, watch);
  return watch;
}
export async function troubleReport(page){
  const lines = [...watchTrouble(page).lines];
  const timing = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(e => e.responseStatus === 0 || e.responseStatus >= 400).map(e => 'resource timing, status ' + e.responseStatus + ': ' + e.name)).catch(() => []);
  for(const t of timing) if(!lines.some(l => l.includes(t.split(': ').slice(1).join(': ')))) lines.push(t);
  return lines.length ? lines.join('\n  ') : 'nothing was recorded (no page error, failed request or HTTP error)';
}

/* Examples are a File item: the list is inside File > Examples and picking one closes File. */
export async function openExamples(page){
  /* The manifest decides whether File carries Examples; a page that grants them
     but lacks the item must fail here, not skip. */
  const tool = new URL(page.url()).pathname.split('/').filter(Boolean).at(-1);
  const toggle = page.locator('[data-shell-file] [data-act=examples]');
  if(!SHELL_MANIFEST[tool]?.examples){
    if(await toggle.count()) throw new Error(`openExamples: ${tool} stamps Examples but its manifest says examples:false`);
    return;
  }
  await openFileMenu(page);
  if(await toggle.getAttribute('aria-expanded') !== 'true'){
    watchTrouble(page);
    try{ await toggle.click(); }
    catch(error){
      /* the header enables Examples only once the page has offered them, so a button that stays disabled means the page's
         script never got that far: say what failed to load instead of only that the click timed out */
      if(await toggle.isDisabled().catch(() => false))
        throw new Error(`openExamples: Examples stayed disabled on ${tool}, so the page never offered them.\n  ${await troubleReport(page)}\n  ${error.message.split('\n')[0]}`, {cause: error});
      throw error;
    }
  }
}

export async function openExportMenu(page){
  const disclosure=page.locator('details.action-disclosure').filter({has:page.locator('summary').filter({hasText:/^Export$/})});
  if(!(await disclosure.evaluate(el=>el.open))) await disclosure.locator('summary').first().click();
}

/* The source as the page holds it before the reader has changed anything. An auto-loaded
   or example-picked source that still equals the loaded example is deliberately NOT in
   localStorage yet (see shouldSaveSource in assets/mobile.js), so a baseline read falls
   back to the editor's own text. After the first edit storage carries every later state. */
export function sourceBaseline(page, key){
  return page.evaluate(k => {
    const saved = localStorage.getItem(k);
    if(saved !== null) return saved;
    const dom = document.querySelector('.cm-content');
    const view = dom && (dom.cmTile?.view || dom.cmView?.view);
    if(view) return view.state.doc.toString();
    return dom ? [...dom.querySelectorAll('.cm-line')].map(l => l.textContent).join('\n') : null;
  }, key);
}
