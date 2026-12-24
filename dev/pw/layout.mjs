import {sourceBaseline} from './_harness.mjs';
import {openExamples} from './_harness.mjs';
/* Hero-layout checks for the three DSL tools: rail collapse, zoom, URL state, stacking. */
import {chromium, devices} from 'playwright';
import {trackErrors, tally, pickExample, until, settled, visit, HASH_QUIET} from './_harness.mjs';
import {EXAMPLES as PROXY_EXAMPLES} from '../../proxy/example.js';
import {scopeFor} from './_scope.mjs';
const scope = scopeFor('layout.mjs');

const TWO_THEORIES = pickExample(PROXY_EXAMPLES, 'Two theories');

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => { scope.checked(); results.push((ok ? 'PASS ' : 'FAIL ') + name); };

/* `deep` marks the three tools that walk the WHOLE workspace contract. The other
   ten keep only the parts that can differ per tool (2026-08-18).

   The reasoning, because the reduction is the risk: the `[` keymap and the four
   zoom endpoints are assets/workspace.js's behaviour, identical in every importer
   (initWorkspace owns both) — thirteen repetitions of them bought one shared module
   tested thirteen times, at 52 page loads and 1.3 checks/second, the worst
   cost-per-unique-thing in the chain. What is NOT shared is the per-tool SHAPE, so
   the deep set is chosen to differ in exactly those dimensions: tree (no source
   trigger, plain width), gauge (a source trigger AND a view trigger, tab hidden
   when narrow), paths (its artefact shares the stage with a receipt column, the one
   tool whose width invariant is arithmetic rather than a floor).

   TWO checks the first version of this reduction moved here and should not have,
   both restored to all thirteen (review, 2026-08-18):

   - The URL round-trip of the collapsed flag was justified as shared-module
     behaviour. It is not: workspace.js writes no hash at all (five exports, none
     touching location), and each app.js carries its OWN serialisation, in two
     divergent conventions — why/map/wardley write `state.e = ws.collapsed() ? 0 : 1`
     while the other ten write `if(ws.collapsed()) state.e = 0`. Every deep tool is
     the second convention, so trimming it left the first with no witness anywhere.
     Per-tool code gets a per-tool check.
   - The desktop width floor is a per-tool invariant, not a shared one — /paths/'s
     receipt-column branch exists precisely because width varies. Gating it on the
     deep set left /timeline/ with no upper-width bound at all: it is the one tool
     that takes the physical-size-floor branch below, which any unchanged width
     satisfies, so a regression capping it at 700px would have passed everything.

   Case's Chapter review shares the receipt-column geometry with Paths. Its own
   native editing and deck flows live in case.mjs; Paths witnesses the shared deep
   workspace behavior for that shape.

   The narrow-stacking check stays on ALL thirteen deliberately. `narrowTab` is
   real per-tool markup, not shared behaviour, and its TRUE branch belongs only to
   why/map/wardley — all three in the reduced set. Every deep tool is narrowTab
   false, so trimming it would have left that branch with no witness anywhere in
   the chain (checked: `#railtab` appears in no other suite's assertions). */
const TOOLS = [
  {path: '/tree/', chip: 'Bid or no bid', deep: true},
  {path: '/why/', chip: 'Reading retention', source: 'Edit source'},
  {path: '/roadmap/', source: 'Edit source', narrowTab: true, chip: 'Reading app roadmap'},
  {path: '/map/', chip: 'Assumption map', source: 'Edit source'},
  {path: '/gauge/', chip: 'Q3 commitment review', view: '#viewreveal', source: 'Edit source', narrowTab: false, deep: true},   // Narrow stacks the visible question source; no duplicate trigger.
  {path: '/timeline/', chip: 'App launch programme', source: 'Edit source', narrowTab: false},   // Timeline's one opener is the labelled Edit source; its rail tab is hidden while collapsed
  {path: '/wardley/', chip: 'Lantern platform', source: 'Edit source'},
  /* Bets keeps source open for editing, but its fit advisory has a named manual
     reader route. That route must release the hidden editor's layout height; a
     zero-width CodeMirror otherwise rewraps into a many-thousand-pixel phantom
     row behind the Field. */
  {path: '/bets/', chip: 'Lantern portfolio', source: 'Edit source', narrowTab: false, reader: 'auto'},   /* lands in the reading view at 1280px (feel pass: decided before first paint), like the energy tools */
  /* Added 2026-08-16. All three import assets/workspace.js and have done since they
     shipped; this list had never caught up, so the rail/collapse/zoom behaviour of
     three tools — paths the largest page in the suite — was never exercised.

     Paths and Proxy Hunt keep the same source control at every width.
     Exercise the diagrams through their workspace tabs. */
  {path: '/case/', chip: 'Morrow · paid tier', source: 'Edit source', narrowTab: false, receiptColumn: true},
  {path: '/paths/', chip: 'Lantern', source: 'Edit source', view: '#workbench-bar [data-act=figures]', receiptColumn: true, deep: true},
  {path: '/proxy/', chip: TWO_THEORIES.name, source: 'Edit source', view: '#workbench-bar [data-act=report]', reader: 'report'},
];

/* Reader-first workspaces are a new, deliberately transient arrival state. The
   ordinary shared-module walk below opens the source and exercises its historic
   collapse/zoom contract; this dedicated pass protects what that old walk cannot:
   arrive on the whole artefact, retain a shareable URL, then return to a real
   CodeMirror authoring surface without the reader reclaiming the rail. */
