import {sourceBaseline} from './_harness.mjs';
import {openExamples, openFileMenu} from './_harness.mjs';
/* Smoke checks for every tool + the landing page. The quality bar: each tool
   loads, its primary flow produces output, and the console stays clean.
   (The roadmap tool has its own deeper suite in check.mjs.) */
import {chromium, devices} from 'playwright';
import {encodeHash} from '../../assets/series.js';
import {readFileSync} from 'node:fs';
import {TOOL_DIRS, ENERGY_TOOL_DIRS, BINDERS} from '../tool-dirs.mjs';
import {trackErrors, tally, emptyPaint, pickExample, openRoadmapSource, speedLimit, until} from './_harness.mjs';
import {EXAMPLES as RANK_EXAMPLES} from '../../rank/examples.js';
import {scopeFor} from './_scope.mjs';
const scope = scopeFor('smoke.mjs');

const OPS_INFRA_BACKLOG = pickExample(RANK_EXAMPLES, 'Ops & infra backlog');

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => { scope.checked(); results.push((ok ? 'PASS ' : 'FAIL ') + name); };

async function freshPage(path, theme = 'light'){
  const page = await browser.newPage({colorScheme: theme, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  await page.goto(BASE + path, {waitUntil: 'networkidle'});
  return {page, errors};
}

async function showSourceIfReading(page){
  const source = page.getByRole('button', {name: 'Edit source', exact: true});
  // The guarded reader state resolves after the first real artefact, not page
  // navigation. Wait for that transition instead of racing a chip that is
  // about to move behind the source rail.
  await source.waitFor({state: 'visible', timeout: 3000}).catch(() => {});
  if(await source.isVisible()) await source.click();
  /* Timeline hides its rail tab while collapsed: its opener is the labelled Edit source button */
  else if(await page.locator('#workspace.collapsed').count() && await page.locator('#editsource').isVisible()) await page.locator('#editsource').click();
}

/* The PNG-export path decodes the SVG string as an <img>; invalid XML (e.g. a
   double quote inside an attribute) renders fine inline but kills exports —
   the 2026-07-06 gauge/fermi bug. Decode-check the rendered SVG per tool. */
async function svgDecodes(page, selector){
  return page.evaluate(async sel => {
    const el = document.querySelector(sel);
    if(!el) return false;
    const svg = el.outerHTML;
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(true);
      img.onerror = () => res(false);
      setTimeout(() => res(false), 3000);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }, selector);
}

/* Copy PNG runs the full production path, and since 2026-07-31 it is the action
   that carries the deck-shaped render (the separate slide/poster downloads are
   gone): getCopy() renders, svgToCanvas decodes it as an <img> and toBlob
   rasterizes it, then clipboard.write takes the blob. The "Copied" flash only
   fires once that promise resolves, so the label IS the proof — a decode failure
   lands on 'Copy blocked' instead. This is the decode gap that silently killed
   exports twice, now watched on the button that inherited it. */
/* Selector-free decode, for the both-themes sweep (review, 2026-08-18). Moving the
   deep flows to one theme took 26 dark `SVG decodes as XML` / `Copy PNG` assertions
   across 15 tools with them, and nothing else in the repo could see that class:
   svgDecodes/copyPngWorks live only in this file, dev/golden.js renders with
   invented colours so svg-wellformed cannot reach a real dark palette, and
   webkit.mjs's both-theme sweep asserts overflow and fonts, not decode. Renderers
   branch on ctx.dark only to choose colour VALUES — which is why the other 167
   removals really were duplicates, and why these were not: an XML-invalid value
   emitted only by the dark palette renders fine inline and kills the export.

   Picks the largest SVG by rendered area rather than a per-tool selector, so the
   sweep stays self-extending (the deep flows carry the selectors; this must not).
   Decoding EVERY svg would be wrong: page-chrome icons are written inline in HTML
   and often omit xmlns, which a data: URI requires — they would fail for a reason
   that is not a defect. An artefact comes from a renderer and always carries it.

   WHAT THIS DOES NOT CATCH, measured rather than assumed: a bare boolean attribute.
   The svg reached the DOM through innerHTML, so the HTML parser has already
   normalised `data-mc` to `data-mc=""` before outerHTML re-serialises it — probed
   both ways, a bare attribute still decodes true. That class belongs to
   svg-wellformed.test.mjs's golden scan, which is why a render path with NO golden
   (every narrow/phone branch today) has no well-formedness witness at all. The
   class this DOES catch is the one that shipped twice: a double-quoted font name
   inside a double-quoted attribute, which survives HTML parsing as a mangled
   attribute NAME and is invalid XML (probed: real artefact true, mutant false). */
async function artefactDecodes(page){
  return page.evaluate(async () => {
    let best = null, bestArea = 0;
    for(const el of document.querySelectorAll('svg')){
      const r = el.getBoundingClientRect(), area = r.width * r.height;
      if(area > bestArea){ bestArea = area; best = el; }
    }
    if(!best) return true;                      // nothing painted is the sibling check's business, not this one
    const svg = best.outerHTML;
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(true);
      img.onerror = () => res(false);
      setTimeout(() => res(false), 3000);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  });
}

async function copyPngWorks(page){
  try{
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    // blank the label first, so a leftover "Copied" from an earlier call in the
    // same page (roadmap checks every deck style) can't pass this vacuously
    await page.evaluate(() => { document.getElementById('copypng').textContent = ''; });
    await page.locator('#copypng').click();
    await page.waitForFunction(
      () => (document.getElementById('copypng').textContent || '').startsWith('Copied'),
      null, {timeout: 6000});
    return true;
  }catch(e){ return false; }
}

/* A dense Timeline must never turn a single-slide request into an attractive
   but partial PNG. This follows the real button path, rather than inspecting a
   renderer string, so the author receives the same safe outcome we assert. */
async function copyPngRefuses(page){
  try{
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#copypng').click();
    await page.waitForFunction(
      () => (document.getElementById('copypng').textContent || '').startsWith('Copy PNG is unavailable'),
      null, {timeout: 3000});
    return true;
  }catch(e){ return false; }
}

/* Deep behavioural flows run under ONE theme (2026-08-18).

   193 of this suite's 279 check sites used to run twice, under light and dark, and
   the suite owned no assertion that could tell the two apart: its only two colour
   checks accept either theme's hex by regex ((#D62015|#FF4B3E)), and its only
   getComputedStyle calls read grid-columns and display. So the second pass re-ran
   whole multi-step flows to prove "no console error under the other palette" — and
   nothing else. ~80-90s of a 993s chain.

   The dark axis is NOT deleted. It moves to the per-tool sweep further down, which
   now loads every tool on BOTH origins in BOTH themes and asserts, per tool and per
   theme: the page boots clean, no mark carries an empty fill/stroke, and — the
   assertion this suite genuinely lacked — an artefact that renders in light still
   renders in dark. That is a theme-DISCRIMINATING check, which none of the 193
   duplicated sites were.

   What is no longer witnessed: a console error that appears only under dark AND
   only part-way through a multi-step interaction. Boot-time console cleanliness per
   tool per theme is covered here and again, in a different engine, by webkit.mjs,
   which sweeps every tool on both origins in both themes for page errors and CSP
   violations.

   One name, so restoring both themes is a one-word edit rather than 22. */
const FLOW_THEMES = ['light'];

/* ---- landing: the front door at / (dev/pw/front-door.mjs holds its budgets); /product/ redirects to it; /models/ holds the models ---- */
if(!scope.focused){
  scope.unscoped();
  const {page, errors} = await freshPage('/product/');
  check('landing: /product/ lands on the front door', new URL(page.url()).pathname === '/' && await page.getByRole('heading', {level: 1, name: 'Tools'}).count() === 1);
  const instruments = TOOL_DIRS.filter(d => !BINDERS.includes(d));
  check('landing: seven pictured tools in three jobs, eight more in a list, five collections and Search', await page.locator('.tools-group').count() === 3 && await page.locator('.tools-card').count() === 7 && await page.locator('.tools-card svg.sketch').count() === 7 && await page.locator('.tools-more-list li').count() === 8 && await page.locator('.tools-links a').count() === 5 && await page.locator('.finder input[type=search]').count() === 1);
  check('landing: the tools the page names are all Product tools', (await page.locator('.tools-cards a, .tools-more-list a').evaluateAll(as => as.map(a => a.pathname))).every(h => TOOL_DIRS.includes(h.replaceAll('/', ''))) && instruments.length > 0);
  const models = await freshPage('/models/');
  await models.page.locator('.door-rooms.door-ready').waitFor({state: 'attached'});
  check('landing: every model is a card with its sketch and an Open link (23)', await models.page.locator('.door-card').count() === 23 && await models.page.locator('.door-card svg.sketch').count() === 23 && await models.page.locator('.door-card a.door-open').count() === 23);
  check('landing: /models/ has two classes, Models (19) and Energy (4)', JSON.stringify(await models.page.locator('[role=tab] .door-tab-name').allTextContents()) === JSON.stringify(['Models', 'Energy']) && await models.page.locator('[data-class="models"] .door-card').count() === 19 && await models.page.locator('[data-class="energy"] .door-card').count() === 4);
  check('landing: /models/ logged no console errors', models.errors.length === 0);
  await models.page.close();
  const hrefs = await page.locator('main a[href^="/"]').evaluateAll(as => [...new Set(as.map(a => a.getAttribute('href')))]);
  for(const href of hrefs){
    const resp = await page.request.get(BASE + href);
    check('landing: ' + href + ' resolves', resp.status() === 200);
  }
  check('landing: no console errors', errors.length === 0);
  await page.close();
}

/* ---- energy landing + risk ---- */
if(!scope.focused){
  scope.unscoped();
  const {page, errors} = await freshPage('/energy/');
  check('energy landing: five tool cards', await page.locator('a.tool').count() === ENERGY_TOOL_DIRS.length);
  for(const d of ENERGY_TOOL_DIRS)
    check('energy landing: ' + d + ' card resolves', (await page.request.get(BASE + '/energy/' + d + '/')).status() === 200);
  check('energy landing: no console errors', errors.length === 0);
  await page.close();
}
for(const theme of FLOW_THEMES){
  if(!scope.wants("risk")) continue;
  const {page, errors} = await freshPage('/energy/risk/', theme);
  const you = () => page.locator('#you').innerText();
  const live = () => page.locator('#live').textContent();
  check('risk(' + theme + '): the instrument paints a canvas', await page.locator('#cv').evaluate(c => c.width > 200 && c.height > 100));
  check('risk(' + theme + '): the headline is what the floor pays in a bad year (£80k)', await you() === '£80k');
  check('risk(' + theme + '): the year is said in words (' + (await live()).slice(0, 60) + ')', /^In the 10th worst year in 100 the market pays £68k per MW and the floor pays £80k/.test(await live()));
  /* a toll pays the same every year */
  await page.getByRole('button', {name: 'Fixed toll'}).click();
  await page.waitForFunction(() => document.getElementById('you').textContent === '£95k');
  check('risk(' + theme + '): a toll pays its fixed amount', /the toll pays £95k/.test(await live()));
  /* a slider reprices: back to the floor, raise it */
  await page.getByRole('button', {name: 'Floor and share'}).click();
  await page.waitForFunction(() => document.getElementById('you').textContent === '£80k');
  await page.locator('#tab-deal').click();
  await page.locator('#k-F').evaluate(el => { el.value = '90'; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForFunction(() => document.getElementById('you').textContent === '£90k');
  check('risk(' + theme + '): the changed tab counts its change', (await page.locator('#tab-deal sup').textContent()) === '1');
  /* pin the deal, change it, and the pinned one stays to compare */
  await page.locator('#pin').click();
  check('risk(' + theme + '): Pin says it is pressed', await page.locator('#pin').getAttribute('aria-pressed') === 'true');
  /* the year moves with the keyboard */
  await page.locator('#cv').focus(); await page.keyboard.press('End');
  await page.waitForFunction(() => /^In the best year in 100 /.test(document.getElementById('live').textContent));
  check('risk(' + theme + '): End takes the year to the best in 100', true);
  check('risk(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  {
    await page.locator('details.action-disclosure > summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#dlsvg').click()]);
    const chunks = []; for await(const chunk of await download.createReadStream()) chunks.push(chunk);
    const svg = Buffer.concat(chunks).toString('utf8');
    const decoded = await page.evaluate(svg => { const d = new DOMParser().parseFromString(svg, 'image/svg+xml'); return {err: !!d.querySelector('parsererror'), texts: [...d.querySelectorAll('text')].slice(0, 6).map(t => t.textContent)}; }, svg);
    check('risk(' + theme + '): the SVG export parses as XML', !decoded.err);
    check('risk(' + theme + '): the export opens with the kicker, the title, the year\'s sentence and the export date (' + decoded.texts.join(' | ') + ')',
      decoded.texts[0] === 'Energy' && decoded.texts[1] === 'Risk transfer' && /^In the best year in 100 /.test(decoded.texts[2]) && decoded.texts.slice(3).some(t => /^Exported \d/.test(t)));
    check('risk(' + theme + '): the export carries the receipt', /data-receipt="true"/.test(svg));
    await page.locator('details.action-disclosure > summary').click();
  }
  check('risk(' + theme + '): the strip marks this page and lists All energy tools and the four instruments',
    await page.locator('[data-tool-header] .series a[aria-current=page][href$="/risk/"]').count() === 1 && await page.locator('[data-tool-header] .series a').count() === 5);
  check('risk(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* risk: what the earlier tool left behind still opens. A link carries its source text ({t, e}): its first contract opens,
   its second is pinned, with a note; a draft kept in this browser opens once, moves into Your work, and a reload keeps it. */
if(scope.wants("risk")){
  const OLD = 'title: Route to market — Draft test\nmerchant: 60..180\n\ntoll: 95\nfloor: 70 share 60% fee 5';
  const {page, errors} = await freshPage('/energy/risk/', 'light');
  const hash = await page.evaluate(async t => (await import('/assets/series.js')).encodeHash({t, e: 0}), OLD);
  await page.goto(BASE + '/energy/risk/#' + hash, {waitUntil: 'networkidle'});
  await page.waitForFunction(() => /earlier Risk transfer/.test(document.getElementById('note')?.textContent || ''));
  check('risk: an earlier link opens with a note that says so', /second pinned to compare/.test(await page.locator('#note').textContent()));
  check('risk: an earlier link opens at its first contract (a £95k toll)', await page.locator('#you').textContent() === '£95k');
  check('risk: and pins its second', await page.locator('#pin').getAttribute('aria-pressed') === 'true');
  const ctx = await browser.newContext({reducedMotion: 'reduce'});
  const draft = await ctx.newPage(), derrs = trackErrors(draft);
  await draft.goto(BASE + '/energy/risk/', {waitUntil: 'networkidle'});
  await draft.evaluate(t => localStorage.setItem('risk-src', t), OLD);
  await draft.reload({waitUntil: 'networkidle'});
  await draft.waitForFunction(() => /Your work/.test(document.getElementById('note')?.textContent || ''));
  const kept = await draft.evaluate(() => ({src: localStorage.getItem('risk-src'), saved: Object.keys(localStorage).some(k => /Draft test/.test(localStorage.getItem(k))), hash: location.hash.length}));
  check('risk: a kept draft moves into Your work and leaves its old key', kept.src === null && kept.saved);
  check('risk: the adopted draft is written to the URL, so a reload keeps it', kept.hash > 10);
  await draft.reload({waitUntil: 'networkidle'});
  await draft.waitForFunction(() => document.getElementById('you').textContent === '£95k');
  check('risk: after a reload the draft is still open and the note is gone', !/Your work/.test(await draft.locator('#note').textContent()));
  check('risk: no console errors for earlier links and drafts', errors.length === 0 && derrs.length === 0);
  await ctx.close(); await page.close();
}

/* Copy PNG admits one complete 16:9 Field or clearly declines it. The native
   SVG remains the exhaustive path; this is deliberately not a selection test. */
if(scope.wants("timeline")){
  const dense = 'title: Dense Field\n' + Array.from({length:40}, (_, i) =>
    `Lane ${i % 4}: A deliberately descriptive forecast ${i} 202${6 + Math.floor(i / 12)}-0${i % 8 + 1} .. 202${6 + Math.floor(i / 12)}-1${i % 2 + 1} // a note that must remain present in export`).join('\n');
  const {page, errors} = await freshPage('/timeline/');
  await page.locator('#stylepicker [data-style=field]').click();
  await showSourceIfReading(page);
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(dense);
  await page.waitForFunction(() => document.querySelectorAll('#preview [data-field-item]').length === 40, null, {timeout:3000});
  await page.getByRole('button',{name:'Export deck',exact:true}).click();
  const count=Number((await page.locator('#slideposition').textContent()).match(/of (\d+)/)?.[1]);
  check('timeline: dense forecast offers a complete paginated deck', count>1 && await page.locator('#slidecanvas [data-field-item]').count()>0);
  check('timeline: dense export refusal has no console error', errors.length === 0);
  await page.close();
}

/* ---- proxy hunt: selected theory and full/scoped export scopes ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("proxy")) continue;
  const {page, errors} = await freshPage('/proxy/', theme);
  await page.waitForTimeout(700);
  await page.getByRole('button',{name:'Report',exact:true}).click();
  const theory = page.locator('[data-select-theory][data-theory-id]').first();
  await theory.focus();
  await theory.press('Enter');
  await page.waitForTimeout(180);
  check('proxy(' + theme + '): full hunt renders intended and failure theories separately',
    await page.locator('#preview [data-kind="intended-route"]').count() === 1 &&
    await page.locator('#preview [data-kind="failure-theory"]').count() >= 1);
  check('proxy(' + theme + '): keyboard selection has visible state and causal limitation',
    await page.locator('[data-select-theory][data-selected="true"]').count() === 1 &&
    /Selected/.test(await page.locator('#preview').innerText()) &&
    /Causal limit/i.test(await page.locator('.causal-note').innerText()));
  check('proxy(' + theme + '): selection moves focus to its reachable scoped receipt',
    await page.evaluate(() => document.activeElement?.dataset?.kind) === 'selected-theory-receipt' &&
    await page.locator('#viewreceipt').isEnabled());
  check('proxy(' + theme + '): scoped receipt carries applicable reported context separately',
    await page.locator('[data-kind="selected-theory-receipt"] [data-kind="receipt-reported-pattern"]').count() === 1 &&
    /non-causal\s*context/.test(await page.locator('[data-kind="receipt-reported-pattern"]').textContent() || ''));
  check('proxy(' + theme + '): scoped receipt export becomes available',
    await page.locator('#receiptsvg').isEnabled() && await page.locator('#receiptpng').isEnabled());
  await page.getByRole('button',{name:'Pressure test',exact:true}).click();
  const derivedBeforeAuthorEdit = await page.locator('#verdict').innerText();
  await page.locator('#authorverdict').click();
  await page.locator('.eip-pop button', {hasText: 'Edit the line…'}).click();
  await page.locator('.eip-input').fill('Author says: keep this test paired with its guardrail.');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  check('proxy(' + theme + '): author-stated verdict menu edits URL-local source without replacing review state',
    (await page.evaluate(() => localStorage.getItem('proxy-src') || '')).includes('verdict: Author says: keep this test paired with its guardrail.') &&
    /AUTHOR-STATED VERDICT[\s\S]*Author says: keep this test paired with its guardrail/i.test(await page.locator('#authorverdict').innerText()) &&
    (await page.locator('#verdict').innerText()) === derivedBeforeAuthorEdit);
  check('proxy(' + theme + '): SVG decodes as XML', await svgDecodes(page, '#preview svg'));
  check('proxy(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* proxy hunt: a small label leaves air above the heading beneath it (its baseline to the heading's capital top) */
if(scope.wants("proxy")){
  for(const width of [375, 1280]){
    const page = await browser.newPage({viewport: {width, height: 900}, reducedMotion: 'reduce'});
    const errors = trackErrors(page);
    await page.goto(BASE + '/proxy/', {waitUntil: 'networkidle'});
    await page.getByRole('button',{name:'Report',exact:true}).click();
    await page.waitForSelector('#preview svg text');
    const gaps = await page.evaluate(() => {
      const texts = [...document.querySelectorAll('#preview svg text')];
      return texts.map((t, i) => [t, texts[i + 1]]).filter(([t]) => /^(Review state|Author-stated verdict)/.test(t.textContent))
        .map(([label, head]) => (+head.getAttribute('y') - 0.72 * +head.getAttribute('font-size')) - +label.getAttribute('y'));
    });
    check('proxy(' + width + '): the review-state label clears the verdict by 2px or more (gap ' + gaps.map(g => g.toFixed(1)).join(', ') + ')',
      gaps.length >= 1 && gaps.every(g => g >= 2));
    check('proxy(' + width + '): no console errors for the label check', errors.length === 0);
    await page.close();
  }
}

for(const theme of FLOW_THEMES){
  if(!scope.wants("cycles")) continue;
  const {page, errors} = await freshPage('/energy/cycles/', theme);
  const price = () => page.locator('#price').innerText();
  const live = () => page.locator('#live').textContent();
  check('cycles(' + theme + '): the instrument paints a canvas', await page.locator('#cv').evaluate(c => c.width > 200 && c.height > 100));
  check('cycles(' + theme + '): the headline is a cycle\'s price (£26 for today\'s 2-hour battery)', await price() === '£26');
  check('cycles(' + theme + '): the year is said in words (' + (await live()).slice(0, 60) + ')', /^In year 1 a cycle's price is £26\/MWh, set by the warranty/.test(await live()));
  /* one cycle a day: wear, not the warranty, sets the price */
  await page.getByRole('button', {name: 'One cycle a day'}).click();
  await page.waitForFunction(() => document.getElementById('price').textContent === '£5');
  check('cycles(' + theme + '): one cycle a day is priced by wear', /set by wear/.test(await live()));
  /* a slider reprices: open Warranty, halve the cycles allowed */
  await page.getByRole('button', {name: 'A 2-hour battery today'}).click();
  await page.waitForFunction(() => document.getElementById('price').textContent === '£26');
  await page.locator('#tab-warranty').click();
  await page.locator('#k-budget').evaluate(el => { el.value = '3000'; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForFunction(() => document.getElementById('price').textContent !== '£26');
  check('cycles(' + theme + '): a tighter warranty raises the price (' + await price() + ')', Number((await price()).replace(/[^\d]/g, '')) > 26);
  check('cycles(' + theme + '): the changed tab counts its change', (await page.locator('#tab-warranty sup').textContent()) === '1');
  /* the year moves with the keyboard */
  await page.locator('#cv').focus(); await page.keyboard.press('End');
  await page.waitForFunction(() => /^In year 15 /.test(document.getElementById('live').textContent));
  check('cycles(' + theme + '): End takes the year to the last of the warranty', true);
  check('cycles(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  {
    await page.locator('details.action-disclosure > summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#dlsvg').click()]);
    const chunks = []; for await(const chunk of await download.createReadStream()) chunks.push(chunk);
    const svg = Buffer.concat(chunks).toString('utf8');
    const decoded = await page.evaluate(svg => { const d = new DOMParser().parseFromString(svg, 'image/svg+xml'); return {err: !!d.querySelector('parsererror'), texts: [...d.querySelectorAll('text')].slice(0, 6).map(t => t.textContent)}; }, svg);
    check('cycles(' + theme + '): the SVG export parses as XML', !decoded.err);
    check('cycles(' + theme + '): the export opens with the kicker, the title, the year\'s sentence and the export date (' + decoded.texts.join(' | ') + ')',
      decoded.texts[0] === 'Energy' && decoded.texts[1] === 'Cycle budget' && /^In year 15 /.test(decoded.texts[2]) && decoded.texts.slice(3).some(t => /^Exported \d/.test(t)));
    check('cycles(' + theme + '): the export carries the receipt', /data-receipt="true"/.test(svg));
    await page.locator('details.action-disclosure > summary').click();
  }
  check('cycles(' + theme + '): the strip marks this page and lists All energy tools and the four instruments',
    await page.locator('[data-tool-header] .series a[aria-current=page][href$="/cycles/"]').count() === 1 && await page.locator('[data-tool-header] .series a').count() === 5);
  check('cycles(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* cycles: what the earlier tool left behind still opens. A link carries its source text ({t, e}) and opens at the middle
   of each range, with a note; a draft kept in this browser opens once, moves into Your work, and a reload keeps it. */
if(scope.wants("cycles")){
  const OLD = 'title: Cycle budget — Draft test\nbattery: 100MW / 200MWh\nspread: 35..85\ncharge: 15..45\nsecond: 35..65%\ndrift: -4..0 %/yr\nrte: 86..90%\nfade: 0.006..0.012 %/cycle\ncalendar: 1.0..1.8 %/yr\ncycles: 6000 over 15yr\naugment: 120..180 £/kWh\ndiscount: 7..10%';
  const {page, errors} = await freshPage('/energy/cycles/', 'light');
  const hash = await page.evaluate(async t => (await import('/assets/series.js')).encodeHash({t, e: 0}), OLD);
  await page.goto(BASE + '/energy/cycles/#' + hash, {waitUntil: 'networkidle'});
  await page.waitForFunction(() => /earlier Cycle budget/.test(document.getElementById('note')?.textContent || ''));
  check('cycles: an earlier link opens with a note that says so', /middle of each range/.test(await page.locator('#note').textContent()));
  await page.locator('#tab-market').click();
  check('cycles: an earlier link opens at the middle of its spread (£35 to £85)', /£35–85\/MWh/.test(await page.locator('#pane-market').textContent()));
  const ctx = await browser.newContext({reducedMotion: 'reduce'});
  const draft = await ctx.newPage(), derrs = trackErrors(draft);
  await draft.goto(BASE + '/energy/cycles/', {waitUntil: 'networkidle'});
  await draft.evaluate(t => localStorage.setItem('cycles-src', t), OLD);
  await draft.reload({waitUntil: 'networkidle'});
  await draft.waitForFunction(() => /Your work/.test(document.getElementById('note')?.textContent || ''));
  const kept = await draft.evaluate(() => ({src: localStorage.getItem('cycles-src'), saved: Object.keys(localStorage).some(k => /Draft test/.test(localStorage.getItem(k))), hash: location.hash.length}));
  check('cycles: a kept draft moves into Your work and leaves its old key', kept.src === null && kept.saved);
  check('cycles: the adopted draft is written to the URL, so a reload keeps it', kept.hash > 10);
  const was = await draft.locator('#price').textContent();
  await draft.reload({waitUntil: 'networkidle'});
  await draft.waitForFunction(w => document.getElementById('price').textContent === w, was);
  check('cycles: after a reload the draft is still open and the note is gone', !/Your work/.test(await draft.locator('#note').textContent()));
  check('cycles: no console errors for earlier links and drafts', errors.length === 0 && derrs.length === 0);
  await ctx.close(); await page.close();
}

for(const theme of FLOW_THEMES){
  if(!scope.wants("frequency")) continue;
  const {page, errors} = await freshPage('/energy/frequency/', theme);
  const now = () => page.locator('#fnow').innerText();
  const live = () => page.locator('#live').textContent();
  check('frequency(' + theme + '): the instrument paints a canvas', await page.locator('#cv').evaluate(c => c.width > 200 && c.height > 100));
  check('frequency(' + theme + '): it opens on the 2030 grid at its lowest point, 48.80 Hz', await now() === '48.80' && await page.locator('#shed').textContent() === '5%');
  check('frequency(' + theme + '): the moment is said in words (' + (await live()).slice(0, 60) + ')', /^At 5\.7 s the grid is at 48\.80 Hz, its lowest\. Of the 1\.80 GW lost: /.test(await live()));
  /* batteries catch the fall: a scene, then a slider */
  await page.getByRole('button', {name: '2030 with batteries'}).click();
  await page.waitForFunction(() => document.getElementById('fnow').textContent === '49.65');
  check('frequency(' + theme + '): batteries hold it at 49.65 Hz with no demand cut', await page.locator('#shed').textContent() === '0%');
  await page.locator('#tab-batt').click();
  await page.locator('#k-dc').evaluate(el => { el.value = '3'; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForFunction(() => +document.getElementById('fnow').textContent > 49.65);
  check('frequency(' + theme + '): more Containment lifts the lowest point', true);
  check('frequency(' + theme + '): the changed tab counts its change', (await page.locator('#tab-batt sup').textContent()) === '1');
  /* the moment moves with the keyboard */
  await page.locator('#cv').focus(); await page.keyboard.press('Home');
  await page.waitForFunction(() => /^At 0\.0 s the grid is at 50\.00 Hz\. Of the 1\.80 GW lost: spinning inertia 1\.\d\d, grid-forming 0\.\d\d GW\.$/.test(document.getElementById('live').textContent));
  check('frequency(' + theme + '): Home takes the moment to the trip, where inertia covers it all', true);
  check('frequency(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  {
    await page.locator('details.action-disclosure > summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#dlsvg').click()]);
    check('frequency(' + theme + '): the SVG download is named for the tool', download.suggestedFilename() === 'frequency-inertia.svg');
    const chunks = []; for await(const chunk of await download.createReadStream()) chunks.push(chunk);
    const svg = Buffer.concat(chunks).toString('utf8');
    const decoded = await page.evaluate(svg => { const d = new DOMParser().parseFromString(svg, 'image/svg+xml'); return {err: !!d.querySelector('parsererror'), texts: [...d.querySelectorAll('text')].slice(0, 6).map(t => t.textContent)}; }, svg);
    check('frequency(' + theme + '): the SVG export parses as XML', !decoded.err);
    check('frequency(' + theme + '): the export opens with the kicker, the title, the outcome and the export date (' + decoded.texts.join(' | ') + ')',
      decoded.texts[0] === 'Energy' && decoded.texts[1] === 'Frequency & inertia' && /^Losing 1\.80 GW, the grid falls at /.test(decoded.texts[2]) && decoded.texts.slice(3).some(t => /^Exported \d/.test(t)));
    check('frequency(' + theme + '): the export carries the receipt', /data-receipt="true"/.test(svg));
    await page.locator('details.action-disclosure > summary').click();
  }
  check('frequency(' + theme + '): the strip marks this page and lists All energy tools and the four instruments',
    await page.locator('[data-tool-header] .series a[aria-current=page][href$="/frequency/"]').count() === 1 && await page.locator('[data-tool-header] .series a').count() === 5);
  check('frequency(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* frequency: every earlier link still opens, at its own settings and the lowest point */
if(scope.wants("frequency")){
  const {page, errors} = await freshPage('/energy/frequency/', 'light');
  const hash = await page.evaluate(async () => (await import('/assets/series.js')).encodeHash({i: 80, tr: 1.8, dr: .5, dm: .5, dc: 1.5, g: 20}));
  await page.goto(BASE + '/energy/frequency/#' + hash, {waitUntil: 'networkidle'});
  await page.waitForFunction(() => document.getElementById('fnow').textContent === '49.65');
  check('frequency: an earlier link opens at its settings, under the grid it matches', await page.locator('#scenes .chip.on').textContent() === '2030 with batteries');
  check('frequency: no console errors for an earlier link', errors.length === 0);
  await page.close();
}

for(const theme of FLOW_THEMES){
  if(!scope.wants("merit-order")) continue;
  const {page, errors} = await freshPage('/energy/merit-order/', theme);
  const earn = () => page.locator('#earn').innerText();
  const pounds = t => Number(String(t).replace(/[^\d-]/g, ''));
  check('merit-order(' + theme + '): the instrument paints a canvas', await page.locator('#cv').evaluate(c => c.width > 200 && c.height > 100));
  check('merit-order(' + theme + '): the headline is your battery\'s day (£3,405 on the January day)', await earn() === '£3,405');
  await page.getByRole('button', {name: '2022 gas crisis'}).click();
  await page.waitForFunction(() => document.getElementById('earn').textContent !== '£3,405');
  check('merit-order(' + theme + '): the gas crisis day earns more than £15,000', pounds(await earn()) > 15000);
  const live = (await page.locator('#live').textContent()).trim();
  check('merit-order(' + theme + '): the hour is said in words (' + live.slice(0, 50) + ')', /^At \d\d:00 .+ sets the price at .?£[\d,]+\/MWh/.test(live));
  const before = await earn();
  await page.locator('#tab-day').click();
  await page.locator('#k-carbon').evaluate(el => { el.value = '150'; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForFunction(b => document.getElementById('earn').textContent !== b, before);
  check('merit-order(' + theme + '): a carbon price change reprices the day', await earn() !== before);
  /* the hour moves with the keyboard */
  await page.locator('#cv').focus(); await page.keyboard.press('Home');
  await page.waitForFunction(() => /^At 00:00/.test(document.getElementById('live').textContent));
  check('merit-order(' + theme + '): Home takes the hour to midnight', true);
  check('merit-order(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  {
    await page.locator('details.action-disclosure > summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#dlsvg').click()]);
    const chunks = []; for await(const chunk of await download.createReadStream()) chunks.push(chunk);
    const svg = Buffer.concat(chunks).toString('utf8');
    const decoded = await page.evaluate(svg => { const d = new DOMParser().parseFromString(svg, 'image/svg+xml'); return {err: !!d.querySelector('parsererror'), texts: [...d.querySelectorAll('text')].slice(0, 6).map(t => t.textContent)}; }, svg);
    check('merit-order(' + theme + '): the SVG export parses as XML', !decoded.err);
    check('merit-order(' + theme + '): the export opens with the kicker, the title, the hour\'s sentence and the export date (' + decoded.texts.join(' | ') + ')',
      decoded.texts[0] === 'Energy' && decoded.texts[1] === 'Merit order' && /^At 00:00/.test(decoded.texts[2]) && decoded.texts.slice(3).some(t => /^Exported \d/.test(t)));
    check('merit-order(' + theme + '): the export carries the receipt', /data-receipt="true"/.test(svg));
    await page.locator('details.action-disclosure > summary').click();
  }
  /* a 2035 day: hydrogen and CCS are on the stack, and the day is a different shape */
  await page.getByRole('button', {name: '2035, net zero'}).click();
  await page.waitForFunction(() => document.querySelector('#scenes .chip.on')?.textContent === '2035, net zero');
  check('merit-order(' + theme + '): a 2035 day reprices', await earn() !== before);
  check('merit-order(' + theme + '): the strip marks this page and lists All energy tools and the four instruments',
    await page.locator('[data-tool-header] .series a[aria-current=page][href$="/merit-order/"]').count() === 1 && await page.locator('[data-tool-header] .series a').count() === 5);
  check('merit-order(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- every tool links home, and paints every mark ----
   Was one boolean over the whole list with a `break`, labelled "all thirteen tools"
   while iterating TOOL_DIRS (18) — so eighteen tools shared a single check and a
   single failure message that named none of them. Now one check per tool, so a
   failure names which one.

   The same sweep is where the empty-paint backstop rides: these pages are already
   being loaded, so asserting no mark carries fill=""/stroke="" costs a settle and an
   evaluate rather than a second pass over every tool. See emptyPaint() for why a
   node-side token check cannot be the only guard. */
{
  /* Every tool, both themes (2026-08-18) — this sweep is where the dark axis lives
     now that the deep flows run once. Energy pages climb to '../' rather than
     rooting at '/', so the expected crumb travels with the path.

     NB these are energy PATHS served through the tools origin's fallback rewrites,
     not the energy ORIGIN: this file never reads EBASE/EPORT (checked). pwa.mjs and
     mobile.mjs are what exercise the real second origin. */
  const PAGES = [...TOOL_DIRS.map(d => ['/' + d + '/', '/']),
                 ...ENERGY_TOOL_DIRS.map(d => ['/energy/' + d + '/', '../'])];
  const paintedInLight = new Map();
  for(const theme of ['light', 'dark']){
    const {page, errors} = await freshPage(PAGES.find(([path]) => scope.wants(path))[0], theme);
    for(const [path, home] of PAGES){
      if(!scope.wants(path)) continue;
      const errorsBefore = errors.length;
      await page.goto(BASE + path, {waitUntil: 'domcontentloaded'});
      if(theme === 'light'){        // the crumb is markup, and markup does not have a theme
        const crumb = page.locator('a.crumb');
        /* a stamped shell header drops the (hidden) crumb; the masthead's Tools link is the way home */
        if(await page.locator('[data-shell-row]').count())
          check(path + ': shell header has no crumb; the masthead Tools link goes home',
            await crumb.count() === 0 && await page.locator('a[data-suite-link="explore"]').getAttribute('href') === (path.startsWith('/energy/') ? '/explore/' : home));
        else
          check(path + ': carries the home crumb',
            await crumb.count() === 1 && await crumb.getAttribute('href') === home);
      }
      await page.waitForTimeout(450);          // autoload renders through debounce + rAF
      const svgs = await page.locator('svg').count();
      if(theme === 'light') paintedInLight.set(path, svgs);
      /* THE theme-discriminating assertion this suite never had: a dropped or
         renamed DARK token blanks every mark in production, and until now every
         check that could have seen it either ran in light only (emptyPaint) or
         accepted both palettes' hexes by regex. A tool that paints an artefact in
         one theme must paint one in the other — asserted only where light proved
         there is an artefact to lose, so canvas-output tools are not accused. */
      else if(paintedInLight.get(path) > 0)
        check(path + '(dark): still renders its artefact under the other palette (' + svgs + ' svg)', svgs > 0);
      if(svgs){
        const blank = await emptyPaint(page);
        check(path + '(' + theme + '): no blank fill/stroke in the live SVG' +
          (blank.length ? ' — ' + blank.slice(0, 4).join(' ') : ''), blank.length === 0);
        /* Both themes: light gives the tools whose deep flow never decoded their
           artefact a first witness, dark restores the 26 this reduction dropped. */
        check(path + '(' + theme + '): its artefact decodes as XML', await artefactDecodes(page));
      }
      check(path + '(' + theme + '): boots with a clean console', errors.length === errorsBefore);
    }
    await page.close();
  }
}

/* ---- premortem (fresh context each time — localStorage-backed, no cross-run state) ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("premortem")) continue;
  const {page, errors} = await freshPage('/premortem/', theme);
  await page.waitForTimeout(400);
  check('premortem(' + theme + '): a first open shows the finished example, not a form',
    await page.locator('.register .rrow').count() === 5 && /^Review first, at £/.test(await page.locator('.register-conclusion').innerText()));
  await page.click('#viewtoggle [data-view="wizard"]');
  check('premortem(' + theme + '): first-run seeds the framed example (no premature nag)',
    (await page.inputValue('[data-field="title"]')).trim().length > 0
    && (await page.locator('#gatewhy').innerText()).trim() === ''
    && !(await page.locator('#next').isDisabled()));
  // the example is shown but not stored until it is changed, so a reload greets with it again and stores nothing
  await page.reload(); await page.waitForTimeout(300); await page.click('#viewtoggle [data-view="wizard"]');
  check('premortem(' + theme + '): an unchanged example is not stored, and a reload shows it again',
    (await page.inputValue('[data-field="title"]')).trim().length > 0
    && await page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('premortem:'))));
  // start a clean premortem for the wizard-flow counts (exercises the real "new" path, from the register list)
  await page.click('#homebtn'); await page.waitForTimeout(200);
  await page.click('#newbtn'); await page.waitForTimeout(200);
  // FRAME → fill → next
  await page.fill('[data-field="title"]', 'Lantern launch');
  await page.fill('[data-field="question"]', 'We failed. Why?');
  await page.click('#next'); await page.waitForTimeout(150);
  await page.click('[data-act="skiptimer"]'); await page.waitForTimeout(150);   // WRITE → COLLECT
  for(const t of ['Onboarding too slow', 'Costs blow up', 'Key hire quits']){
    await page.fill('[data-add="entry"]', t); await page.press('[data-add="entry"]', 'Enter'); await page.waitForTimeout(100);
  }
  check('premortem(' + theme + '): collected 3 risks', await page.locator('.centry').count() === 3);
  await page.click('#next'); await page.waitForTimeout(120);   // CLUSTER
  await page.click('#next'); await page.waitForTimeout(120);   // SCORE
  await page.locator('.scrow').first().locator('[data-p="lo"]').fill('30');
  check('premortem(' + theme + '): a partial uncertainty range cannot advance the workshop',
    await page.locator('#next').isDisabled());
  await page.locator('.scrow').first().locator('[data-p="hi"]').fill('55');
  await page.locator('.scrow').first().locator('[data-impact="lo"]').fill('100');
  await page.locator('.scrow').first().locator('[data-impact="hi"]').fill('300');
  await page.waitForTimeout(150);
  // advance the remaining ungated phases to the register: SCORE→ACTIONS→VOTE→REGISTER
  await page.click('#next'); await page.waitForTimeout(100);   // ACTIONS
  check('premortem(' + theme + '): phase navigation moves focus to the new phase heading',
    await page.evaluate(() => document.activeElement === document.querySelector('#phasepanel h2')));
  await page.click('#next'); await page.waitForTimeout(100);   // VOTE
  await page.click('#next'); await page.waitForTimeout(200);   // REGISTER
  check('premortem(' + theme + '): register renders ranked rows', await page.locator('.register .rrow').count() === 3);
  check('premortem(' + theme + '): exposure MC + portfolio line', (await page.locator('.portfolio').innerText()).includes('Portfolio'));
  check('premortem(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}
/* ---- pre-parade: inverse planning without invented success arithmetic ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("premortem")) continue;
  const {page, errors} = await freshPage('/premortem/', theme);
  await page.waitForTimeout(350);
  await page.reload(); await page.waitForTimeout(250);
  await page.click('#homebtn'); await page.waitForTimeout(150);   // the unchanged example greets again; the list is behind Registers
  await page.click('#newparade'); await page.waitForTimeout(120);
  await page.fill('[data-field="title"]', 'Lantern breakthrough');
  await page.fill('[data-field="question"]', 'It is a runaway success. What did we do?');
  await page.click('#next'); await page.waitForTimeout(100);
  await page.click('[data-act="skiptimer"]'); await page.waitForTimeout(100);
  await page.fill('[data-add="entry"]', 'Keep the old onboarding reversible');
  await page.press('[data-add="entry"]', 'Enter'); await page.waitForTimeout(100);
  await page.click('#next'); await page.waitForTimeout(80); // cluster
  await page.click('#next'); await page.waitForTimeout(80); // commit
  check('pre-parade(' + theme + '): commits conditions rather than scoring likelihood or impact',
    await page.locator('[data-essential]').count() === 1 && await page.locator('[data-p]').count() === 0 && await page.locator('[data-impact]').count() === 0);
  check('pre-parade(' + theme + '): cannot advance without an explicit must-make-true condition', await page.locator('#next').isDisabled());
  await page.check('[data-essential]'); await page.waitForTimeout(80);
  await page.click('#next'); await page.waitForTimeout(80); // actions
  await page.click('[data-actadd]'); await page.waitForTimeout(80);
  await page.fill('[data-action="text"]', 'Run an A/B cutover');
  await page.fill('[data-action="owner"]', 'Alex');
  await page.click('#next'); await page.waitForTimeout(80); // vote
  await page.click('#next'); await page.waitForTimeout(160); // register
  const text = await page.locator('#phasepanel').innerText();
  check('pre-parade(' + theme + '): success register names deliberate commitments, not a portfolio forecast',
    text.toLowerCase().includes('success register') && text.toLowerCase().includes('must make true') && !text.includes('Portfolio exposure'));
  check('pre-parade(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}
/* ---- premortem FAB board (Stage 2): three columns, promote → register ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("premortem")) continue;
  const {page, errors} = await freshPage('/premortem/', theme);
  await page.waitForTimeout(400);
  await page.click('[data-view="board"]'); await page.waitForTimeout(150);
  check('premortem board(' + theme + '): three FAB columns', await page.locator('.bcol').count() === 3);
  check('premortem board(' + theme + '): its views are workshop, board, and risk register',
    /workshop/i.test(await page.locator('#viewtoggle [data-view="wizard"]').innerText()) &&
    /board/i.test(await page.locator('#viewtoggle [data-view="board"]').innerText()) &&
    /risk register/i.test(await page.locator('#viewtoggle [data-view="register"]').innerText()));
  await page.fill('[data-add-kind="assumption"]', 'Onboarding completes on 3G');
  await page.press('[data-add-kind="assumption"]', 'Enter'); await page.waitForTimeout(150);
  await page.locator('.bcard').filter({hasText: 'Onboarding'}).locator('[data-promote]').click(); await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('premortem board(' + theme + '): Escape cancels promotion and restores the originating action',
    await page.locator('.bcard.promoting').count() === 0 &&
    await page.locator('.bcard').filter({hasText: 'Onboarding'}).locator('[data-promote]').evaluate(el => document.activeElement === el));
  await page.locator('.bcard').filter({hasText: 'Onboarding'}).locator('[data-promote]').click(); await page.waitForTimeout(100);
  const card = page.locator('.bcard.promoting');
  await card.locator('[data-promotep="lo"]').fill('30');
  await card.locator('[data-promotep="hi"]').fill('60');
  await card.locator('[data-promoteimpact="lo"]').fill('100');
  await card.locator('[data-promoteimpact="hi"]').fill('300');
  await card.locator('[data-promoteok]').click(); await page.waitForTimeout(250);
  check('premortem board(' + theme + '): promote lands on the register', /* innerText is the RENDERED text, and the shared .segmented control
       uppercases its labels (Swiss 6c) — compare case-insensitively so a
       future casing decision is a design change, not a suite break. */
    (await page.locator('.vtseg.on').innerText()).trim().toLowerCase() === 'risk register');
  check('premortem board(' + theme + '): promoted risk is a register row', (await page.locator('.register').innerText()).includes('Onboarding completes on 3G'));
  check('premortem board(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- duel (pairwise showdown) ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("duel")) continue;
  const {page, errors} = await freshPage('/duel/', theme);
  await page.waitForTimeout(400);
  await page.locator('#start').click();          // starts on the prefilled example
  await page.waitForTimeout(300);
  check('duel(' + theme + '): duel cards appear after start', await page.locator('#duelwrap [data-pick]').count() === 2);
  const pairBeforeInputArrow = await page.locator('#duelwrap').innerText();
  await page.locator('#question').evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ArrowLeft', bubbles: true,
  }))); await page.waitForTimeout(80);
  check('duel(' + theme + '): arrows typed in an input never choose a duel',
    pairBeforeInputArrow === await page.locator('#duelwrap').innerText());
  await page.locator('#undo').focus();
  const pairBeforeUtilityArrow = await page.locator('#duelwrap').innerText();
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(80);
  check('duel(' + theme + '): arrows on utilities never cast an accidental vote',
    pairBeforeUtilityArrow === await page.locator('#duelwrap').innerText());
  await page.locator('#duelwrap [data-pick]').first().focus();
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(80);
  check('duel(' + theme + '): arrows only choose from a focused contender and restore focus to the next contender',
    await page.locator('#duelwrap [data-pick]').count() === 2 &&
    await page.locator('#duelwrap [data-pick]').first().evaluate(el => document.activeElement === el));
  check('duel(' + theme + '): the recorded choice is announced without adding an activity feed',
    / over .*The next pair is ready/.test(await page.locator('#duelstatus').innerText()));
  check('duel(' + theme + '): unlooped order occupies the complete review sheet',
    await page.locator('.readcols').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length === 1));
  for(let i = 0; i < 4; i++){
    if(await page.locator('#duelwrap [data-pick]').count() < 2) break;
    await page.locator('#duelwrap [data-pick]').first().click();
    await page.waitForTimeout(120);
  }
  check('duel(' + theme + '): implied-order list renders', await page.locator('#orderwrap .orow').count() >= 3);
  check('duel(' + theme + '): verdict non-empty', (await page.locator('#verdict').innerText()).trim().length > 10);
  check('duel(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- duel: copy-link race regression (the un-awaited writeHashState bug) ----
   Share (it replaced the page's own Copy link) is clicked with NO settle wait right
   after a pick, to stress the exact race an un-awaited writeHashState would lose: navigator.clipboard.write
   Text is stubbed to capture the argument directly (deterministic — no real
   clipboard permission dance needed), then a second page loads that captured
   URL and its own duel count must reflect the pick just made, not the state
   from before it. */
if(scope.wants("duel")){
  const {page, errors} = await freshPage('/duel/', 'light');
  await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  await page.locator('#start').click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__copied = null;
    navigator.clipboard.writeText = t => { window.__copied = t; return Promise.resolve(); };
  });
  // the duel count is the progress note "Pair N of M": N is the duels made plus one,
  // while pairs remain to be duelled (true here)
  const readDuelCount = async pg => {
    const text = await pg.locator('#duelwrap .pnote').innerText();
    const m = /pair\s+(\d+)\s+of\b/i.exec(text);   // .innerText() reflects the CSS text-transform: uppercase
    return m ? parseInt(m[1], 10) - 1 : NaN;
  };
  const beforeN = await readDuelCount(page);
  await page.locator('#duelwrap [data-pick]').first().click();   // the just-made pick
  await page.locator('[data-act=share]').click();                // no settle wait — this is the race
  await page.waitForFunction(() => window.__copied);
  const copied = await page.evaluate(() => window.__copied);
  check('duel: Share captures a real URL with a hash', typeof copied === 'string' && copied.includes('#'));
  const page2 = await browser.newPage();
  await page2.goto(copied);
  await page2.waitForTimeout(400);
  const afterN = await readDuelCount(page2);
  check('duel: copied link decodes the just-made pick (count +1), not the stale pre-pick state',
    afterN === beforeN + 1);
  await page2.close();
  check('duel: no console errors', errors.length === 0);
  await page.close();
}

/* ---- alarm: the filled "Pin a claim" button reads in every state and both themes.
   A muted-text rule on the chip once beat the primary button's own label colour (1.4:1). ---- */
for(const theme of ['light', 'dark']){
  if(!scope.wants("alarm")) continue;
  const {page} = await freshPage('/alarm/', theme);
  await page.waitForTimeout(400);
  const ratio = () => page.locator('#claimBtn').evaluate(el => {
    const rgb = c => c.match(/[\d.]+/g).map(Number), lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
    const s = getComputedStyle(el), a = lum(rgb(s.color)), b = lum(rgb(s.backgroundColor));
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  });
  const rest = await ratio();
  await page.locator('#claimBtn').hover(); await page.waitForTimeout(250);
  const hover = await ratio();
  await page.mouse.move(0, 0); await page.locator('#claimBtn').focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(250);
  const focus = await ratio();
  await page.locator('#claimBtn').evaluate(el => { el.disabled = true; }); await page.waitForTimeout(250);
  const disabled = await ratio();
  check('alarm(' + theme + '): Pin a claim label holds 4.5:1 at rest, hover, focus and disabled (' + [rest, hover, focus, disabled].map(n => n.toFixed(1)).join(' / ') + ')',
    [rest, hover, focus, disabled].every(n => n >= 4.5));
  await page.close();
}

/* ---- a selected preset reads while the pointer is on it: the shared hover turns the chip to ink, so its label must follow ---- */
for(const theme of ['light', 'dark']) for(const [tool, preset] of [['alarm', 'Alert fatigue'], ['flow', 'Overloaded team']]){
  if(!scope.wants(tool)) continue;
  const {page} = await freshPage('/' + tool + '/', theme);
  const chip = page.locator('.chip', {hasText: preset}).first();
  await chip.click(); await chip.hover(); await page.waitForTimeout(250);
  const r = await chip.evaluate(el => {
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(v => +v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
    const s = getComputedStyle(el), a = lum(s.color), b = lum(s.backgroundColor);
    return {on: el.classList.contains('on') && el.matches(':hover'), ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05)};
  });
  check(tool + '(' + theme + '): a selected preset holds 4.5:1 while hovered (' + r.ratio.toFixed(1) + ')', r.on && r.ratio >= 4.5);
  await page.close();
}

/* ---- alarm (base-rate playground) ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("alarm")) continue;
  const {page, errors} = await freshPage('/alarm/', theme);
  await page.waitForTimeout(500);
  check('alarm(' + theme + '): distribution renders', await page.locator('#distwrap svg').count() === 1);
  check('alarm(' + theme + '): distribution SVG decodes as XML', await svgDecodes(page, '#distwrap svg'));
  check('alarm(' + theme + '): gate canvas painted', await page.locator('#gate').evaluate(c => c.width > 100));
  const before = (await page.locator('#verdictAlarm').innerText()).trim();
  check('alarm(' + theme + '): verdict quotes an alarm fraction',
    /in [\d,]+ (alarms|cases)/.test(before));
  check('alarm(' + theme + '): counts, percentages and dots are labelled as the average, not one sample',
    /precision/i.test(await page.locator('#boxwrap').innerText()) &&
    /1,000 cases, on average/i.test(await page.locator('.cases h2').innerText()) &&
    /^\d+ alarms?\s*\d+ real, \d+ false/.test((await page.locator('#bins').innerText()).trim()));
  await page.locator('#threshold').evaluate(e => { e.value = '0.2'; e.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.waitForTimeout(300);
  const after = (await page.locator('#verdictAlarm').innerText()).trim();
  check('alarm(' + theme + '): moving the threshold changes the verdict', before !== after);
  await page.locator('#distwrap [data-drag="threshold"]').focus();
  const thresholdBeforeKeys = Number(await page.locator('#threshold').inputValue());
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  check('alarm(' + theme + '): repeated handle keys retain focus and change the threshold',
    await page.evaluate(() => document.activeElement?.dataset?.drag === 'threshold') &&
    Number(await page.locator('#threshold').inputValue()) > thresholdBeforeKeys);
  /* ledger 15's literal criterion: ten presses, not two — one semantic slider
     must retain focus throughout (not drift to a different handle/element),
     and the value + URL must stay coherent the whole way, not just after a
     couple of taps. */
  for(let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');   // 2 already pressed above = 10 total
  check('alarm(' + theme + '): ten ArrowRight presses retain focus on the ONE semantic threshold slider',
    await page.evaluate(() => document.activeElement?.dataset?.drag === 'threshold'));
  const thresholdAfterTen = Number(await page.locator('#threshold').inputValue());
  check('alarm(' + theme + '): ten ArrowRight presses monotonically raise the threshold',
    thresholdAfterTen > thresholdBeforeKeys);
  await page.waitForTimeout(500);   // let the 400ms hash-write debounce settle
  const hrefAfterTen = await page.evaluate(() => location.href);
  const tenPage = await browser.newPage();
  await tenPage.goto(hrefAfterTen);
  await tenPage.waitForTimeout(400);
  const reloadedThreshold = Number(await tenPage.locator('#threshold').inputValue());
  check('alarm(' + theme + '): URL after ten presses round-trips the exact threshold value',
    Math.abs(reloadedThreshold - thresholdAfterTen) < 1e-6);
  await tenPage.close();
  await page.getByRole('button', {name: 'Vendor claim'}).click();
  await page.locator('#threshold').evaluate(e => { e.value = '0.3'; e.dispatchEvent(new Event('input', {bubbles: true})); });
  check('alarm(' + theme + '): manual input clears the stale preset state',
    await page.locator('[data-preset="vendor-claim"]').getAttribute('aria-pressed') === 'false');
  await page.locator('#claimBtn').click();
  await page.keyboard.press('Escape');
  check('alarm(' + theme + '): claim dialog Escape restores its trigger focus',
    await page.evaluate(() => document.activeElement?.id === 'claimBtn'));
  check('alarm(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- signal vs noise: state changes must tell users where they landed ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("signal-vs-noise")) continue;
  const {page, errors} = await freshPage('/signal-vs-noise/', theme);
  await page.waitForTimeout(250);
  await page.locator('#next').click();
  await page.waitForTimeout(80);
  check('signal-vs-noise(' + theme + '): reveal transition moves focus to its new heading',
    await page.evaluate(() => document.activeElement === document.querySelector('#reveal h3')));
  check('signal-vs-noise(' + theme + '): reveal transition announces the state change',
    /results are ready/i.test(await page.locator('#phaseStatus').innerText()));
  await page.locator('#next').click();
  await page.waitForTimeout(80);
  check('signal-vs-noise(' + theme + '): next quarter moves focus to the playable stage',
    await page.evaluate(() => document.activeElement?.id === 'stage'));
  check('signal-vs-noise(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* Fermi: the estimate is current when its "Updating estimate" notice is gone and the median is drawn. An edit raises the notice
   in the same task as the input, so waiting for it to go cannot be satisfied by the state from before the edit. A check that
   slept a fixed 500 ms here read half-drawn results when the machine was busy. */
const estimateSettled = page => page.waitForFunction(() =>
  document.querySelector('#estimate-status')?.hidden && document.querySelector('#p50')?.textContent.trim() !== '—', null, {timeout: 15000}).catch(() => {});

/* Edit moves focus to the formula one frame after the click. A fill of another field that starts inside that frame has its
   text land in the formula instead (13 of 120 runs on CI), so wait for the focus before filling anything else. */
const openAuthor = async page => {
  await page.getByRole('button', {name: 'Edit formula & ranges'}).click();
  await page.waitForFunction(() => document.activeElement?.id === 'formula');
};

/* ---- fermi ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("fermi")) continue;
  const {page, errors} = await freshPage('/fermi/', theme);
  await estimateSettled(page);
  // opens alive on the first example, hash-safe (autoload; no URL write until interaction)
  check('fermi(' + theme + '): opens alive (autoload, hash clean)',
    (await page.locator('#p50').innerText()).trim() !== '—' && (await page.evaluate(() => location.hash)) === '');
  check('fermi(' + theme + '): review makes the formula route explicit',
    !(await page.locator('#modelsource').isVisible()) && await page.getByRole('button', {name:'Edit formula & ranges'}).isVisible());
  check('fermi(' + theme + '): result review selects P50 and Escape restores its selector without a URL write', await (async () => {
    const before = await page.evaluate(() => location.hash);
    await page.locator('#reviewp50').click();
    const selected = await page.locator('#reviewp50').getAttribute('aria-pressed') === 'true' &&
      await page.evaluate(() => document.activeElement?.id === 'resultreviewtitle');
    await page.locator('#resultreviewtitle').press('Escape');
    return selected && await page.locator('#reviewp50').getAttribute('aria-pressed') === 'false' &&
      await page.evaluate(hash => document.activeElement?.id === 'reviewp50' && location.hash === hash, before);
  })());
  await page.locator('#reviewp50').click();
  await page.getByRole('button', {name:'Edit formula & ranges'}).click();
  await page.locator('#formula').waitFor({state:'visible'});
  await page.waitForFunction(() => document.activeElement?.id === 'formula');
  check('fermi(' + theme + '): Edit formula & ranges clears selection and focuses the real authoring input',
    await page.evaluate(() => document.activeElement?.id === 'formula' && document.querySelector('#reviewp50')?.getAttribute('aria-pressed') === 'false'));
  await page.getByRole('button', {name: 'Weekly meeting, annual cost'}).click();
  await estimateSettled(page);
  const p50 = (await page.locator('#p50').innerText()).trim();
  check('fermi(' + theme + '): example produces a P50 (' + p50 + ')', p50.length > 0 && p50 !== '—');
  /* The question and unit that arrived with an example describe that formula: replacing it
     with one sharing no variable clears them; the user's own words are never cleared. */
  check('fermi(' + theme + '): replacing an example formula drops its question and unit; typed ones stay', await (async () => {
    const fill = async pg => { await pg.locator('.vrow', {hasText: 'visitors'}).waitFor(); const los = pg.locator('.vrow .vlo'), his = pg.locator('.vrow .vhi');
      for(let i = 0; i < await los.count(); i++){ await los.nth(i).fill('10'); await his.nth(i).fill('20'); } };
    const headline = pg => pg.evaluate(() => [document.querySelector('#resultquestion').textContent, document.querySelector('#resultunit').textContent].join('|'));
    const arrived = await freshPage('/fermi/', theme);
    await estimateSettled(arrived.page);
    const before = await headline(arrived.page);
    await arrived.page.getByRole('button', {name: 'Edit formula & ranges'}).click();
    await arrived.page.locator('#formula').fill('visitors * conversion * basket');
    await fill(arrived.page); await estimateSettled(arrived.page);
    const cleared = await arrived.page.evaluate(() => document.querySelector('#estimatequestion').value + document.querySelector('#estimateunit').value === '');
    const after = await headline(arrived.page);
    const kept = await freshPage('/fermi/', theme);
    await estimateSettled(kept.page);
    await openAuthor(kept.page);
    await kept.page.locator('#estimatequestion').fill('How much will the shop take?');
    await kept.page.locator('#estimateunit').fill('pounds');
    await kept.page.locator('#formula').fill('visitors * conversion * basket');
    await fill(kept.page); await estimateSettled(kept.page);
    const typed = await headline(kept.page);
    const part = await freshPage('/fermi/', theme);
    await estimateSettled(part.page);
    await part.page.getByRole('button', {name: 'Edit formula & ranges'}).click();
    const f = await part.page.locator('#formula').inputValue();
    await part.page.locator('#formula').fill(f + ' * 2');
    await estimateSettled(part.page);
    const edited = await part.page.evaluate(() => document.querySelector('#estimatequestion').value !== '');
    await arrived.page.close(); await kept.page.close(); await part.page.close();
    return before.includes('piano tuners') && cleared && after === '|' && typed === 'How much will the shop take?|Results in pounds' && edited;
  })());
  /* the goal line is the same class: one that arrived with a link goes with the replaced formula; a typed one stays */
  check('fermi(' + theme + '): replacing a linked formula drops its goal line too; a typed goal line stays', await (async () => {
    const link = '/fermi/#' + await encodeHash({f: 'a * b', v: {a: ['1', '2', 'auto'], b: ['3', '4', 'auto']}, t: '5', q: {value: 'How much?'}, u: {value: 'pounds'}});
    const run = async typed => {
      const g = await freshPage(link, theme);
      await estimateSettled(g.page);
      const arrived = await g.page.locator('#tin').inputValue();
      await openAuthor(g.page);
      if(typed) await g.page.locator('#tin').fill('6');
      await g.page.locator('#formula').fill('visitors * conversion');
      await estimateSettled(g.page);
      const left = await g.page.evaluate(() => [document.querySelector('#tin').value, document.querySelector('#estimatequestion').value, document.querySelector('#estimateunit').value]);
      await g.page.close();
      return {arrived, left};
    };
    const a = await run(false), b = await run(true);
    return a.arrived === '5' && a.left.join('|') === '||' && b.left[0] === '6' && b.left[1] === '' ;
  })());
  /* compare mode asks both variants about a divisor that reaches zero, and names each */
  check('fermi(' + theme + '): compare says the caution for the variant that is not on screen, and exports it', await (async () => {
    const v = (...r) => ({visits: ['1000', '2000', 'auto'], rate: ['0.02', '0.05', 'auto'], ...r[0]});
    const hash = await encodeHash({a: {f: 'visits * rate / spend', v: v({spend: ['2', '5', 'auto']}), t: ''},
      b: {f: 'visits * rate / gap', v: v({gap: ['-1', '3', 'auto']}), t: ''}, on: 'A'});
    const cmp = await freshPage('/fermi/#' + hash, theme);
    await estimateSettled(cmp.page);
    const warn = await cmp.page.locator('#warn').innerText();
    const verdict = await cmp.page.locator('#verdict').innerText();
    let copied = '';
    await cmp.page.evaluate(() => { navigator.clipboard.writeText = async t => { window.__copied = t; }; });
    await cmp.page.locator('#copy').click();
    await until(async () => await cmp.page.evaluate(() => !!window.__copied));
    copied = await cmp.page.evaluate(() => window.__copied);
    await cmp.page.close();
    return /Variant B: There is no single answer\. gap is below zero/.test(warn) && !/Variant A/.test(warn) && !verdict.includes('no single answer') &&
      /Variant B: There is no single answer\. gap is below zero/.test(copied);
  })());
  // a malformed formula must ghost the prior result (not leave it reading as a current answer)
  check('fermi(' + theme + '): malformed formula ghosts the stale result', await (async () => {
    await page.locator('#formula').fill('a * * b');
    await page.locator('#err').waitFor({state: 'visible', timeout: 5000}).catch(() => {});   // the state this check reads: the error shown with the old result ghosted (is-stale alone is already true while the edit is pending)
    const staleShown = await page.locator('#results.is-stale').count() === 1
      && await page.locator('#err').evaluate(e => getComputedStyle(e).display !== 'none');
    await page.getByRole('button', {name: 'Weekly meeting, annual cost'}).click(); // restore
    await estimateSettled(page);
    const cleared = await page.locator('#results.is-stale').count() === 0;
    return staleShown && cleared;
  })());
  check('fermi(' + theme + '): histogram canvas painted', await page.locator('#hist').evaluate(c => c.width > 100));
  check('fermi(' + theme + '): sensitivity section shows', await page.locator('#sens .srow').count() > 1);
  check('fermi(' + theme + '): driver tree renders on toggle', await (async () => {
    await page.locator('#viewtree').click();
    await page.waitForTimeout(200);
    const svg = await page.locator('#driverwrap svg').count() === 1
      ? await page.locator('#driverwrap svg').innerHTML() : '';
    return /data-node="var"/.test(svg) && /data-node="out"/.test(svg) && !/NaN|undefined/.test(svg);
  })());
  check('fermi(' + theme + '): distribution view restores', await (async () => {
    await page.locator('#viewdist').click();
    await page.waitForTimeout(120);
    return await page.locator('.histwrap').isVisible() && !(await page.locator('#driverwrap').isVisible());
  })());
  check('fermi(' + theme + '): driver svg decodes as an image', await svgDecodes(page, '#driverwrap svg'));
  check('fermi(' + theme + '): input provenance survives hash reload and reaches the driver tree', await (async () => {
    await page.locator('#modeest').click();
    await page.getByRole('button', {name: 'Weekly meeting, annual cost'}).click();
    await estimateSettled(page);
    const sources = page.locator('.vsource');
    await sources.nth(0).selectOption('snapshot');
    await sources.nth(1).selectOption('person');
    await page.waitForTimeout(550);
    const hash = await page.evaluate(() => location.hash);
    await page.goto(BASE + '/fermi/?smoke=provenance' + hash, {waitUntil: 'networkidle'});
    await estimateSettled(page);
    await page.locator('#viewtree').click();
    const text = await page.locator('#driverwrap svg').textContent() || '';
    return /Data snapshot/.test(text) && /One person's estimate/.test(text);
  })());
  check('fermi(' + theme + '): a Gauge input marked not used cannot later enter the formula without review', await (async () => {
    const state = {
      f: 'a * b', v: {a: ['1', '2', 'auto'], b: ['2', '3', 'auto']}, p: {
        a: {kind: 'gauge', label: 'A', round: 1, responses: 2, pooling: 'envelope', status: 'adopted'},
        b: {kind: 'gauge', label: 'B', round: 1, responses: 2, pooling: 'envelope', status: 'not-used'},
      },
    };
    const packed = await page.evaluate(async state => {
      const data = new TextEncoder().encode(JSON.stringify(state));
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter(); writer.write(data); writer.close();
      const bytes = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      return '#z:' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }, state);
    await page.goto(BASE + '/fermi/?smoke=gauge-review' + packed, {waitUntil: 'networkidle'});
    await page.waitForTimeout(500);
    await page.getByRole('button', {name:'Edit formula & ranges'}).click();
    return !(await page.locator('#results').isVisible()) && /Review needed/.test(await page.locator('#ph').innerText()) &&
      await page.getByRole('button', {name: 'Adopt b as my 90% range'}).isVisible();
  })());
  check('fermi(' + theme + '): cashflow mode renders NPV verdict', await (async () => {
    await page.locator('#modecf').click();
    await page.waitForFunction(() => /NPV P50/.test(document.querySelector('#cfwrap svg')?.innerHTML || ''), null, {timeout: 8000}).catch(() => {});
    const svg = await page.locator('#cfwrap svg').count() === 1
      ? await page.locator('#cfwrap svg').innerHTML() : '';
    return /NPV P50/.test(svg) && /payback/i.test(svg) && !/NaN|undefined/.test(svg);
  })());
  check('fermi(' + theme + '): runway example flips the framing', await (async () => {
    await page.getByRole('button', {name: 'Runway'}).click();
    await page.waitForFunction(() => /Cash lasts until/.test(document.querySelector('#cfwrap svg')?.innerHTML || ''), null, {timeout: 8000}).catch(() => {});
    const svg = await page.locator('#cfwrap svg').innerHTML();
    return /Cash lasts until/.test(svg) && /month \d+/.test(svg);
  })());
  check('fermi(' + theme + '): geared example renders the financing card', await (async () => {
    await page.getByRole('button', {name: 'Geared build (levered IRR)'}).click();
    await page.waitForFunction(() => />Unlevered</.test(document.querySelector('#cfwrap svg')?.innerHTML || ''), null, {timeout: 8000}).catch(() => {});
    const svg = await page.locator('#cfwrap svg').innerHTML();
    return />Unlevered</.test(svg) && />Levered</.test(svg) && /equity IRR/i.test(svg) && !/NaN|undefined/.test(svg);
  })());
  check('fermi(' + theme + '): linking the periods moves the result, the line keeps all three answers, and the link reopens it', await (async () => {
    const line = page.locator('#cflinkline'), svg = () => page.locator('#cfwrap svg').innerHTML();
    await line.waitFor({state: 'visible', timeout: 8000}).catch(() => {});
    const before = await svg(), three = await line.textContent();
    await page.locator('#cflink [data-k="full"]').click();
    await page.waitForFunction(() => /periods fully linked/i.test(document.querySelector('#cfwrap svg')?.innerHTML || ''), null, {timeout: 8000}).catch(() => {});
    const shown = await page.locator('#cftout').textContent();
    const agrees = await line.textContent() === three && three.includes(', ' + shown + ' fully linked.');
    await page.waitForTimeout(900);                                 // the address follows the edit
    const again = await page.context().browser().newPage();
    await again.goto(page.url(), {waitUntil: 'networkidle'});
    await again.waitForFunction(() => /periods fully linked/i.test(document.querySelector('#cfwrap svg')?.innerHTML || ''), null, {timeout: 8000}).catch(() => {});
    const reopened = await again.locator('#cftout').textContent();
    await again.close();
    await page.locator('#cflink [data-k="none"]').click();
    await page.waitForFunction(() => !/periods fully linked/i.test(document.querySelector('#cfwrap svg')?.innerHTML || 'periods fully linked'), null, {timeout: 8000}).catch(() => {});
    return agrees && reopened === shown && await svg() === before;
  })());
  check('fermi(' + theme + '): cashflow svg decodes as an image', await svgDecodes(page, '#cfwrap svg'));
  check('fermi(' + theme + '): estimate mode restores untouched', await (async () => {
    await page.locator('#modeest').click();
    await page.locator('#formula').waitFor({state: 'visible', timeout: 5000}).catch(() => {});
    return await page.locator('#formula').isVisible() && !(await page.locator('#cfwrap').isVisible());
  })());
  check('fermi(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* fermi, a caution is read next to the verdict it qualifies: the notes (a divisor that crosses zero by a few percent, the other
   variant's caution in compare mode) sat under the histogram and the threshold row, a screen or more below the verdict. */
if(scope.wants("fermi")){
  const near = await encodeHash({f: 'visits * rate / gap', v: {visits: ['1000', '2000', 'auto'], rate: ['0.02', '0.05', 'auto'], gap: ['-0.2', '4', 'auto']}, t: ''});
  const compare = await encodeHash({a: {f: 'visits * rate / spend', v: {visits: ['1000', '2000', 'auto'], rate: ['0.02', '0.05', 'auto'], spend: ['2', '5', 'auto']}, t: ''},
    b: {f: 'visits * rate / gap', v: {visits: ['1000', '2000', 'auto'], rate: ['0.02', '0.05', 'auto'], gap: ['-1', '3', 'auto']}, t: ''}, on: 'A'});
  for(const [view, options] of [['1280x800', {viewport: {width: 1280, height: 800}}], ['iPhone 13', {...devices['iPhone 13']}]]) for(const [which, hash] of [['a note under the verdict', near], ['the other variant\'s caution', compare]]){
    const context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'}), page = await context.newPage();
    await page.goto(BASE + '/fermi/#' + hash, {waitUntil: 'networkidle'});
    await page.locator('#warn').waitFor({state: 'visible'});
    await page.locator('#verdict').scrollIntoViewIfNeeded();
    if(view === 'iPhone 13') await page.evaluate(() => { const v = document.getElementById('verdict'); window.scrollBy(0, v.getBoundingClientRect().top - 80); });
    await page.waitForTimeout(200);   // KEPT SETTLE: scrollBy has no event to wait on; the geometry is read next
    const g = await page.evaluate(() => { const v = document.getElementById('verdict').getBoundingClientRect(), w = document.getElementById('warn').getBoundingClientRect(); return {next: (prev => prev?.classList.contains('vcopy') ? prev.previousElementSibling?.id : prev?.id)(document.getElementById('warn').previousElementSibling), gap: w.top - v.bottom, wBottom: w.bottom, vh: innerHeight, vTop: v.top}; });
    check(`fermi at ${view}, ${which}: the caution follows the verdict closely (next after #${g.next}, ${g.gap.toFixed(0)}px below it)`, g.next === 'verdict' && g.gap >= 0 && g.gap < 64);
    check(`fermi at ${view}, ${which}: the verdict and its caution are on screen together without further scrolling (caution ends ${g.wBottom.toFixed(0)} of ${g.vh})`, g.vTop >= 0 && g.wBottom <= g.vh);
    await context.close();
  }
}

/* fermi, a divisor whose range crosses zero: the page says there is no single answer instead of "Probably around" */
if(scope.wants("fermi")){
  const {page, errors} = await freshPage('/fermi/');
  await estimateSettled(page);
  await page.locator('#reviewp50').click();
  await page.getByRole('button', {name: 'Edit formula & ranges'}).click();
  await page.locator('#formula').waitFor({state: 'visible'});
  await page.locator('#formula').fill('revenue / (price_a - price_b)');
  await page.waitForSelector('.vrow', {state: 'attached'});
  const ranges = {revenue: ['80k', '120k'], price_a: ['40', '60'], price_b: ['45', '65']};
  for(const [name, [lo, hi]] of Object.entries(ranges)){
    const row = page.locator('.vrow', {has: page.locator('.vname', {hasText: new RegExp('^' + name + '$')})});
    await row.locator('.vlo').fill(lo); await row.locator('.vhi').fill(hi);
  }
  await estimateSettled(page);
  const verdict = (await page.locator('#verdict .vline').textContent() || '').trim();
  check('fermi: a divisor crossing zero is called "No single answer", naming it',
    /^There is no single answer\. price_a − price_b is below zero in \d+% of runs and above zero in \d+%/.test(verdict) && !/About \d/.test(verdict));
  check('fermi: the page shows no confident verdict anywhere for it', !/About \d/.test(await page.locator('#results').innerText()));
  check('fermi: no console errors with a crossing divisor', errors.length === 0);
  await page.close();
}

/* ---- rank ---- */
if(scope.wants('rank')){
  const {rankJourneys}=await import('./_rank-journeys.mjs');
  await rankJourneys(browser,BASE);
  scope.checked();
}
for(const theme of FLOW_THEMES){
  if(!scope.wants("rank")) continue;
  const {page, errors} = await freshPage('/rank/', theme);
  await openExamples(page); await page.getByRole('button', {name: OPS_INFRA_BACKLOG.name}).click();
  await page.waitForTimeout(600);
  const rows = await page.locator('#rows tr').count();
  check('rank(' + theme + '): table renders rows (' + rows + ')',
    rows === OPS_INFRA_BACKLOG.items.length);   // the bug that shipped
  const verdict = (await page.locator('#verdict').innerText()).trim();
  check('rank(' + theme + '): verdict present', verdict.length > 20);
  check('rank(' + theme + '): rank bars render',
    await page.locator('.rankbar').count() === OPS_INFRA_BACKLOG.items.length);
  const flip = (await page.locator('#flipline').innerText()).trim();
  check('rank(' + theme + '): flip verdict present', /weight|flips first place/i.test(flip));
  check('rank(' + theme + '): order diff names the movers', await (async () => {
    await page.locator('#oda').fill('Alpha\nBeta\nGamma\nDelta');
    await page.locator('#odb').fill('Delta\nBeta\nGamma\nAlpha');
    await page.waitForTimeout(400);
    const v = await page.locator('#odverdict').innerText();
    return /Kendall/.test(v) && await page.locator('.odrow').count() >= 2;
  })());
  await page.locator('th .cname').first().fill('Value renamed');
  await page.waitForTimeout(80);
  check('rank(' + theme + '): score labels follow renamed criteria',
    (await page.locator('#rows .score').nth(0).getAttribute('aria-label')).includes('Value renamed'));
  const firstScore = page.locator('#rows .score').nth(0);
  await firstScore.fill('100'); await firstScore.blur();
  check('rank(' + theme + '): typed scores normalise to the supported range on commit',
    await firstScore.inputValue() === '10');
  check('rank(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* rank paste import: says what it clamped and what it skipped (RK paste report), and the message wraps on a phone */
if(scope.wants("rank")){
  const page = await browser.newPage({viewport: {width: 375, height: 812}, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  await page.locator('#pastebtn').click();
  await page.locator('#pastearea').fill('Name\tValue\tTime\tRisk\tEffort\nSteady upgrade\t6\t5\t5\t4\nWind ramp nowcast\t8\t7\t5\t13\nLegacy migration\t40\t3\t3\t4\nTBD\t?\t?\t?');
  await page.locator('#pastego').click();
  const report = (await page.locator('#perr').innerText()).trim();
  check('rank paste: the message says what was clamped, from what, and which line was skipped',
    report.startsWith('3 rows imported.') && report.includes('Wind ramp nowcast (Effort 13 → 10)') &&
    report.includes('Legacy migration (Value 40 → 10)') && /Skipped lines: line 5 “TBD/.test(report));
  check('rank paste: the pasted header row is not counted as a skipped line', !/line 1 /.test(report));
  const box = await page.evaluate(() => {
    const r = document.getElementById('perr').getBoundingClientRect();
    return {right: r.right, vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth};
  });
  check('rank paste: the long message wraps inside a 375px screen (no sideways scroll)', box.right <= box.vw + 0.5 && box.sw <= box.vw + 1);
  check('rank paste: no console errors', errors.length === 0);
  await page.close();
}

/* print: only the artefact reaches the sheet. In print media at A4 landscape and portrait, the working controls are not displayed,
   and nothing (an element box, a clipped line, the glyphs of a text) reaches past the body's content box. */
const printAudit = async (page, hidden, shown) => page.evaluate(([hide, show]) => {
  const shownNow = el => el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  const body = getComputedStyle(document.body), box = document.body.getBoundingClientRect();
  const right = box.right - (parseFloat(body.paddingRight) || 0);
  const all = [...document.body.querySelectorAll('*')].filter(shownNow);
  const reach = all.filter(e => !e.closest('svg') && e.getBoundingClientRect().right > right + .5).map(e => e.tagName + '.' + e.className);
  const clipped = all.filter(e => e.scrollWidth > e.clientWidth + 1 && ['hidden', 'clip'].includes(getComputedStyle(e).overflowX)).map(e => e.className + ': ' + e.textContent.trim().slice(0, 24));
  const glyphs = all.filter(e => !e.closest('svg') && e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => { const r = document.createRange(); r.selectNodeContents(n); return {t: n.textContent.trim().slice(0, 24), r: r.getBoundingClientRect().right}; })).filter(o => o.r > right - 1.5).map(o => o.t + ' @' + Math.round(o.r) + ' of ' + Math.round(right));
  return {still: hide.filter(sel => [...document.querySelectorAll(sel)].some(shownNow)), missing: show.filter(sel => !shownNow(document.querySelector(sel))), reach, clipped, glyphs};
}, [hidden, shown]);
/* Print carries the figure alone, on one landscape sheet, light, and the page comes back afterwards. */
for(const path of ['alarm', 'flow', 'gauge', 'map', 'wardley', 'why', ...ENERGY_TOOL_DIRS.filter(d => ['cycles', 'risk', 'frequency', 'merit-order'].includes(d)).map(d => 'energy/' + d)]){
  if(!scope.wants(path)) continue;
  const page = await browser.newPage({colorScheme: 'dark', reducedMotion: 'reduce'});
  await page.goto(BASE + '/' + path + '/', {waitUntil: 'networkidle'});
  // the print sheet's link arrives with the print handler, once the page has settled
  await page.locator('link[href*="print-artefact.css"]').waitFor({state: 'attached', timeout: 5000}).catch(() => {});
  await page.emulateMedia({media: 'print', colorScheme: 'dark'});
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('main') || document.body.firstElementChild).display === 'none', null, {timeout: 3000}).catch(() => {});
  const seen = await page.evaluate(() => {
    const svg = document.querySelector('#print-artefact svg'), box = svg?.getBoundingClientRect();
    return {shown: [...document.body.children].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0).map(e => e.id || e.tagName).join(), sheets: document.querySelectorAll('#print-artefact .print-page').length, fits: !!box && box.width > 100 && box.height / document.querySelector('#print-artefact .print-page').getBoundingClientRect().width < .7};
  });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const back = await page.locator('#print-artefact').count() === 0;
  check(path + ' print: the figure alone, on one sheet, and the page returns (' + JSON.stringify({...seen, back}) + ')', seen.shown === 'print-artefact' && seen.sheets === 1 && seen.fits && back);
  await page.close();
}
if(scope.wants("duel") || scope.wants("rank")) for(const [label, vw, vh] of [['A4 landscape', 1123, 794], ['A4 portrait', 794, 1123]]){
  for(const tool of ['duel', 'rank-scores', 'rank-units']){
    if(!scope.wants(tool.split('-')[0])) continue;
    const page = await browser.newPage({viewport: {width: vw, height: vh}, reducedMotion: 'reduce'});
    await page.goto(BASE + '/' + tool.split('-')[0] + '/', {waitUntil: 'networkidle'});
    let hidden, shown;
    if(tool === 'duel'){
      await page.locator('#examples button').first().click(); await page.locator('#start').click(); await page.waitForTimeout(300);
      hidden = ['.pickcard', '#undo', '#restart', '#copydoc', '.about', '#setupcard', '.mg-masthead', '[data-tool-header]', '.duelcards', '.progress'];
      shown = ['.framing', '#verdict', '.orderlist', '.method'];
    }else{
      await page.locator('#mode-' + tool.split('-')[1]).click(); await page.waitForTimeout(500);
      hidden = ['.about', '[data-tool-header]', '#results .actions', '#uresults .actions', '.mg-masthead'];
      shown = [tool === 'rank-scores' ? '#resultcard' : '#uresultcard', '.kpick input'];
    }
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({media: 'print'}); await page.waitForTimeout(300);
    const a = await printAudit(page, hidden, shown);
    check(tool + ' print, ' + label + ': the working controls are not displayed and the artefact is (' + JSON.stringify([a.still, a.missing]) + ')', a.still.length === 0 && a.missing.length === 0);
    check(tool + ' print, ' + label + ': nothing reaches past the content box (' + JSON.stringify([a.reach, a.clipped, a.glyphs].map(x => x.slice(0, 4))) + ')', a.reach.length === 0 && a.clipped.length === 0 && a.glyphs.length === 0);
    if(tool !== 'duel'){
      /* the capacity figure reads as one phrase, "top 3 make the cut": the space around the number (the gaps either side
         and the input's own room beyond its digits) stays near two word spaces (2026-12-11: it printed ~30px) */
      const space = await page.evaluate(() => {
        const label = document.querySelector('.kpick'), input = label.querySelector('input'), [before, after] = [...label.childNodes].filter(n => n.nodeType === 3);
        const range = n => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].filter(x => x.width > 0); };
        const ctx = document.createElement('canvas').getContext('2d'); ctx.font = getComputedStyle(input).font;
        const box = input.getBoundingClientRect(), digits = ctx.measureText(input.value).width;
        const topEnd = Math.max(...range(before).map(x => x.right)), makeStart = Math.min(...range(after).map(x => x.left));
        return Math.round((box.left - topEnd) + (box.width - digits) + (makeStart - box.right));
      });
      check(tool + ' print, ' + label + ': the capacity figure sits in its phrase (' + space + 'px of space around the number, at most 16)', space <= 16);
    }
    await page.close();
  }
}

/* rank scores paste: a header maps columns by name, and an empty cell in a markdown row keeps its column */
if(scope.wants("rank")){
  const {page, errors} = await freshPage('/rank/');
  await page.locator('#pastebtn').click();
  await page.locator('#pastearea').fill('| Initiative | Effort | Owner | Value | Time criticality | Risk reduction |\n|---|---|---|---|---|---|\n| Alpha | 4 | Ana | 8 | 7 | 6 |\n| Beta | 3 | Bo | 5 || 4 |');
  await page.locator('#pastego').click();
  const report = (await page.locator('#perr').innerText()).trim();
  check('rank paste: columns are read by header name, in any order', await page.locator('#rows tr').count() === 1 && (await page.locator('#rows .iname').first().inputValue()) === 'Alpha' && (await page.locator('#rows .score').first().inputValue()) === '8' && (await page.locator('#rows .score').last().inputValue()) === '4');
  check('rank paste: the ignored column and the empty cell are both named', /Ignored columns: Owner\./.test(report) && /\(Time criticality is empty\)/.test(report));
  check('rank paste: no console errors with a header', errors.length === 0);
  await page.close();
}

/* rank, pounds and weeks: the walk-through at desktop and phone width, the saved state, and scores mode left alone */
const LEGACY_RANK_HASH = 'eyJjIjpbWyJWYWx1ZSIsM10sWyJUaW1lIGNyaXRpY2FsaXR5IiwyXSxbIlJpc2sgcmVkdWN0aW9uIiwxXV0sImUiOlsiRWZmb3J0IiwxXSwiaSI6W1siQWxwaGEiLDgsNSwzLDRdLFsiQmV0YSIsNSw3LDQsM10sWyJHYW1tYSIsNiw2LDYsNV1dLCJrIjoyLCJ3Ijo1MCwicyI6MX0=';   // a link made before the mode existed
if(scope.wants("rank")) for(const [label, viewport] of [['1280', {width: 1280, height: 900}], ['375', {width: 375, height: 812}]]){
  const ctx = await browser.newContext({viewport, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write']});
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  const tag = 'rank units(' + label + '): ';
  const names = () => page.locator('#urrows .nmtext').allInnerTexts();
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  const scoresVerdict = (await page.locator('#verdict').innerText()).trim();
  const scoresRows = await page.locator('#rows tr').count();
  check(tag + 'scores mode is the default and the units pane is not shown', await page.locator('#mode-scores').getAttribute('aria-pressed') === 'true' && !await page.locator('#pane-units').isVisible());
  await page.locator('#mode-units').click();
  await page.locator('#uverdict .vline').waitFor();
  check(tag + 'the example verdict reads from the engine', (await page.locator('#uverdict .vline').innerText()).trim() === '4 of 7 are settled for 28 weeks.');
  check(tag + 'the capacity field, header and rows (no repeated capacity strip)', await page.locator('#ucap').inputValue() === '28' && await page.locator('#umetrics').count() === 0 && /^Plan$/i.test(await page.locator('#uresultcard .khead h2').innerText()) && (await names()).length === 7);
  check(tag + 'wobble controls and weight sliders are not on the page in this mode', !await page.locator('#resultcard').isVisible() && !await page.locator('#ww').isVisible());
  check(tag + 'Do two orders agree? stays', await page.locator('#oda').isVisible());
  check(tag + 'the pill, the needs line and a strip on the shared axis', await page.locator('#urrows .urow.knife').count() === 2 && /needs Sync engine rewrite/.test(await page.locator('#urrows .uneeds').first().innerText()) && await page.locator('#urrows .ustrip .ucap').count() === 7);
  check(tag + 'left-out rows are drawn as outlines and still meet text contrast', await page.evaluate(() => {
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const out = document.querySelector('#urrows .urow.out .nmtext'), bg = getComputedStyle(document.querySelector('#uresultcard')).backgroundColor;
    const a = lum(getComputedStyle(out).color), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    return document.querySelectorAll('#urrows .useg.out').length === 2 && ratio >= 4.5;
  }));
  // editing a value changes the order
  const before = (await names())[0];
  await page.locator('#urows tr').nth(6).locator('.ucv input').fill('£900k');
  await until(async () => (await names())[0] !== before);
  check(tag + 'editing a value re-orders the rows', (await names())[0] === 'Onboarding redesign');
  await page.locator('#urows tr').nth(6).locator('.ucv input').fill('£30k-£70k');
  await until(async () => (await names())[0] === before);
  // a need pulls its prerequisite in
  await page.locator('#urows tr').nth(5).locator('.ucn input').fill('sync');
  await until(async () => /Home widget/.test(await page.locator('#usubverdict').innerText()) && /Sync engine rewrite is in because (Offline reading and Home widget|Home widget and Offline reading) need it/.test(await page.locator('#usubverdict').innerText()));
  check(tag + 'a need set on an item brings its prerequisite in, and the verdict says why', true);
  await page.locator('#urows tr').nth(5).locator('.ucn input').fill('');
  // capacity
  await page.locator('#ucap').fill('10');
  await until(async () => /10 weeks/.test(await page.locator('#uverdict .vline').innerText()));
  check(tag + 'changing capacity re-plans', /settled for 10 weeks\./.test(await page.locator('#uverdict .vline').innerText()) && await page.locator('#ucap').inputValue() === '10');
  await page.locator('#ucap').fill('28');
  // problems
  await page.locator('#urows tr').nth(2).locator('.ucw input').fill('soon');
  await until(async () => await page.locator('#urows tr').nth(2).locator('.ucw input').getAttribute('aria-invalid') === 'true' && /weeks cannot be read/.test(await page.locator('#uproblems').innerText()));
  check(tag + 'an unreadable cell is marked and listed under the table', /Resume position: cannot read the weeks/.test(await page.locator('#uproblems').innerText()));
  await page.locator('#urows tr').nth(2).locator('.ucw input').fill('2-3');
  // paste four rows with a header
  await page.locator('#upastebtn').click();
  await page.locator('#upastearea').fill('Item\tBenefit\tEffort\tDepends on\nSign-in\t£5,000\t2\t\nProfile page\t£20k-£60k\t3-5\tSign-in\nExport\t£8k\t4\t\nSearch\t£30k\t6-8\tProfile');
  await page.locator('#upastego').click();
  await until(async () => (await names()).length === 4);
  check(tag + 'pasting four rows with a header imports them by name', (await page.locator('#upastebox.open').count()) === 0 && (await page.locator('#urows tr').nth(1).locator('.ucn input').inputValue()) === 'Sign-in');
  // markdown
  await page.locator('#ucopydoc').click();
  await until(async () => (await page.locator('#ucopydoc').innerText()) === 'Copied');
  const md = await page.evaluate(() => navigator.clipboard.readText());
  check(tag + 'Copy as Markdown carries the verdict, the table and the footnote', /\| Initiative \| Value a year \| Weeks \| Needs \| Value per week \| In plan \|/.test(md) && /\| Profile page \| £20k-£60k \| 3-5 \| Sign-in \|/.test(md) && /Ranges are 90% intervals · 8,000 runs/.test(md) && /\[live table\]/.test(md));
  // reload keeps the state
  const sig = (await page.locator('#uverdict .vline').innerText()).trim();
  await page.waitForTimeout(900);
  await page.reload({waitUntil: 'networkidle'});
  await page.locator('#uverdict .vline').waitFor();
  check(tag + 'a reload opens the same mode with the same rows and verdict', (await page.locator('#uverdict .vline').innerText()).trim() === sig && (await names()).length === 4 && await page.locator('#mode-units').getAttribute('aria-pressed') === 'true');
  // back to scores
  await page.locator('#mode-scores').click();
  await page.locator('#verdict .vline').waitFor();
  await until(async () => (await page.locator('#verdict').innerText()).trim() === scoresVerdict);
  check(tag + 'switching back finds scores mode untouched', (await page.locator('#verdict').innerText()).trim() === scoresVerdict && await page.locator('#rows tr').count() === scoresRows && await page.locator('#resultcard').isVisible() && !await page.locator('#uresultcard').isVisible());
  await page.locator('#mode-units').click();
  check(tag + 'and the units rows are still there', (await names()).length === 4);
  // layout
  const geo = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth,
    inputs: [...document.querySelectorAll('#urows input, #ucap, #uaddrow, #upastebtn')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height))}));
  check(tag + 'no sideways page scroll (' + geo.sw + ' of ' + geo.vw + ')', geo.sw <= geo.vw + 1);
  if(label === '375') check(tag + 'every input and button is at least 44px tall (' + Math.min(...geo.inputs) + ')', Math.min(...geo.inputs) >= 44);
  const fonts = await page.evaluate(() => [...document.querySelectorAll('#urows input')].map(e => parseFloat(getComputedStyle(e).fontSize)));
  if(label === '375') check(tag + 'inputs are 16px or more', Math.min(...fonts) >= 16);
  check(tag + 'no console errors', errors.length === 0);
  await ctx.close();
}
/* rank, pounds and weeks, round 2: header paste, enabler rows, rename, about text, hints, phone read-out */
if(scope.wants("rank")){
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  const tag = 'rank units round 2: ';
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  const hint = (await page.locator('#phint').innerText()), snote = await page.locator('#snote').innerText();
  check(tag + 'scores hints name the page\'s own criteria count', /4 numbers \(Value, Time criticality, Risk reduction, Effort\)/.test(hint) && /Scores are 1–10\. Score = weighted benefits ÷ effort/.test(snote));
  check(tag + 'the units about text is not shown in scores mode', await page.locator('#about-units').count() === 0 || !await page.locator('#about-units').isVisible());
  await page.locator('#mode-units').click();
  await page.locator('#uverdict .vline').waitFor();
  check(tag + 'units mode shows its about text and hides the scores one', await page.locator('#about-units').isVisible() && !await page.locator('#about-scores').isVisible() && /8,000/.test(await page.locator('#about-units').innerText()));
  await page.locator('#upastebtn').click();
  await page.locator('#upastearea').fill('| Initiative | Annual value | Effort (weeks) | Depends on |\n|---|---|---|---|\n| Forecast retrain | £200k-£450k | 6-10 | Data pipeline hardening |\n| Data pipeline hardening | 0 | 4-6 | |\n| Trader dashboard v2 | £80k-£150k | 5-8 | |\n| Alerting rewrite | 40k-90k | 3-5 | |\n| Settlement reconciliation | £120,000-£260,000 | 8-12 | Data pipeline hardening |\n| Mobile approvals | 30k | 2 | |');
  await page.locator('#upastego').click();
  await until(async () => (await page.locator('#urrows .nmtext').count()) === 6);
  await page.locator('#ucap').fill('20');
  await until(async () => /20 weeks/.test(await page.locator('#uverdict .vline').innerText()));
  const vline = (await page.locator('#uverdict .vline').innerText()).trim();
  check(tag + 'the table imports by header words and leads with what is settled (' + vline + ')', /^2 of 6 are settled for 20 weeks\./.test(vline) && await page.locator('#urows tr').nth(0).locator('input').first().inputValue() === 'Forecast retrain');
  check(tag + 'a zero-value prerequisite prints as needed by its dependants', /needed by (Forecast retrain|Forecast retrain and Settlement reconciliation)/.test(await page.locator('#urrows').innerText()));
  await page.locator('#urows tr').nth(1).locator('input').first().fill('Data pipeline v2');
  const allNeeds = await page.locator('#urows .ucn input').evaluateAll(els => els.map(e => e.value));
  check(tag + 'renaming an initiative rewrites the needs that named it', allNeeds.filter(v => v === 'Data pipeline v2').length === 2 && !allNeeds.some(v => /hardening/.test(v)));
  check(tag + 'no console errors', errors.length === 0);
  await ctx.close();
}
/* rank, pounds and weeks, round 3: the best set, rows kept with a bad cell, the import message colours (both themes) */
if(scope.wants("rank")) for(const scheme of ['light', 'dark']){
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce', colorScheme: scheme});
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  const tag = 'rank units round 3 (' + scheme + '): ';
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  await page.locator('#mode-units').click();
  await page.locator('#uverdict .vline').waitFor();
  await page.locator('#upastebtn').click();
  await page.locator('#upastearea').fill('Epic\tOwner\tStatus\tEst. annual benefit (£k)\tSize (days)\tBlocked by\nSync engine rewrite\tPriya\tIn progress\t0\t40-60\t\nOffline reading\tTom\tTo do\t120-260\t30-45\tSync engine rewrite\nReading reminders\tAisha\tTo do\t60-90\t10-15\t\nPublisher data export\tTom\tTo do\t80-150\t25-40\tSync engine rewrite\nHome screen widget\tLena\tTo do\t20-70\t15-25\t\nClub challenges\tAisha\tTo do\t50-200\t35-50\tReading reminders\nDark mode polish\tPriya\tDone\t5-10\t5\t\nGift subscriptions\tLena\tTo do\tTBC\t10\t');
  await page.locator('#upastego').click();
  await until(async () => (await page.locator('#urows tr').count()) >= 8);
  const msg = (await page.locator('#uperr').innerText()).trim();
  check(tag + 'the row with a bad cell is imported and named in the message (' + msg.slice(0, 90) + ')', /^8 imported, 1 needs a value: Gift subscriptions\./.test(msg));
  const colours = await page.evaluate(() => {
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const bgOf = el => { for(let e = el; e; e = e.parentElement){ const c = getComputedStyle(e).backgroundColor; if(!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255,255,255)'; };
    const ratio = el => { const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
    const info = document.querySelector('#uperr .pm-info'), att = document.querySelector('#uperr .pm-attention'), err = getComputedStyle(document.documentElement).getPropertyValue('--err').trim();
    return {info: info && getComputedStyle(info).color, att: att && getComputedStyle(att).color, infoRatio: info && ratio(info), attRatio: att && ratio(att)};
  });
  check(tag + 'what was imported is ordinary text, not the error colour, and the row to fix is in the warning colour (' + JSON.stringify(colours) + ')', colours.info && colours.att && colours.info !== colours.att && colours.infoRatio >= 4.5 && colours.attRatio >= 4.5);
  await until(async () => /Gift subscriptions/.test(await page.locator('#uproblems').innerText()));
  check(tag + 'the imported row keeps TBC as typed, marked invalid, and is listed under the table', await page.locator('#urows tr').nth(7).locator('.ucv input').inputValue() === 'TBC' && await page.locator('#urows tr').nth(7).locator('.ucv input').getAttribute('aria-invalid') === 'true' && /Gift subscriptions: cannot read the value \(TBC\)\./.test(await page.locator('#uproblems').innerText()));
  await page.locator('#ucap').fill('26');
  await until(async () => /26 weeks/.test(await page.locator('#uverdict .vline').innerText()));
  const plannedNames = await page.locator('#urrows .urow:not(.out) .nmtext').allInnerTexts();
  check(tag + 'the plan is the best set (' + plannedNames.join(', ') + '), and the bad row is not in the table of results', ['Reading reminders', 'Sync engine rewrite', 'Offline reading', 'Publisher data export'].every(n => plannedNames.includes(n)) && plannedNames.length === 4 && !(await page.locator('#urrows').innerText()).includes('Gift subscriptions'));
  const sub = await page.locator('#usubverdict').innerText();
  check(tag + 'the sub-verdict says why not the obvious order', /Choosing items by value per week alone leaves out Offline reading and Publisher data export and leaves 10\.\d weeks unused\. This plan is worth about £\d+k a year more\./.test(sub));
  check(tag + 'the rule line and the footnote say what the plan is', /Rows are in order of value a year per week of effort/.test(await page.locator('#urule').innerText()) && !/stopped early/.test(await page.locator('#ufootnote').innerText()));
  await page.locator('#ucap').fill('28');
  await until(async () => /28 weeks/.test(await page.locator('#uverdict .vline').innerText()));
  check(tag + 'leftover weeks name the next item and what it needs', /weeks? (is|are) left over; the next item, [^,]+, needs/.test(await page.locator('#usubverdict').innerText()) || !/left over/.test(await page.locator('#usubverdict').innerText()));
  check(tag + 'no console errors', errors.length === 0);
  await ctx.close();
}
/* rank, pounds and weeks, round 4: the plan is worked out off the main thread; typing stays responsive and the answer is the inline one */
if(scope.wants("rank")){
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  const tag = 'rank units off the main thread: ';
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  await page.locator('#mode-units').click();
  await page.locator('#uverdict .vline').waitFor();
  const hard = Array.from({length: 20}, (_, i) => { const v = 90 + (i * 37) % 21, w = 9 + (i * 17) % 3; return `Item ${i + 1}\t£${v - 12}k-£${v + 12}k\t${w - 1}-${w + 1}\t${i % 4 === 3 ? 'Item ' + i : ''}`; }).join('\n');
  await page.locator('#upastebtn').click();
  await page.locator('#upastearea').fill(hard);
  await page.locator('#upastego').click();
  await until(async () => (await page.locator('#urows tr').count()) >= 20);
  await page.locator('#ucap').fill('100');
  await until(async () => await page.locator('#uresultcard').getAttribute('data-sim') === 'final' && /100 weeks/.test(await page.locator('#uverdict .vline').innerText()));
  await page.evaluate(() => {
    window.__gap = 0; window.__t = performance.now();
    const tick = t => { window.__gap = Math.max(window.__gap, t - window.__t); window.__t = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const el = document.getElementById('ucap'); window.__lat = [];
    el.addEventListener('keydown', () => { window.__down = performance.now(); }); el.addEventListener('input', () => { window.__lat.push(performance.now() - window.__down); });
  });
  await page.locator('#ucap').focus();
  await page.keyboard.press('End');
  await page.keyboard.type('1', {delay: 0});          // a run is asked for after the debounce
  await page.waitForTimeout(160);
  const sawPending = await page.locator('#uresultcard').getAttribute('data-sim');
  const keep = (await page.locator('#uverdict .vline').innerText()).trim();
  await page.keyboard.type('2', {delay: 0});          // typing while a run is (or was just) in flight
  await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
  await page.waitForTimeout(400);                      // past the 120ms debounce, so the last run has been asked for
  await until(async () => await page.locator('#uresultcard').getAttribute('data-sim') === 'final');
  const probe = await page.evaluate(() => ({gap: window.__gap, lat: Math.max(...window.__lat), n: window.__lat.length, value: document.getElementById('ucap').value}));
  check(tag + 'while a run is in flight the old verdict stays on screen (' + keep.slice(0, 40) + ') and the page said ' + sawPending, keep.length > 0 && /100/.test(keep));
  check(tag + 'every keystroke reaches the field while the plan is worked out (' + probe.n + ')', probe.n >= 3);
  results.push(speedLimit(tag + 'a keystroke lands within 100ms and no frame is held longer than 100ms (' + Math.round(probe.lat) + ' ms, ' + Math.round(probe.gap) + ' ms)', probe.lat < 100 && probe.gap < 100));
  const same = await page.evaluate(async () => {
    const U = await import('/rank/units.js');
    const items = [...document.querySelectorAll('#urows tr:not(.undorow)')].map(tr => { const v = [...tr.querySelectorAll('input')].map(i => i.value); return {name: v[0], v: v[1], w: v[2], needs: v[3]}; });
    const v = U.unitsVerdict(U.planUnits({items, cap: +document.getElementById('ucap').value}));
    return {head: v.headline === document.querySelector('#uverdict .vline').innerText.trim(), body: v.body.trim() === document.getElementById('usubverdict').innerText.trim()};
  });
  check(tag + 'the final verdict is the one the inline path gives for the same table', same.head && same.body);
  check(tag + 'no console errors', errors.length === 0);
  await ctx.close();
}
if(scope.wants("rank")){
  const ctx = await browser.newContext({viewport: {width: 390, height: 664}, hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
  await page.locator('#mode-units').tap();
  await page.locator('#uverdict .vline').waitFor();
  const first = page.locator('#urows tr').nth(0).locator('.ucn input');
  await first.focus();
  await page.evaluate(() => window.scrollTo(0, 99999));
  await until(async () => await page.locator('#liveread').isVisible());
  const live = (await page.locator('#liveread').innerText()).replace(/\s+/g, ' ');
  check('rank units phone: the live read-out follows the row being edited (' + live.trim() + ')', /: in \d+%|: in (over|under) /.test(live) && /settled|fit/.test(live));
  await ctx.close();
}
if(scope.wants("rank")){
  const {page, errors} = await freshPage('/rank/#' + LEGACY_RANK_HASH);
  check('rank units: a link made before the mode existed opens as scores, as it always did', await page.locator('#rows tr').count() === 3 && (await page.locator('#rows .iname').first().inputValue()) === 'Alpha' && await page.locator('#mode-scores').getAttribute('aria-pressed') === 'true' && await page.locator('#resultcard').isVisible() && await page.locator('#kin').inputValue() === '2');
  check('rank units: and does not load the units module', !(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /units/.test(r.name)))));
  check('rank units: no console errors on the old link', errors.length === 0);
  await page.close();
}

/* ---- tree ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("tree")) continue;
  const {page, errors} = await freshPage('/tree/', theme);
  await openExamples(page); await page.getByRole('button', {name: 'Bid or no bid'}).click();
  await page.waitForTimeout(600);
  check('tree(' + theme + '): example renders SVG', await page.locator('#preview svg').count() === 1);
  const svg = await page.locator('#preview svg').evaluate(el => el.outerHTML);
  check('tree(' + theme + '): verdict present (6b anatomy: one brand key figure, no label)',
    !svg.includes('VERDICT') && /Choose /.test(svg) && /<tspan class="vfig" fill=['"](#594278|#d6ec79)['"](?: font-family="[^"]+")?>/i.test(svg));
  check('tree(' + theme + '): flip analysis present', svg.includes('Flip points') || svg.includes('flips if'));
  check('tree(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  check('tree(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  check('tree(' + theme + '): Tab indents, Shift-Tab restores', await (async () => {
    const before = await sourceBaseline(page, 'tree-src');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    const mid = await page.evaluate(() => localStorage.getItem('tree-src'));
    await page.keyboard.press('Shift+Tab');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => localStorage.getItem('tree-src'));
    return mid !== before && mid.length === before.length + 2 && after === before;
  })());
  check('tree(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- why ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("why")) continue;
  const {page, errors} = await freshPage('/why/', theme);
  await page.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(page); await page.getByRole('button', {name: 'Reading retention'}).click();
  await page.waitForTimeout(600);
  check('why(' + theme + '): Causal Tree renders', await page.locator('#preview svg[data-causal-field="why"]').count() === 1);
  const field = await page.locator('#preview svg').innerHTML();
  check('why(' + theme + '): Causal Tree retains the rooted source topology and explicit assumption claims',
    ['outcome', 'opportunity', 'solution', 'assumption'].every(stage => field.includes('data-causal-stage="' + stage + '"')) &&
    field.includes('data-causal-assumption-band') && field.includes('>Assumptions<'));
  await page.locator('#viewmap').click();
  await page.waitForTimeout(500);
  /* The Lens identity is a root-SVG contract; innerHTML cannot observe root
     attributes and would turn this into a permanent false negative. */
  const lens = await page.locator('#preview svg').evaluate(el => el.outerHTML);
  check('why(' + theme + '): Delivery Lens derives factual readiness without claiming an operating roadmap',
    lens.includes('data-readiness-ledger="why"') && lens.includes('>Delivering<') && lens.includes('>Testing<') && lens.includes('>No active solution<') &&
    !/\bNOW\b|\bNEXT\b|\bLATER\b/.test(lens) && lens.includes('Resume where you left off') &&
    (await page.locator('#viewnote').textContent()).includes('Check capacity separately before making a commitment'));
  check('why(' + theme + '): Delivery Lens preserves the causal path for unaddressed discovery',
    lens.includes('Improve 90-day retention → Progress feels invisible'));
  check('why(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  check('why(' + theme + '): snapshot compare renders the narrative + NEW badge', await (async () => {
    await page.locator('#viewost').click();
    await page.locator('#workspace summary').getByText('History', {exact: true}).click();
    await page.locator('#snap').click();
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('outcome: Snap ' + theme);
    await page.waitForTimeout(500);
    const n = await page.locator('#snapsel option').count();
    if(!(await page.locator('#snapsel').isVisible())) await page.locator('#workspace summary').getByText('History', {exact: true}).click();   // a press elsewhere closes the menu
    await page.locator('#snapsel').selectOption({index: n - 1});
    await page.waitForTimeout(500);
    const svg = await page.locator('#preview svg').innerHTML();
    return /Since /.test(svg) && /data-causal-narrative-line/.test(svg) && />New<\/text>/.test(svg);
  })());
  check('why(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- map ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("map", "gauge")) continue;
  const {page, errors} = await freshPage('/map/', theme);
  await page.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(page); await page.getByRole('button', {name: 'Assumption map'}).click();
  await page.waitForTimeout(600);
  check('map(' + theme + '): renders SVG', await page.locator('#preview svg').count() === 1);
  const svg = await page.locator('#preview svg').innerHTML();
  check('map(' + theme + '): zones labelled', svg.includes('>Test first<'));
  check('map(' + theme + '): verdict present (6b anatomy: one brand key figure, no label)',
    !svg.includes('VERDICT') && /<tspan class="vfig" fill=['"](#594278|#d6ec79)['"](?: font-family="[^"]+")?>/i.test(svg));
  check('map(' + theme + '): unplaced tray', svg.includes('Not placed yet: 1') && svg.includes('Legal sign-off'));
  check('map(' + theme + '): no-test flag', svg.includes('No test designed'));
  await openExamples(page); await page.getByRole('button', {name: 'Risk grid'}).click();
  await page.waitForTimeout(500);
  const risk = await page.locator('#preview svg').innerHTML();
  check('map(' + theme + '): risk preset severity bands', risk.includes('>Severe<') && risk.includes('>Moderate<'));
  check('map(' + theme + '): skills preset flags the bus factor (#69)', await (async () => {
    await openExamples(page); await page.getByRole('button', {name: 'Skills coverage'}).click();
    await page.waitForTimeout(500);
    const svg = await page.locator('#preview svg').innerHTML();
    return /Bus factor/i.test(svg) && /no backup named/i.test(svg);
  })());
  check('map(' + theme + '): rag preset calls the watermelon (#70)', await (async () => {
    await openExamples(page); await page.getByRole('button', {name: 'RAG honesty'}).click();
    await page.waitForTimeout(500);
    const svg = await page.locator('#preview svg').innerHTML();
    return /Watermelon watch/i.test(svg) && /reported green/i.test(svg);
  })());
  check('map(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  check('map(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  check('map(' + theme + '): untested assumptions hand off to a clearly labelled Gauge-prior session (#93)', await (async () => {
    await openExamples(page); await page.getByRole('button', {name: 'Assumption map'}).click();
    await page.waitForTimeout(500);
    if(await page.locator('#togauge').isHidden()) return false;
    await page.locator('#togauge').click();
    await page.waitForTimeout(800);
    if(!page.url().includes('/gauge/')) return false;
    await page.locator('#railtab').click();
    await page.locator('#viewform').click(); // gauge opens on the reveal now; the form carries the handed-off questions
    await page.waitForTimeout(300);
    const qs = await page.locator('#preview .gform .q').count();
    const title = await page.locator('.cm-content').innerText();
    await page.goBack();
    await page.waitForTimeout(500);
    return qs === 2 && title.includes('room prior');
  })());
  check('map(' + theme + '): non-assumption flags do not invent a Gauge probability handoff', await (async () => {
    await openExamples(page); await page.getByRole('button', {name: 'Risk grid'}).click();
    await page.waitForTimeout(500);
    return await page.locator('#togauge').isHidden();
  })());
  check('map(' + theme + '): snapshot compare shows drift', await (async () => {
    await openExamples(page); await page.getByRole('button', {name: 'Assumption map'}).click();
    await page.waitForTimeout(400);
    await page.locator('#workspace summary').getByText('History', {exact: true}).click();
    await page.locator('#snap').click();
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Drift ' + theme + ' @ 90,10');
    await page.waitForTimeout(500);
    const n = await page.locator('#snapsel option').count();
    if(!(await page.locator('#snapsel').isVisible())) await page.locator('#workspace summary').getByText('History', {exact: true}).click();   // a press elsewhere closes the menu
    await page.locator('#snapsel').selectOption({index: n - 1});
    await page.waitForTimeout(500);
    const svg = await page.locator('#preview svg').innerHTML();
    return /Since /.test(svg) && />New<\/text>/.test(svg);
  })());
  check('map(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- gauge (solo mode; the relay flow lives in gauge.mjs) ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("gauge")) continue;
  const {page, errors} = await freshPage('/gauge/', theme);
  await page.waitForTimeout(600);
  // New default: opens alive on the sample reveal of the first example (hash-safe autoload).
  check('gauge(' + theme + '): opens alive on the sample reveal', await page.locator('#viewreveal.on').count() === 1 && await page.locator('#preview svg').count() === 1);
  await openExamples(page);
  await page.locator('[data-shell-examples-list]').getByRole('button', {name: 'Q3 commitment review'}).click();
  await page.locator('#viewform').click();
  await page.waitForTimeout(600);
  check('gauge(' + theme + '): form preview renders 3 questions', await page.locator('#preview .gform .q').count() === 3);
  check('gauge(' + theme + '): ＋ Add question opens a type picker that writes through the editor', await (async () => {
    // scroll ＋ Add to viewport centre THEN open via raw coords: a later scroll-into-view
    // would trip edit-in-place's scroll-closes-the-popover guard before the row click lands
    // (the same reason check-eip's gauge block scrolls-to-centre first).
    const pt = await page.evaluate(() => { const g = document.querySelector('.addq');
      g.scrollIntoView({block: 'center'}); const r = g.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2}; });
    await page.waitForTimeout(150);
    await page.mouse.click(pt.x, pt.y);                                            // opens the type picker
    await page.waitForTimeout(200);
    const rows = (await page.locator('.eip-pop button').allInnerTexts()).join('|');
    await page.locator('.eip-pop button', {hasText: 'Probability'}).click();       // pick a type → inserts
    await page.waitForTimeout(400);
    return rows === 'Probability|Range|Chips|Rank' && await page.locator('#preview .gform .q').count() === 4;
  })());
  await page.locator('#viewreveal').click();
  await page.waitForTimeout(500);
  check('gauge(' + theme + '): sample reveal renders SVG', await page.locator('#preview svg').count() === 1);
  check('gauge(' + theme + '): overlay svg decodes as an image', await svgDecodes(page, '#preview svg'));
  const svg = await page.locator('#preview svg').innerHTML();
  check('gauge(' + theme + '): sample reveal keeps a compact textual reading receipt',
    await page.locator('#preview [data-result-receipt]').count() === 1 &&
    await page.locator('#preview .receipt-disclosure summary').count() === 1);
  check('gauge(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- flow ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("flow")) continue;
  const {page, errors} = await freshPage('/flow/', theme);
  check('flow: the first paint leaves the three inactive lenses empty',
    !await page.locator('#batchwrap svg, #expeditewrap svg, #dicewrap svg').count());
  const feedback = await page.locator('#demand').evaluate(input => {
    const before = input.style.getPropertyValue('--fill');
    const start = performance.now();
    input.value = '7';
    input.dispatchEvent(new Event('input', {bubbles:true}));
    return {label: document.querySelector('#demandout').textContent,
      moved: input.style.getPropertyValue('--fill') !== before, elapsed: performance.now() - start};
  });
  console.log('Flow input handler (ms)', feedback.elapsed);
  check('flow: demand and its track update in the input event', feedback.label === '7/week' && feedback.moved);
  await page.locator('.readcard summary').click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async text => { window.flowCopy = text; }}});
    const input = document.getElementById('demand');
    const change = value => { input.value = value; input.dispatchEvent(new Event('input', {bubbles:true})); };
    change('3.5');
    document.getElementById('copydoc').click();
    change('4');
  });
  await page.waitForFunction(() => window.flowCopy);
  const copied = await page.evaluate(async () => {
    delete navigator.clipboard;
    const {decodeHash} = await import('/assets/series.js');
    const md = window.flowCopy;
    return {md, state: await decodeHash(md.match(/#(z:[\w-]+)/)?.[1] || '')};
  });
  check('flow: immediate export includes the click-time demand, all analyses and its own model link',
    copied.state?.d === 3.5 && ['demand 3.5/week', 'Economic batch', 'Queue triage', 'Expedite lane', 'Dependent dice'].every(s => copied.md.includes(s)));
  await page.getByRole('button', {name: 'Overloaded team'}).click();
  await page.waitForFunction(() => document.querySelector('#verdictwrap svg')?.textContent.includes('demand 6/week'));
  check('flow(' + theme + '): readout SVG renders', await page.locator('#verdictwrap svg').count() === 1);
  const svg = await page.locator('#verdictwrap svg').innerHTML();
  check('flow(' + theme + '): verdict present', /average item takes/i.test(svg));
  check('flow(' + theme + '): overload honesty line', /demand exceeds capacity/i.test(svg));
  check('flow(' + theme + '): histogram bars', (svg.match(/<rect/g) || []).length > 5);
  const lens = async name => {
    await page.locator('#lens-' + name).click();
    await page.locator('#' + name + 'wrap svg').waitFor({state:'visible'});
  };
  await lens('batch');
  check('flow(' + theme + '): batch U-curve renders', await page.locator('#batchwrap svg').count() === 1);
  const batchSvg = await page.locator('#batchwrap svg').innerHTML();
  check('flow(' + theme + '): batch verdict names the economic batch', /Economic batch/.test(batchSvg));
  /* the optional lessons are one-at-a-time tabpanels, so a control only exists
     to the user once its lens is chosen — drive the tab, then the control */
  check('flow(' + theme + '): triage renders with a pile', await (async () => {
    await lens('triage');
    await page.locator('#backlog').fill('20');
    await page.waitForFunction(() => document.querySelector('#triagewrap svg')?.textContent.includes('backlog of 20 items'));
    const t = await page.locator('#triagewrap svg').innerHTML();
    return /<text/.test(t) && (t.match(/data-bar/g) || []).length === 4;
  })());
  check('flow(' + theme + '): triage drain framing on an overloaded pile',
    /pile|clears|never/i.test(await page.locator('#triagewrap svg').innerHTML()));
  check('flow(' + theme + '): expedite card names the waiting trade', await (async () => {
    await lens('expedite');
    await page.locator('#expedite').fill('1');
    await page.waitForFunction(() => document.querySelector('#expeditewrap svg')?.textContent.includes('same people and WIP'));
    const e = await page.locator('#expeditewrap svg').innerHTML();
    return /Expedited work averages/.test(e) && /same people and WIP/i.test(e) && />Standard</.test(e);
  })());
  await lens('dice');
  check('flow(' + theme + '): dependent dice keeps local capacity distinct from flow', await (async () => {
    const d = await page.locator('#dicewrap svg').innerHTML();
    return /Every station averages/.test(d) && /Step 1/.test(d) && /Work waiting/.test(d);
  })());
  check('flow(' + theme + '): dependent dice can be re-rolled without losing its artifact', await (async () => {
    const before = await page.locator('#dicewrap svg').innerHTML();
    await page.getByRole('button', {name: 'Roll again'}).click();
    await page.waitForFunction(old => document.querySelector('#dicewrap svg').innerHTML !== old, before);
    const after = await page.locator('#dicewrap svg').innerHTML();
    return after !== before && /Every station averages/.test(after);
  })());
  check('flow(' + theme + '): readout svg decodes as an image', await svgDecodes(page, '#verdictwrap svg'));
  check('flow(' + theme + '): no undefined/NaN leaks into any svg', await (async () => {
    for(const sel of ['#verdictwrap svg', '#batchwrap svg', '#triagewrap svg', '#expeditewrap svg', '#dicewrap svg']){
      const s = await page.locator(sel).innerHTML();
      if(/undefined|NaN/.test(s)) return false;
    }
    return true;
  })());
  check('flow(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- wardley ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("wardley")) continue;
  const {page, errors} = await freshPage('/wardley/', theme);
  await page.waitForTimeout(500);
  check('wardley(' + theme + '): opens alive (hash-safe autoload)', await page.locator('#preview svg').count() === 1);
  await page.getByRole('button', {name: 'Edit source', exact: true}).click();
  await openExamples(page); await page.getByRole('button', {name: 'Lantern platform'}).click();
  await page.waitForTimeout(600);
  const svg = await page.locator('#preview svg').innerHTML();
  check('wardley(' + theme + '): anchors + stage columns render', svg.includes('Reading') && svg.includes('commodity'));
  check('wardley(' + theme + '): ghost renders dashed', /Analytics pipeline/.test(svg) && /stroke-dasharray/.test(svg));
  check('wardley(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  check('wardley(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  check('wardley(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* A Wardley Copy PNG is a complete fixed plate, never a representative chain.
   Exercise the actual export button for an overfull landscape: its safe refusal
   must not write a clipboard image or mutate the authored text, while native
   SVG remains the exhaustive handoff. The pure renderer contract cannot prove
   this wiring path. */
if(scope.wants("wardley")){
  const dense = 'title: Dense strategic field\nanchor: Need\n' + Array.from({length:30}, (_, i) =>
    'Capability with a deliberately long strategic source claim ' + (i + 1) + ' @ custom').join('\n');
  const {page, errors} = await freshPage('/wardley/');
  await page.getByRole('button', {name: 'Edit source', exact: true}).click();
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(dense);
  await page.waitForFunction(() => document.querySelectorAll('#preview [data-strategic-node]').length === 30, null, {timeout:3000});
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => {
    window.__wardleyClipboardWrites = 0;
    navigator.clipboard.write = () => { window.__wardleyClipboardWrites++; return Promise.resolve(); };
  });
  const sourceBeforeCopy = await page.evaluate(() => localStorage.getItem('wardley-src'));
  check('wardley: dense Copy PNG refuses the real export path instead of copying a partial field', await copyPngRefuses(page));
  check('wardley: dense refusal writes neither clipboard nor source text',
    await page.evaluate(before => window.__wardleyClipboardWrites === 0 && localStorage.getItem('wardley-src') === before, sourceBeforeCopy));
  check('wardley: dense refusal retains an enabled native SVG handoff',
    await page.locator('#dlsvg').isEnabled() && (await page.locator('#preview svg').innerHTML()).includes('Capability with a deliberately long strategic source claim 30'));
  check('wardley: dense export refusal has no console error', errors.length === 0);
  await page.close();
}

/* ---- bets ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("bets")) continue;
  const {page, errors} = await freshPage('/bets/', theme);
  await page.waitForTimeout(500);
  check('bets(' + theme + '): opens alive (hash-safe autoload)', await page.locator('#preview svg').count() === 1);
  await openExamples(page); await page.getByRole('button', {name: 'Lantern portfolio'}).click();
  await page.waitForTimeout(600);
  /* Allocation Field is a root-SVG contract; innerHTML cannot observe its
     data surface and would turn the regression into a false negative. */
  const svg = await page.locator('#preview svg').evaluate(el => el.outerHTML);
  check('bets(' + theme + '): board renders the ledger', svg.includes('Referral flow v2') && svg.includes('Independent baseline'));
  check('bets(' + theme + '): board uses the Allocation Field surface, not legacy cards',
    svg.includes('data-bets-surface="allocation-field"') && !svg.includes('data-bet-card'));
  check('bets(' + theme + '): audits stamp the flagged bet', /No kill criterion/.test(svg) && /Odds imply certainty/.test(svg));
  check('bets(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  const editorSource=()=>page.locator('.cm-content').textContent();
  const fullBoard=await editorSource();
  const loadedFunding=()=>page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/bets/funding-view.js')));
  const cold=!(await loadedFunding());
  await page.getByRole('button',{name:'Choose funding'}).click();
  const trial=page.locator('#fund');
  await trial.locator('#fund-budget').fill('260');
  await trial.locator('.review:enabled').waitFor();
  check('bets('+theme+'): optional funding trial loads on request',cold&&await loadedFunding());
  check('bets('+theme+'): funding headline names the selected set on the visible surface',
    await trial.locator('.summary .hero').innerText()==='Fund 2 of 5 bets'&&await trial.locator('.selected').count()===2);
  await trial.locator('[name=project]').selectOption('0');
  await trial.locator('[name=need]').selectOption('1');
  await trial.locator('.add').click();
  await trial.locator('.review:enabled').click();
  await trial.locator('.markdown').waitFor();
  const note=await trial.locator('.markdown').inputValue();
  check('bets('+theme+'): a prerequisite blocks the unaffordable pair and preserves the original inputs',
    note.includes('volvelle bets')&&!note.split('## Comparison')[0].includes('Referral flow v2')&&note.includes('Referral flow v2'));
  await page.keyboard.press('Escape');
  await trial.waitFor({state:'detached'});
  check('bets('+theme+'): closing a trial leaves the editor unchanged',(await editorSource())===fullBoard);
  // view toggle: Board <-> Quadrant (view 2, read-only risk-return scatter)
  await page.getByRole('button', {name: 'Quadrant'}).click();
  await page.waitForTimeout(300);
  const qsvg = await page.locator('#preview svg').evaluate(el => el.outerHTML);
  check('bets(' + theme + '): quadrant view renders a bubble', qsvg.includes('<circle'));
  check('bets(' + theme + '): quadrant axis title present', qsvg.includes('Odds of success'));
  check('bets(' + theme + '): quadrant is a rule-led Allocation Plane, not shaded zones',
    qsvg.includes('data-allocation-guide') && !qsvg.includes('data-zone'));
  if(theme === 'dark') check('bets(dark): quadrant lanes are the page accent then ember, not ocean',
    qsvg.includes('#d6ec79') && qsvg.includes('#E06A2E') && !qsvg.includes('#7C97FF') && !qsvg.includes('#1F4FD8'));
  check('bets(' + theme + '): quadrant toggle marks aria-pressed',
    await page.getByRole('button', {name: 'Quadrant'}).getAttribute('aria-pressed') === 'true' &&
    await page.getByRole('button', {name: 'Board'}).getAttribute('aria-pressed') === 'false');
  check('bets(' + theme + '): quadrant svg decodes as an image', await svgDecodes(page, '#preview svg'));
  await page.getByRole('button', {name: 'Board'}).click();
  await page.waitForTimeout(300);
  const backSvg = await page.locator('#preview svg').innerHTML();
  check('bets(' + theme + '): toggling back to Board restores the ledger',
    backSvg.includes('Referral flow v2') && backSvg.includes('Independent baseline'));
  check('bets(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  check('bets(' + theme + '): no console errors', errors.length === 0);
  /* a document with a stray indented line: the warning names the line, in words, never "[object Object]".
     A fresh page: the open one rewrites its own hash, so a same-document hash change would not load this text. */
  await page.close();
  const warnHash = await (async () => {
    const {page: probe} = await freshPage('/bets/', theme);
    const hash = await probe.evaluate(async () => (await import('/assets/series.js')).encodeHash({
      t: 'Plan\n  Alpha: stake 10, odds 30-50%, payoff 40-90\n    not a kill line\n'}));
    await probe.close();
    return hash;
  })();
  const warned = await freshPage('/bets/#' + warnHash, theme);
  await warned.page.waitForSelector('#warns li', {state: 'attached'});
  const warnTexts = await warned.page.locator('#warns li').allTextContents();
  check('bets(' + theme + '): a bad line is warned as "line N: …", not [object Object]',
    warnTexts.length > 0 && warnTexts.every(t => /^line \d+: /.test(t) && !t.includes('[object')) && warnTexts[0].startsWith('line 3: '));
  await warned.page.close();
}

/* ---- timeline ---- */
for(const theme of FLOW_THEMES){
  if(!scope.wants("timeline")) continue;
  const {page, errors} = await freshPage('/timeline/', theme);
  await page.locator('#plot svg').waitFor();
  check('timeline(' + theme + '): first forecast shows a usable probability', /%/.test(await page.locator('#prob').innerText()));
  await page.locator('#stylepicker [data-style=field]').click();
  await showSourceIfReading(page);
  await page.waitForTimeout(500);
  check('timeline(' + theme + '): opens alive (hash-safe autoload)', await page.locator('#preview svg').count() === 1);
  await openExamples(page); await page.getByRole('button', {name: 'App launch programme'}).click();
  await page.waitForTimeout(600);
  check('timeline(' + theme + '): renders SVG', await page.locator('#preview svg').count() === 1);
  const svg = await page.locator('#preview svg').innerHTML();
  check('timeline(' + theme + '): whiskers + today line', /data-ms="whisker"/.test(svg) && /data-today/.test(svg));
  check('timeline(' + theme + '): readout names the widest whisker', /Widest whisker/.test(await page.locator('#readout').textContent()));
  check('timeline(' + theme + '): svg decodes as an image', await svgDecodes(page, '#preview svg'));
  check('timeline(' + theme + '): Copy PNG copies a PNG', await copyPngWorks(page));
  // A shrink-to-fit menu once widened AFTER clamping near the right edge.
  // Measure final bounds after focus, including the font's actual menu width.
  const fieldCardContract = await (async () => {
    const card = page.locator('#preview [data-edit="cardmenu"]').first();
    await card.focus();
    await card.press('Enter');
    const menu = page.locator('.eip-pop');
    await menu.waitFor({state:'visible'});
    const bounds = await menu.evaluate(el => { const r = el.getBoundingClientRect(); return {left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:innerWidth, height:innerHeight}; });
    const inBounds = bounds.left >= 8 && bounds.top >= 8 && bounds.right <= bounds.width - 8 && bounds.bottom <= bounds.height - 8;
    await menu.getByRole('menuitem', {name:'Rename…'}).click();
    const input = page.locator('.eip-input');
    await input.fill('Bad 2026-10');
    await input.press('Enter');
    const invalid = await input.evaluate(el => el.classList.contains('invalid'));
    await input.press('Escape');
    /* Escape commits only after the input teardown restores its named Field
       target. Wait for that observable state rather than sampling the
       post-key handler's animation frame. */
    const restored = await page.waitForFunction(() =>
      !document.querySelector('.eip-input') && document.activeElement?.dataset?.edit === 'label',
    null, {timeout:1000}).then(() => true).catch(() => false);
    return {inBounds, invalid, closed: await input.count() === 0, restored,
      returnedTo: await page.evaluate(() => document.activeElement?.dataset?.edit || 'none')};
  })();
  check('timeline(' + theme + '): Field card menu stays inside the viewport', fieldCardContract.inBounds);
  check('timeline(' + theme + '): Field card rejects invalid rename input', fieldCardContract.invalid);
  check('timeline(' + theme + '): Field card Escape closes the input and restores its label target (returned ' + fieldCardContract.returnedTo + ')',
    fieldCardContract.closed && fieldCardContract.restored);
  const fieldCompareContract = await (async () => {
    await page.locator('#workspace summary').getByText('History', {exact: true}).click();
    await page.locator('#snap').click();
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Ops: Snap ' + theme + ' 2027-03 .. 2027-05');
    await page.waitForTimeout(500);
    /* clicking the editor closed the History menu (a press elsewhere closes a disclosure): open it again to pick the baseline */
    if(!(await page.locator('#snapsel').isVisible())) await page.locator('#workspace summary').getByText('History', {exact: true}).click();
    const n = await page.locator('#snapsel option').count();
    await page.locator('#snapsel').selectOption({index: n - 1});
    await page.waitForTimeout(500);
    const d = await page.locator('#preview svg').innerHTML();
    return {since:/Compared with /.test(d), fresh:/>NEW</.test(d)};
  })();
  check('timeline(' + theme + '): snapshot compare names its baseline', fieldCompareContract.since);
  check('timeline(' + theme + '): snapshot compare renders a NEW timing fact', fieldCompareContract.fresh);
  check('timeline(' + theme + '): no console errors', errors.length === 0);
  await page.close();
}

/* An empty Timeline is still a real Field: it can be exported and its quiet
   keyboard add route starts the first milestone. This uses the app, rather than
   a pure renderer, because a placeholder would otherwise bypass both paths. */
if(scope.wants("timeline")){
  const {page, errors} = await freshPage('/timeline/');
  await page.locator('#stylepicker [data-style=field]').click();
  await showSourceIfReading(page);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await page.waitForFunction(() => document.querySelector('#preview svg[data-field="timeline"]'));
  const add = page.locator('#preview [data-edit="additem"][data-lane=""]');
  await add.focus();
  await add.press('Enter');
  check('timeline: empty Field keeps a keyboard add route', await page.locator('.eip-input').count() === 1);
  await page.keyboard.press('Escape');
  check('timeline: empty Field Copy PNG exports the factual empty state', await copyPngWorks(page));
  check('timeline: empty Field has no console error', errors.length === 0);
  await page.close();
}

/* ---- roadmap (smoke only; deep suite is check.mjs) ---- */
if(scope.wants("roadmap")){
  const {page, errors} = await freshPage('/roadmap/');
  await openRoadmapSource(page);
  await openExamples(page); await page.getByRole('button', {name: 'Reading app roadmap'}).click();
  await page.locator('#stylepicker [data-style="grid"]').click();
  await page.waitForTimeout(500);
  check('roadmap: preview renders', await page.locator('#preview svg').count() === 1);
  check('roadmap: svg decodes as an image', await svgDecodes(page, '#preview svg'));
  /* Selecting Grid is represented consistently in the composition bar and exports. The Grid carries data-cell drag cells and
     never data-hdrop (Board/Register are explicit source choices). */
  check('roadmap: selecting Grid renders time cells without horizon drop bands',
    (await page.locator('#preview svg [data-cell]').count()) >= 1 &&
    (await page.locator('#preview svg [data-hdrop]').count()) === 0);
  check('roadmap: selecting Grid lights its composition chip',
    await page.locator('#stylepicker [data-style="grid"]').evaluate(el => el.classList.contains('on')));
  // Choosing Board writes style:board and switches the preview to Horizons.
  await page.locator('#stylepicker [data-style="board"]').click();
  await page.waitForTimeout(400);
  check('roadmap: clicking Board switches the preview to the live board',
    (await page.locator('#preview svg [data-hdrop]').count()) >= 1 &&
    (await page.locator('#preview svg [data-cell]').count()) === 0);

  await page.locator('#stylepicker [data-style="register"]').click();
  await page.waitForTimeout(400);
  check('roadmap: Register view renders the live editable table (rows carry data-line)',
    (await page.locator('#preview svg [data-edit="cardmenu"]').count()) >= 1);
  check('roadmap: Register rows expose editable cells',
    (await page.locator('#preview svg [data-edit="title"]').count()) >= 1);
  // WYSIWYG export: Download SVG from Register view yields the register table, not the chart
  await page.getByText('Export', {exact: true}).click();
  const [reg] = await Promise.all([
    page.waitForEvent('download', {timeout: 8000}),
    page.locator('#dlsvg').click(),
  ]);
  const regSvg = readFileSync(await reg.path(), 'utf8');
  check('roadmap: Download SVG in Register view exports Chapter’s review fields',
    /data-chapter-layout="register"/.test(regSvg) && /Initiative &amp; commentary/.test(regSvg) &&
    /Horizon/.test(regSvg) && !/data-cell|data-hdrop|data-edit=/.test(regSvg));
  await page.locator('#stylepicker [data-style="board"]').click();
  await page.waitForTimeout(400);
  // Board view (Task 4): the live editable board, not the chart — the chart carries
  // data-cell and never data-hdrop; the live board carries data-hdrop drop bands and
  // data-edit="cardmenu" groups. Cards resolved BY TITLE, never data-line (the suite
  // convention — a line number is a property of the example doc, not a stable identity).
  check('roadmap: Board view renders the live editable board (drop bands + card menus present)',
    (await page.locator('#preview svg [data-hdrop]').count()) >= 1 &&
    (await page.locator('#preview svg [data-edit="cardmenu"]').count()) >= 1);
  check('roadmap: Board card resolved by title carries data-edit=cardmenu',
    (await page.locator('#preview svg [data-edit="cardmenu"][data-item-title="Resume where you left off"]').count()) >= 1);
  // WYSIWYG export: Download SVG from Board view yields the live board artefact, not the chart
  /* the view picker is outside the Export menu, so pressing it closed the menu: open it again */
  if(!(await page.locator('#dlsvg').isVisible())) await page.getByText('Export', {exact: true}).click();
  const [brd] = await Promise.all([
    page.waitForEvent('download', {timeout: 8000}),
    page.locator('#dlsvg').click(),
  ]);
  const brdSvg = readFileSync(await brd.path(), 'utf8');
  check('roadmap: Download SVG in Board view exports the live board (card + column content, no chart data-cell, no edit markup)',
    /Resume where you left off/.test(brdSvg) && /NOW/.test(brdSvg) &&
    !/data-cell/.test(brdSvg) && !/data-hdrop/.test(brdSvg) && !/data-edit=/.test(brdSvg));
  await page.waitForTimeout(300);

  /* Focus view (Task 5): the live hero+rail lens, the lens click, WYSIWYG export.
     A fresh doc (explicit style: focus — focus is never a default, so a plain doc
     stays the chart per the Board lesson). Items resolved BY TITLE throughout, the
     suite convention — a line number is a property of the example doc, not a
     stable identity. */
  await openRoadmapSource(page);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(
    'title: Focus Test\nstyle: focus\nNOW\nCore: Alpha task\nNEXT\nCore: Beta task\nLATER\nCore: Gamma task');
  await page.waitForTimeout(600);
  check('roadmap: Focus view renders live (a drop band + a hero card menu + a rail lens)',
    (await page.locator('#preview svg [data-hdrop]').count()) >= 1 &&
    (await page.locator('#preview svg [data-edit="cardmenu"]').filter({hasText: 'Alpha task'}).count()) >= 1 &&
    (await page.locator('#preview svg [data-lens="Later"]').count()) >= 1);

  // the lens: clicking a rail header commits focus:<horizon> into the doc AND
  // switches the hero — the LATER item (Gamma task) now paints as a hero card.
  await page.locator('#preview svg [data-lens="Later"]').click();
  await page.waitForTimeout(600);
  const focusSrc = await page.evaluate(() => localStorage.getItem('roadmap-src'));
  check('roadmap: clicking a rail lens commits focus: <horizon> into the doc text',
    /^focus:\s*Later\s*$/mi.test(focusSrc || ''));
  check('roadmap: the lens click switches the hero (Gamma task is now a hero card)',
    (await page.locator('#preview svg [data-edit="cardmenu"]').filter({hasText: 'Gamma task'}).count()) >= 1);

  // WYSIWYG export: Download SVG from Focus view yields the live focus artefact, not the chart
  if(!(await page.locator('#dlsvg').isVisible())) await page.getByText('Export', {exact: true}).click();
  const [foc] = await Promise.all([
    page.waitForEvent('download', {timeout: 8000}),
    page.locator('#dlsvg').click(),
  ]);
  const focSvg = readFileSync(await foc.path(), 'utf8');
  check('roadmap: Download SVG in Focus view exports the live focus artefact (hero + rail content, no chart data-cell, no edit markup)',
     /data-chapter-layout="focus"/.test(focSvg) && /Later/.test(focSvg) &&
    ['Alpha task', 'Beta task', 'Gamma task'].every(title => focSvg.includes('data-item-title="' + title + '"')) &&
    !/data-cell/.test(focSvg) && !/data-hdrop/.test(focSvg) && !/data-edit=/.test(focSvg));

  // back to Grid (the state the composition loop below expects as its starting chip)
  await page.locator('#stylepicker [data-style="grid"]').click();
  await page.waitForTimeout(400);

  /* Composition bar: four chips, enabled once there is a preview, with the
     selected Grid composition shared by live and export. */
  check('roadmap: style picker has 4 chips', await page.locator('#stylepicker [data-style]').count() === 4);
  check('roadmap: style picker enabled once there is something to export',
    await page.locator('#stylepicker [data-style="board"]').isEnabled());
  check('roadmap: Grid is the selected active chip',
    await page.locator('#stylepicker [data-style="grid"]').evaluate(el => el.classList.contains('on')));

  for(const style of ['focus', 'register', 'grid', 'board']){
    await page.locator('#stylepicker [data-style="' + style + '"]').click();
    await page.waitForTimeout(400);
    const src = await page.evaluate(() => localStorage.getItem('roadmap-src'));
    check('roadmap: clicking ' + style + ' commits style: ' + style + ' into the doc text',
      new RegExp('style:\\s*' + style, 'i').test(src || ''));
    const activeStyles = await page.locator('#stylepicker [data-style].on')
      .evaluateAll(els => els.map(el => el.dataset.style));
    check('roadmap: ' + style + ' chip is the only one marked active',
      activeStyles.length === 1 && activeStyles[0] === style);
    /* the class is for the eye; aria-pressed is the state a SR user hears —
       the house toggle groups (bets, merit-order, premortem, zoom) set both */
    const pressed = await page.locator('#stylepicker [data-style][aria-pressed="true"]')
      .evaluateAll(els => els.map(el => el.dataset.style));
    check('roadmap: ' + style + ' chip is the only one with aria-pressed=true',
      pressed.length === 1 && pressed[0] === style);

    /* the deck is no longer its own download button (2026-07-31) — Copy PNG is
       the action that hands it over, so that's where each style's deck render
       has to survive the decode-and-rasterize round trip */
    check('roadmap: ' + style + ' deck copies as a real PNG', await copyPngWorks(page));
  }

  /* the deck HEADLINE: authored, never generated. The field and the DSL key are
     one act, in BOTH directions — the field commits a `headline:` line, and a
     `headline:` line typed in the editor shows up in the field. */
  const srcOf = () => page.evaluate(() => localStorage.getItem('roadmap-src') || '');
  const settle = () => page.waitForTimeout(900);   // 400ms field debounce + 120ms editor debounce + rAF
  await page.locator('#headline').fill('');
  await page.locator('#headline').blur();
  await settle();
  check('roadmap: clearing the headline field removes the headline: line entirely',
    !/^headline:/m.test(await srcOf()));

  await page.locator('#headline').fill('We are betting on retention');
  await page.locator('#headline').blur();
  await settle();
  check('roadmap: the headline field commits a headline: line into the doc text',
    /^headline: We are betting on retention$/m.test(await srcOf()));

  /* the OTHER direction: edit the doc, the field follows (it is unfocused, so
     syncHeadline actually runs — filling the field and reading it straight back
     would assert nothing) */
  await openRoadmapSource(page);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('title: T\nheadline: Written in the editor\nNOW\nCore: A');
  await settle();
  check('roadmap: a headline: line typed in the editor shows up in the field',
    await page.locator('#headline').inputValue() === 'Written in the editor');

  const deckSvg = await page.evaluate(async () => {
    const {parse} = await import('/roadmap/parse.js');
    const {renderChapterPages} = await import('/roadmap/chapter-svg.js');
    const renderDeck = (m,c) => renderChapterPages(m,c).pages[0];
    const {measure, themeColors} = await import('/assets/app-common.js');
    const ctx = {colors: themeColors(), measure, today: '2026-07-14'};
    /* the exact state the old auto-verdict fired on: over-WIP AND flagged */
    const loaded = 'wip: 2\nNOW\nCore: Alpha [risk]\nCore: Beta\nCore: Gamma';
    return {
      withHeadline: renderDeck(parse('headline: We are betting on retention\n' + loaded), ctx),
      without: renderDeck(parse(loaded), ctx),
    };
  });
  check('roadmap: the deck prints the authored headline',
    deckSvg.withHeadline.includes('We are betting on retention'));
  check('roadmap: with no headline the deck synthesises NOTHING in its place',
    !/carries|list, not a strategy|Nothing on the board/.test(deckSvg.without));

  // Clearing the doc disables exports but leaves the above-artifact composition
  // choice available for the roadmap the person is about to start.
  await openRoadmapSource(page);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(400);
  check('roadmap: exports disable but the composition bar stays available on an empty doc',
    await page.locator('#dlsvg').isDisabled() && await page.locator('#stylepicker [data-style="board"]').isEnabled());

  check('roadmap: no console errors', errors.length === 0);
  await page.close();
}

/* ---------- compressed-hash formats in a real browser (2026-08-02) ----------
   Both wire formats restore state end-to-end: a legacy plain-btoa link (every
   URL shared before the z: format) and a freshly-encoded z: link. */
if(scope.wants("flow")){
  const legacy = Buffer.from(JSON.stringify({d: 9, s: 5, t: 6, w: 4})).toString('base64');
  const {page, errors} = await freshPage('/flow/#' + legacy);
  check('flow: a LEGACY plain-base64 link still restores its state',
    await page.locator('#demand').inputValue() === '9');
  const zUrl = await page.evaluate(async () => {
    const {encodeHash} = await import('/assets/series.js');
    return '/flow/#' + await encodeHash({d: 7, s: 5, t: 6, w: 4});
  });
  check('flow: encodeHash emits the z: format', zUrl.startsWith('/flow/#z:'));
  check('flow: no console errors on the legacy boot', errors.length === 0);
  await page.close();
  const {page: page2, errors: errors2} = await freshPage(zUrl);
  check('flow: a compressed z: link restores its state',
    await page2.locator('#demand').inputValue() === '7');
  check('flow: no console errors on the z: boot', errors2.length === 0);
  await page2.close();
}

/* ---- the blank start: every DSL tool's File > New ----
   Each tool autoloads an example, so the starter is the only way to reach a frame
   that is yours. Clicking it must replace the example, render, and warn about
   nothing — dev/starter.test.mjs proves the text parses clean, this proves New
   is actually wired and reaches the screen. */
for(const [tool, marker] of [['/roadmap/', 'Your roadmap'], ['/timeline/', 'Your programme'],
    ['/wardley/', 'Your landscape'], ['/map/', 'Your assumptions'], ['/why/', 'Your outcome'],
    ['/tree/', 'Your decision'], ['/bets/', 'Your bets'], ['/paths/', 'Your plan'],
    ['/proxy/', 'Your pressure test'], ['/gauge/', 'Your question'], ['/case/', 'Your decision']]){
  if(!scope.wants(tool)) continue;
  const {page, errors} = await freshPage(tool);
  await page.waitForTimeout(500);
  /* Every page starts from File > New */
  await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  await page.waitForTimeout(300);
  await openFileMenu(page);
  const chip = page.locator('[data-shell-file]').getByRole('button', {name: 'New', exact: true});
  check(tool + ' start: File > New is present', await chip.count() === 1);
  await chip.click();
  /* energy's engines settle off-thread — poll rather than guess a sleep */
  /* gauge's New is the blank start, which opens on its form (no svg): read the preview itself */
  await page.waitForFunction(m => ((document.querySelector('#preview svg') || document.querySelector('#preview'))?.textContent || '').includes(m),
    marker, {timeout: 12000}).catch(() => {});
  const svg = await page.locator(await page.locator('#preview svg').count() ? '#preview svg' : '#preview').innerHTML().catch(() => '');
  check(tool + ' start: the starter renders', svg.includes(marker));
  check(tool + ' start: the starter raises no warnings',
    (await page.locator('#warns li').count()) === 0);
  check(tool + ' start: no console errors', errors.length === 0);
  await page.close();
}

/* rank's grid is a table, not an SVG, and its chip row is hand-rolled — same
   on-ramp, checked in its own shape. */
if(scope.wants("rank")){
  const {page, errors} = await freshPage('/rank/');
  await page.waitForTimeout(500);
  await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  await openFileMenu(page);
  const chip = page.locator('[data-shell-file]').getByRole('button', {name: 'New', exact: true});
  check('/rank/ start: File > New is present', await chip.count() === 1);
  await chip.click();
  await page.waitForTimeout(600);
  const rows = await page.locator('#rows').innerHTML();
  check('/rank/ start: the starter grid replaces the example',
    rows.includes('Your first initiative') && !rows.includes('Resume position'));
  check('/rank/ start: no console errors', errors.length === 0);
  await page.close();
}

/* rank, a saved link with an unreadable row (RK-14): no row changes place. The first row has no
   effort, so it used to drop out of the results and shift every other result row's
   data-item-idx onto its neighbour: renaming row 2 relabelled row 3's result. Positive
   control first (the untouched rows name the right initiatives), then the rename. */
if(scope.wants("rank")){
  const {page, errors} = await freshPage('/rank/');
  const hash = await page.evaluate(async () => (await import('/assets/series.js')).encodeHash({
    c: [['Value', 3], ['Time criticality', 2], ['Risk reduction', 1]], e: ['Effort', 1],
    i: [['Damaged', 5, 5, 5], ['North', 9, 9, 9, 2], ['South', 3, 3, 3, 8], ['West', 6, 2, 6, 3]], k: 2, w: 50, s: 1}));
  await page.goto('about:blank');   // the link opens in a fresh tab: on the open page it reloads itself, and a second reload here would abort it
  await page.goto(BASE + '/rank/#' + hash, {waitUntil: 'networkidle'});
  await page.waitForFunction(() => document.querySelectorAll('#rrows .rrow').length >= 3);
  const resultName = idx => page.locator('#rrows .rrow[data-item-idx="' + idx + '"] .nmtext').innerText();
  check('rank link: every table row keeps its place (Damaged, North, South, West)',
    (await page.locator('#rows .iname').evaluateAll(els => els.map(e => e.value))).join() === 'Damaged,North,South,West');
  check('rank link: each result row\'s data-item-idx points at its own initiative',
    (await resultName(1)) === 'North' && (await resultName(2)) === 'South' && (await resultName(3)) === 'West');
  await page.locator('#rows .iname').nth(1).fill('North renamed');
  check('rank link: renaming table row 2 changes exactly its own result row',
    await until(async () => (await resultName(1)) === 'North renamed') && (await resultName(2)) === 'South' && (await resultName(3)) === 'West');
  check('rank link: no console errors', errors.length === 0);
  await page.close();
}

/* rank, dragging a weight stays smooth at 4x CPU throttling (RK-2: the full resim now runs 16,000 times,
   on release, so it must not stall the frame the drag ends on). A 30-step drag of the first weight slider
   on the Lantern example; a requestAnimationFrame recorder counts the gaps between frames over the whole
   drag and the release; the worst gap must stay under 50 ms. Positive control first: the drag really moved
   the weight and the results re-ran (the P(top-k) readouts are repainted, not stuck pending). */
if(scope.wants("rank")){
  /* A frame the machine did not draw (another browser, a compile) is not a stall in the page, and one such frame is worth 17-33 ms
     on top of a drag that already costs one dropped frame at 4x. So the drag is measured on up to three fresh pages and the
     check takes the best: a stall in the page shows in every attempt, a busy machine in some. */
  const measure = async () => {
    const {page, errors} = await freshPage('/rank/');
    await page.waitForFunction(() => document.querySelectorAll('#rrows .rrow').length >= 3);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});
    const slider = page.locator('thead .wslider').first();
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    const before = await slider.inputValue();
    await page.evaluate(() => {
      window.__gaps = []; let last = performance.now();
      const tick = t => { window.__gaps.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); };
      window.__raf = requestAnimationFrame(tick);
    });
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
    await page.mouse.down();
    for(let i = 1; i <= 30; i++) await page.mouse.move(box.x + box.width * (0.3 + 0.4 * i / 30), box.y + box.height / 2);
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector('#results').classList.contains('pending'), null, {timeout: 5000});
    await page.waitForTimeout(300);
    const gaps = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__gaps.slice(1); });
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});
    const moved = (await slider.inputValue()) !== before;
    const repainted = !(await page.locator('#results').evaluate(el => el.classList.contains('pending')));
    await page.close();
    return {gaps, worst: Math.max(...gaps), moved, repainted, errors};
  };
  let best = await measure(), attempts = [best.worst];
  while(best.worst > 50 && attempts.length < 3){ const next = await measure(); attempts.push(next.worst); if(next.worst < best.worst) best = next; }
  const {gaps, worst, errors} = best;
  console.log('rank drag: ' + gaps.length + ' frames, worst gap ' + worst.toFixed(1) + ' ms at 4x CPU throttling (attempts: ' + attempts.map(w => w.toFixed(1)).join(', ') + ')');
  check('rank drag: the 30-step drag moved the weight (positive control)', best.moved);
  check('rank drag: the results repainted after release (no stuck pending fade)', best.repainted);
  check('rank drag: the recorder saw frames across the drag (' + gaps.length + ')', gaps.length >= 20);
  results.push(speedLimit('rank drag: no frame gap over 50 ms at 4x CPU throttling (best of ' + attempts.length + ': worst ' + worst.toFixed(1) + ' ms)', worst <= 50));
  check('rank drag: no console errors', errors.length === 0);
}

/* ---- every copy control says what happened, granted or refused, in a status region (role=status) and not only on its own label ----
   Success: "... copied". Refused: "Copy blocked", naming Download where the control has one. Gauge's results controls (a live session)
   and its join link share this wiring and are not reached here. */
for(const tool of ['timeline', 'roadmap', 'map', 'wardley', 'gauge', 'why', 'bets', 'tree', 'paths', 'proxy']){
  if(!scope.wants(tool)) continue;
  for(const mode of ['granted', 'denied']){
    const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
    await ctx.addInitScript(mode => {
      const ok = mode === 'granted', refuse = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        write: ok ? async items => { for(const i of items) for(const t of i.types) await i.getType(t); } : refuse, writeText: ok ? async () => {} : refuse, readText: async () => ''}});
    }, mode);
    const page = await ctx.newPage();
    await page.goto(BASE + '/' + tool + '/', {waitUntil: 'networkidle'});
    await page.locator('#preview svg, svg').first().waitFor();
    await page.waitForTimeout(600);
    const ids = await page.evaluate(() => [...document.querySelectorAll('button[id^=copy]')].filter(b => !b.disabled && !b.closest('[hidden]') && !/2$|link$/.test(b.id)).map(b => b.id));
    check(`${tool} (${mode}): the page has copy controls to try (${ids.join(', ')})`, ids.length >= 1);
    for(const id of ids){
      await page.evaluate(() => document.querySelectorAll('[role=status]').forEach(e => { if(!e.closest('.cm-editor') && e.id !== 'warns') { e.textContent = ''; if(e.classList.contains('export-status')) e.hidden = true; } }));
      await page.evaluate(id => document.getElementById(id).click(), id);
      const said = await page.waitForFunction(() => { for(const e of document.querySelectorAll('[role=status]')) if(!e.closest('.cm-editor') && !e.hidden && /cop|clipboard/i.test(e.textContent)) return e.textContent.trim(); return false; }, null, {timeout: 4000}).then(h => h.jsonValue()).catch(() => '');
      check(`${tool} #${id} (${mode}): says so in a status region ("${said}")`, mode === 'granted' ? /copied/i.test(said) : /blocked|unavailable/i.test(said));
      if(await page.evaluate(() => !!document.querySelector('dialog[open]'))) await page.keyboard.press('Escape');
    }
    await ctx.close();
  }
}

console.log(results.join('\n'));
await browser.close();
scope.report('smoke', {...tally(results), min: 461});   // ~90% of 512 measured 2026-08-18 (478 after the Batch C trim; +34 when the review restored the artefact-decode probe to both themes)
