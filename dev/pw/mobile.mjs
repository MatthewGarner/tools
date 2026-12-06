import {openExamples, openFileMenu} from './_harness.mjs';
/* Mobile foundations gate: phone-width first-run behaviour for in-scope tools.
   Run from dev/pw with both servers up (:8087 tools, :8089 energy), or point
   BASE/EBASE at other servers — same env-knob convention as the sibling suites. */
import {chromium, devices} from 'playwright';
import {readFile} from 'node:fs/promises';
import {TOOL_DIRS, ENERGY_TOOL_DIRS} from '../tool-dirs.mjs';
import {END_STATES, measureEndState, assertEndState, LEGIBLE_FLOOR} from './end-states.mjs';
import {scopeFor} from './_scope.mjs';
const scope = scopeFor('mobile.mjs');

const T = process.env.BASE || 'http://localhost:8087';
const E = process.env.EBASE || 'http://localhost:8089';
// Every tool is swept for phone h-scroll / <16px-fields / scaffold parity — the
// list is DERIVED from tool-dirs.mjs so a new tool can never be silently forgotten
// (merit-order once was, living only in CONTAINERS below). AUTOLOAD and CONTAINERS
// are name-keyed metadata; a coverage guard asserts every key is a real tool.
const ALL = [
  ...TOOL_DIRS.map(d => [d, T + '/' + d + '/']),
  ...ENERGY_TOOL_DIRS.map(d => [d, E + '/' + d + '/']),
];
const ALL_NAMES = new Set(ALL.map(([n]) => n));
// the subset that renders a default SVG example on first-run (gets the extra
// autoload check). NB canvas-output tools (fermi, frequency) also autoload but
// draw to <canvas> — the SVG-presence check below can't see them, so they're out.
const AUTOLOAD_NAMES = new Set(['roadmap', 'tree', 'why', 'map', 'wardley', 'bets', 'cycles', 'risk',
  'gauge', 'timeline', 'signal-vs-noise', 'case', 'paths', 'proxy']);
const AUTOLOAD = ALL.filter(([n]) => AUTOLOAD_NAMES.has(n));

let pass = 0, fail = 0;
const ok = (c, m) => { scope.checked(); if(c){ pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});

for(const [name, url] of ALL){
  if(!scope.wants(name)) continue;
  const page = await ctx.newPage();
  // a swallowed goto used to leave the page on about:blank and let the checks
  // below pass VACUOUSLY (docSW≤vw trivially true) — a dead server read green
  const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, name + ': page loads'); await page.close(); continue; }
  await page.waitForTimeout(900);
  // clientWidth is the stable layout-viewport width; innerWidth expands to fit
  // overflowing content on mobile, which masks exactly the h-scroll we're testing for.
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `${name}: no page-level horizontal scroll (${docSW} <= ${vw})`);
  // A visible editable field under 16px makes iOS Safari zoom the page on focus. Guard it.
  const tiny = await page.evaluate(() => {
    for(const el of document.querySelectorAll('input[type=text],input[type=number],input:not([type]),textarea,.cm-content')){
      if(el.offsetParent === null) continue;
      if(parseFloat(getComputedStyle(el).fontSize) < 16) return (el.id || el.className.toString().slice(0, 20) || el.tagName);
    }
    return null;
  });
  ok(tiny === null, `${name}: no <16px editable field (iOS zoom-on-focus)${tiny ? ' — ' + tiny : ''}`);
  /* page-scaffold parity: the per-tool style.css must carry the house page
     (a tool once shipped with Times New Roman on a transparent body) */
  const parity = await page.evaluate(name => {
    const cs = getComputedStyle(document.body);
    const bg = cs.getPropertyValue('--bg').trim();
    const probe = document.createElement('div');
    probe.style.color = bg;
    document.body.appendChild(probe);
    const bgResolved = getComputedStyle(probe).color;
    probe.remove();
    const h1 = document.querySelector('h1');
    return {
      font: ['roadmap','case'].includes(name) ? cs.fontFamily.includes('DM Sans') : cs.fontFamily.includes('-apple-system') || cs.fontFamily.includes('system-ui'),
      bg: cs.backgroundColor === bgResolved,
      h1: !!h1 && getComputedStyle(h1).fontFamily.includes('Oswald Variable'),
    };
  },name);
  ok(parity.font, `${name}: body wears its intended font stack`);
  ok(parity.bg, `${name}: body background is the token --bg`);
  ok(parity.h1, `${name}: h1 wears its intended display stack`);
  /* Presets are discrete choices rather than a carousel: every visible .chip in
     a populated .chips row must fit the row without a horizontal scroller. */
  await openExamples(page);
  const presetRows = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.chips')].filter(row =>
      row.offsetParent !== null && row.querySelector(':scope > .chip'));
    const failures = [];
    for(const row of rows){
      const rr = row.getBoundingClientRect();
      const chips = [...row.querySelectorAll('.chip')].filter(chip => chip.offsetParent !== null);
      const clipped = chips.some(chip => {
        const cr = chip.getBoundingClientRect();
        return cr.left < rr.left - 1 || cr.right > rr.right + 1;
      });
      // A dropdown may scroll vertically. Only real horizontal overflow or
      // clipped choices violate the reading contract.
      if(row.scrollWidth > row.clientWidth + 1 || clipped)
        failures.push(row.id || '(unnamed)');
    }
    return {count: rows.length, failures};
  });
  if(presetRows.count) ok(presetRows.failures.length === 0,
    `${name}: all preset chips wrap without horizontal scrolling${presetRows.failures.length ? ' — ' + presetRows.failures.join(', ') : ''}`);
  /* Rule 2 (mobile input): every tool that mounts the shared CodeMirror editor
     must surface a ≥44px, always-enabled ↶ Undo on a coarse pointer — phones
     have no ⌘Z, and edit-in-place promises undoable rewrites. DERIVED from the
     mounted editor (not a hand-kept list), so a new DSL tool that forgets
     mountTouchUndo fails here. */
  const undo = await page.evaluate(() => {
    if(!document.querySelector('#cmhost .cm-editor')) return 'no-editor';
    const b = document.querySelector('.actions .touch-undo');
    if(!b) return 'missing';
    const r = b.getBoundingClientRect();
    if(getComputedStyle(b).display === 'none' || r.height === 0) return 'hidden-on-coarse';
    if(r.height < 44) return 'undersized:' + Math.round(r.height) + 'px';
    if(b.disabled) return 'disabled';
    if((b.getAttribute('aria-label') || '') !== 'Undo') return 'unlabelled';
    return 'ok';
  });
  if(undo !== 'no-editor') ok(undo === 'ok', `${name}: coarse-pointer ↶ Undo in the actions row (${undo})`);
  await page.close();
}

for(const [name, url] of AUTOLOAD){
  if(!scope.wants(name)) continue;
  const page = await ctx.newPage();
  const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, name + ': page loads'); await page.close(); continue; }
  await page.waitForTimeout(1000);
  const hash = await page.evaluate(() => location.hash);
  const hasOutput = await page.evaluate(() =>
    !!document.querySelector('.stage svg, .preview svg, #chartwrap svg, #stage svg, main svg'));
  ok(hasOutput, `${name}: renders a default example on phone first-run`);
  ok(hash === '', `${name}: URL not polluted by auto-load (hash="${hash}")`);
  await page.close();
}

/* An untouched auto-loaded example is never saved as the reader's work: a tap
   (which re-enables URL writes) plus a re-render (a rotation) must leave storage
   empty, so the next visit is still a first run. Each tool gets a FRESH context,
   because storage is shared within one. The positive control types into the
   editor and expects the source to be saved, proving the negative can be true. */
// tools whose source rail opens through a visible tab at phone width (the rest stack or hide the editor differently)
const POSITIVE_CONTROL = new Set(['roadmap', 'why', 'tree', 'map', 'timeline', 'bets', 'wardley', 'paths', 'proxy', 'cycles', 'risk']);
for(const [name, url] of AUTOLOAD){
  if(!scope.wants(name)) continue;
  const c = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await c.newPage();
  const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, name + ': page loads'); await c.close(); continue; }
  await page.waitForTimeout(900);
  const hasEditor = await page.locator('.cm-content').count() > 0;
  await page.locator('h1').first().tap();
  await page.waitForTimeout(300);
  await page.setViewportSize({width: 844, height: 390});
  await page.waitForTimeout(1200);
  const stored = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-src') || k.startsWith('mg:work-meta:')));
  const keys = await stored();
  ok(keys.length === 0, `${name}: an untouched example is not saved as work after a tap and a rotation${keys.length ? ' — ' + keys.join(', ') : ''}`);
  const second = await c.newPage();
  await second.goto(url, {waitUntil: 'networkidle'});
  await second.waitForTimeout(900);
  ok(await second.evaluate(() => location.hash) === '', `${name}: a second visit is still a first run (no hash)`);
  ok(await second.evaluate(() => !!document.querySelector('.stage svg, .preview svg, #chartwrap svg, #stage svg, main svg')),
    `${name}: a second visit still renders the default example`);
  /* a tap that only re-renders (the appearance switch repaints the artefact) must not write the URL either: a reload would
     boot from that hash and save the example as the reader's work (assets/mobile.js shouldPersist) */
  await second.getByRole('button', {name: /^Appearance:/}).tap();
  await second.waitForTimeout(1500);   // KEPT SETTLE: URL writes are debounced ~400ms after a render; the negative needs the debounce to have had its chance
  ok(await second.evaluate(() => location.hash) === '', `${name}: a tap that only re-renders leaves the URL blank`);
  await second.reload({waitUntil: 'networkidle'});
  await second.waitForTimeout(900);
  const afterReload = await second.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-src') || k.startsWith('mg:work-meta:')));
  ok(afterReload.length === 0, `${name}: and a reload after it is still a first run, not saved work${afterReload.length ? ' — ' + afterReload.join(', ') : ''}`);
  await second.close();
  if(hasEditor && POSITIVE_CONTROL.has(name)){
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForTimeout(600);
    const cm = page.locator('.cm-content').first();
    if(!(await cm.isVisible())){
      // the rail is closed: open it through its visible tab (some narrow layouts stack the editor and have no tab)
      await page.getByRole('button', {name: /^(Edit .*source|Show source editor)$/i}).first().click({timeout: 5000});
    }
    await cm.waitFor({state: 'visible'});
    await cm.click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('\n# edited');
    await page.waitForFunction(() => Object.keys(localStorage).some(k => k.endsWith('-src')), null, {timeout: 5000}).catch(() => {});
    const after = await stored();
    ok(after.some(k => k.endsWith('-src')), `${name}: an edited source is saved as work (positive control)`);
  }
  await c.close();
}

/* The same rule when the example arrives through the URL (assets/mobile.js adoptExample). Pressing the source tab is a
   chosen view and is written to the URL; a reload then boots from that URL and used to save the example as the reader's
   work, and so did opening a shared link to an unedited example. Per tool: (a) press the tab, repaint, reload, on a phone
   and on a desktop (the tab is not there on every layout): nothing saved, and a rail that was collapsed stays collapsed;
   (b) a link whose text is the example (made by changing one character and undoing it): nothing saved;
   (c) one character changed, then a reload: saved. signal-vs-noise stores no source (first loop). */