for(const {path, reader} of TOOLS.filter(t => t.reader)){
  if(!scope.wants(path)) continue;
  /* Bets exposes its reader through the Fit advisory at its normal authoring
     width, so exercise that named route where the guard honestly appears. */
  const page = await browser.newPage({viewport: reader === 'manual' || reader === 'auto' ? {width:1280, height:900} : {width:1440, height:900}, reducedMotion:'reduce'});
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    window.__readerArrivalStates = [];
    const watch = () => {
      const ws = document.getElementById('workspace');
      if(!ws || ws.dataset.readerWatched) return;
      ws.dataset.readerWatched = 'true';
      const note = () => window.__readerArrivalStates.push(ws.dataset.workspaceView || 'unset');
      new MutationObserver(note).observe(ws, {attributes:true, attributeFilter:['class', 'data-workspace-view']});
      note();
    };
    watch();
    new MutationObserver(watch).observe(document, {childList:true, subtree:true});
  });
  await visit(page, BASE + path);
  if(reader === 'manual'){
    await page.getByRole('button', {name:'Open reading view'}).click();
  }
  if(reader==='report') await page.getByRole('button',{name:'Report',exact:true}).click();
  const initial=reader==='report'?'collapsed':'reading';
  const ready = await until(() => page.evaluate(initial => {
    const ws = document.getElementById('workspace'), svg = document.querySelector('#preview svg');
    return !!(ws?.dataset.workspaceView === initial && svg?.getBoundingClientRect().width);
  },initial));
  await settled(page);       // clears the intentional rail transition before measuring its final state
  const arrival = await page.evaluate(() => {
    const ws = document.getElementById('workspace');
    const svg = document.querySelector('#preview svg');
    const preview = document.getElementById('preview');
    const tab = document.getElementById('railtab');
    const advisory = document.querySelector('.fit-readability-advisory');
    const stage = document.querySelector('.stage');
    const s = svg?.getBoundingClientRect(), p = preview?.getBoundingClientRect(), q = stage?.getBoundingClientRect();
    const lastChildBottom = stage ? Math.max(...[...stage.children].map(child => child.getBoundingClientRect().bottom)) : 0;
    return {state:ws?.dataset.workspaceView, rail:document.querySelector('.rail')?.getBoundingClientRect(),
      stage:q && {bottom:q.bottom, lastChildBottom},
      svg:s && {left:s.left, right:s.right, width:s.width}, preview:p && {left:p.left, right:p.right},
      hash:location.hash, tabLabel:tab?.getAttribute('aria-label'), tabExpanded:tab?.getAttribute('aria-expanded'),
      tabControls:tab?.getAttribute('aria-controls'), advisory:!!advisory && !advisory.hidden,
      transitions:window.__readerArrivalStates || []};
  });
  check(path + ' reader: waits for a complete guarded artefact', ready);
  check(path + ' reader: opens on the whole artefact with source tucked away', arrival.state === initial && arrival.rail?.width <= 1);
  check(path + ' reader: preserves the full SVG in a reader pane', !!arrival.svg && !!arrival.preview &&
    arrival.svg.width >= arrival.preview.right - arrival.preview.left - 1);
  check(path + ' reader: releases the hidden source from the layout row', !!arrival.stage &&
    arrival.stage.bottom - arrival.stage.lastChildBottom <= 24);
  check(path + ' reader: exposes Edit source without an advisory', arrival.tabLabel === 'Edit source' &&
    arrival.tabExpanded === 'false' && arrival.tabControls === 'cmhost' && !arrival.advisory);
  check(path + ' reader: no persisted preference or stray view at arrival', arrival.hash === '' &&
    !arrival.transitions.includes(reader==='report'?'reading':'collapsed'));
  if(!ready){
    check(path + ' reader: exposes an operable source return', false);
    check(path + ' reader: no console/page errors' + (errors.length ? ' — ' + errors.slice(0, 2).join(' | ') : ''), errors.length === 0);
    await page.close();
    continue;
  }
  await page.getByRole('button', {name:'Edit source',exact:true}).click();
  const editorFocused = await until(() => page.evaluate(() => document.activeElement?.classList.contains('cm-content')));
  // CodeMirror virtualises its visible lines while the rail opens. Check
  // the actual document, and wait for the edit to land before undoing it.
  const source = () => page.evaluate(async () => {
    const {EditorView} = await import('/assets/vendor/codemirror.js');
    return EditorView.findFromDOM(document.querySelector('.cm-editor')).state.doc.toString();
  });
  const before = await source();
  await page.locator('.cm-content').press('End');
  await page.locator('.cm-content').press(' ');
  const inserted = await until(async () => (await source()).length === before.length + 1);
  await page.keyboard.press('ControlOrMeta+z');
  // The source refresh, debounced hash write and compression finish
  // independently. An absent or intermediate hash is not a passing result.
  const linked = expanded => page.evaluate(async ({before,expanded}) => {
    const {readHashState} = await import('/assets/series.js');
    const hash = await readHashState();
    return hash?.t === before && hash.e === (expanded ? 1 : 0);
  }, {before,expanded});
  const authored = await until(() => linked(true));
  const after = await source();
  const authoring = await page.evaluate(() => ({
    state:document.getElementById('workspace')?.dataset.workspaceView,
    rail:document.querySelector('.rail')?.getBoundingClientRect().width || 0
  }));
  check(path + ' reader: Edit source moves focus into CodeMirror', editorFocused);
  check(path + ' reader: source edit reaches the document', inserted);
  check(path + ' reader: undo restores the complete source', before === after);
  check(path + ' reader: edit/undo remains expanded', authoring.state === 'expanded' && authoring.rail > 0);
  check(path + ' reader: restored source and e=1 reach the URL', authored);
  await page.locator('#railtab').click();
  check(path + ' reader: explicit collapse reaches the URL', await until(() => linked(false)));
  const explicitCollapseURL = page.url();
  const p2 = await browser.newPage({viewport: {width:1440, height:900}, reducedMotion:'reduce'});
  await p2.addInitScript(() => {
    window.__incomingReaderStates = [];
    const watch = () => {
      const ws = document.getElementById('workspace');
      if(!ws || ws.dataset.incomingReaderWatched) return;
      ws.dataset.incomingReaderWatched = 'true';
      const note = () => window.__incomingReaderStates.push(ws.dataset.workspaceView || 'unset');
      new MutationObserver(note).observe(ws, {attributes:true, attributeFilter:['class', 'data-workspace-view']});
      note();
    };
    watch();
    new MutationObserver(watch).observe(document, {childList:true, subtree:true});
  });
  await visit(p2, explicitCollapseURL);
  const explicit = await p2.evaluate(async () => {
    const {readHashState} = await import('/assets/series.js');
    return {state:document.getElementById('workspace')?.dataset.workspaceView,
      rail:document.querySelector('.rail')?.getBoundingClientRect().width || 0, hash:await readHashState(),
      transitions:window.__incomingReaderStates || []};
  });
  check(path + ' reader: an explicit e=0 wins without a reader flash', explicit.state === 'collapsed' && explicit.rail <= 1 &&
    explicit.hash?.e === 0 && !explicit.transitions.includes('reading'));
  await p2.close();
  check(path + ' reader: no console/page errors' + (errors.length ? ' — ' + errors.slice(0, 2).join(' | ') : ''), errors.length === 0);
  await page.close();
}

/* Fine-pointer windows can be narrowed after arriving in reading mode. The
   stacked layout has no rail tab, so it must restore source rather than leave it
   hidden by a stale presentation state. One shared workspace instance proves the
   responsive transition; initial coarse arrivals are covered below for all four. */
if(scope.wants("proxy")){
  const page = await browser.newPage({viewport:{width:1440, height:900}, reducedMotion:'reduce'});
  await visit(page, BASE + '/proxy/');
  await page.locator('#railtab').click();
  await page.locator('.cm-content').waitFor();
  await page.setViewportSize({width:800, height:900});
  await settled(page);
  const stacked = await page.evaluate(() => ({state:document.getElementById('workspace')?.dataset.workspaceView,
    rail:document.querySelector('.rail')?.getBoundingClientRect().width || 0,
    tab:document.getElementById('railtab') && getComputedStyle(document.getElementById('railtab')).display}));
  check('reader fine-pointer resize: stacked layout retains the open source rail and its control', stacked.state === 'expanded' && stacked.rail > 0 && stacked.tab !== 'none');
  await page.close();
}

/* Runs for every tool, deep or not: `narrowTab` is per-tool markup rather than
   shared-module behaviour, and its true branch lives only in the reduced set. */
/* Timeline hides its rail tab while the rail is collapsed (Edit source is its one opener); every other tool reopens with the tab */
async function reopenRail(page){
  const tab = page.locator('#railtab');
  if(await tab.isVisible()) await tab.click(); else await page.locator('#editsource').click();
}

async function narrowStacks(page, path, narrowTab){
  await page.setViewportSize({width: 800, height: 900});
  await settled(page);
  check(path + ' narrow: rail stacks with an appropriate source control', await page.locator('.rail').isVisible() &&
    (narrowTab ? await page.locator('#railtab').isVisible() : !(await page.locator('#railtab').isVisible())));
}

