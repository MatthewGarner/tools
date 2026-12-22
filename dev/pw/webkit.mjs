/* Real-WebKit (Safari engine) smoke — the gap that let two "unstyled on Safari
   iOS" bugs ship. mobile.mjs runs Blink with iPhone metrics, so Safari-specific
   layout/CSP/paint regressions never surface there; this launches webkit.launch()
   (the actual engine WebKit ships) at iPhone-13 viewport and, per tool × both
   themes, asserts the four things those bugs broke: the stylesheet applied at all,
   no page/CSP errors, and no horizontal overflow. Not a duplicate of mobile.mjs's
   tap-target/font math (that's engine-agnostic) — this is specifically "does it
   render on Safari". Run from dev/pw with both servers up (:8087 tools, :8089
   energy), same BASE/EBASE knobs as the siblings. Needs the webkit browser:
   `npx playwright install webkit` once. SHOTS=1 dumps screenshots for eyeballing. */
import {webkit, devices} from 'playwright';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {evidenceDirectory} from './session.mjs';
import {TOOL_DIRS, ENERGY_TOOL_DIRS} from '../tool-dirs.mjs';
import {END_STATES, measureEndState, assertEndState} from './end-states.mjs';
import {scopeFor} from './_scope.mjs';
const scope = scopeFor('webkit.mjs');

const T = process.env.BASE || 'http://localhost:8087';
const E = process.env.EBASE || 'http://localhost:8089';
const SHOTS = process.env.SHOTS ? evidenceDirectory('webkit') : null;
/* "Response served by service worker is an error" means the worker found no cache entry for a
   controlled load, which it answers with an error by design (dev/sw-release.mjs fails closed). It has
   only been seen under parallel load and never alone, so when it happens say what the origin held:
   a path the worker does not own is answered by the network and gives a same-origin document. */
async function workerEvidence(ctx, base, path, error){
  if(!/service worker/i.test(String(error))) return '';
  const page = await ctx.newPage();
  try{
    await page.goto(base + '/__worker-evidence__', {waitUntil: 'domcontentloaded', timeout: 8000});
    const seen = await page.evaluate(async path => {
      const keys = await caches.keys();
      const held = []; for(const key of keys) held.push(key + ':' + (await caches.open(key).then(c => c.keys())).length);
      const reg = await navigator.serviceWorker.getRegistration('/');
      const direct = await fetch(path, {cache: 'reload'}).then(r => r.status).catch(e => 'fetch failed');
      return {caches: held, entry: !!(await caches.match(path)),
        worker: reg ? ['installing', 'waiting', 'active'].filter(k => reg[k]).map(k => k + '=' + reg[k].state).join(',') : 'none',
        direct};
    }, path);
    return ' [evidence ' + JSON.stringify(seen) + ']';
  }catch(e){ return ' [evidence unavailable: ' + String(e).split('\n')[0] + ']'; }
  finally{ await page.close().catch(() => {}); }
}

// DERIVED from tool-dirs.mjs (+ the two landing pages) so a new tool can never be
// silently skipped by this real-Safari gate — see mobile.mjs for the same pattern.
const TOOLS = [
  ...TOOL_DIRS.map(d => [T, d]), [T, ''],
  ...ENERGY_TOOL_DIRS.map(d => [E, d]), [E, ''],
];