const SOURCE_SAVERS = AUTOLOAD.filter(([n]) => n !== 'signal-vs-noise');
const srcKeys = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-src') || k.startsWith('mg:work-meta:')));
const railOpen = page => page.evaluate(() => document.getElementById('railtab')?.getAttribute('aria-expanded'));
const SEEN = {desktop: {viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'}, phone: {...devices['iPhone 13'], reducedMotion: 'reduce'}};
/* focus the source editor, opening the rail first if it is closed; false when this width has no source rail */
async function openSource(page){
  const cm = page.locator('.cm-content').first();
  if(!(await cm.isVisible())){
    const opener = page.locator('#railtab:visible, #editsource:visible').first();   // Timeline and Case open it from "Edit source"
    if(!(await opener.count())) return null;
    await opener.click();
  }
  await cm.waitFor({state: 'visible'});
  await cm.click();
  await page.keyboard.press('ControlOrMeta+End');
  return cm;
}
for(const [name, url] of SOURCE_SAVERS){
  if(!scope.wants(name)) continue;
  for(const [seen, options] of Object.entries(SEEN)){
    const c = await browser.newContext(options);
    const page = await c.newPage();
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForTimeout(900);
    const tab = page.locator('#railtab');
    if(await tab.isVisible()){
      const opened = await railOpen(page);
      await tab.click();
      await page.getByRole('button', {name: /^Appearance:/}).click();
      await page.waitForTimeout(1500);   // KEPT SETTLE: URL writes are debounced ~400ms after a render
      const hash = await page.evaluate(() => location.hash);
      const chosen = await railOpen(page);
      if(hash.length > 1){
        await page.reload({waitUntil: 'networkidle'});
        await page.waitForTimeout(1200);
        const kept = await srcKeys(page);
        ok(kept.length === 0, `${name} (${seen}): an untouched example is not saved after a view change and a reload${kept.length ? ' — ' + kept.join(', ') : ''}`);
        /* a rail that opens expanded and was collapsed is written as e=0 and must come back collapsed */
        if(opened === 'true') ok(await railOpen(page) === chosen, `${name} (${seen}): the collapsed rail survives that reload`);
      }
    }
    await c.close();
    const c2 = await browser.newContext(options);
    const edit = await c2.newPage();
    await edit.goto(url, {waitUntil: 'networkidle'});
    await edit.waitForTimeout(900);
    if(await openSource(edit)){
      await edit.keyboard.type('x');
      await edit.waitForTimeout(1500);
      await edit.reload({waitUntil: 'networkidle'});
      await edit.waitForTimeout(1200);
      ok((await srcKeys(edit)).some(k => k.endsWith('-src')), `${name} (${seen}): one character changed, then a reload, is saved as work`);
    } else console.log(`SKIP ${name} (${seen}): no source rail at this width`);
    await c2.close();
  }
  const c3 = await browser.newContext(SEEN.desktop);
  const maker = await c3.newPage();
  await maker.goto(url, {waitUntil: 'networkidle'});
  await maker.waitForTimeout(900);
  let link = '';
  if(await openSource(maker)){
    await maker.keyboard.type('x');
    await maker.waitForTimeout(1200);
    await maker.keyboard.press('Backspace');
    await maker.waitForTimeout(1500);
    link = await maker.evaluate(() => location.hash);
  }
  await c3.close();
  ok(link.length > 1, `${name}: a link whose text is the untouched example can be made`);
  if(link.length > 1){
    const c4 = await browser.newContext(SEEN.desktop);
    const shared = await c4.newPage();
    await shared.goto(url + link, {waitUntil: 'networkidle'});
    await shared.waitForTimeout(1500);
    const viaLink = await srcKeys(shared);
    ok(viaLink.length === 0, `${name}: a shared link to an unedited example is not saved${viaLink.length ? ' — ' + viaLink.join(', ') : ''}`);
    await c4.close();
  }
  /* (d) an example picked from File > Examples is not the reader's work either (it used to be saved as soon as it differed from the first one) */
  const c5 = await browser.newContext(SEEN.desktop);
  const pick = await c5.newPage();
  await pick.goto(url, {waitUntil: 'networkidle'});
  await pick.waitForTimeout(900);
  await openExamples(pick);
  const choices = pick.locator('[data-shell-examples-list] button');
  const many = await choices.count();
  if(many > 1){
    await choices.nth(1).click();
    await pick.waitForTimeout(1500);
    const picked = await srcKeys(pick);
    ok(picked.length === 0, `${name}: an example picked from the menu is not saved as work${picked.length ? ' — ' + picked.join(', ') : ''}`);
  } else console.log(`SKIP ${name}: one example only`);
  await c5.close();
}

// Painted-charts gate (2026-07-30, the intraday-blank lesson): every other check
// in this suite runs with reducedMotion:'reduce', which skips the reveal path
// entirely — so the suite never saw motion.js hold a below-the-fold chart at
// opacity 0 forever, and /intraday/ shipped BLANK charts at phone width (both
// its SVGs sat wholly under the fold; siblings dodged it only because their
// chart pokes above the fold at 390). This block runs with motion ON and, with
// NO scrolling, asserts every substantial SVG on each chart page has visibly
// painted content within motion.js's liveness DEADLINE + reveal animation —
// the state any capture sees. Fails against the pre-fix motion.js; generic over the SVG
// autoload tools + the motion-mounted chart pages not in AUTOLOAD.
{
  const PAINTED = [...AUTOLOAD, ...ALL.filter(([n]) =>
    ['intraday', 'merit-order', 'alarm', 'flow'].includes(n))];
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'no-preference'});
  for(const [name, url] of PAINTED){
    if(!scope.wants(name)) continue;
    const page = await mctx.newPage();
    const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
    if(!loaded){ ok(false, name + ': painted-charts page loads'); await page.close(); continue; }
    // wait out the liveness deadline (3s) + reveal animation; poll so a fast pass stays fast
    const painted = await page.waitForFunction(() => {
      const svgs = [...document.querySelectorAll('svg')].filter(s =>
        s.getBoundingClientRect().width > 100 && s.children.length >= 5);
      if(!svgs.length) return null;
      return svgs.every(s => {
        const kids = [...s.children];
        const hidden = kids.filter(k => parseFloat(getComputedStyle(k).opacity) < 0.05).length;
        return hidden <= kids.length / 2;
      }) ? 'painted' : false;
    }, {timeout: 9000, polling: 250}).then(h => h.jsonValue()).catch(() => 'stranded');
    ok(painted === 'painted',
      `${name}: chart SVG content is visibly painted at load, motion ON, no scroll (${painted})`);
    await page.close();
  }
  await mctx.close();
}

// Phone width-reclamation gate (Camp A): workspace.css's "16px prose / 10px
// surface" block must land the tool surface at >=90% of the viewport width on a
// phone — under the desktop framing chain it sat at ~78% (24px gutters + card
// padding + side borders). Measured on a workspace AUTOLOAD tool: the rendered
// .stage SVG and the open rail's .cm-editor, both against the layout viewport.
// Nothing else asserts the reclaim; a regression of the shared block (a
// re-added gutter, side border or fat padding) fails here.
if(scope.wants("wardley")){
  const page = await ctx.newPage();
  const loaded = await page.goto(T + '/wardley/', {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, 'wardley: width-reclaim page loads'); }
  else {
    await page.waitForTimeout(900);
    await page.getByRole('button', {name: 'Edit landscape source'}).click();
    const m = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const svg = document.querySelector('.stage .preview svg');
      const ed = document.querySelector('.rail .cm-editor');
      return {vw,
        svg: svg ? svg.getBoundingClientRect().width : 0,
        ed: ed ? ed.getBoundingClientRect().width : 0};
    });
    ok(m.svg / m.vw >= 0.90,
      `wardley: stage surface reclaims >=90% of phone width (${Math.round(m.svg)}/${m.vw} = ${(m.svg / m.vw * 100).toFixed(1)}%)`);
    ok(m.ed / m.vw >= 0.90,
      `wardley: editor rail reclaims >=90% of phone width (${Math.round(m.ed)}/${m.vw} = ${(m.ed / m.vw * 100).toFixed(1)}%)`);
  }
  await page.close();
}

// Camp B analogue of the gate above, on the pre-module card-band tools: their
// .wrap had NO horizontal padding (page.css's body pads 40px 0), so h1/tagline
// prose sat FLUSH at 0px, and the surfaces stopped short of the edge. The
// per-tool "16px prose / full-bleed card" blocks must give prose a >=15px
// reading gutter AND land the histogram surface at >=90% of the viewport.
// fermi is the sentinel (worst offender; its canvas is the hero surface).
if(scope.wants("fermi")){
  const page = await ctx.newPage();
  const loaded = await page.goto(T + '/fermi/', {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, 'fermi: width-reclaim page loads'); }
  else {
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const h1 = document.querySelector('h1');
      const card = document.querySelector('.fermi-sheet');
      const hist = document.querySelector('#hist');
      return {vw,
        h1Left: h1 ? h1.getBoundingClientRect().left : -1,
        card: card ? card.getBoundingClientRect().width : 0,
        hist: hist ? hist.getBoundingClientRect().width : 0};
    });
    ok(m.h1Left >= 15,
      `fermi: prose keeps a reading gutter, not flush at the glass (h1 left ${m.h1Left.toFixed(1)}px >= 15)`);
    ok(m.card / m.vw >= 0.98,
      `fermi: card band full-bleeds to the viewport edge (${Math.round(m.card)}/${m.vw} = ${(m.card / m.vw * 100).toFixed(1)}%)`);
    ok(m.hist / m.vw >= 0.90,
      `fermi: histogram surface reclaims >=90% of phone width (${Math.round(m.hist)}/${m.vw} = ${(m.hist / m.vw * 100).toFixed(1)}%)`);
    await page.getByRole('button', {name:'Edit formula & ranges'}).click();
    const controls = await page.evaluate(() => [...document.querySelectorAll('.vrow input, .vrow select')].map(el => {
      const r = el.getBoundingClientRect();
      return {font: parseFloat(getComputedStyle(el).fontSize), h: r.height};
    }));
    ok(controls.every(c => c.font >= 16 && c.h >= 44),
      'fermi: phone assumption controls are 16px text and 44px targets');
  }
  await page.close();
}