for(const {path, chip, view, source, receiptColumn = false, narrowTab = !!source, deep = false} of TOOLS){
  if(!scope.wants(path)) continue;
  const page = await browser.newPage({viewport: {width: 1720, height: 1000}});
  const errors = trackErrors(page);
  await visit(page, BASE + path);
  if(source){
    await page.getByRole('button', {name: source}).click();
    // Finish opening the editor before handing focus to the File menu.
    await page.locator('.cm-content').first().waitFor();
  }
  await openExamples(page);
  await page.getByRole('button', {name: chip}).click();
  await settled(page);
  if(view){ await page.locator(view).click(); await settled(page); }

  // Case replaces its SVG during resize. A resolved SVG handle can detach before
  // evaluate runs (width 0); query it inside the stable preview's DOM operation.
  const svgW = () => page.locator('#preview').evaluate(preview=>preview.querySelector('svg')?.getBoundingClientRect().width||0);
  check(path + ' rail visible by default', await page.locator('.rail').isVisible());
  const before = await svgW();
  const authorStageWidth = (await page.locator('#preview').boundingBox()).width;
  await page.locator('#railtab').click();
  await settled(page);
  check(path + ' collapse hides rail', !(await page.locator('.rail').isVisible()));
  const after = await svgW();
  /* A density artefact may declare a 1:1 physical-size floor so type never
     becomes smaller than its authored size. In that case it deliberately pans
     at both rail widths rather than growing; every other board should expand. */
  const minReadable = +(await page.locator('#preview svg').getAttribute('data-min-readable-scale') || 0);
  if(receiptColumn){
    /* Brief lays its artefact and the selected-decision receipt out as SIBLING grid
       columns, so this tool alone reaches a smaller svg than the 1624-1875px the
       others do. That was recorded here on 2026-08-16 as a KNOWN GAP said to be
       "capped somewhere between the pane and the renderer"; measuring it on
       2026-08-17 showed the opposite, and Matt reviewed the result and accepts the
       layout. At a 1720px viewport, collapsed: svg 1270 = stage 1270 EXACTLY, with a
       350px receipt and a 16px gap making up the 1636px /proxy/ reaches with no
       second panel. Nothing is clamped — app.js:336's `metrics.width - 366` is that
       same 350 + 16, and app.js:1090 says the wide rail is part of the composition.

       So the invariant is not a threshold, it is the arithmetic: the artefact fills
       its own stage, and artefact + receipt reach the width a sibling reaches. Both
       sides are measured live, so a regression that shrank the artefact without
       giving the width to the receipt (or vice versa) fails here. */
    const stageW = (await page.locator('#preview').boundingBox()).width;
    /* count() first: boundingBox() on a locator that matches nothing waits out the
       full timeout and rejects, which would CRASH the suite where a vanished receipt
       should read as a clean FAIL. */
    const receipt = page.locator(path === '/case/' ? '#inspector' : '.overview-receipt').first();
    const receiptBox = await receipt.count() ? await receipt.boundingBox() : null;
    check(path + ' artefact fills its stage beside the receipt (svg ' + Math.round(after) +
      ' = stage ' + Math.round(stageW) + ')', Math.abs(after - stageW) < 12);
    check(path + ' artefact + receipt reach a sibling\'s width (' + Math.round(after) + ' + ' +
      Math.round(receiptBox?.width || 0) + ')', !!receiptBox && after + receiptBox.width > 1500);
  } else if(path === '/roadmap/') {
    // Chapter reflows beside source, then fills the full reading stage.
    const stageW = (await page.locator('#preview').boundingBox()).width;
    check(path + ' Chapter fits its authoring stage and fills the reading stage (' +
      Math.round(before) + '→' + Math.round(after) + ' = ' + Math.round(stageW) + ')',
      Math.abs(before - authorStageWidth) < 12 && after > before && Math.abs(after - stageW) < 12);
    check(path + ' fills most of viewport (' + Math.round(after) + 'px)', after > 1500);
  } else if(path === '/timeline/') {
    // Observatory reflows its track to the available live width. Native/export
    // intents retain their own dimensions; live type stays at its reading floor.
    const stageW = (await page.locator('#preview').boundingBox()).width;
    check(path + ' Observatory reflows to fill the stage without shrinking text',
      minReadable >= 1 && before >= 760 && after > before && Math.abs(after - stageW) < 12);
  } else {
    check(path + ' diagram grows on collapse or holds its physical-size floor (' + Math.round(before) + '→' + Math.round(after) + ')',
      after > before * 1.2 || (minReadable >= 1 && Math.abs(after - before) < 8));
    check(path + ' fills most of viewport (' + Math.round(after) + 'px)', after > 1500);
  }

  /* URL round-trip of the collapsed flag — ALL thirteen, because the serialisation
     lives in each app.js and comes in two conventions. See the TOOLS comment. */
  await settled(page, {quiet: HASH_QUIET});
  {
    const url = page.url();
    const p2 = await browser.newPage({viewport: {width: 1720, height: 1000}});
    await visit(p2, url);
    check(path + ' collapsed state round-trips', !(await p2.locator('.rail').isVisible()));
    await p2.close();
  }

  /* The shared-module walk (the `[` keymap and four zoom endpoints) runs on the
     deep set only — see the TOOLS comment. Everything a tool can differ in has
     already run above, and the narrow-stacking check below runs for all. */
  if(!deep){
    /* narrowStacks asserts the rail is VISIBLE once stacked, so it needs the rail
       open — the deep path reaches it after `[` has reopened it. Reopening here is
       what the first version of this reduction got wrong: it ran the check straight
       off the collapse and failed all ten shallow tools. 600ms clears the rail's
       0.28s reopen transition, the same margin the `[` check below uses. */
    await reopenRail(page);
    await settled(page);
    await narrowStacks(page, path, narrowTab);
    check(path + ' no console/page errors', errors.length === 0);
    await page.close();
    continue;
  }

  /* keyboard toggle. 600ms (was 300) clears the rail's 0.28s reopen visibility
     transition with margin — 300ms lost the race under CI parallel load and flaked
     '[ reopens rail' recurrently (confirmed pass serially each time). */
  await page.keyboard.press('[');
  await settled(page);
  check(path + ' [ reopens rail', await page.locator('.rail').isVisible());

  /* zoom */
  const fitW = await svgW();
  await page.locator('.zoomctl button', {hasText: '+'}).click();
  await page.locator('.zoomctl button', {hasText: '+'}).click();
  await settled(page);
  const zoomedW = (await page.locator('#preview svg').evaluate(s => s.getBoundingClientRect().width));
  check(path + ' zoom + enlarges beyond fit', zoomedW > fitW * 1.05 || zoomedW > (await page.locator('.preview').evaluate(p => p.clientWidth)));
  await page.locator('.zoomctl button', {hasText: '100%'}).click();
  for(let i = 0; i < 5; i++) await page.locator('.zoomctl button', {hasText: '+'}).click();
  check(path + ' zoom has a disabled maximum endpoint', await page.locator('.zoomctl button', {hasText: '+'}).isDisabled());
  await page.locator('.zoomctl button', {hasText: '100%'}).click();
  for(let i = 0; i < 4; i++) await page.locator('.zoomctl button', {hasText: '−'}).click();
  check(path + ' zoom has a disabled minimum endpoint', await page.locator('.zoomctl button', {hasText: '−'}).isDisabled());
  await page.locator('.zoomctl button', {hasText: 'Fit'}).click();
  await settled(page);
  check(path + ' Fit restores', Math.abs((await svgW()) - fitW) < 8);

  /* narrow stacking */
  await narrowStacks(page, path, narrowTab);
  check(path + ' no console/page errors', errors.length === 0);
  await page.close();
}