let pass = 0, fail = 0;
const ok = (c, m) => { scope.checked(); if(c){ pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };

let browser = await webkit.launch();
console.log('real WebKit', browser.version(), '\n');

for(const theme of ['light', 'dark']){
  const ctx = await browser.newContext({...devices['iPhone 13'],
    colorScheme: theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce'});
  for(const [base, path] of TOOLS){
    if(path){
      if(!scope.wants((base === E ? 'energy/' : '') + path)) continue;
    } else {
      scope.unscoped();
      if(scope.focused) continue;
    }
    const page = await ctx.newPage();
    const errs = [], csp = [];
    page.on('pageerror', e => errs.push(String(e).split('\n')[0]));
    page.on('console', m => { if(m.type() === 'error'){ const t = m.text();
      (/Content Security Policy|violates/.test(t) ? csp : errs).push(t.slice(0, 120)); } });
    const label = (base === E ? 'energy/' : '') + (path || 'home') + ' [' + theme + ']';
    try{
      await page.goto(base + '/' + (path ? path + '/' : ''), {waitUntil: 'networkidle', timeout: 20000});
      await page.waitForTimeout(200);
      const expectedNavigation = 'Writing|Tools Lab|Now';
      const m = await page.evaluate(expectedNavigation => {
        const de = document.scrollingElement || document.documentElement;
        return {sw: de.scrollWidth, cw: de.clientWidth,
          bg: getComputedStyle(document.body).backgroundColor,
          // Shared shell typography must load even when artefacts choose their own font.
          serif: getComputedStyle(document.querySelector('h1') || document.body).fontFamily.includes('Oswald Variable'),
          navigation: [...document.querySelectorAll('.mg-nav a')].map(a=>a.textContent).join('|') === expectedNavigation,
          targets: [...document.querySelectorAll('.mg-nav a,.mg-appearance')].every(a=>{const r=a.getBoundingClientRect();return r.width>=44&&r.height>=44;})};
      },expectedNavigation);
      ok(m.sw - m.cw <= 1, label + ': no horizontal overflow (' + m.sw + ' <= ' + m.cw + ')');
      ok(m.bg && m.bg !== 'rgba(0, 0, 0, 0)', label + ': body background styled (' + m.bg + ')');
      ok(m.serif, label + ': display font stack applied (stylesheet loaded)');
      ok(m.navigation && m.targets, label + ': complete shared navigation with finger-sized targets');
      ok(errs.length === 0, label + ': no page errors' + (errs.length ? ' — ' + errs.slice(0, 2).join(' | ') : ''));
      ok(csp.length === 0, label + ': no CSP violations' + (csp.length ? ' — ' + csp.slice(0, 2).join(' | ') : ''));
      if(SHOTS) await page.screenshot({path: SHOTS + '/' + (base === E ? 'energy-' : '') + (path || 'home') + '-' + theme + '.png'});
    }catch(e){
      ok(false, label + ': loads — ' + String(e).split('\n')[0] + await workerEvidence(ctx, base, '/' + (path ? path + '/' : ''), e));
    }
    await page.close();
  }
  await ctx.close();
}

/* A real directory is served at its bare URL by Vercel rather than receiving
   the platform's usual slash redirect. That leaves relative `app.js`/CSS URLs
   rooted at `/`, so this must enter through the same direct URL a shared link
   uses, not only through the canonical links used by the generic sweep. */
if(scope.wants("paths")){
  const ctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).split('\n')[0]));
  try{
    await page.goto(T + '/paths', {waitUntil: 'networkidle', timeout: 20000});
    await page.getByRole('button',{name:'What if',exact:true}).waitFor();
    await page.getByRole('button',{name:'Figures',exact:true}).click();
    await page.locator('#railtab').click();
    await page.locator('#cmhost .cm-editor').waitFor();
    const state = await page.evaluate(() => ({
      canonical: location.pathname === '/paths/',
      editor: !!document.querySelector('#cmhost .cm-editor'),
      example: !!document.querySelector('[data-shell-ready] [data-act=examples]:not([disabled])'),
      preview: document.querySelector('#preview svg')?.textContent.includes('Lantern'),
    }));
    ok(state.canonical, 'paths (webkit): bare direct URL redirects to the canonical trailing slash');
    ok(state.editor && state.example && state.preview,
      'paths (webkit): direct URL loads editor, File > Examples, and rendered artefact');
    ok(errs.length === 0, 'paths (webkit): direct URL has no page errors' + (errs.length ? ' — ' + errs[0] : ''));
  }catch(e){
    ok(false, 'paths (webkit): bare direct URL loads — ' + String(e).split('\n')[0]);
  }
  await page.close();
  await ctx.close();
}

/* A slide has to leave Safari whole. WebKit 26.5 drew it at the rounded shape of the small
   preview and left clear strips down both sides at every phone width. WebKit 27.2 does not, so
   this check alone cannot show that fault: run it against 26.5 before changing raster(). */