// Tablet-band gutter gate (2026-07-17): the phone reclamation fixed <=640, but
// the 8 pre-module tools' own .wrap had NO horizontal padding, so prose sat
// FLUSH at 0px from 640px right up to each tool's max-width (720-1040). The
// gutter now lives unconditionally on each base .wrap; assert it at 700px —
// inside every tool's flush zone — so the bug can't silently return.
const PREMODULE = [
  ['fermi', T + '/fermi/'], ['duel', T + '/duel/'],
  ['signal-vs-noise', T + '/signal-vs-noise/'], ['rank', T + '/rank/'],
  ['alarm', T + '/alarm/'], ['flow', T + '/flow/'],
  ['intraday', E + '/intraday/'], ['premortem', T + '/premortem/'],
];
scope.unscoped();
for(const [n] of PREMODULE) ok(ALL_NAMES.has(n), `PREMODULE metadata "${n}" is a known tool`);
{
  const tctx = await browser.newContext({viewport: {width: 700, height: 900}, reducedMotion: 'reduce'});
  for(const [name, url] of PREMODULE){
    if(!scope.wants(name)) continue;
    const page = await tctx.newPage();
    const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
    if(!loaded){ ok(false, name + ': tablet-band page loads'); await page.close(); continue; }
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      const de = document.documentElement;
      const h1 = document.querySelector('h1');
      return {vw: de.clientWidth, sw: de.scrollWidth,
        h1Left: h1 ? h1.getBoundingClientRect().left : -1};
    });
    ok(m.h1Left >= 15,
      `${name}: prose keeps a reading gutter at tablet width (h1 left ${m.h1Left.toFixed(1)}px >= 15 @700)`);
    ok(m.sw <= m.vw + 1, `${name}: no page h-scroll at tablet width (${m.sw} <= ${m.vw})`);
    await page.close();
  }
  await tctx.close();
}

// Narrow no-overflow gate: the four tools whose charts/tables were just
// re-laid-out must not let their INNER render container overflow sideways —
// that's the "no sideways pan" guarantee this effort delivers. Page-level
// scroll is already covered above; this checks the container itself, since
// a workspace shell can clip page overflow while the container inside it
// still overflows (e.g. an oversized SVG or a fixed-width table row).
const CONTAINERS = [
  ['paths', T + '/paths/', ['#preview']],   // <520 swaps the tree for the outline relayout
  ['proxy', T + '/proxy/', ['#preview']],
  ['cycles', E + '/cycles/', ['#preview']],
  ['risk', E + '/risk/', ['#preview']],
  ['merit-order', E + '/merit-order/', ['#chartwrap']],
  ['rank', T + '/rank/', ['.tblwrap']],
  ['intraday', E + '/intraday/', ['#stackwrap', '#pricewrap']],
  ['wardley', T + '/wardley/', ['#preview']],
  ['case', T + '/case/', ['#preview']],   // binder cover: <520 stacks pill-above-label
  ['bets', T + '/bets/', ['#preview']],
  ['roadmap', T + '/roadmap/', ['#preview']],
  ['timeline', T + '/timeline/', ['#preview']],   // Ship 2 narrow relayout: #preview must not overflow sideways
  ['gauge', T + '/gauge/', ['#preview']],   // reveal overlay narrow relayout: was a fixed-960 pan that truncated its verdict
  ['why', T + '/why/', ['#preview']],
  ['signal-vs-noise', T + '/signal-vs-noise/', ['#stage']],   // grid relayouts 3→2→1 cols; #stage svg is width:100%
  ['alarm', T + '/alarm/', ['#gate']],   // canvas re-flows to width; #distwrap now PANS by design
  // (min-width 520 floor, 2026-07-30 — labels stop compressing below legibility;
  // the displayed-font gate below still asserts the ≥8px floor)
  // (duel not listed: its readout is hidden until Start, so a load-time container
  // check is a trivial pass; the ALL loop covers the visible setup's page h-scroll,
  // and the two-up duel cards stack via a pure CSS grid under 640px — can't pan)
  // (premortem not listed: the register is (a) behind wizard nav — not present at
  // load — and (b) an INTENTIONAL scroll container (a dense 6-col data table, the
  // plan's exports-pinned-wide exception), so the generic no-overflow assertion is
  // the wrong check. The bespoke register-phase walk below verifies the real
  // invariant: that scroll is contained inside .registerwrap and never blows out
  // the page body.)
];

// coverage guard: every name-keyed metadata entry must be a real (derived) tool —
// a rename, typo, or removed tool fails loud here instead of silently skipping checks
scope.unscoped();
for(const n of AUTOLOAD_NAMES) ok(ALL_NAMES.has(n), `AUTOLOAD metadata "${n}" is a known tool`);
for(const [n] of CONTAINERS) ok(ALL_NAMES.has(n), `CONTAINERS metadata "${n}" is a known tool`);

for(const [name, url, selectors] of CONTAINERS){
  if(!scope.wants(name)) continue;
  const page = await ctx.newPage();
  const loaded = await page.goto(url, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, name + ': page loads'); await page.close(); continue; }
  await page.waitForTimeout(1000);
  for(const sel of selectors){
    const found = await page.evaluate((s) => !!document.querySelector(s), sel);
    if(!found){
      ok(false, `${name}: container ${sel} not found on page`);
      continue;
    }
    const {sw, cw} = await page.evaluate((s) => {
      const el = document.querySelector(s);
      return {sw: el.scrollWidth, cw: el.clientWidth};
    }, sel);
    ok(sw <= cw + 2, `${name}: ${sel} no horizontal overflow (${sw} <= ${cw})`);
  }
  await page.close();
}

// alarm's distribution SVG renders at the container width, so its labels must stay
// legible on a phone. It once floored the render at 900 and let CSS width:100% shrink
// the 900 viewBox to phone width — 10px labels displayed at ~4px — and NO suite caught
// it, because getComputedStyle reports the AUTHORED px, not the scaled display. Measure
// the DISPLAYED size = authored fontSize × (rendered width ÷ viewBox width). Fix 2026-07-17.
if(scope.wants("alarm")){
  const page = await ctx.newPage();
  await page.goto(T + '/alarm/', {waitUntil: 'networkidle'}).catch(() => {});
  await page.waitForTimeout(700);
  const minPx = await page.evaluate(() => {
    const svg = document.querySelector('#distwrap svg');
    if(!svg) return null;
    const vbw = svg.viewBox.baseVal.width || svg.getBoundingClientRect().width;
    const scale = svg.getBoundingClientRect().width / vbw;
    let minAuthored = Infinity;
    for(const t of svg.querySelectorAll('text')) minAuthored = Math.min(minAuthored, parseFloat(getComputedStyle(t).fontSize));
    return minAuthored === Infinity ? null : +(minAuthored * scale).toFixed(1);
  });
  ok(minPx != null && minPx >= 8, `alarm: #distwrap SVG labels stay legible on phone (${minPx}px displayed >= 8)`);
  await page.close();
}

// bets Quadrant view (view 2): toggling to it on a phone must land the same
// narrow relayout guarantee the board already gets above — no page-level
// h-scroll, and the #preview container itself doesn't overflow sideways.
if(scope.wants("bets")){
  const page = await ctx.newPage();
  await page.goto(T + '/bets/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(600);
  await openExamples(page);
  const chip = page.getByRole('button', {name: 'Lantern portfolio'});
  ok(await chip.count() === 1, 'bets: the Lantern portfolio example is offered in File > Examples');
  await chip.click();
  await page.waitForTimeout(600);
  const board = await page.evaluate(() => {
    const svg = document.querySelector('#preview svg');
    return {
      surface: svg?.dataset.betsSurface,
      ranges: svg?.querySelectorAll('[data-exposure-range]').length || 0,
      cards: svg?.querySelectorAll('[data-bet-card]').length || 0,
      rows: svg?.querySelectorAll('[data-edit^="cardmenu"] [data-hit]').length || 0,
    };
  });
  ok(board.surface === 'allocation-field' && board.ranges === 5 && board.cards === 0,
    'bets: Board phone projection remains a five-position Allocation Field, not a card fallback');
  ok(board.rows === 5, 'bets: Board phone projection retains one menu route per position');
  await page.getByRole('button', {name: 'Quadrant'}).click();
  await page.waitForTimeout(400);
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `bets: quadrant view — no page-level h-scroll (${docSW} <= ${vw})`);
  const {sw, cw} = await page.evaluate(() => {
    const el = document.querySelector('#preview');
    return {sw: el.scrollWidth, cw: el.clientWidth};
  });
  ok(sw <= cw + 2, `bets: quadrant view — #preview no horizontal overflow (${sw} <= ${cw})`);
  // the quadrant is an interaction-reached SVG (view is app state, not URL-encodable, so
  // it can't join END_STATES) — but the same shrink-to-fit could wreck it, so reuse the
  // legibility measure on the surface this block already drove to.
  const q = await measureEndState(page, '#preview', null);
  ok(q.minFont != null && q.minFont >= LEGIBLE_FLOOR,
    `bets: quadrant view — smallest text stays legible (${q.minFont != null ? q.minFont.toFixed(1) : '?'}px >= ${LEGIBLE_FLOOR})`);
  await page.close();
}