/* coarse pointers get the indent bar on the indented DSLs (tree/why) */
if(scope.wants("tree")){
  const ctx = await browser.newContext({...devices['iPhone 13'], colorScheme: 'light'});
  const page = await ctx.newPage();
  await visit(page, BASE + '/tree/');
  await openExamples(page); await page.getByRole('button', {name: 'Bid or no bid'}).click();
  await settled(page);
  check('/tree/ coarse: indent bar visible', await page.locator('.cm-indentbar').isVisible());
  const before = await sourceBaseline(page, 'tree-src');
  await page.locator('.cm-content').tap();
  await page.getByRole('button', {name: 'Indent line'}).tap();
  await settled(page);
  const mid = await page.evaluate(() => localStorage.getItem('tree-src'));
  await page.getByRole('button', {name: 'Outdent line'}).tap();
  await settled(page);
  const after = await page.evaluate(() => localStorage.getItem('tree-src'));
  check('/tree/ coarse: indent/outdent buttons edit the text', mid !== before && after === before);
  await ctx.close();
}

/* A phone already gives source its own card below the artefact. Reader-first is
   therefore desktop presentation, not a second mobile mode. */
{
  for(const device of ['iPhone 13', 'Pixel 7']){
    const ctx = await browser.newContext({...devices[device], colorScheme:'light', reducedMotion:'reduce'});
    for(const {path} of TOOLS.filter(t => t.reader)){
      if(!scope.wants(path)) continue;
      const page = await ctx.newPage();
      await visit(page, BASE + path);
      const mobile = await page.evaluate(() => {
        const ws = document.getElementById('workspace'), rail = document.querySelector('.rail');
        const pv = document.getElementById('preview'), de = document.documentElement, tab = document.getElementById('railtab');
        return {state:ws?.dataset.workspaceView, railVisible:!!rail && getComputedStyle(rail).visibility !== 'hidden',
          sourceBelow:!!rail && !!pv && rail.getBoundingClientRect().top >= pv.getBoundingClientRect().bottom - 1,
          readerControlVisible:!!tab && getComputedStyle(tab).display !== 'none', noOverflow:de.scrollWidth <= innerWidth + 1};
      });
      if(path==='/proxy/'){
        check(path+' '+device+': the source is folded with a reachable toggle',
          mobile.state==='collapsed' && !mobile.railVisible && mobile.readerControlVisible);
        await page.locator('#railtab').tap();
        await page.locator('.cm-content').waitFor({state:'visible'});
      }else check(path + ' ' + device + ': remains source-below, not reader mode',
        mobile.state === 'expanded' && mobile.railVisible && mobile.sourceBelow && !mobile.readerControlVisible);
      check(path + ' ' + device + ': has no document horizontal overflow', mobile.noOverflow);
      await page.close();
    }
    await ctx.close();
  }
}

/* ---- Fit fits the fold, but never at the cost of legibility (2026-07-13) ----
   Fit caps the board's width by its own aspect so the whole artefact lands in view.
   Two ways that can go wrong, neither visible to a phone suite (real phones are
   coarse-pointer and open at natural size, so they never take the Fit branch):
     - a NARROW desktop window (fine pointer, < the 520px bucket) gets the tall
       narrow-relayout artefact, whose aspect × fold crushed it to a fraction of
       the pane — a 120px-wide roadmap;
     - any board the cap would shrink past legibility should keep its size and let
       the user scroll instead.
   So: below the bucket the board still fills its pane, and on a laptop it never
   renders below 70% of the pane. */
for(const [label, viewport, minFill] of [
  ['narrow window', {width: 420, height: 800}, 0.9],
  ['laptop', {width: 1440, height: 900}, 0.7],
]){
  for(const {path, chip, view} of TOOLS){
    if(!scope.wants(path)) continue;
    const page = await browser.newPage({viewport});
    const errors = trackErrors(page);
    await visit(page, BASE + path);
    if(view?.startsWith('#workbench-bar')) await page.locator(view).click();
    else if(view) await page.locator(view).waitFor({timeout: 3000}).catch(() => {});
    await settled(page);
    const m = await page.evaluate(() => {
      const pv = document.querySelector('.preview'), svg = pv && pv.querySelector('svg');
      if(!svg) return null;
      return {svg: svg.getBoundingClientRect().width, pane: pv.clientWidth};
    });
    if(m && m.pane > 0)
      check(`${path} ${label}: board is not crushed (${Math.round(m.svg)}px of ${m.pane}px pane)`,
        m.svg >= m.pane * minFill);
    check(`${path} ${label}: no console/page errors`, errors.length === 0);
    await page.close();
  }
}

/* Paths: the PAGE never scrolls sideways at laptop widths, with the source open or closed. The
   decision receipt is a 350px rail beside the Brief; the grid used to reserve a 520px artefact
   column however few periods a plan had, so a one-period plan at 1280px with the source open put the
   rail 68px past the viewport and cut its text. (The artefact panning inside #preview is a designed
   state and is not what this measures.) */
if(scope.wants('/paths/')){
  const {readFileSync} = await import('node:fs');
  const {encodeHash} = await import('../../assets/series.js');
  const fixture = name => readFileSync(new URL('../../paths/tests/fixtures/' + name, import.meta.url), 'utf8');
  for(const [label, text] of [['arrow plan', fixture('sideways-arrow.txt')], ['reference plan', fixture('sideways-reference.txt')]]){
    for(const width of [1024, 1280, 1440]){
      for(const sourceOpen of [false, true]){
        const page = await browser.newPage({viewport:{width, height:900}, reducedMotion:'reduce'});
        const errors = trackErrors(page);
        await visit(page, BASE + '/paths/#' + await encodeHash({t:text, ...(sourceOpen ? {} : {e:0})}));
        if(!await page.locator('#preview svg').isVisible())await page.getByRole('button',{name:'Figures',exact:true}).click();
        await page.waitForSelector('#preview svg');
        if(sourceOpen && await page.locator('#workspace').evaluate(el => el.classList.contains('collapsed')))
          await page.locator('#railtab').click();
        await settled(page);   // the rail's own width transition
        const m = await page.evaluate(() => {
          const receipt = document.querySelector('.overview-receipt');
          const box = receipt && !receipt.hidden ? receipt.getBoundingClientRect() : null;
          return {over:document.documentElement.scrollWidth - innerWidth, receiptRight:box ? Math.round(box.right) : 0, inner:innerWidth};
        });
        check(`/paths/ ${label} at ${width}, source ${sourceOpen ? 'open' : 'closed'}: the page does not scroll sideways (over by ${m.over}px)`, m.over <= 0);
        check(`/paths/ ${label} at ${width}, source ${sourceOpen ? 'open' : 'closed'}: the receipt ends inside the window (${m.receiptRight} of ${m.inner})`, m.receiptRight <= m.inner);
        check(`/paths/ ${label} at ${width}, source ${sourceOpen ? 'open' : 'closed'}: no console/page errors`, errors.length === 0);
        await page.close();
      }
    }
  }
}

/* The source tab must never be painted over the artefact's own text. Measured on
   what the tab PAINTS (its label text rects, or a 12 by 22px glyph box (a 22px Arial chevron is about 9px wide) at the centre of
   an icon-only tab), not its padded 44px hit box, against every visible text rect
   elsewhere on the page. Both rail states, at 1280. */