if(!scope.focused){
  scope.unscoped();
  const ctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  try{
    await page.goto(T + '/volvelle/guide.html#roadmap', {timeout: 20000});
    await page.locator('#plot img').waitFor();
    await page.locator('#slide').click();
    const save = page.getByRole('button', {name: 'Save PNG'});
    await save.and(page.locator(':enabled')).waitFor();
    const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
    const data = (await readFile(await file.path())).toString('base64');
    const seen = await page.evaluate(async data => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
      const c = canvas.getContext('2d'); c.drawImage(img, 0, 0);
      const row = c.getImageData(0, img.height / 2, img.width, 1).data;
      let clear = 0; for(let i = 3; i < row.length; i += 4) if(row[i] !== 255) clear++;
      return {size: img.width + 'x' + img.height, clear};
    }, data);
    ok(seen.size === '3840x2160' && seen.clear === 0, 'volvelle (webkit): a saved slide fills its whole width — ' + JSON.stringify(seen));
  }catch(e){ ok(false, 'volvelle (webkit): saves a slide — ' + String(e).split('\n')[0]); }
  await ctx.close();
}

/* End-state legibility on the REAL Safari engine (shared table+measure with mobile.mjs).
   The shrink-to-fit bug class shipped TWICE specifically past the Blink-emulated suites,
   so the interaction-reached payoff artefacts get gated on WebKit too, not just Blink. */
{
  const ctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  for(const es of END_STATES){
    if(!scope.wants((es.origin === 'E' ? 'energy/' : '') + es.name)) continue;
    const base = es.origin === 'E' ? E : T;
    const page = await ctx.newPage();
    const loaded = await page.goto(base + es.path, {waitUntil: 'networkidle', timeout: 20000}).then(() => true).catch(() => false);
    if(!loaded){ ok(false, `${es.name} (webkit): end-state loads`); await page.close(); continue; }
    await page.waitForTimeout(500);
    await assertEndState(page, ok, es.name + ' (webkit)', await measureEndState(page, es.sel, es.readySel), es.sel);
    await page.close();
  }
  await ctx.close();
}

/* motion-on carve-out: the rest of this suite forces reduced-motion, so the
   stroke-dashoffset/getTotalLength reveal path is otherwise only exercised on
   Blink (motion.mjs). Confirm the curves actually draw on the REAL Safari engine
   — the "renders on Blink, breaks on Safari" class that shipped twice. */
if(scope.wants("alarm")){
  const ctx = await browser.newContext({...devices['iPhone 13']});   // motion ON
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).split('\n')[0]));
  try{
    await page.addInitScript(() => {
      window.__webkitTraceStarts = 0;
      addEventListener('animationstart', e => {
        if(e.animationName === 'mo-draw') window.__webkitTraceStarts++;
      }, true);
    });
    await page.goto(T + '/alarm/', {waitUntil: 'networkidle', timeout: 20000});
    const drew = await page.evaluate(() => window.__webkitTraceStarts);
    ok(drew >= 1, 'motion(webkit): alarm ink accents stroke-draw on real Safari (starts ' + drew + ')');
    ok(errs.length === 0, 'motion(webkit): no page errors' + (errs.length ? ' — ' + errs[0] : ''));
  }catch(e){ ok(false, 'motion(webkit): alarm loads — ' + String(e).split('\n')[0]); }
  await ctx.close();
}

/* tree B4 (real WebKit): the coarse-pointer sticky-bottom explore bar is
   CSS-only (`@media (pointer:coarse)`), and this file exists precisely
   because Blink-emulated coarse-pointer checks (mobile.mjs, which walks the
   full card-menu → Explore… → slider mechanism) have twice missed a real-
   Safari-only layout break. Engage the same path here and confirm the
   fixed-position bar renders without blowing out the page on the actual
   WebKit engine at phone width. */