// rank robustness shuffle on a phone: the header (with the desktop weight sliders) is
// display:none below 640px, so the drag-weights mechanism relies on the #wstrip surface —
// which must be visible, ≥44px, and actually re-rank the rows when dragged.
if(scope.wants("rank")){
  const page = await ctx.newPage();
  await page.goto(T + '/rank/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  // Test the FIRST-LOAD default (no chip click): it must open on a real contested example
  // whose ranking re-sorts under a weight drag — the old identical-rows default never did.
  const strip = await page.$$eval('#wstrip .wslider', els => els.map(e => Math.round(e.getBoundingClientRect().height)));
  ok(strip.length >= 2, `rank: phone weight strip present on first load (${strip.length} sliders)`);
  ok(strip.every(h => h >= 44), `rank: phone weight sliders ≥44px (${strip.join(',')})`);
  const materialFields = await page.evaluate(() => ['kin', 'ww', 'sw'].map(id => {
    const el = document.getElementById(id), r = el.getBoundingClientRect();
    return {id, font: parseFloat(getComputedStyle(el).fontSize), width: r.width, height: r.height};
  }));
  ok(materialFields.every(f => f.font >= 16 && f.height >= 44 && f.width >= 44),
    `rank: capacity and wobble fields are iOS-safe, finger-sized controls (${materialFields.map(f => `${f.id} ${f.font}px/${f.width.toFixed(0)}×${f.height.toFixed(0)}`).join(', ')})`);
  const knifeOnLoad = await page.$$eval('#rrows .rrow.knife', els => els.length);
  ok(knifeOnLoad >= 1, `rank: a knife-edge pill shows on first load (${knifeOnLoad})`);
  const before = await page.$$eval('#rrows .rrow', els => els.map(e => e.dataset.itemIdx).join(','));
  const sliders = await page.$$('#wstrip .wslider');
  // zero the FIRST weight (Value) — removing the dominant criterion re-sorts a benefit/effort ranking
  if(sliders.length){ await sliders[0].evaluate(el => { el.value = el.min; el.dispatchEvent(new Event('input', {bubbles:true})); }); }
  await page.waitForTimeout(200);
  const after = await page.$$eval('#rrows .rrow', els => els.map(e => e.dataset.itemIdx).join(','));
  ok(before !== after, `rank: dragging a phone weight re-ranks the rows`);
  // Runaway guard (2026-08-05): holding the thumb at the far right used to double the
  // slider max on EVERY input event (max = 2× largest weight, recalibrated mid-drag),
  // compounding weights to 1e13+ whose unrounded readouts broke the layout. Emulate a
  // sustained drag pinned at the max — the weight must top out at 2× per gesture and
  // the readout must stay compact.
  const runaway = await page.evaluate(() => {
    const sl = document.querySelector('#wstrip .wslider');
    const preMax = parseFloat(sl.max);
    sl.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
    for(let i = 0; i < 25; i++){
      sl.value = sl.max;
      sl.dispatchEvent(new Event('input', {bubbles: true}));
    }
    sl.dispatchEvent(new PointerEvent('pointerup', {bubbles: true}));
    sl.dispatchEvent(new Event('change', {bubbles: true}));
    return {preMax, w: parseFloat(sl.value),
      readout: sl.parentElement.querySelector('.wsnum').value};
  });
  ok(runaway.w <= runaway.preMax * 1.001,
    `rank: pinned-at-max drag tops out at the gesture ceiling (${runaway.w} <= ${runaway.preMax})`);
  ok(runaway.readout.length <= 6,
    `rank: weight readout stays compact after a max drag ("${runaway.readout}")`);
  // the eased recalibration must SETTLE: max = 2× the (new) largest weight, value intact
  await page.waitForTimeout(400);
  const settled = await page.evaluate(() => {
    const sl = document.querySelector('#wstrip .wslider');
    return {max: parseFloat(sl.max), w: parseFloat(sl.value)};
  });
  ok(Math.abs(settled.max - 2 * settled.w) < 1e-9 && settled.w === runaway.w,
    `rank: slider scale settles at 2x the committed weight (${settled.w} on 0..${settled.max})`);
  await page.close();
}

// timeline phone behaviour (Ship 2 SUPERSEDES Ship 1's coarse-pointer pan): below
// 520px the board RELAYOUTS into stacked rows on a shared axis (the house "relayout,
// not pan" bar), so the whole board fits the pane and there is no horizontal pan. The
// [data-next] marker still rides the "Next up" milestone (kept for parity and for
// wide-but-coarse contexts where panToToday still applies). Assert the narrow relayout
// is what a phone gets, it fits sideways, and the next-up milestone is in view.
if(scope.wants("timeline")){
  const doc = 'title: Pan\ntoday: 2026-07-06\nApp: Kickoff 2026-07-10 [done]\nApp: Far launch 2027-08-01 .. 2027-11-01';
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify({t: doc}))), 'binary').toString('base64');
  const page = await ctx.newPage();
  await page.goto(T + '/timeline/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(1200);
  const m = await page.evaluate(() => {
    const pv = document.querySelector('#preview');
    const svg = pv && pv.querySelector('svg');
    const next = pv && pv.querySelector('[data-next]');
    if(!pv || !svg || !next) return null;
    const p = pv.getBoundingClientRect(), n = next.getBoundingClientRect();
    return {narrow: svg.hasAttribute('data-narrow'), nc: n.left + n.width / 2,
      pL: p.left, pR: p.left + p.width, sw: pv.scrollWidth, cw: pv.clientWidth};
  });
  ok(m !== null, 'timeline: the phone board renders with a [data-next] milestone marker');
  ok(m && m.narrow, 'timeline: below 520px the board relayouts to the narrow stack (not a wide pan-board)');
  ok(m && m.sw <= m.cw + 2,
    `timeline: the narrow board fits the pane — no horizontal pan (${m ? Math.round(m.sw) : '?'} <= ${m ? Math.round(m.cw) : '?'})`);
  ok(m && m.nc >= m.pL - 1 && m.nc <= m.pR + 1,
    `timeline: the next-up milestone is horizontally in view` +
    (m ? ` (center ${Math.round(m.nc)} in [${Math.round(m.pL)}, ${Math.round(m.pR)}])` : ''));
  await page.close();
}

// timeline phone-export exception (Fable): below 520px the PREVIEW is the narrow
// relayout, but Download SVG must still export the WIDE board — exports never set
// ctx.width. The renderer half is unit-tested; this closes the app-wiring half (a
// future width leak into svgString/ctx() would otherwise ship a phone-sized export).
if(scope.wants("timeline")){
  const ectx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce', acceptDownloads: true});
  const page = await ectx.newPage();
  await page.goto(T + '/timeline/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  ok(await page.evaluate(() => !!document.querySelector('#preview svg[data-narrow]')),
    'timeline: the phone PREVIEW is the narrow relayout (precondition for the export check)');
  await page.getByText('Export', {exact: true}).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dlsvg')]);
  const svg = await readFile(await dl.path(), 'utf8');
  const w = parseInt((svg.match(/<svg[^>]*width="(\d+)"/) || [])[1] || '0', 10);
  ok(!/data-narrow/.test(svg), 'timeline: phone Download SVG is the WIDE board (no data-narrow), not the narrow preview');
  ok(w > 520, `timeline: phone Download SVG keeps the wide board width (${w} > 520)`);
  await page.close();
  await ectx.close();
}

// End-state legibility gate (shared table + measurement in end-states.mjs; webkit.mjs
// runs the same on real Safari). Every check above only sees each tool's FIRST render;
// this drives tools to their interaction-reached payoff and gates its legibility.
for(const es of END_STATES){
  if(!scope.wants((es.origin === 'E' ? 'energy/' : '') + es.name)) continue;
  const base = es.origin === 'E' ? E : T;
  const page = await ctx.newPage();
  const loaded = await page.goto(base + es.path, {waitUntil: 'networkidle'}).then(() => true).catch(() => false);
  if(!loaded){ ok(false, `${es.name}: end-state page loads`); await page.close(); continue; }
  await page.waitForTimeout(800);
  await assertEndState(page, ok, es.name, await measureEndState(page, es.sel, es.readySel), es.sel);
  await page.close();
}

/* premortem's Next is disabled until the current step's precondition is met (a
   field committed, entries added, a checkbox ticked), and those commits are async.
   A bare click('#next') therefore races the enabling: Playwright auto-waits for
   enabled and then TIMES OUT, which is exactly how CI failed twice on 2026-08-17
   (mobile.mjs:572, :575) on slower runners while the same suite passed locally.
   Wait for the precondition instead of hoping — deterministic, and faster than the
   fixed waitForTimeout padding it also replaces. */
const nextStep = async page => {
  await page.waitForFunction(() => document.querySelector('#next') && !document.querySelector('#next').disabled);
  await page.click('#next');
};

// premortem register-phase walk: the register is behind the wizard, so drive a
// fresh doc to a populated REGISTER on a phone and prove the dense table's own
// horizontal scroll stays inside .registerwrap and never blows out the page body
// (the wizard phase panels must reflow, not scroll — covered incidentally here).
if(scope.wants("premortem")){
  // fresh context: premortem is localStorage-backed, so a shared ctx would land
  // on its saved-list home instead of a new FRAME.
  const pctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await pctx.newPage();
  await page.goto(T + '/premortem/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(500);
  await page.fill('[data-field="title"]', 'Lantern phone launch');
  await page.fill('[data-field="question"]', 'It flopped. Why?');
  await nextStep(page); await page.waitForTimeout(120);
  await page.click('[data-act="skiptimer"]'); await page.waitForTimeout(120);
  for(const t of ['Sign-up too slow on 3G', 'Push permission denied', 'Costs overshoot']){
    await page.fill('[data-add="entry"]', t); await page.press('[data-add="entry"]', 'Enter'); await page.waitForTimeout(80);
  }
  await nextStep(page); await page.waitForTimeout(100);   // CLUSTER
  await nextStep(page); await page.waitForTimeout(100);   // SCORE
  await page.locator('.scrow').first().locator('[data-p="lo"]').fill('30');
  await page.locator('.scrow').first().locator('[data-p="hi"]').fill('60');
  await page.locator('.scrow').first().locator('[data-impact="lo"]').fill('100');
  await page.locator('.scrow').first().locator('[data-impact="hi"]').fill('400');
  await page.waitForTimeout(120);
  await nextStep(page); await page.waitForTimeout(100);   // ACTIONS
  await nextStep(page); await page.waitForTimeout(100);   // VOTE
  await nextStep(page); await page.waitForTimeout(250);   // REGISTER
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `premortem: register phase — no page-level h-scroll (${docSW} <= ${vw})`);
  const reg = await page.evaluate(() => {
    const w = document.querySelector('.registerwrap');
    if(!w) return null;
    return {clipped: getComputedStyle(w).overflowX === 'auto' || getComputedStyle(w).overflowX === 'scroll',
            contained: w.clientWidth <= document.documentElement.clientWidth + 1};
  });
  ok(reg && reg.clipped, 'premortem: register table scroll is confined to .registerwrap (overflow-x)');
  ok(reg && reg.contained, 'premortem: .registerwrap fits within the viewport width');
  // Stage 2: the FAB board's three columns must STACK on a phone (narrow relayout,
  // not pan). Switch to the board face, add cards, assert single-column + no h-scroll.
  await page.click('[data-view="board"]'); await page.waitForTimeout(150);
  await page.fill('[data-add-kind="assumption"]', 'Users grant push permission');
  await page.press('[data-add-kind="assumption"]', 'Enter'); await page.waitForTimeout(120);
  await page.fill('[data-add-kind="fact"]', 'iOS is 70% of installs');
  await page.press('[data-add-kind="fact"]', 'Enter'); await page.waitForTimeout(120);
  const board = await page.evaluate(() => {
    const b = document.querySelector('.board');
    const cols = getComputedStyle(b).gridTemplateColumns.split(' ').filter(Boolean).length;
    return {oneCol: cols === 1, docSW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth};
  });
  ok(board.oneCol, 'premortem: FAB board stacks to one column on a phone (narrow relayout)');
  ok(board.docSW <= board.vw + 1, `premortem: board face — no page-level h-scroll (${board.docSW} <= ${board.vw})`);
  await page.close();
  await pctx.close();
}