for(const {path, reader} of TOOLS){
  if(!scope.wants(path)) continue;
  const page = await browser.newPage({viewport:{width:1280, height:900}, reducedMotion:'reduce'});
  await visit(page, BASE + path);
  // Toggling while the first worker result is pending overrides the initial reader decision.
  if(reader==='report')await page.getByRole('button',{name:'Report',exact:true}).click();
  if(reader) await page.locator('#workspace:not(.reading-pending) #preview svg').first().waitFor({state:'visible'});
  else await settled(page);
  await page.evaluate(() => document.fonts.ready);
  const probe = () => page.evaluate(() => {
    const tab = document.getElementById('railtab');
    const shown = el => !!el && el.checkVisibility?.() !== false && getComputedStyle(el).visibility !== 'hidden';
    if(!shown(tab)) return {hidden:true};
    const clipped = (r, el) => {
      for(let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement){
        const o = getComputedStyle(a);
        if(o.overflowX === 'visible' && o.overflowY === 'visible') continue;
        const b = a.getBoundingClientRect();
        if(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom) return true;
      }
      return false;
    };
    const textRects = (root, skip) => {
      const out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for(let n; (n = walk.nextNode());){
        if(!n.textContent.trim()) continue;
        const el = n.parentElement;
        if(skip && tab.contains(el)) continue;
        if(!shown(el) || el.closest('script,style,noscript,template')) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for(const r of rg.getClientRects()) if(r.width > 0 && r.height > 0 && !clipped(r, el)) out.push({t:n.textContent.trim().slice(0, 30), l:r.left, t0:r.top, r:r.right, b:r.bottom});
      }
      return out;
    };
    const own = textRects(tab, false);
    const T = tab.getBoundingClientRect();
    let paint = own.map(x => ({l:x.l, t0:x.t0, r:x.r, b:x.b}));
    const iconOnly = parseFloat(getComputedStyle(tab).fontSize) < 4 || !own.length;
    if(iconOnly){ const cx = (T.left + T.right) / 2, cy = (T.top + T.bottom) / 2; paint = [{l:cx - 6, t0:cy - 11, r:cx + 6, b:cy + 11}]; }
    const hits = [], GAP = 6;   // the brief is 8px of clear air; 6 leaves rounding room and still fails text that abuts
    for(const x of textRects(document.body, true)) for(const p of paint)
      if(x.l < p.r + GAP && x.r > p.l - GAP && x.t0 < p.b + GAP && x.b > p.t0 - GAP) hits.push(x.t + ' @' + [x.l, x.t0, x.r, x.b].map(Math.round));
    const inside = paint.every(p => p.l >= 0 && p.t0 >= 0 && p.r <= innerWidth && p.b <= innerHeight + scrollY + 4000);
    return {hits, inside, left:T.left >= 0 && T.right <= innerWidth};
  });
  let tabHiddenClosed = false;
  for(const state of ['closed', 'open']){
    if(tabHiddenClosed) continue;   // Timeline hides the tab while closed and opens from its labelled Edit source button; nothing paints
    const collapsed = () => page.evaluate(() => document.getElementById('workspace').classList.contains('collapsed') || document.getElementById('workspace').classList.contains('focus-artefact'));
    if((state === 'closed') !== await collapsed()){
      const tab = page.locator('#railtab');
      if(await tab.isVisible()) await tab.click();
      await settled(page);
    }
    if((state === 'closed') !== await collapsed()){ check(path + ' rail ' + state + ': reached the state', false); continue; }
    const r = await probe();
    if(r.hidden){ tabHiddenClosed = state === 'closed'; check(path + ' rail ' + state + ': tab hidden by design, nothing to paint over text', state === 'closed'); continue; }
    check(path + ' rail ' + state + ': railtab paints over no text' + (r.hits.length ? ' — ' + r.hits.join('; ') : ''), r.hits.length === 0);
    check(path + ' rail ' + state + ': railtab inside the viewport', r.left && r.inside);
  }
  await page.close();
}

/* Coverage: workspace behaviour is a promise made by every tool that imports the
   shared module, so membership is derived from the imports rather than remembered.
   The list had sat at 10 of 13 since case, paths and proxy shipped. */
scope.unscoped();
{
  const {readFileSync, existsSync} = await import('node:fs');
  const {TOOL_DIRS, ENERGY_TOOL_DIRS} = await import('../tool-dirs.mjs');
  const all = [...TOOL_DIRS, ...ENERGY_TOOL_DIRS.map(d => 'energy/' + d)];
  const uses = all.filter(d => {
    const p = new URL('../../' + d + '/app.js', import.meta.url);
    return existsSync(p) && readFileSync(p, 'utf8').includes('assets/workspace.js');
  });
  const missing = uses.filter(d => !TOOLS.some(t => t.path === '/' + d + '/'));
  check('layout covers every workspace tool' + (missing.length ? ' — missing ' + missing.join(' ') : ''),
    missing.length === 0);
}

/* Coverage of the REDUCTION itself (2026-08-18). The list above is derived and
   guarded; the deep SET is hand-picked, so it is now the thing that can rot — mark
   one more tool shallow and a whole shape silently stops being walked. This asserts
   that the deep set still differs in every dimension the deep walk branches on: a
   source trigger present AND absent, a view trigger, and a receipt column present
   AND absent. (narrowTab is deliberately not here — narrowStacks runs for all
   thirteen, so the walk no longer branches on it.)

   KNOWN LIMIT, and it has already bitten once (review, 2026-08-18): this guard sees
   only DECLARED fields, and they are literals in the same array rather than derived
   from the product — so it is strictly weaker than its sibling above, which reads
   app.js's imports. It cannot notice a tool whose claimed distinction was never
   declared. That is exactly how `case` sat in the deep set justified by "opens with
   the rail already expanded": an undeclared property, and one `tree` shares, so the
   guard read the two as identical and stayed green while a fourth tool walked the
   shared module for nothing. Adding a tool here means declaring what makes it
   different, or it is not different. */
{
  const deepSet = TOOLS.filter(t => t.deep);
  const both = (label, f) => deepSet.some(f) && deepSet.some(t => !f(t)) ? null : label;
  const gaps = [
    both('a source trigger present and absent', t => !!t.source),
    both('a receipt column present and absent', t => !!t.receiptColumn),
    deepSet.some(t => !!t.view) ? null : 'a view trigger',
  ].filter(Boolean);
  check('the deep walk still covers every shape it branches on' +
    (gaps.length ? ' — missing ' + gaps.join('; ') : ''), gaps.length === 0);
}

/* Roadmap Fit. A generated axis plus an undated column makes five or more columns the ordinary plan, and the time grid
   used to keep its native width there (2306px for five) and pan silently under a Fit control. Fit now holds the whole
   artefact in the pane for up to seven columns at 1280, with type no smaller than 0.7 of its designed size (the floor
   Fit itself enforces: FIT_READABILITY_FLOOR); past that the page says the plan is too wide, never a silent pan. */