if(scope.wants("tree")){
  const ctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  try{
    await page.goto(T + '/tree/', {waitUntil: 'networkidle', timeout: 20000});
    await page.waitForTimeout(900);
    const line = await page.evaluate(() => {
      const row = [...document.querySelectorAll('#preview svg [data-memo-row]')]
        .find(el => /p=/.test(el.textContent || ''));
      return row?.querySelector('[data-menu]')?.dataset.line ?? null;
    });
    ok(line !== null, 'tree (webkit): a numeric memo row exposes its menu-only edit entry');
    if(line !== null){
      const marker = page.locator(`#preview svg [data-menu][data-line="${line}"]`);
      const hit = marker.locator('[data-hit]');
      /* This control may live below the phone fold. Playwright's raw mouse
         coordinate cannot hit an off-viewport box in real WebKit, so settle
         the scroll first — the same gesture a reader makes before tapping. */
      await hit.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const box = await hit.boundingBox();
      if(box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(300);
      const row = page.locator('.eip-pop button', {hasText: 'Explore odds…'}).first();
      ok(await row.count() === 1, 'tree (webkit): the numeric card menu exposes Explore odds…');
      if(await row.count()) await row.click();
      await page.waitForTimeout(300);
    }
    const m = await page.evaluate(path => {
      const de = document.scrollingElement || document.documentElement;
      const bar = document.getElementById('explorebar');
      return {sw: de.scrollWidth, cw: de.clientWidth,
        barVisible: bar ? (getComputedStyle(bar).display !== 'none' && !bar.hidden) : false,
        barFixed: bar ? getComputedStyle(bar).position === 'fixed' : false};
    });
    ok(m.sw - m.cw <= 1, `tree (webkit): the sticky explore bar causes no horizontal overflow (${m.sw} <= ${m.cw})`);
    ok(m.barVisible && m.barFixed, 'tree (webkit): the explore bar engaged via the card menu and is position:fixed on a coarse pointer');
  }catch(e){
    ok(false, 'tree (webkit): sticky explore bar check — ' + String(e).split('\n')[0]);
  }
  await page.close();
  await ctx.close();
}
/* Compressed-hash round-trip on the REAL engine: CompressionStream('deflate-raw')
   support is a distinct question from the API existing (Safari added the API before
   every format string), and Blink emulation proves nothing here. */
if(scope.wants("flow")){
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  try{
    await page.goto(T + '/flow/', {waitUntil: 'networkidle', timeout: 20000});
    const rt = await page.evaluate(async () => {
      const {encodeHash, decodeHash} = await import('/assets/series.js');
      const obj = {v: 1, doc: 'em—dash −3 £4 🚀 webkit'};
      const enc = await encodeHash(obj);
      const back = await decodeHash(enc);
      const legacy = await decodeHash(btoa(unescape(encodeURIComponent(JSON.stringify(obj)))));
      return {z: enc.startsWith('z:'), same: JSON.stringify(back) === JSON.stringify(obj),
        legacySame: JSON.stringify(legacy) === JSON.stringify(obj)};
    });
    ok(rt.z, 'series (webkit): encodeHash emits the z: format');
    ok(rt.same, 'series (webkit): deflate-raw round-trips on the real engine');
    ok(rt.legacySame, 'series (webkit): legacy btoa hashes still decode');
  }catch(e){
    ok(false, 'series (webkit): compressed-hash round-trip — ' + String(e).split('\n')[0]);
  }
  await page.close();
  await ctx.close();
}
/* roadmap what-if on the REAL Safari engine (A6): a bet doc loaded via hash,
   one click on the capsule's data-whatif hit rect, and the chip appears — the
   click-target/pointer-events wiring (style.css gates data-whatif to
   pointer:fine) is exactly the class of thing that renders differently on
   real WebKit than Blink emulation. */
if(scope.wants("roadmap")){
  const ctx = await browser.newContext({...devices['iPhone 13'], hasTouch: false, isMobile: false, reducedMotion: 'reduce'});
  const page = await ctx.newPage();
  try{
    const doc = 'NOW\nCore: Foundation\nNEXT\nCore: Reminders engine [bet: reminders]\n' +
      'Core: Nice UI [if reminders]\nLATER\nCore: Fallback plan [unless reminders]';
    const hash = Buffer.from(doc, 'utf8').toString('base64');
    await page.goto(T + '/roadmap/#' + hash, {waitUntil: 'networkidle', timeout: 20000});
    await page.waitForTimeout(400);
    const wi = page.locator('#preview svg rect[data-whatif]').first();
    /* The conditional card may sit below the iPhone viewport. WebKit's raw
       mouse coordinates do not auto-scroll it into view, so mirror the
       reader's scroll before sending the fine-pointer click. */
    await wi.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const box = await wi.boundingBox();
    ok(!!box, 'roadmap (webkit): what-if hit rect present for the declared bet');
    if(box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(400);
    const chipVisible = await page.evaluate(() => {
      const el = document.getElementById('whatifchip');
      return !!el && !el.hidden && el.textContent.trim().length > 0;
    });
    ok(chipVisible, 'roadmap (webkit): the what-if chip appears after a click on the real Safari engine');
  }catch(e){
    ok(false, 'roadmap (webkit): what-if click — ' + String(e).split('\n')[0]);
  }
  await page.close();
  await ctx.close();
}
if(scope.wants('roadmap')){
  const context=await browser.newContext({...devices['iPhone 13'],reducedMotion:'reduce',colorScheme:'dark'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
    await page.goto(T+'/roadmap/');
    await page.locator('#preview svg').first().waitFor();
    await page.locator('#planner').tap();
    await page.locator('[data-do=audience]').tap();
    await page.locator('[data-do="aud:3"]').tap();
    await page.locator('#chapter [data-chapter-layout=register]').waitFor();
    await page.locator('[data-do=leave]').tap();
    await page.locator('#preview [data-chapter-layout=register]').first().waitFor();
    ok(!errors.length,'roadmap (webkit): planner audience changes settle and return to the editor '+errors.join(', '));
  }catch(error){ok(false,'roadmap (webkit): planner audience change '+error.message.split('\n')[0]);}
  finally{await context.close();}
}
/* A long colour-matrix run can leave WebKit slow to accept a new navigation.
   Reader-first flows need a fresh engine so this suite proves the product
   interaction rather than inheriting that test-runner lifetime cost. */
// The first visit can measure a fallback before the house font is registered.
// Deliberately hold the font until the editable Ripple has painted.
if(scope.wants('paths')){
  const ctx=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'});
  const page=await ctx.newPage();
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  try{
    await page.route('**/assets/fonts/dm-sans-*.woff2',async route=>{await pending;await route.continue()});
    await page.goto(T+'/volvelle/#lantern',{waitUntil:'domcontentloaded'});
    await page.locator('[data-do=edit]').click();
    // Reading and editing both contain the same diagram. The reader can
    // still be visible while the editor module loads, and has no menus.
    const surface=page.locator('.workspace.edit #section2 .paths-ui');
    await surface.locator('svg text').filter({hasText:'Week-four retention'}).first().waitFor();
    release();
    await page.evaluate(async()=>{
      await Promise.all([(await import('/assets/house-font.js')).loadHouseFont(),
        (await import('/assets/chapter-font-loader.js')).loadChapterFonts()]);
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(resolve));
    });
    const result=await surface.evaluate(ui=>{
      const label=[...ui.querySelectorAll('svg text')].find(t=>t.textContent.includes('percentage'));
      const bounds=label?.getBBox();
      const menus=[...ui.querySelectorAll('select')].filter(s=>s.offsetWidth);
      return {fits:!!bounds&&bounds.x+bounds.width<=label.ownerSVGElement.viewBox.baseVal.width,
        targets:menus.length>0&&menus.every(s=>s.offsetHeight>=44)};
    });
    ok(result.fits,'paths (webkit): the Volvelle threshold fits after late font loading');
    ok(result.targets,'paths (webkit): Volvelle menus have full touch targets');
    await page.locator('.dochead [data-do="feedback"]').click();
    const [copy]=await Promise.all([page.waitForEvent('download'),page.locator('[data-do="reviewHTML"]').click()]);
    const file=(await copy.path())+'.html';
    await copy.saveAs(file);
    const reader=await ctx.newPage(),errors=[];
    reader.on('pageerror',error=>errors.push(error.message));
    await ctx.setOffline(true);
    await reader.goto(pathToFileURL(file).href);
    await reader.locator('#section3 .try select').first().selectOption('won');
    // A synchronous redraw in ResizeObserver loops on WebKit when the
    // resized roadmap changes height. Wait for an actual new SVG width.
    const art=reader.locator('#section3 svg').first();
    const width=await art.getAttribute('width');
    await reader.setViewportSize({width:844,height:390});
    await reader.waitForFunction(old=>document.querySelector('#section3 svg')?.getAttribute('width')!==old,width);
    ok(!errors.length&&await reader.locator('#section3 .try li').count()>0,
      'paths (webkit): offline review rotates and keeps the chosen outcome '+errors.join(', '));
  }catch(e){ok(false,'paths (webkit): Volvelle brief — '+String(e).split('\n')[0])}
  finally{release();await ctx.close()}
}
// Observatory keeps source behind an explicit action in both themes on Safari.
for(const theme of ['light','dark']){
  if(!scope.wants('timeline')) continue;
  const ctx=await browser.newContext({...devices['iPhone 13'],colorScheme:theme,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  try{
    await page.goto(T+'/timeline/',{waitUntil:'networkidle'});
    await page.locator('#plot svg').waitFor();
    await page.locator('#stylepicker [data-style=field]').click();
    await page.locator('#preview [data-inspect]').first().click();
    await page.locator('#inspector').waitFor({state:'visible'});
    ok(await page.locator('#inspector').getAttribute('role')==='dialog', 'timeline (webkit '+theme+'): item focus opens a phone dialog');
    await page.getByRole('button',{name:'Close milestone details'}).click();
    await page.getByRole('button',{name:'Edit source',exact:true}).click();
    ok(await page.locator('.cm-content').isVisible(), 'timeline (webkit '+theme+'): Edit source exposes the editor');
  }catch(e){ok(false,'timeline (webkit '+theme+'): Observatory flow — '+String(e).split('\n')[0]);}
  await ctx.close();
}
await browser.close();
browser = await webkit.launch();

/* Reader-first is a fine-pointer arrival state. Safari must agree with Blink on
   its explicit return route and must not turn a shared model into e=0. */
for(const theme of ['light', 'dark']){
  const ctx = await browser.newContext({viewport:{width:1440, height:900}, hasTouch:false, isMobile:false,
    colorScheme:theme, reducedMotion:'reduce'});
  for(const [base, path, name] of [[T, '/proxy/', 'proxy']]){
    if(!scope.wants(name)) continue;
    const page = await ctx.newPage();
    const errs = [], csp = [];
    page.on('pageerror', e => errs.push(String(e).split('\n')[0]));
    page.on('console', m => { if(m.type() === 'error'){ const t = m.text();
      (/Content Security Policy|violates/.test(t) ? csp : errs).push(t.slice(0, 120)); } });
    try{
      /* Service workers can keep Safari's network-idle accounting alive after a
         fully rendered local page. The assertion below is stronger for this flow:
         it waits for the actual reader state and SVG rather than an unrelated
         connection to go quiet. */
      await page.goto(base + path, {waitUntil:'domcontentloaded', timeout:20000});
      await page.getByRole('button',{name:'Report',exact:true}).click();
      await page.locator('#preview svg').waitFor({timeout:7000});
      await page.waitForTimeout(350);
      const arrival = await page.evaluate(() => ({state:document.getElementById('workspace')?.dataset.workspaceView,
        rail:document.querySelector('.rail')?.getBoundingClientRect().width || 0,
        label:document.getElementById('railtab')?.getAttribute('aria-label'), hash:location.hash}));
      ok(arrival.state === 'collapsed' && arrival.rail <= 1 && arrival.label === 'Edit source' && !arrival.hash,
        `${name} (webkit ${theme}): arrives in the reader without a persisted collapse`);
      await page.getByRole('button', {name:'Edit source',exact:true}).click();
      await page.waitForTimeout(350);
      const editor = await page.evaluate(async () => {
        const {readHashState} = await import('/assets/series.js');
        return {focus:document.activeElement?.classList.contains('cm-content'),
          state:document.getElementById('workspace')?.dataset.workspaceView, hash:await readHashState()};
      });
      ok(editor.focus && editor.state === 'expanded' && editor.hash?.e !== 0,
        `${name} (webkit ${theme}): returns focus to source without e=0`);
      ok(errs.length === 0, `${name} (webkit ${theme}): reader has no page errors` + (errs.length ? ' — ' + errs[0] : ''));
      ok(csp.length === 0, `${name} (webkit ${theme}): reader has no CSP violations` + (csp.length ? ' — ' + csp[0] : ''));
    }catch(e){
      ok(false, `${name} (webkit ${theme}): reader flow — ` + String(e).split('\n')[0] + await workerEvidence(ctx, base, path, e));
    }
    await page.close();
  }
  await ctx.close();
}
/* Frequency is Canvas live but exports SVG. Run the real action and native
   image decode in Safari's engine so the two media do not only agree on Blink. */
if(scope.wants("frequency")){
  const ctx = await browser.newContext({viewport:{width:1200, height:820}, reducedMotion:'reduce'});
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).split('\n')[0]));
  try{
    await page.addInitScript(() => {
      const make = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => { window.__frequencyExportBlob = blob; return make(blob); };
    });
    await page.goto(E + '/frequency/', {waitUntil:'networkidle', timeout:20000});
    // These are the actual export controls; stable ids avoid a broad role
    // query accidentally waiting on an off-screen SVG label in Safari.
    await page.locator('#scenes [data-s="stack"]').click();
    await page.locator('details.action-disclosure > summary').click();
    await page.locator('#dlsvg').click();
    const svg = await page.evaluate(() => window.__frequencyExportBlob?.text());
    const decoded = await page.evaluate(async source => new Promise(resolve => {
      const image = new Image(); image.onload = () => resolve(true); image.onerror = () => resolve(false);
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source || '');
    }), svg);
    ok(typeof svg === 'string' && svg.includes('49.65 Hz') && svg.includes('48.8 Hz: demand starts to be cut') && svg.includes('1.80 GW lost') && svg.includes('Containment'),
      'frequency (webkit): SVG action carries the live scene labels');
    ok(decoded, 'frequency (webkit): SVG action natively decodes for PNG export');
    ok(errs.length === 0, 'frequency (webkit): export action has no page errors' + (errs.length ? ' — ' + errs[0] : ''));
  }catch(e){
    ok(false, 'frequency (webkit): export action — ' + String(e).split('\n')[0]);
  }
  await page.close();
  await ctx.close();
}
// Observatory keeps source behind an explicit action in both themes on Safari.
for(const theme of ['light','dark']){
  if(!scope.wants('timeline')) continue;
  const ctx=await browser.newContext({...devices['iPhone 13'],colorScheme:theme,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  try{
    await page.goto(T+'/timeline/',{waitUntil:'networkidle'});
    await page.locator('#plot svg').waitFor();
    await page.locator('#stylepicker [data-style=field]').click();
    await page.locator('#preview [data-inspect]').first().click();
    await page.locator('#inspector').waitFor({state:'visible'});
    ok(await page.locator('#inspector').getAttribute('role')==='dialog', 'timeline (webkit '+theme+'): item focus opens a phone dialog');
    await page.getByRole('button',{name:'Close milestone details'}).click();
    await page.getByRole('button',{name:'Edit source',exact:true}).click();
    ok(await page.locator('.cm-content').isVisible(), 'timeline (webkit '+theme+'): Edit source exposes the editor');
  }catch(e){ok(false,'timeline (webkit '+theme+'): Observatory flow — '+String(e).split('\n')[0]);}
  await ctx.close();
}
await browser.close();
if(SHOTS) console.log('  (shots: ' + SHOTS + ')');
/* As mobile: the per-tool expression rises with the tool list, the absolute is ~90% of
   the 274 measured 2026-08-16. Alone it was 50 against 274 actual — 82% slack. */
scope.report('webkit', {pass, fail, min: Math.max(TOOLS.length * 2, 246)});