// pre-parade on a phone: success conditions use the same workshop mechanics but
// must remain a distinct no-portfolio register; no score grid is allowed to leak.
if(scope.wants("premortem")){
  const pctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await pctx.newPage();
  await page.goto(T + '/premortem/', {waitUntil: 'networkidle'}).catch(()=>{});
  /* A fresh context boots into the example register. Return through the app's
     own Registers action rather than reloading and hoping its async boot has
     reached the saved-register home within a fixed delay. In CI that race
     occasionally let the frame fields receive values before the new
     pre-parade state was settled, leaving Next disabled forever. */
  await page.locator('#homebtn').waitFor({state: 'visible'});
  await page.click('#homebtn');
  await page.locator('#home:not([hidden])').waitFor({state: 'visible'});
  await page.click('#newparade');
  // finishPaint focuses the title on the next animation frame. Let that handoff
  // finish before fast scripted fills, or it can steal focus from the question.
  await page.waitForFunction(() => document.activeElement?.matches('[data-field="title"]'));
  await page.fill('[data-field="title"]', 'Lantern phone breakthrough');
  await page.fill('[data-field="question"]', 'Why did it win?');
  await nextStep(page); await page.click('[data-act="skiptimer"]');
  await page.fill('[data-add="entry"]', 'Keep the old onboarding reversible'); await page.press('[data-add="entry"]', 'Enter');
  await nextStep(page); await nextStep(page);
  const widths = await page.locator('[data-essential]').evaluateAll(nodes => nodes.map(n => ({w: n.getBoundingClientRect().width, h: n.closest('label').getBoundingClientRect().height})));
  ok(widths.length === 1 && widths[0].h >= 44, 'pre-parade: must-make-true control is a 44px phone target');
  ok(await page.locator('[data-p]').count() === 0 && await page.locator('[data-impact]').count() === 0, 'pre-parade: phone commit step has no pseudo-numeric score');
  await page.check('[data-essential]'); await nextStep(page); await nextStep(page); await nextStep(page);
  const vp = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, text: document.querySelector('#phasepanel').innerText}));
  ok(vp.sw <= vp.vw + 1, 'pre-parade: success register has no phone page overflow');
  ok(vp.text.toLowerCase().includes('success register') && !vp.text.includes('Portfolio exposure'), 'pre-parade: phone register retains the no-forecast receipt');
  await page.close(); await pctx.close();
}

// WIDENED cardmenu gate: on phone width, every non-ghost card exposes a
// data-hit tap rect at least 44px on its long axis, and no two tap rects
// intersect — a thumb must be able to land on exactly one card. Measures
// [data-hit] (the tap target), NOT the [data-edit] group bbox — the map
// group's bbox unions its leader line, which would mask a too-small hit rect.
const WIDENED = [['roadmap', T + '/roadmap/', 'Reading app roadmap'],
                 ['map', T + '/map/', 'Assumption map'],
                 ['why', T + '/why/', 'Reading retention'],
                 ['tree', T + '/tree/', 'Bid or no bid'],
                 ['bets', T + '/bets/', 'Lantern portfolio']];