if(scope.wants('/roadmap/')){
  let page, errors;
  const openAt = async (width, text) => {
    page = await browser.newPage({viewport: {width, height: 800}, reducedMotion: 'reduce'});
    errors = trackErrors(page);
    await visit(page, BASE + '/roadmap/#' + Buffer.from(text, 'utf8').toString('base64'));
    await page.locator('#preview svg').waitFor();
  };
  const resizeTo = async width => { await page.setViewportSize({width, height: 800}); await settled(page); };
  const DOC = n => 'title: Reading app roadmap\nlinks: https://tracker.example/browse/{key}\nhorizons: quarterly from Q1 2027 x' + (n - 1) + ', Later\n' +
    'Q1 2027\nPlatform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya]\nSocial: Reading streaks [risk] [key: LAN-152] [owner: Sam]\n' +
    'Q2 2027\nReading: Offline reading [key: LAN-114] [owner: Sam] [needs: LAN-101]\nPlatform: Accessibility audit fixes [key: LAN-180] [fixed: 2027-06-28] -- regulator\'s deadline\n' +
    'Later\nPublishers: Publisher data export [key: LAN-120] [owner: Ana] [blocked]\n';
  /* One page per plan, narrowed and widened in place: Fit has to answer a resized window as well as a fresh one. The width it
     opens at alternates, so both widths are still met on arrival. */
  for(const cols of [4, 5, 6, 7, 8]) for(const [i, vw] of (cols % 2 ? [1440, 1280] : [1280, 1440]).entries()){
    if(i === 0) await openAt(vw, DOC(cols)); else await resizeTo(vw);
    await page.locator('#preview svg[data-chapter-layout="grid"]').waitFor();
    const m = await page.evaluate(() => {
      const pv = document.querySelector('#preview'), svg = pv.querySelector('svg');
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      let min = Infinity;
      for(const t of svg.querySelectorAll('text, tspan')){
        if(!t.textContent.trim()) continue;
        const fs = parseFloat(getComputedStyle(t).fontSize) || 0;
        if(fs) min = Math.min(min, fs * scale);
      }
      const note = document.querySelector('#fitnote');
      return {pans: pv.scrollWidth - pv.clientWidth, minText: min, note: !!note && !note.hidden, noteText: note?.textContent || '',
        fit: document.querySelector('#zoomctl [data-z="fit"]')?.getAttribute('aria-pressed')};
    });
    const tag = 'roadmap Fit at ' + vw + ', ' + cols + ' columns';
    check(tag + ': Fit is selected', m.fit === 'true');
    if(cols <= 7 || vw === 1440){
      check(tag + ': #preview does not scroll sideways (overflow ' + m.pans + 'px)', m.pans <= 1);
      check(tag + ': the smallest text is at least 12px (' + m.minText.toFixed(1) + 'px)', m.minText >= 12);
      check(tag + ': no too-wide note', !m.note);
    } else {
      check(tag + ': cannot fit, and the note says how many do and what to do (' + m.noteText.slice(0, 60) + ')', m.note && m.pans > 1 && /\d+ fit at a readable size/.test(m.noteText) && /100%/.test(m.noteText));
    }
    check(tag + ': no console errors', errors.length === 0);
    if(i === 1) await page.close();
  }
  /* the other views, collapsed rail, in the narrower panes a laptop gives (Fit on) */
  for(const style of ['board', 'focus', 'register']) for(const vw of [1024, 1100]){
    if(vw === 1024) await openAt(vw, 'style: ' + style + '\n' + DOC(5)); else await resizeTo(vw);
    const pans = await page.evaluate(() => { const pv = document.querySelector('#preview'); return pv.scrollWidth - pv.clientWidth; });
    check('roadmap Fit at ' + vw + ', ' + style + ': #preview does not scroll sideways (overflow ' + pans + 'px)', pans <= 1);
    if(vw === 1100) await page.close();
  }
}

/* Bets' board beside a folded editor. It is drawn 1240 wide, so in a 1280 window (a 1196 pane) its right edge sat past the
   pane under a control that reads Fit. It is laid out for a pane from 1152 up, on arrival and on a resize; its words keep
   their size, and the exported board keeps its 1240. */