for(const [name, url, chip] of WIDENED){
  if(!scope.wants(name)) continue;
  const page = await ctx.newPage();
  await page.goto(url, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(400);
  if(name === 'why') await page.getByRole('button', {name: 'Edit tree source'}).click();
  await openExamples(page);
  const b = page.getByRole('button', {name: chip});
  if(await b.count()) await b.click();
  await page.waitForTimeout(600);
  const {hits, cards} = await page.evaluate(() => ({
    hits: [...document.querySelectorAll('#preview svg [data-hit]')]
      .map(el => { const r = el.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; }),
    cards: document.querySelectorAll('#preview svg [data-edit^="cardmenu"]').length,
  }));
  ok(cards > 0, `${name}: cards carry a cardmenu target`);
  ok(hits.length >= cards, `${name}: every cardmenu card has a data-hit tap rect`);
  ok(hits.every(r => Math.max(r.w, r.h) >= 44), `${name}: every card tap rect long-axis >= 44px`);
  const overlap = hits.some((a, i) => hits.some((b2, j) => j > i &&
    a.x < b2.x + b2.w && b2.x < a.x + a.w && a.y < b2.y + b2.h && b2.y < a.y + a.h));
  ok(!overlap, `${name}: no two card tap rects intersect`);
  await page.close();
}

// Tree menu-only edit contract: phone rows have no inline field anchors, so
// Rename/Edit/Add must remain fully self-contained through the 44px card menu.
if(scope.wants("tree")){
  const doc = 'title: Bid decision\nRoot\n  Submit bid: -150k\n    Outcome\n      Win (p=0.3-0.45): 2M to 5M\n      Lose (p=rest): 0\n  No bid: 0';
  const hash = Buffer.from(JSON.stringify({t: doc})).toString('base64');
  const page = await ctx.newPage();
  await page.goto(T + '/tree/#' + hash, {waitUntil: 'networkidle'}).catch(() => {});
  await page.waitForTimeout(900);
  const menuFor = label => page.locator('#preview svg [data-memo-row]').filter({hasText: label})
    .locator('[data-menu]').first();
  const tap = async locator => {
    await locator.scrollIntoViewIfNeeded();
    await page.waitForTimeout(180);
    const hit = locator.locator('[data-hit]');
    const box = await hit.count() ? await hit.boundingBox() : await locator.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(180);
  };
  const choose = async label => {
    const row = page.locator('.eip-pop button', {hasText: label});
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const box = await row.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(220);
  };
  const inputOwnsFocus = () => page.evaluate(() =>
    document.activeElement?.classList.contains('eip-input') && !document.activeElement?.classList.contains('cm-content'));

  await tap(menuFor('Submit bid'));
  await choose('Rename…');
  ok(await page.locator('.eip-input').inputValue() === 'Submit bid',
    'tree coarse: Rename is prefilled from the menu-only card');
  ok(await inputOwnsFocus(), 'tree coarse: Rename focuses the visible artefact input, not CodeMirror');
  await page.locator('.eip-input').fill('Place bid');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(550);
  ok((await page.evaluate(() => localStorage.getItem('tree-src'))).includes('Place bid: -150k'),
    'tree coarse: Rename commits against the original label raw');

  await tap(menuFor('Place bid'));
  await choose('Edit value…');
  ok(await page.locator('.eip-input').inputValue() === '-150k',
    'tree coarse: Edit value is prefilled from the menu-only card');
  ok(await inputOwnsFocus(), 'tree coarse: value editing does not focus hidden CodeMirror');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(180);

  await tap(menuFor('Win'));
  await choose('Edit probability…');
  ok(await page.locator('.eip-input').inputValue() === '0.3-0.45',
    'tree coarse: Edit probability is prefilled from the menu-only card');
  ok(await inputOwnsFocus(), 'tree coarse: probability editing does not focus hidden CodeMirror');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(180);

  await tap(menuFor('Place bid'));
  await choose('Add option');
  ok(await page.locator('.eip-input').count() === 1 && await page.locator('.eip-input').inputValue() === 'New option',
    'tree coarse: Add opens a visible prefilled rename input on the new card');
  ok(await inputOwnsFocus(), 'tree coarse: Add never leaves focus in hidden CodeMirror');
  await page.locator('.eip-input').fill('Alternative route');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(550);
  ok((await page.evaluate(() => localStorage.getItem('tree-src'))).includes('Alternative route: 0'),
    'tree coarse: Add + rename completes through the artefact');
  await page.close();
}

// tree B4 — coarse-pointer priced-insistence entry. On a coarse pointer the
// narrow renderer omits inline label/numeric edit targets entirely: the
// node's 44px card-menu marker ([data-menu]) is the sole edit entry, and its
// menu (B3's exploreRowsFor) carries an "Explore…" row that binds the ONE
// persistent slider. This walks that whole path on a deliberately TALL tree
// (6 near-identical options ⇒ every branch sits on a knife-edge, so several
// numbers are load-bearing and the topmost one sits many rows above the
// fold) — proving B4's sticky bottom bar, not the old in-flow placement,
// is what keeps the slider on screen: "below the tree" would otherwise land
// the bar hundreds of px past the bottom of an 844px-tall phone viewport.
if(scope.wants("tree")){
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const doc = 'title: Six-way pick\n\nRoot decision\n' + letters.map(x =>
    `  Option ${x}: -10k\n    Chance ${x}\n      Win ${x} (p=0.4-0.6): 100k to 200k\n      Lose ${x} (p=rest): 0\n`
  ).join('');
  const hash = Buffer.from(JSON.stringify({t: doc})).toString('base64');
  const page = await ctx.newPage();
  await page.goto(T + '/tree/#' + hash, {waitUntil: 'networkidle'}).catch(() => {});
  await page.waitForTimeout(1000);

  const editSurface = await page.evaluate(() => {
    const svg = document.querySelector('#preview svg');
    const menus = [...svg.querySelectorAll('[data-menu]')];
    const numericRow = [...svg.querySelectorAll('[data-memo-row]')].find(row => /p=/.test(row.textContent || ''));
    const marker = numericRow && numericRow.querySelector('[data-menu]');
    return {
      inline: svg.querySelectorAll('[data-edit="label"],[data-edit="prob"],[data-edit="value"]').length,
      menuOnlyRows: svg.querySelectorAll('[data-memo-row][data-menu-only]').length,
      rows: svg.querySelectorAll('[data-memo-row]').length,
      allHits44: menus.every(menu => {
        const hit=menu.querySelector('[data-hit]');
        return hit && +hit.getAttribute('width') >= 44 && +hit.getAttribute('height') >= 44;
      }),
      line: marker && marker.dataset.line,
    };
  });
  ok(editSurface.inline === 0, 'tree: coarse narrow output has no tiny inline label/probability/value targets');
  ok(editSurface.menuOnlyRows === editSurface.rows,
    `tree: every narrow row is explicitly menu-only on coarse pointers (${editSurface.menuOnlyRows}/${editSurface.rows})`);
  ok(editSurface.allHits44, 'tree: every coarse narrow card menu has a 44px hit rectangle');
  ok(editSurface.line !== null, 'tree: the tall fixture exposes a card menu for a numeric row');

  if(editSurface.line !== null){
    const marker = page.locator(`#preview svg [data-menu][data-line="${editSurface.line}"]`);
    ok(await marker.count() === 1,
      `tree: the numeric row carries exactly one card-menu marker (line ${editSurface.line})`);
    await marker.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const box = await marker.locator('[data-hit]').boundingBox();
    if(box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(300);

    const rowTexts = await page.locator('.eip-pop button').allInnerTexts();
    const exploreRows = rowTexts.filter(t => t.startsWith('Explore'));
    ok(exploreRows.length >= 1,
      `tree: the marker's card menu carries an "Explore…" row (${JSON.stringify(rowTexts)})`);

    if(exploreRows.length){
      await page.locator('.eip-pop button', {hasText: exploreRows[0]}).click();
      await page.waitForTimeout(300);

      ok(await page.locator('#explorebar').isVisible(),
        'tree: #explorebar un-hides after the coarse-pointer card-menu Explore… row');

      const geom = await page.evaluate(() => {
        const bar = document.getElementById('explorebar');
        const range = document.getElementById('exploreRange');
        const close = document.getElementById('exploreClose');
        const b = bar.getBoundingClientRect(), rr = range.getBoundingClientRect(), cr = close.getBoundingClientRect();
        return {
          top: b.top, bottom: b.bottom, left: b.left, right: b.right,
          vw: document.documentElement.clientWidth, vh: window.innerHeight,
          min: range.min, max: range.max,
          rangeH: rr.height, rangeW: rr.width, closeH: cr.height, closeW: cr.width,
        };
      });
      ok(geom.top >= -1 && geom.bottom <= geom.vh + 1 && geom.left >= -1 && geom.right <= geom.vw + 1,
        `tree: #explorebar sits fully inside the layout viewport after tapping a numeric row on a tall ` +
        `tree (bar top ${geom.top.toFixed(0)}, bottom ${geom.bottom.toFixed(0)} vs viewport height ${geom.vh}) — ` +
        `the sticky bottom bar, not the old off-screen in-flow placement`);
      ok(geom.min !== '' && geom.max !== '' && geom.min !== geom.max,
        `tree: #exploreRange was bound with a real min/max track (${geom.min}..${geom.max})`);
      ok(geom.rangeH >= 44, `tree: the slider thumb/track is >=44px tall on a coarse pointer (${geom.rangeH.toFixed(1)}px)`);
      ok(geom.closeH >= 44 && geom.closeW >= 44,
        `tree: .explore-close stays >=44px inside the sticky bar (${geom.closeW.toFixed(0)}x${geom.closeH.toFixed(0)})`);

      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(docSW <= vw + 1, `tree: no page-level horizontal scroll on the tall fixture with the explore bar shown (${docSW} <= ${vw})`);
    }
  }
  await page.close();
}

// roadmap coarse-pointer gate (Task 3): the drag affordance is a fine-pointer
// (mouse) feature only — on a phone it must NOT arm (it would fight the
// narrow stack's vertical swipe-to-scroll) and its CSS touch-action:none must
// not be applied here either. The "Move to…" card-menu row is the phone
// replacement, and it must still relocate a card across horizons.
if(scope.wants("roadmap")){
  const page = await ctx.newPage();
  await page.goto(T + '/roadmap/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(400);
  await openExamples(page);
  const chip = page.getByRole('button', {name: 'Reading app roadmap'});
  if(await chip.count()) await chip.click();
  await page.waitForTimeout(600);

  // no touch-action block: style.css gates touch-action:none to
  // @media (pointer: fine), so a card group on this coarse-emulated context
  // keeps the default (scrollable) value instead.
  // The card is found by its TITLE: its srcLine belongs to the shipped example,
  // and hard-coding it made this suite break when that example gained a line.
  const cardLine = await page.locator('#preview svg g[data-edit="cardmenu"]')
    .filter({hasText: 'Resume where you left off'}).first().getAttribute('data-line');
  const touchAction = await page.evaluate(line => {
    const g = document.querySelector('#preview svg g[data-edit="cardmenu"][data-line="' + line + '"]');
    return g ? getComputedStyle(g).touchAction : null;
  }, cardLine);
  ok(touchAction !== null && touchAction !== 'none',
    `roadmap: card group keeps touch-action:${touchAction} on a coarse pointer (vertical scroll isn't blocked)`);

  // drag does not start on touch: app.js gates the drag pointerdown handler
  // on matchMedia('(pointer: fine)') — this whole context reports coarse
  // (devices['iPhone 13']), so a drag gesture over the card must produce no
  // ghost and leave the source text untouched, regardless of which Playwright
  // input API dispatches the events.
  const cardBody = page.locator('#preview svg g[data-edit="cardmenu"][data-line="' + cardLine + '"] rect[data-hit]');
  const cardBox = await cardBody.boundingBox();
  const beforeDrag = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  await page.mouse.move(cardBox.x + 8, cardBox.y + 4);
  await page.mouse.down();
  await page.mouse.move(cardBox.x + 8, cardBox.y + 220, {steps: 8});
  const ghostDuring = await page.locator('.dragghost').count();
  await page.mouse.up();
  await page.waitForTimeout(400);
  const afterDrag = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  ok(ghostDuring === 0, 'roadmap: a coarse-pointer drag gesture never shows the drag ghost');
  ok(beforeDrag === afterDrag, 'roadmap: a coarse-pointer drag gesture does not move the card');

  // Move to… still works: tap the card body (top-left padding sliver, not the
  // title text) → Move to… → a different horizon → the item relocates.
  await cardBody.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await cardBody.boundingBox();
  await page.mouse.click(box.x + 8, box.y + 4);
  await page.waitForTimeout(200);
  await page.locator('.eip-pop button', {hasText: 'Move to…'}).click();
  await page.waitForTimeout(200);
  await page.locator('.eip-pop button', {hasText: 'Next'}).click();
  await page.waitForTimeout(600);
  const moved = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  ok(moved.includes('Resume where you left off') && moved.indexOf('Resume where you left off') > moved.indexOf('NEXT') &&
    moved.indexOf('NEXT') > moved.indexOf('NOW'),
    'roadmap: Move to… relocates the card into a different horizon on a coarse pointer');
  await page.close();
}

// roadmap conditional card menu (A6): on a coarse pointer the what-if capsule
// hit rect has pointer-events:none (fine-pointer-only, style.css), so a bet
// item's card menu is the phone home for both Resolve… and the What-if rows
// (spec §4). Tap a bet item's card body and assert both are present and
// every top-level row clears the 44px tap-target floor.
if(scope.wants("roadmap")){
  const page = await ctx.newPage();
  const doc = 'NOW\nCore: Foundation\nNEXT\nCore: Reminders engine [bet: reminders]\n' +
    'Core: Nice UI [if reminders]\nLATER\nCore: Fallback plan [unless reminders]';
  const hash = Buffer.from(doc, 'utf8').toString('base64');
  await page.goto(T + '/roadmap/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(500);

  const betCard = page.locator('#preview svg g[data-edit="cardmenu"]').filter({hasText: 'Reminders engine'}).first();
  const betLine = await betCard.getAttribute('data-line');
  const cardBody = page.locator('#preview svg g[data-edit="cardmenu"][data-line="' + betLine + '"] rect[data-hit]');
  await cardBody.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await cardBody.boundingBox();
  await page.mouse.click(box.x + 8, box.y + 4);
  await page.waitForTimeout(300);

  const rowTexts = await page.locator('.eip-pop > button, .eip-pop > [role="menuitem"]').evaluateAll(
    els => els.map(el => el.textContent.trim()));
  ok(rowTexts.some(t => t.startsWith('Resolve')), `roadmap: bet item card menu carries a Resolve… row (${JSON.stringify(rowTexts)})`);
  ok(rowTexts.some(t => t.startsWith('What if: it pays off')), 'roadmap: bet item card menu carries a "What if: it pays off" row');
  ok(rowTexts.some(t => t.startsWith("What if: it doesn't")), 'roadmap: bet item card menu carries a "What if: it doesn\'t" row');

  const rowHeights = await page.locator('.eip-pop > button, .eip-pop > [role="menuitem"]')
    .evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
  ok(rowHeights.length > 0 && rowHeights.every(h => h >= 44),
    `roadmap: every top-level card-menu row is >= 44px tall (min ${rowHeights.length ? Math.min(...rowHeights) : 'n/a'})`);

  // What-if actually cycles the preview from the menu (view-state, no text edit)
  const beforeSrc = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  await page.locator('.eip-pop button', {hasText: 'What if: it pays off'}).click();
  await page.waitForTimeout(400);
  const chipShown = await page.evaluate(() => {
    const el = document.getElementById('whatifchip');
    return !!el && !el.hidden && el.textContent.trim().length > 0;
  });
  const afterSrc = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  ok(chipShown, 'roadmap: "What if: it pays off" from the card menu shows the previewing chip');
  ok(afterSrc === beforeSrc, 'roadmap: a what-if row commit never edits the text (view-state only)');
  await page.close();
}

// Roadmap Register remains Register on a phone. Its compact live table keeps
// the horizon bands and editing semantics; Download SVG remains the fuller
// presentation artifact for the selected view.
if(scope.wants("roadmap")){
  const doc = 'title: Lantern — Product Roadmap\nstyle: register\nhorizons: Now, Next, Later\n\n' +
    'NOW\nCore: Resume where you left off [doing] -- top-requested\nGrowth: Referral flow [risk]\n\n' +
    'NEXT\nCore: Reading reminders\n\nLATER\nCore: Book clubs';
  const seed = {t: doc};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  // fresh context (explicit acceptDownloads) so the Download SVG blob is captured
  const rctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce', acceptDownloads: true});
  const page = await rctx.newPage();
  await page.goto(T + '/roadmap/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);

  // (1) LIVE REGISTER: cards remain grouped by horizon and retain their drop
  // bands; a generic Grid fallback would have no data-hdrop bands.
  const fb = await page.evaluate(() => ({
    lines: document.querySelectorAll('#preview svg g[data-line]').length,
    hdrop: document.querySelectorAll('#preview svg [data-hdrop]').length,
  }));
  ok(fb.lines > 0, `roadmap: Register retains its phone rows (${fb.lines} g[data-line] cards)`);
  ok(fb.hdrop > 0, 'roadmap: Register phone view retains live horizon bands');
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `roadmap: Register phone view — no page-level h-scroll (${docSW} <= ${vw})`);
  const chipOn = await page.evaluate(() =>
    !!document.querySelector('#stylepicker [data-style="register"].on'));
  ok(chipOn, 'roadmap: Register chip stays active on a phone (the doc is still a register)');

  // (2) Download SVG is the selected Register presentation artifact. Read the
  // blob and assert its table header and absence of Grid cells.
  await page.getByText('Export', {exact: true}).click();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#dlsvg'),
  ]);
  const svg = await readFile(await dl.path(), 'utf8');
  ok(svg.includes('data-chapter-layout="register"') && svg.includes('>Initiative &amp; commentary<') && svg.includes('>Horizon<'),
    'roadmap: phone Download SVG exports the wide Chapter register and its review fields');
  ok(!svg.includes('data-cell'),
    'roadmap: phone register export is the table, not the chart (no data-cell)');
  await page.close();
  await rctx.close();
}

// Pixel 7 receives the same dedicated Board view with its selected composition.
if(scope.wants("roadmap")){
  const doc = 'title: Lantern — Product Roadmap\nstyle: board\nNOW\nCore: Resume where you left off [doing]\nNEXT\nCore: Reading reminders\nLATER\nCore: Book clubs';
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify({t:doc}))), 'binary').toString('base64');
  const pctx = await browser.newContext({...devices['Pixel 7'], reducedMotion:'reduce'});
  const page = await pctx.newPage();
  await page.goto(T + '/roadmap/#' + hash, {waitUntil:'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  const state = await page.evaluate(() => ({
    lines: document.querySelectorAll('#preview svg g[data-line]').length,
    hdrop: document.querySelectorAll('#preview svg [data-hdrop]').length,
    active: !!document.querySelector('#stylepicker [data-style="board"].on'),
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  ok(state.lines > 0 && state.hdrop > 0, 'roadmap: Pixel 7 retains the live Board horizon bands');
  ok(state.active, 'roadmap: Pixel 7 keeps Board selected');
  ok(state.scrollWidth <= state.width + 1, `roadmap: Pixel 7 Board has no page h-scroll (${state.scrollWidth} <= ${state.width})`);
  await page.close();
  await pctx.close();
}

// Roadmap Focus also preserves its phone-specific live lens, while Download SVG
// exports the full presentation artifact for the selected view.
if(scope.wants("roadmap")){
  const doc = 'title: Lantern — Product Roadmap\nstyle: focus\nhorizons: Now, Next, Later\n\n' +
    'NOW\nCore: Resume where you left off [doing] -- top-requested\nGrowth: Referral flow [risk]\n\n' +
    'NEXT\nCore: Reading reminders\n\nLATER\nCore: Book clubs';
  const seed = {t: doc};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  const fctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce', acceptDownloads: true});
  const page = await fctx.newPage();
  await page.goto(T + '/roadmap/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  // LIVE FOCUS: its horizon bands and lens headers remain present on phone.
  const fb = await page.evaluate(() => ({
    lines: document.querySelectorAll('#preview svg g[data-line]').length,
    hdrop: document.querySelectorAll('#preview svg [data-hdrop]').length,
    lens: document.querySelectorAll('#preview svg [data-lens]').length,
  }));
  ok(fb.lines > 0, `roadmap: Focus retains its phone rows (${fb.lines} g[data-line] cards)`);
  ok(fb.hdrop > 0 && fb.lens > 0, 'roadmap: Focus phone view retains live bands and lens headers');
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `roadmap: Focus phone view — no page-level h-scroll (${docSW} <= ${vw})`);
  const chipOn = await page.evaluate(() => !!document.querySelector('#stylepicker [data-style="focus"].on'));
  ok(chipOn, 'roadmap: Focus chip stays active on a phone (the doc is still a focus doc)');
  // Download SVG exports the plain Focus artifact (hero content) and carries no
  // editing markup.
  await page.getByText('Export', {exact: true}).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dlsvg')]);
  const svg = await readFile(await dl.path(), 'utf8');
  ok(svg.includes('Resume where you left off') && !svg.includes('data-cell'),
    'roadmap: phone Download SVG exports the live focus artefact (hero content), not the chart stack');
  ok(!svg.includes('data-edit') && !svg.includes('data-hdrop'),
    'roadmap: phone focus export is the plain artefact (no edit markup)');
  await page.close();
  await fctx.close();
}

// Why / Causal Tree: phone is an explicit source-order outline, not a
// shrunken desktop tree. Every row has a full breadcrumb and a finger-size
// contextual route; no document-level horizontal scroll is allowed.
if(scope.wants("why")){
  const page = await ctx.newPage();
  await page.goto(T + '/why/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(400);
  await page.getByRole('button', {name: 'Edit tree source'}).click();
  await openExamples(page);
  const chip = page.getByRole('button', {name: 'Reading retention'});
  if(await chip.count()) await chip.click();
  await page.waitForTimeout(600);
  const tree = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('#preview svg rect[data-hit]')]
      .map(el => el.getBoundingClientRect());
    const svg = document.querySelector('#preview svg');
    return {count: rects.length, cards:svg?.querySelectorAll('[data-causal-card]').length || 0,
      targets: rects.every(r => r.width >= 44 && r.height >= 44),
      outline: svg?.dataset.causalLayout === 'outline',
      route: [...document.querySelectorAll('[data-causal-breadcrumb]')].some(el => el.getAttribute('data-causal-breadcrumb').includes('Improve 90-day retention')),
      width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth};
  });
  ok(tree.outline && tree.cards >= 3 && tree.count >= 3, `why: Causal Tree phone renders source-order outline cards (${tree.cards})`);
  ok(tree.route, 'why: Causal Tree phone keeps a full visible causal breadcrumb');
  /* the last breadcrumb line's baseline to the top of the title's capitals (0.72 em): 2px or more of air, and the card still holds its text */
  const crumbs = await page.evaluate(() => [...document.querySelectorAll('#preview svg [data-causal-breadcrumb]')].map(g => {
    const last = g.lastElementChild, title = g.nextElementSibling, card = g.parentElement, box = card.querySelector('rect');
    const bottom = +box.getAttribute('y') + +box.getAttribute('height');
    return {gap: (+title.getAttribute('y') - 0.72 * +title.getAttribute('font-size')) - +last.getAttribute('y'),
      inside: [...card.querySelectorAll('text')].every(t => +t.getAttribute('y') <= bottom)};
  }));
  ok(crumbs.length >= 2 && crumbs.every(c => c.gap >= 2),
    `why: every breadcrumb clears the title beneath it by 2px or more (gaps ${crumbs.map(c => c.gap.toFixed(1)).join(', ')})`);
  ok(crumbs.every(c => c.inside), 'why: the card grows with the breadcrumb gap, every line stays inside its border');
  ok(tree.targets, 'why: Causal Tree phone menu and state targets are all at least 44px');
  ok(tree.scrollWidth <= tree.width + 1, `why: Causal Tree phone has no page h-scroll (${tree.scrollWidth} <= ${tree.width})`);
  const baseline = await page.evaluate(() => localStorage.getItem('why-src'));
  const stateWord = page.locator('#preview svg [data-causal-state="testing"]').first();
  await stateWord.scrollIntoViewIfNeeded();
  const stateBox = await stateWord.boundingBox();
  await page.mouse.click(stateBox.x + stateBox.width / 2, stateBox.y + stateBox.height / 2);
  await page.waitForTimeout(200);
  const stateOpen = await page.evaluate(before => ({
    rows:[...document.querySelectorAll('.eip-pop button')].map(button => button.textContent.trim()),
    source:localStorage.getItem('why-src'),
  }), baseline);
  ok(stateOpen.rows.join('|') === 'candidate|testing|delivering|shipped|parked' && stateOpen.source === baseline,
    'why: a coarse visible state-word tap opens its status picker, never the card menu or a source write');
  await page.keyboard.press('Escape');
  await page.close();
}

// A retained malformed/deep source stays physically complete on phone: direct
// outcome claims and nested assumptions are standalone cards, not invisible
// bands. This deliberately covers source the parser retains even when it
// departs from the normal outcome → opportunity → solution grammar.
if(scope.wants("why")){
  const malformedDoc = 'title: Deep malformed chain\noutcome: Grow retention\n  ? a direct outcome claim [testing]\n' +
    '  Readers lose their place between sessions\n    Notifications feel spammy\n      Users mute after first week\n' +
    '        Smart batching [testing]\n          ? a direct solution claim [testing]\n            ? a nested evidence claim [holds]';
  const seed = {t: malformedDoc, v: 'ost'};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  const page = await ctx.newPage();
  await page.goto(T + '/why/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const docSW = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(docSW <= vw + 1, `why: malformed Tree fixture — no page-level h-scroll (${docSW} <= ${vw})`);
  const malformed = await page.evaluate(() => {
    const svg = document.querySelector('#preview svg');
    const cards = [...svg.querySelectorAll('[data-causal-card]')].map(el => {
      const plane = el.querySelector(':scope > rect:not([data-hit])').getBoundingClientRect();
      const texts = [...el.querySelectorAll('text')].map(text => {
        const r = text.getBoundingClientRect();
        return {left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height};
      });
      return {line:el.dataset.line, x:+el.dataset.causalX, w:+el.dataset.causalW,
        painted:texts.length > 0 && texts.every(t => t.width > 0 && t.height > 0 &&
          t.left >= plane.left - 1 && t.right <= plane.right + 1 &&
          t.top >= plane.top - 1 && t.bottom <= plane.bottom + 1)};
    });
    const targets = [...svg.querySelectorAll('rect[data-hit]')].map(el => {
      const r = el.getBoundingClientRect();
      return {line:el.dataset.line, edit:el.dataset.edit, x:r.x, y:r.y, w:r.width, h:r.height};
    });
    const overlaps = targets.some(a => targets.some(b => a !== b && a.line === b.line &&
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
    const stateLines = targets.filter(t => t.edit === 'status' || t.edit === 'astatus').map(t => t.line);
    return {cards, targets, overlaps, stateLines};
  });
  const sourceLines = ['1', '2', '3', '4', '5', '6', '7', '8'];
  ok(sourceLines.every(line => malformed.cards.some(card => card.line === line)),
    `why: malformed Tree fixture retains every parsed source claim (${malformed.cards.map(card => card.line).join(', ')})`);
  ok(malformed.cards.every(card => card.painted),
    'why: every malformed Tree card keeps its painted text inside its own measured plane');
  ok(Math.min(...malformed.cards.map(card => card.w)) >= 300,
    `why: malformed Tree fixture keeps every measured outline card legible (min width ${Math.round(Math.min(...malformed.cards.map(card => card.w)))}px)`);
  // depths 3, 4 and 5 share ONE indent (the clamp) — so distinct x positions
  // should be 4 (depths 0,1,2, and the shared 3+ indent), not 8.
  ok(new Set(malformed.cards.map(card => card.x)).size === 4,
    `why: malformed Tree fixture clamps depth>=3 to a single shared indent (${new Set(malformed.cards.map(card => card.x)).size} distinct card positions)`);
  ok(malformed.targets.every(target => target.w >= 44 && target.h >= 44) && !malformed.overlaps,
    'why: malformed Tree phone keeps 44px contextual targets with non-overlapping menu/state planes');
  ok(['2', '6', '7', '8'].every(line => malformed.stateLines.includes(line)),
    'why: every standalone malformed assumption retains its own state plane');
  const baseline = await page.evaluate(() => localStorage.getItem('why-src'));
  const stateWord = page.locator('#preview svg g[data-causal-node="2"] [data-causal-state]').first();
  await stateWord.scrollIntoViewIfNeeded();
  const stateBox = await stateWord.boundingBox();
  await page.mouse.click(stateBox.x + stateBox.width / 2, stateBox.y + stateBox.height / 2);
  await page.waitForTimeout(200);
  ok((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'untested|testing|holds|broken' &&
    (await page.evaluate(() => localStorage.getItem('why-src'))) === baseline,
  'why: a malformed assumption’s visible state word opens its picker without a source write');
  await page.keyboard.press('Escape');
  const menu = page.locator('#preview svg rect[data-edit="cardmenu-assumption"][data-line="2"][data-hit]');
  await menu.scrollIntoViewIfNeeded();
  const menuBox = await menu.boundingBox();
  await page.mouse.click(menuBox.x + menuBox.width - 2, menuBox.y + menuBox.height - 2);
  await page.waitForTimeout(200);
  ok((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'Inspect…|Rename…|Claim state…|Remove branch' &&
    (await page.evaluate(() => localStorage.getItem('why-src'))) === baseline,
  'why: a malformed assumption’s card control opens its truthful menu without a source write');
  await page.keyboard.press('Escape');
  await page.close();
}

// Why / Delivery Lens: a distinct phone readiness ledger retains source paths,
// truthful per-kind menu routes, 44px menu planes and the no-write menu-open
// guarantee. It must never collapse back to the Causal Tree or a temporal board.
if(scope.wants("why")){
  const multiDoc = 'title: H2 product bets\noutcome: Improve 90-day retention\n  Readers lose their place between sessions\n' +
    '    Reading reminders [testing]\n      ? users want interruptions\noutcome: Grow referral revenue\n' +
    '  Sharing feels braggy\n    Private progress cards [delivering]\n      ? cards get shared [testing]\n' +
    '  No reason to invite others\n';
  const seed = {t: multiDoc, v: 'map'};
  const hash = Buffer.from(unescape(encodeURIComponent(JSON.stringify(seed))), 'binary').toString('base64');
  const page = await ctx.newPage();
  await page.goto(T + '/why/#' + hash, {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(700);
  const baseline = await page.evaluate(() => localStorage.getItem('why-src'));
  /* Layout identity belongs to the SVG root, so inspect outerHTML rather than
     accidentally discarding its data-readiness-layout contract. */
  const lens = await page.locator('#preview svg').evaluate(el => el.outerHTML);
  ok(lens.includes('data-readiness-layout="stack"') && lens.includes('DELIVERING') && lens.includes('TESTING') && lens.includes('UNADDRESSED'),
    'why: Delivery Lens phone preserves its stacked readiness ledger and factual columns');
  ok(lens.includes('Grow referral revenue → Sharing feels braggy'),
    'why: Delivery Lens phone keeps the complete outcome-to-opportunity path visible');
  const opportunity = page.locator('#preview svg rect[data-edit="cardmenu-opportunity"][data-line="9"][data-hit]');
  await opportunity.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box = await opportunity.boundingBox();
  await page.mouse.click(box.x + 1, box.y + 1);
  await page.waitForTimeout(300);
  ok(box.width >= 44 && box.height >= 44, `why: Delivery Lens phone opportunity menu plane is >=44px (${Math.round(box.width)}×${Math.round(box.height)})`);
  ok((await page.locator('.eip-pop button').allInnerTexts()).join('|') === 'Inspect…|Rename…|＋ Add solution|Remove branch',
    'why: Delivery Lens phone unaddressed opportunity opens opportunity actions, never solution status');
  await page.waitForTimeout(250);
  ok((await page.evaluate(() => localStorage.getItem('why-src'))) === baseline,
    'why: Delivery Lens phone menu open writes no source text');
  const dims = await page.evaluate(() => ({width:document.documentElement.clientWidth, scrollWidth:document.documentElement.scrollWidth}));
  ok(dims.scrollWidth <= dims.width + 1, `why: Delivery Lens phone has no page h-scroll (${dims.scrollWidth} <= ${dims.width})`);
  await page.close();
}

// why: solution card-menu overflow reachability (coarse). "Reading reminders"
// (srcLine 5, the default "Reading retention" example) carries two assumptions,
// so its dynamic solutionMenu shows six rows — assert the LAST one (Remove
// branch) still renders reachable and clickable within the viewport (the
// .eip-pop max-height/overflow-y rule), and that the per-assumption
// sub-popover's status/remove buttons are all finger-size (>= 44px).
if(scope.wants("why")){
  const page = await ctx.newPage();
  await page.goto(T + '/why/', {waitUntil: 'networkidle'}).catch(()=>{});
  await page.waitForTimeout(400);
  await page.getByRole('button', {name: 'Edit tree source'}).click();
  await openExamples(page);
  const chip = page.getByRole('button', {name: 'Reading retention'});
  if(await chip.count()) await chip.click();
  await page.waitForTimeout(600);
  const cardBody = page.locator('#preview svg rect[data-edit^="cardmenu-solution"][data-line="5"][data-hit]');
  await cardBody.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const box0 = await cardBody.boundingBox();
  await page.mouse.click(box0.x + 8, box0.y + 4);
  await page.waitForTimeout(300);

  const rowTexts = await page.locator('.eip-pop button').allInnerTexts();
  ok(rowTexts.length === 7, `why: solution menu shows Inspect, base rows + one per assumption on phone (${rowTexts.length})`);

  const vw = await page.evaluate(() => window.innerWidth);
  const vh = await page.evaluate(() => window.innerHeight);
  const lastBox = await page.locator('.eip-pop button').last().boundingBox();
  ok(!!lastBox && lastBox.y >= 0 && lastBox.y + lastBox.height <= vh + 1,
    'why: last row (Remove branch) is vertically within the viewport (the overflow-y rule)');
  ok(!!lastBox && lastBox.x >= 0 && lastBox.x + lastBox.width <= vw + 1,
    'why: last row (Remove branch) is horizontally within the viewport');

  // sub-popover: tap an assumption row, check the four states + danger Remove render finger-size
  await page.locator('.eip-pop button', {hasText: 'readers want a nudge mid-commute'}).click();
  await page.waitForTimeout(300);
  const subHeights = await page.locator('.eip-pop button').evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
  ok(subHeights.length === 5, `why: assumption sub-popover shows 4 states + Remove assumption on phone (${subHeights.length})`);
  ok(subHeights.every(h => h >= 44), `why: every sub-popover button is >= 44px tall (min ${subHeights.length ? Math.min(...subHeights) : 'n/a'})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // clickable: the last row actually commits and closes the popover on tap
  await page.mouse.click(box0.x + 8, box0.y + 4);
  await page.waitForTimeout(300);
  await page.locator('.eip-pop button', {hasText: 'Remove branch'}).click();
  await page.waitForTimeout(400);
  ok(await page.locator('.eip-pop').count() === 0, 'why: Remove branch row is clickable and closes the popover');
  await page.close();
}

// Toolbar targets are often reviewed in a 390px desktop-resize as well as on a
// real phone. A fine-pointer viewport must retain the same 44px floor once a
// tool crosses its narrow layout breakpoint: Proxy Hunt's File menu, examples, Share, zoom and
// export controls and Paths' shared action/view controls otherwise regress to
// the compact desktop measurements even though they are being used as a phone.
{
  const nctx = await browser.newContext({viewport: {width:390, height:844}, reducedMotion:'reduce'});
  const targetsFor = name => name === 'paths'
    ? ['[data-shell-examples-list] button', '[data-shell-file] summary', '.tool-share', '#zoomctl button', '#copypng',
      '.action-disclosure > summary', '[data-paths-view]', '.paths-more-views > summary']
    : ['[data-shell-examples-list] button', '[data-shell-file] summary', '.tool-share', '#zoomctl button', '#copypng',
      '.action-disclosure > summary'];
  for(const name of ['proxy', 'paths']){
    if(!scope.wants(name)) continue;
    const page = await nctx.newPage();
    await page.goto(T + '/' + name + '/', {waitUntil:'networkidle'}).catch(()=>{});
    await page.waitForTimeout(650);
    await openExamples(page);
    const targets = await page.evaluate(selectors => selectors.map(selector => {
      const els = [...document.querySelectorAll(selector)].filter(el => el.offsetParent !== null);
      return {selector, count: els.length, heights: els.map(el => el.getBoundingClientRect().height)};
    }), targetsFor(name));
    const missing = targets.filter(target => !target.count).map(target => target.selector);
    const undersized = targets.flatMap(target => target.heights
      .filter(height => height < 44).map(height => target.selector + ':' + Math.round(height)));
    ok(!missing.length && !undersized.length,
      `${name}: narrow fine-pointer examples, save and shared toolbar controls are >=44px` +
      `${missing.length ? ' (missing ' + missing.join(', ') + ')' : ''}` +
      `${undersized.length ? ' (undersized ' + undersized.join(', ') + ')' : ''}`);
    await page.close();
  }
  await nctx.close();
}

/* ---- the blank start on a phone: File > New ----
   Every tool autoloads an example, so on a phone New is the only route to a document that is yours.
   This checks it is REACHABLE (File open, item visible), a real 44px target, and that tapping it
   actually swaps the artefact. */
{
  const sctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  for(const [name, marker] of [['roadmap', 'Your roadmap'], ['wardley', 'Your landscape'],
      ['why', 'Your outcome'], ['rank', 'Your first initiative']]){
    if(!scope.wants(name)) continue;
    const page = await sctx.newPage();
    await page.goto(T + '/' + name + '/', {waitUntil: 'networkidle'}).catch(() => {});
    await page.waitForTimeout(650);
    /* every page in this list is a stamped-shell page: the start is File > New */
    await openFileMenu(page);
    const chip = page.locator('[data-shell-file]').getByRole('button', {name: 'New', exact: true});
    const box = await chip.count() ? await chip.boundingBox() : null;
    ok(!!box && box.height >= 44,
      `${name}: phone File > New is reachable and >=44px${box ? ' (' + Math.round(box.height) + 'px)' : ' (missing)'}`);
    if(box){
      await chip.click();
      await page.waitForTimeout(800);
      const shown = name === 'rank'
        ? await page.locator('#rows').innerHTML().catch(() => '')
        : await page.locator('#preview svg').innerHTML().catch(() => '');
      ok(shown.includes(marker), `${name}: phone starter replaces the example`);
    }
    await page.close();
  }
  await sctx.close();
}

/* Paths on a phone: no text is drawn over other text in the agenda header or in a plan's item rows
   (the date and "EVALUATED" lines used to sit on the title; a long period heading ran under DONE). */
if(scope.wants('paths')){
  const {readFileSync} = await import('node:fs');
  const {encodeHash} = await import('../../assets/series.js');
  const fixture = name => readFileSync(new URL('../../paths/tests/fixtures/' + name, import.meta.url), 'utf8');
  const cases = [
    ['agenda header', 'style: agenda\n' + fixture('sideways-reference.txt').replace(/^style:.*\n/m, ''), 'agenda-header'],
    ['plans rows', 'style: plans\n' + fixture('phone-messy.txt'), 'narrow-plan-item'],
  ];
  for(const [label, text, group] of cases){
    const pctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
    const page = await pctx.newPage();
    await page.goto(T + '/paths/#' + await encodeHash({t:text, e:0}), {waitUntil:'networkidle'});
    await page.waitForSelector('#preview svg');
    await page.waitForTimeout(500);
    const overlaps = await page.evaluate(group => {
      const out = [];
      for(const g of document.querySelectorAll('#preview svg [data-kind="' + group + '"]')){
        const boxes = [...g.querySelectorAll('text')].filter(t => t.textContent.trim()).map(t => ({text:t.textContent, r:t.getBoundingClientRect()}));
        for(let i = 0; i < boxes.length; i++) for(let j = i + 1; j < boxes.length; j++){
          const a = boxes[i].r, b = boxes[j].r;
          if(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2)
            out.push(boxes[i].text + ' / ' + boxes[j].text);
        }
      }
      return {out, groups:document.querySelectorAll('#preview svg [data-kind="' + group + '"]').length};
    }, group);
    ok(overlaps.groups > 0, `paths phone ${label}: the drawn ${group} is present`);
    ok(overlaps.out.length === 0, `paths phone ${label}: no text over other text` + (overlaps.out.length ? ' — ' + overlaps.out.slice(0, 3).join(' | ') : ''));
    await pctx.close();
  }
}

await browser.close();
/* Two floors, whichever is higher. The per-tool expression keeps rising as tools are
   added; the absolute is ~90% of the 398 measured 2026-08-16. Alone, the expression was
   69 against 398 actual — 83% of this suite could have stopped running silently. */
scope.report('mobile', {pass, fail, min: Math.max(ALL.length * 3, 358)});