if(scope.wants('/bets/')){
  const page = await browser.newPage({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  await visit(page, BASE + '/bets/#' + Buffer.from('title: Reading portfolio\nunit: £k\nGrowth\n  Referral flow: stake 80, odds 40-60%, payoff 300-500\n' +
    '  Paid acquisition: stake 220, odds 100%, payoff 150-300\n', 'utf8').toString('base64'));
  await page.locator('#preview svg').waitFor();
  for(const width of [1280, 1366, 1240, 1310]){
    await page.setViewportSize({width, height: 900});
    const read = () => page.evaluate(() => {
      const pv = document.querySelector('#preview'), svg = pv.querySelector('svg'), pane = pv.getBoundingClientRect();
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const texts = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim());
      return {pane: pv.clientWidth, pans: pv.scrollWidth - pv.clientWidth, min: Math.min(...texts.map(t => parseFloat(getComputedStyle(t).fontSize) * scale)),
        cut: texts.filter(t => { const r = t.getBoundingClientRect(); return r.right > pane.right || r.left < pane.left; }).map(t => t.textContent),
        fit: document.querySelector('#zoomctl [data-z="fit"]')?.getAttribute('aria-pressed')};
    });
    /* the board is drawn again a moment after the pane settles; until then the old one is only scaled to it */
    await until(async () => { const m = await read(); return m.pans <= 1 && m.min >= 11.99; });
    const m = await read(), tag = 'bets Fit at ' + width + ', pane ' + m.pane;
    check(tag + ': #preview does not scroll sideways (overflow ' + m.pans + 'px)', m.fit === 'true' && m.pans <= 1);
    check(tag + ': no words are cut at the edge (' + m.cut.join(' | ') + ')', m.cut.length === 0);
    check(tag + ': the smallest text is at least 12px (' + m.min.toFixed(1) + 'px)', m.min >= 11.99);
  }
  check('bets Fit: no console errors', errors.length === 0);
  await page.close();
}

/* Roadmap Fit with the source rail OPEN. The pane beside the rail is 520 to 700 wide on a laptop, and Horizons, Spotlight and
   Register used to keep their 1440 native width there and pan under a control that reads Fit, with only the advice. Each view
   is laid out for the pane instead: nothing pans, no word is cut, and nothing is below 11.5px (titles 16px or more). The
   viewport is the pane plus the rail and the page's own margins (516px), so the pane is the width named. */
if(scope.wants('/roadmap/')){
  const OPEN_DOCS = {
    'five columns': 'title: Reading app roadmap\nhorizons: quarterly from Q1 2027 x4, Later\n' +
      'Q1 2027\nPlatform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya]\nSocial: Reading streaks [risk] [key: LAN-152] [owner: Sam]\n' +
      'Q2 2027\nReading: Offline reading [key: LAN-114] [owner: Sam] [needs: LAN-101]\nPlatform: Accessibility audit fixes [key: LAN-180] [fixed: 2027-06-28] -- regulator\'s deadline\n' +
      'Later\nPublishers: Publisher data export [key: LAN-120] [owner: Ana] [blocked]\n',
    'now, next, later': 'title: Reading app\nhorizons: Now, Next, Later\nNow\nCore: Resume where you stopped on every device [doing] [owner: Priya] -- sync across phone and tablet\n' +
      'Next\nSocial: Reading streaks [risk]\nAccessibility remediation programme [doing]\nLater\nPublishers: Publisher data export [blocked]\n',
  };
  /* one page per plan and view, taken through the three pane widths */
  for(const [docName, doc] of Object.entries(OPEN_DOCS)) for(const style of ['board', 'focus', 'register']){
    const page = await browser.newPage({viewport: {width: 520 + 516, height: 900}, reducedMotion: 'reduce'});
    const errors = trackErrors(page);
    await visit(page, BASE + '/roadmap/#' + Buffer.from('style: ' + style + '\n' + doc, 'utf8').toString('base64'));
    await page.locator('#preview svg').waitFor();
    const tab = page.locator('#railtab');
    if(await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
    for(const pane of [520, 600, 700]){
      await page.setViewportSize({width: pane + 516, height: 900});
      await settled(page);
      const m = await page.evaluate(() => {
        const pv = document.querySelector('#preview'), svg = pv.querySelector('svg');
        const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
        let min = Infinity;
        for(const t of svg.querySelectorAll('text, tspan')){
          if(!t.textContent.trim()) continue;
          const fs = parseFloat(getComputedStyle(t).fontSize) || 0;
          if(fs) min = Math.min(min, fs * scale);
        }
        return {pane: pv.clientWidth, pans: pv.scrollWidth - pv.clientWidth, minText: min, words: svg.hasAttribute('data-words-break'), fit: document.querySelector('#zoomctl [data-z="fit"]')?.getAttribute('aria-pressed'),
          open: document.querySelector('#railtab')?.getAttribute('aria-expanded')};
      });
      const tag = 'roadmap Fit, rail open, ' + docName + ', ' + style + ', pane ' + m.pane;
      check(tag + ': the rail is open and Fit is selected', m.open === 'true' && m.fit === 'true');
      check(tag + ': #preview does not scroll sideways (overflow ' + m.pans + 'px)', m.pans <= 1);
      check(tag + ': no word is cut', !m.words);
      check(tag + ': the smallest text is at least 11.5px (' + m.minText.toFixed(1) + 'px)', m.minText >= 11.5);
      check(tag + ': no console errors', errors.length === 0);
    }
    await page.close();
  }
}

/* The Fit advisory ("Fit would make this artefact hard to read") is shown exactly when Fit would leave the artefact panning
   or scaled below its readable floor, in all thirteen rail tools, at the two laptop sizes, with the rail open. With the rail
   closed it is never shown (the reader already has the room). Timeline and Case showed it on an artefact that fitted: the guard
   judged the landing cap on the artefact's height, not the pane it fits. */
for(const {path} of TOOLS){
  if(!scope.wants(path)) continue;
  for(const [vw, vh] of [[1280, 800], [1024, 768]]){
    const page = await browser.newPage({viewport: {width: vw, height: vh}, reducedMotion: 'reduce'});
    const errors = trackErrors(page);
    await visit(page, BASE + path);
    if(path==='/paths/'||path==='/proxy/')await page.getByRole('button',{name:path==='/paths/'?'Figures':'Report',exact:true}).click();
    const tab = page.locator('#railtab');
    const rail = async open => {
      const now = await tab.isVisible() ? await tab.getAttribute('aria-expanded') === 'true' : !(await page.locator('#workspace.collapsed').count());
      if(now === open) return;
      if(await tab.isVisible()) await tab.click(); else if(open) await page.locator('#editsource:visible').first().click();
      await settled(page, {quiet: 500});   // workspace.js finishes a rail change by a 400ms timer when motion is reduced
    };
    /* a rail toggle re-renders the preview: wait for its picture rather than read an empty pane (CI crashed here once, 2026-12-12) */
    const probe = async () => (await page.waitForSelector('#preview svg', {timeout: 10000}), page.evaluate(() => {
      const pv = document.querySelector('#preview'), svg = pv.querySelector('svg');
      const adv = document.querySelector('.fit-readability-advisory');
      const natural = parseFloat(svg.getAttribute('width')) || svg.viewBox.baseVal.width;
      const declared = parseFloat(svg.getAttribute('data-min-readable-scale')) || 0;
      const scale = svg.getBoundingClientRect().width / natural;
      return {shown: !!adv && !adv.hidden, pans: pv.scrollWidth - pv.clientWidth > 1, scale, floor: Math.max(0.7, declared),
        fit: document.querySelector('#zoomctl [data-z="fit"]')?.getAttribute('aria-pressed')};
    }));
    await rail(true);
    const open = await probe();
    const tag = path + ' at ' + vw + ', rail open';
    const wanted = open.pans || open.scale < open.floor - 0.005;
    check(tag + ': the Fit advisory is shown exactly when the artefact pans or is scaled below its floor (shown ' + open.shown + ', pans ' + open.pans + ', scale ' + open.scale.toFixed(2) + ' of ' + open.floor + ')', open.fit !== 'true' || open.shown === wanted);
    await rail(false);
    const shut = await probe();
    check(path + ' at ' + vw + ', rail closed: the Fit advisory is not shown (' + shut.shown + ')', !shut.shown);
    check(path + ' at ' + vw + ': no console errors', errors.length === 0);
    await page.close();
  }
}

/* The status note (paste confirmation, copied link) stands in the title row, right-aligned against File, and never over the
   tool's name, File, Share or any control. At 1280 and 900 wide, with the longest message any tool emits, its whole text is
   visible and its box meets nothing in the header or the page's controls. */
for(const {path, hash, label} of [
  {path: '/roadmap/', label: 'Roadmap', hash: '#' + Buffer.from('style: register\nhorizons: Now, Next, Later\nNow\nCore: Resume [doing] [owner: Priya]\n', 'utf8').toString('base64')},
  {path: '/timeline/', label: 'Timeline', hash: ''},
  {path: '/bets/', label: 'Bets', hash: ''},
]) for(const vw of [1280, 900]){
  if(!scope.wants(path)) continue;
  const page = await browser.newPage({viewport: {width: vw, height: 800}, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  await visit(page, BASE + path + hash);
  const LONG = 'Source replaced (500 lines). Most of it was not read as Timeline syntax. Undo restores the earlier source. 12 warnings: open the source to read them.';
  const r = await page.evaluate(LONG => {
    const status = document.querySelector('.tool-status');
    status.textContent = LONG;
    return new Promise(res => setTimeout(() => {
    const s = status.getBoundingClientRect();
    const meets = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < s.right - 0.5 && r.right > s.left + 0.5 && r.top < s.bottom - 0.5 && r.bottom > s.top + 0.5; };
    const hits = [...document.querySelectorAll('h1, button, summary, a[href], select, input, textarea, [role="button"], [role="tab"]')]
      .filter(el => !status.contains(el) && el.checkVisibility?.() !== false && meets(el))
      .map(el => el.id || el.tagName.toLowerCase() + ':' + el.textContent.trim().slice(0, 14));
    res({dropped: status.classList.contains('is-dropped'), hits, whole: status.scrollHeight <= status.clientHeight + 1, rowH: status.parentElement.getBoundingClientRect().height, inRow: s.top >= status.parentElement.getBoundingClientRect().top - 0.5 && s.bottom <= status.parentElement.getBoundingClientRect().bottom + 0.5, over: document.documentElement.scrollWidth > innerWidth});
    }, 120));
  }, LONG);
  check(label + ' at ' + vw + ': the status note covers no title or control (' + (r.hits.join(', ') || 'none') + ')', r.hits.length === 0);
  check(label + ' at ' + vw + ': the whole note is visible, in the title row (or under it when it cannot fit in two lines: ' + (r.dropped ? 'dropped' : 'in row') + '), with no sideways scroll', r.whole && (r.inRow || r.dropped) && !r.over);
  check(label + ' at ' + vw + ': no console errors', errors.length === 0);
  await page.close();
}

/* On a 390 phone the status note is a bottom note: fixed to the viewport (so no ancestor's transform or filter has captured it),
   the whole text visible (no clamp, no ellipsis), inside the screen, and clear of the header, the tool's name, the Edit rail
   tab and the view picker. The longest message any tool emits is the paste confirmation with a large source, unread syntax
   and a warning count. */
for(const {path, label} of [
  {path: '/roadmap/', label: 'Roadmap'},
  {path: '/timeline/', label: 'Timeline'},
  {path: '/map/', label: 'Map'},
]){
  if(!scope.wants(path)) continue;
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  await visit(page, BASE + path);
  const LONG = 'Source replaced (500 lines). Most of it was not read as Timeline syntax. Undo restores the earlier source. 12 warnings: open the source to read them.';
  const r = await page.evaluate(LONG => {
    const status = document.querySelector('.tool-status');
    status.textContent = LONG;
    return new Promise(res => setTimeout(() => {
      const s = status.getBoundingClientRect(), cs = getComputedStyle(status);
      const meets = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top; };
      const name = document.querySelector('[data-tool-header] h1, h1');
      const hits = [...document.querySelectorAll('button, summary, a[href], select, input, textarea, [role="button"], [role="tab"]')]
        .filter(el => !status.contains(el) && el.checkVisibility?.() !== false && el.getBoundingClientRect().top < 600 && meets(el))
        .map(el => el.id || el.textContent.trim().slice(0, 20) || el.tagName);
      res({hits, nameHit: !!name && meets(name), pos: cs.position, whole: status.scrollHeight <= status.clientHeight + 1, ellipsis: cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' && cs.webkitLineClamp !== '', inside: s.top >= 0 && s.bottom <= innerHeight && s.left >= 0 && s.right <= innerWidth, bottomGap: innerHeight - s.bottom, over: document.documentElement.scrollWidth > innerWidth, size: parseFloat(cs.fontSize), full: status.textContent === LONG});
    }, 50));
  }, LONG);
  check(label + ' phone: the status note is fixed to the viewport, inside it, at its bottom (gap ' + Math.round(r.bottomGap) + ')', r.pos === 'fixed' && r.inside && r.bottomGap < 40);
  check(label + ' phone: the whole longest note is visible, no clamp or ellipsis', r.whole && !r.ellipsis && r.full);
  check(label + ' phone: the note covers no control in the first screen (' + (r.hits.join(', ') || 'none') + ') and not the tool name', r.hits.length === 0 && !r.nameHit);
  check(label + ' phone: the note is 12px or more and adds no sideways scroll', r.size >= 12 && !r.over);
  await page.evaluate(() => window.scrollTo(0, 300));
  const after = await page.evaluate(() => { const s = document.querySelector('.tool-status').getBoundingClientRect(); return innerHeight - s.bottom; });
  check(label + ' phone: the note stays at the bottom of the screen after scrolling (' + Math.round(after) + ')', after >= 0 && after < 40);
  await ctx.close();
}

/* The Register's grouping (lane, outcome, status, owner) was hidden on a phone, so grouping by owner there meant editing the
   source. It sits under the view picker now, each choice a 44px target, and the choice changes what is drawn. */
if(scope.wants('/roadmap/')){
  const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
  const page = await context.newPage();
  const errors = trackErrors(page);
  const src = 'style: register\nhorizons: Now, Next, Later\nNow\nCore: Resume [doing] [owner: Priya]\nNext\nCore: Streaks [owner: Sam]\nLater\nCore: Widget\n';
  await visit(page, BASE + '/roadmap/#' + Buffer.from(src, 'utf8').toString('base64'));
  await page.locator('#preview svg').waitFor();
  const owner = page.locator('#grouppicker [data-group="owner"]');
  const shown = await owner.isVisible();
  check('roadmap phone: the grouping picker is on screen under the Register', shown);
  if(shown){
    const box = await owner.boundingBox(), others = await page.locator('#grouppicker button:visible').count();
    check('roadmap phone: each grouping choice is a 44px target (' + Math.round(box.height) + 'px high, ' + Math.round(box.width) + 'px wide)', box.height >= 44 && box.width >= 44);
    check('roadmap phone: lane, outcome, status and owner are all offered (' + others + ')', others === 4);
    check('roadmap phone: the picker stays inside the screen', box.x >= 0 && box.x + box.width <= 390);
    await owner.click();
    await page.waitForFunction(() => /No owner/.test(document.querySelector('#preview svg')?.textContent || ''));
    const text = await page.evaluate(() => document.querySelector('#preview svg').textContent);
    check('roadmap phone: choosing By owner groups the Register by owner and keeps it on one screen width', /Priya/.test(text) && /No owner/.test(text) &&
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    check('roadmap phone: By owner pressed', await owner.getAttribute('aria-pressed') === 'true');
  }
  check('roadmap phone: no console errors', errors.length === 0);
  await context.close();
}

/* A long title wraps inside the page and in the artefact; one unbroken run is cut with an ellipsis. It never widens the
   page: a 20,000-character title once made Tree, Map and Gauge 170,843px wide. The page itself is measured, at phone
   and desktop width, for every tool that reads a title: line (the audit's sloppy-input pass, 2026-12-06). */
const LONG_RUNS = [['a 20,000-character title', 'T'.repeat(20000)], ['one 300-character word', 'W'.repeat(300)], ['a 20,000-character source line', '', 'W'.repeat(20000)]];
for(const {path} of TOOLS.filter(t => ['/tree/', '/map/', '/gauge/', '/bets/', '/timeline/', '/why/', '/case/', '/paths/', '/proxy/'].includes(t.path))){
  if(!scope.wants(path)) continue;
  /* One page per tool: each run starts from the document it opened with, and is measured at both widths. */
  const page = await browser.newPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  await visit(page, BASE + path);
  if(path==='/paths/'||path==='/proxy/'){
    await page.locator('#workbench-bar #railtab').click();
    await page.locator('.cm-content').waitFor();
    await page.locator('#workbench-bar #railtab').click();
  }
  // Forecast fetches the editor on first use. Exercise the same folded
  // view after opening source once, with the real editor as the input.
  if(path==='/timeline/'){
    await page.locator('#editsource').click();
    await page.locator('.cm-content').first().waitFor({state:'visible'});
    await page.locator('#editsource').click();
  }
  await page.locator('.cm-content').first().waitFor({state: 'attached'});
  const readSource = () => page.evaluate(async () => {
    const cm = await import('/assets/vendor/codemirror.js');
    return cm.EditorView.findFromDOM(document.querySelector('.cm-editor')).state.doc.toString();
  });
  const opened = await readSource();
  for(const [i, [kind, title, line]] of LONG_RUNS.entries()){
    const wanted = await page.evaluate(async ({opened, title, line}) => {
      const cm = await import('/assets/vendor/codemirror.js');
      const view = cm.EditorView.findFromDOM(document.querySelector('.cm-editor'));
      const lines = opened.split('\n');
      const paste = text => { view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: text}, userEvent: 'input.paste'}); return view.state.doc.toString(); };
      if(line){   // the long run goes on a content line (not blank, a comment or a setting) near the middle of the document
        let at = Math.floor(lines.length / 2);
        while(at < lines.length - 1 && (!lines[at].trim() || /^\s*\/\//.test(lines[at]) || /^[a-z][a-z-]*\s*:/i.test(lines[at]) && !/^\s/.test(lines[at]))) at++;
        lines[at] += ' ' + line;
        return paste(lines.join('\n'));
      }
      return paste('title: ' + title + '\n' + lines.filter(row => !/^title:/.test(row)).join('\n'));
    }, {opened, title, line});
    /* the pasted run must really be in the page, or the widths below prove nothing */
    if(!wanted.includes(title || line)) throw new Error(path + ': the long run was not pasted');
    for(const [width, height] of i % 2 ? [[1280, 900], [390, 844]] : [[390, 844], [1280, 900]]){
      await page.setViewportSize({width, height});
      await settled(page, {quiet: 500});
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(path + ' ' + width + 'px: ' + kind + ' does not widen the page (' + wide + 'px over)', wide <= 1);
      check(path + ' ' + width + 'px: ' + kind + ' raises no console error', errors.length === 0);
    }
  }
  await page.close();
}

console.log(results.join('\n'));
await browser.close();
scope.report('layout', {...tally(results), min: 146});   // ~90% of 162 measured 2026-08-18 (was 189 of 211; the shared-module walk narrowed to the deep three, and the review restored the round-trip and width floor to all thirteen)
