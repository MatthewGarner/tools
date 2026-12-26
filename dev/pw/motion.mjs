import {EXAMPLES as timelineExamples} from '../../timeline/examples.js';
const fieldLink='/timeline/#'+Buffer.from(JSON.stringify({t:timelineExamples[0].src})).toString('base64');
/* Signature-motion behavioral suite — motion ON (the screenshot/edit suites force
   reduced-motion). Proves: meaningful content is readable immediately, the brief
   trace plays when seen, doesn't re-fire on theme, FLIP glides + settles, and
   reduced-motion yields the final frame. Run from dev/pw with a server up
   (BASE knob; energy tools via /energy/<tool>/ on the same base, like smoke). */
import {chromium} from 'playwright';
import {trackErrors, tally} from './_harness.mjs';
import {scopeFor} from './_scope.mjs';
import {whatIfFloatChecks} from './whatif-float.mjs';
const scope = scopeFor('motion.mjs');

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => { scope.checked(); results.push((ok ? 'PASS ' : 'FAIL ') + name); };
const $count = (page, sel) => page.evaluate(s => document.querySelectorAll(s).length, sel);
const hasGo = (page, sel) => page.$eval(sel, el => el.classList.contains('mo-go')).catch(() => false);

async function open(path, opts = {}){
  const page = await browser.newPage(opts);
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    window.__motionProbe = {traceStarts: 0, maxTraceEnvelope: 0};
    addEventListener('animationstart', e => {
      if(e.animationName !== 'mo-draw') return;
      const css = getComputedStyle(e.target);
      window.__motionProbe.traceStarts++;
      window.__motionProbe.maxTraceEnvelope = Math.max(window.__motionProbe.maxTraceEnvelope,
        (parseFloat(css.animationDuration) + parseFloat(css.animationDelay)) * 1000);
    }, true);
  });
  await page.goto(BASE + path, {waitUntil: 'networkidle'});
  return {page, errors};
}
/* scroll a container fully into view + wait for the reveal to play */
async function reveal(page, sel){
  await page.$eval(sel, el => el.scrollIntoView({block: 'center'}));
  await page.waitForFunction(s => document.querySelector(s)?.classList.contains('mo-go'), sel, {timeout: 3000}).catch(() => {});
  await page.waitForTimeout(50);
}

/* ---- draw showcases: the curves draw once the element is in view ---- */
for(const [name, path, container] of [['alarm', '/alarm/', '#distwrap'], ['flow', '/flow/', '#verdictwrap']]){
  if(!scope.wants(name)) continue;
  const {page, errors} = await open(path, {viewport: {width: 1100, height: 700}});
  await reveal(page, container);
  const probe = await page.evaluate(() => window.__motionProbe);
  check(name + ': hero strokes DRAW when in view (animationstart >= 1)', probe.traceStarts >= 1);
  check(name + ': container is playing (.mo-go)', await hasGo(page, container));
  const envelope = probe.maxTraceEnvelope;
  check(name + ': trace envelope is at most 300ms (' + envelope + 'ms)', envelope <= 300);
  await page.waitForTimeout(1300);
  check(name + ': reveal cleans up (no .mo-draw after settle)', await $count(page, container + ' .mo-draw') === 0);
  check(name + ': no console errors', errors.length === 0);
  await page.close();
}

/* ---- A below-the-fold trace waits to animate, while the authored labels and
   verdict remain readable immediately. ---- */
if(scope.wants("flow")){
  const {page, errors} = await open('/flow/', {viewport: {width: 900, height: 480}});   // small → readout below fold
  await page.locator('#verdictwrap polyline.mo-draw').first().waitFor({state: 'attached'});   // drawn, however slow the machine
  await page.waitForTimeout(200);
  check('only-when-seen: flow readout is below the fold at load',
    await page.$eval('#verdictwrap', el => el.getBoundingClientRect().top > innerHeight));
  check('only-when-seen: NOT playing at load (no .mo-go)', !(await hasGo(page, '#verdictwrap')));
  const readable = await page.$eval('#verdictwrap', el => [...el.querySelectorAll('text')]
    .filter(t => t.textContent.trim()).every(t => +getComputedStyle(t).opacity > 0));
  check('first-frame: below-fold labels and verdict are immediately readable', readable);
  const traces = await page.$eval('#verdictwrap', el => {
    const source = el.querySelector('polyline[stroke-width]:not(.mo-draw)');
    const accent = el.querySelector('polyline.mo-draw');
    return {
      sourceVisible: source && parseFloat(getComputedStyle(source).strokeDashoffset || '0') < 0.5,
      accentWaiting: accent && parseFloat(getComputedStyle(accent).strokeDashoffset) > 0.5,
    };
  });
  check('first-frame: the authored trace is immediately visible', traces.sourceVisible);
  check('only-when-seen: only the transient ink accent waits below fold', traces.accentWaiting);
  await reveal(page, '#verdictwrap');
  check('only-when-seen: plays once scrolled fully into view (.mo-go + .mo-draw)',
    (await hasGo(page, '#verdictwrap')) && (await $count(page, '#verdictwrap .mo-draw') >= 1));
  check('only-when-seen: no console errors', errors.length === 0);
  await page.close();
}

/* ---- merit-order: a change glides once to its answer; under reduced motion it lands at once ---- */
if(scope.wants("merit-order")){
  for(const reducedMotion of ['no-preference', 'reduce']){
    const {page, errors} = await open('/energy/merit-order/', {viewport: {width: 1100, height: 820}, reducedMotion});
    await page.waitForFunction(() => document.getElementById('earn').textContent === '£3,405');
    const seen = await page.evaluate(async () => {
      const out = new Set(), end = performance.now() + 1500;
      [...document.querySelectorAll('#scenes .chip')].find(c => c.textContent === '2022 gas crisis').click();
      out.add(document.getElementById('earn').textContent);
      while(performance.now() < end){ await new Promise(r => requestAnimationFrame(r)); out.add(document.getElementById('earn').textContent); }
      return [...out];
    });
    const last = seen.at(-1), pounds = t => Number(t.replace(/[^\d]/g, ''));
    if(reducedMotion === 'reduce')
      check('merit-order (reduced motion): the answer lands at once (' + seen.join(', ') + ')', seen.filter(v => v !== '£3,405').length === 1 && pounds(last) > 15000);
    else
      check('merit-order: the headline glides through the change and settles (' + seen.length + ' values, ends ' + last + ')', seen.length >= 4 && pounds(last) > 15000);
    check('merit-order (' + reducedMotion + '): no console errors', errors.length === 0);
    await page.close();
  }
}

/* ---- cycles: a change glides once to its answer; under reduced motion it lands at once ---- */
if(scope.wants("cycles")){
  for(const reducedMotion of ['no-preference', 'reduce']){
    const {page, errors} = await open('/energy/cycles/', {viewport: {width: 1100, height: 820}, reducedMotion});
    await page.waitForFunction(() => document.getElementById('price').textContent === '£26');
    const seen = await page.evaluate(async () => {
      const out = new Set(), end = performance.now() + 1500;
      [...document.querySelectorAll('#scenes .chip')].find(c => c.textContent === 'One cycle a day').click();
      out.add(document.getElementById('price').textContent);
      while(performance.now() < end){ await new Promise(r => requestAnimationFrame(r)); out.add(document.getElementById('price').textContent); }
      return [...out];
    });
    const last = seen.at(-1);
    if(reducedMotion === 'reduce')
      check('cycles (reduced motion): the answer lands at once (' + seen.join(', ') + ')', seen.filter(v => v !== '£26').length === 1 && last === '£5');
    else
      check('cycles: the price glides through the change and settles (' + seen.length + ' values, ends ' + last + ')', seen.length >= 4 && last === '£5');
    check('cycles (' + reducedMotion + '): no console errors', errors.length === 0);
    await page.close();
  }
}

/* ---- risk: a change glides once to its answer; under reduced motion it lands at once ---- */
if(scope.wants("risk")){
  for(const reducedMotion of ['no-preference', 'reduce']){
    const {page, errors} = await open('/energy/risk/', {viewport: {width: 1100, height: 820}, reducedMotion});
    await page.waitForFunction(() => document.getElementById('you').textContent === '£80k');
    const seen = await page.evaluate(async () => {
      const out = new Set(), end = performance.now() + 1500;
      [...document.querySelectorAll('#scenes .chip')].find(c => c.textContent === 'Fixed toll').click();
      out.add(document.getElementById('you').textContent);
      while(performance.now() < end){ await new Promise(r => requestAnimationFrame(r)); out.add(document.getElementById('you').textContent); }
      return [...out];
    });
    const last = seen.at(-1);
    if(reducedMotion === 'reduce')
      check('risk (reduced motion): the answer lands at once (' + seen.join(', ') + ')', seen.filter(v => v !== '£80k').length === 1 && last === '£95k');
    else
      check('risk: what you get glides through the change and settles (' + seen.length + ' values, ends ' + last + ')', seen.length >= 4 && last === '£95k');
    check('risk (' + reducedMotion + '): no console errors', errors.length === 0);
    await page.close();
  }
}

/* ---- timeline: immediate first paint + NO re-reveal on theme toggle ---- */
if(scope.wants("timeline")){
  const {page, errors} = await open(fieldLink, {viewport: {width: 1200, height: 820}});
  await reveal(page, '#preview');
  await page.waitForTimeout(1300);
  await page.evaluate(() => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; });
  await page.waitForTimeout(120);
  check('timeline: theme toggle does NOT re-reveal (.mo-draw stays 0)', await $count(page, '#preview .mo-draw') === 0);
  check('timeline: no console errors', errors.length === 0);
  await page.close();
}

/* ---- reduced-motion yields the final frame (a11y + screenshot determinism) ---- */
if(scope.wants("alarm")){
  const {page, errors} = await open('/alarm/', {reducedMotion: 'reduce'});
  await page.waitForTimeout(120);
  check('reduced-motion: no reveal classes ever', await $count(page, '#distwrap .mo-draw') === 0);
  const opaque = await page.evaluate(() => [...document.querySelectorAll('#distwrap path[fill="none"][stroke]')]
    .every(p => getComputedStyle(p).opacity === '1' && (getComputedStyle(p).strokeDasharray === 'none' || !getComputedStyle(p).strokeDasharray)));
  check('reduced-motion: curves render at full opacity, undashed (final frame)', opaque);
  check('reduced-motion: no console errors', errors.length === 0);
  await page.close();
}

const ROLLOUT = [
  ['tree', '/tree/', '#preview', true], ['why', '/why/', '#preview', true],
  ['roadmap', '/roadmap/', '#preview', false], ['map', '/map/', '#preview', false],
  ['bets', '/bets/', '#preview', false], ['gauge', '/gauge/', '#preview', false],
  ['wardley', '/wardley/', '#preview', false],
];

/* ---- rollout: every tool settles to its authored state ----
   draw tools (tree/why) trace briefly; all other content is immediate; no errors.
   (energy tools reached via /energy/<tool>/ on the same base, like smoke.) */
for(const [tool, path, container, draws] of ROLLOUT){
  if(!scope.wants(tool)) continue;
  const {page, errors} = await open(path, {viewport: {width: 1200, height: 800}});
  await page.$eval(container, el => el.scrollIntoView({block: 'center'})).catch(() => {});
  await page.waitForFunction(s => document.querySelector(s)?.classList.contains('mo-go'), container, {timeout: 3000}).catch(() => {});
  if(draws) check(tool + ': draws hero strokes in view (animationstart >= 1)',
    await page.evaluate(() => window.__motionProbe.traceStarts >= 1));
  check(tool + ': reveal plays in view (.mo-go)', await hasGo(page, container));
  await page.waitForTimeout(1100);
  // no meaningful top-level SVG child is stuck at opacity 0 (a reveal that
  // never completed). Roadmap's deliberately dormant add controls are quiet
  // until hover/focus, so they are not part of the rendered reading artifact.
  const stuck = await page.evaluate(s => { const svg = document.querySelector(s + ' svg');
    return svg ? [...svg.children].filter(e => !e.matches('[data-add-control]') && +getComputedStyle(e).opacity < 0.01).length : 0; }, container);
  check(tool + ': nothing stuck hidden after settle', stuck === 0);
  check(tool + ': no console errors', errors.length === 0);
  await page.close();
}

/* ---- THE anti-stranding guarantee (the 2026-07-13 blank-board bug) ----
   A reveal that is gated on "fully in view" strands content forever when the
   element can never satisfy the gate: map/gauge sit below the fold on a laptop,
   roadmap/why/wardley/bets do on a phone — all four shipped blank at opacity 0.
   So, for every tool, at desktop AND phone:
     (1) on load, with NO scrolling, a container the user can see is never blank;
     (2) scrolling it to the top of the viewport (what a user actually does —
         not the scrollIntoView({block:'center'}) above, which manufactures the
         one geometry the old gate accepted) always reveals it.
   A container fully BELOW the fold at load must still stay pre-hidden: that's
   the "only-when-seen" promise, asserted for flow above. */
/* Anything still wearing a trace class is unfinished. Opacity is retained here as
   a regression guard against meaningful groups ever becoming hidden again. No SVG
   at all counts as a failure, not a pass. */
const hiddenKids = (page, sel) => page.evaluate(s => {
  const svg = document.querySelector(s + ' svg');
  if(!svg) return -1;
  const dark = [...svg.children].filter(e => !e.matches('[data-add-control]') && +getComputedStyle(e).opacity < 0.01).length;
  return dark + svg.querySelectorAll('.mo-draw').length;
}, sel);
const onScreen = (page, sel) => page.$eval(sel, el => {
  const r = el.getBoundingClientRect();
  return r.top < innerHeight && r.bottom > 0 && r.height > 0;
}).catch(() => false);
/* Wait for the trace to SETTLE, never a fixed sleep: motion.js strips .mo-draw on
   animationend, so "no classes left" is the one true done signal — and
   a stranded reveal keeps its classes (paused) forever, so this times out and the
   opacity assertion below catches it. A fixed wait races the stagger under load. */
const settle = (page, sel) => page.waitForFunction(
  s => !document.querySelector(`${s} .mo-draw`), sel, {timeout: 4000}).catch(() => {});
/* a pane can still be a placeholder when we look — wait for a diagram to exist before judging it */
const drawn = (page, sel) => page.waitForSelector(`${sel} svg`, {timeout: 8000}).catch(() => {});

let onLoadChecks = 0;
for(const [label, viewport] of [
  ['desktop', {width: 1440, height: 900}],
  ['short', {width: 1100, height: 520}],      // a half-height window: the board can't fit the fold, and
                                              // it lands only ~half of ITSELF on screen — yet half the
                                              // SCREEN is board, so it must still reveal (it didn't)
  ['phone', {width: 390, height: 844}],
]){
  for(const [tool, path, container] of ROLLOUT){
    if(!scope.wants(tool)) continue;
    const {page, errors} = await open(path, {viewport});
    await drawn(page, container);
    await settle(page, container);                          // no scrolling at all
    // A focused subset may honestly start below the fold in every viewport.
    // Positive geometry guards selector rot without inventing a subset count floor.
    if(scope.focused) check(`${label} ${tool}: initial container has measurable geometry`,
      await page.$eval(container, el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).catch(() => false));
    if(await onScreen(page, container)){
      onLoadChecks++;
      check(`${label} ${tool}: visible on load ⇒ not blank (no scroll)`, await hiddenKids(page, container) === 0);
    }
    await page.$eval(container, el => el.scrollIntoView({block: 'start'})).catch(() => {});
    await settle(page, container);
    check(`${label} ${tool}: scrolling to it always reveals (never stranded)`, await hiddenKids(page, container) === 0);
    check(`${label} ${tool}: no console errors`, errors.length === 0);
    await page.close();
  }
}
/* onScreen() skips the load check for a container below the fold — fine, but if a
   selector ever rots, EVERY load check would skip and the suite would go green on
   nothing. Pin that the checks actually ran. */
scope.unscoped();
if(!scope.focused) check(`anti-stranding: the visible-on-load check actually ran (${onLoadChecks} times)`, onLoadChecks >= 12);

/* --- Field first paint: a forecast is a calibrated instrument, so authored timing
   facts must be there immediately. Unlike the retired chart, Field has no decorative
   verdict figure to animate: its semantic root and every item are the contract. */
if(scope.wants("timeline")){
  const {page, errors} = await open(fieldLink, {viewport: {width: 1440, height: 900}});
  const field = page.locator('#preview svg[data-field="timeline"]');
  await field.waitFor({state: 'visible', timeout: 8000});
  await settle(page, '#preview');
  const facts = await page.locator('#preview [data-field-item]').count();
  const readable = await page.locator('#preview [data-field-item]').evaluateAll(items =>
    items.length > 0 && items.every(item => {
      const label = item.querySelector('text');
      const box = label && label.getBoundingClientRect();
      return getComputedStyle(item).opacity === '1' && !!label?.textContent.trim() &&
        !!box && box.width > 0 && box.height > 0;
    }));
  check('Field first-paint: the forecast root and its authored timing rows are present', facts > 0);
  check('Field first-paint: every timing row has readable rendered text after the renderer settles', readable);
  check('Field first-paint: no console errors', errors.length === 0);
  await page.close();
}

/* ---- roadmap what-if: a world flip cross-fades like a view switch (shared motion.js 'fade'): the old picture is
   copied onto <body> as .mo-ghost and fades out over the new one, every time. Nothing is positioned or re-keyed — the
   cards do not move. A MutationObserver watching for that copy appearing is the signal the cross-fade ran.
   prefers-reduced-motion -> motionStill() makes no copy at all, so the same probe must stay silent there (hard cut). ---- */
if(scope.wants("roadmap")){
  const doc = 'NOW\nCore: Foundation\nNEXT\nCore: Reminders engine [bet: reminders]\n' +
    'Core: Nice UI [if reminders]\nLATER\nCore: Fallback plan [unless reminders]';
  const hash = Buffer.from(doc, 'utf8').toString('base64');

  const {page, errors} = await open('/roadmap/#' + hash, {viewport: {width: 1200, height: 800}});
  await page.addInitScript(() => {
    window.__wifProbe = {crossFadeSeen: false};
    new MutationObserver(muts => {
      for(const m of muts) for(const n of m.addedNodes)
        if(n.classList && n.classList.contains('mo-ghost')) window.__wifProbe.crossFadeSeen = true;
    }).observe(document, {subtree: true, childList: true});
  });
  await page.reload({waitUntil: 'networkidle'});   // re-navigate so the init script is armed before app.js boots
  await page.waitForTimeout(300);
  const wi = page.locator('#preview svg rect[data-whatif]').first();
  check('what-if: hit rect present for the declared bet', await wi.count() === 1);
  const box = await wi.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const seen = await page.waitForFunction(() => window.__wifProbe.crossFadeSeen, {timeout: 1000})
    .then(() => true).catch(() => false);
  check('what-if: the shared view cross-fade runs on a world flip (the old picture is laid over the new one and fades out)', seen);
  check('what-if: chip announces the previewed world', !(await page.locator('#whatifchip').isHidden()));
  check('what-if: no console errors', errors.length === 0);
  await page.close();
}
if(scope.wants("roadmap")){
  const doc = 'NOW\nCore: Foundation\nNEXT\nCore: Reminders engine [bet: reminders]\n' +
    'Core: Nice UI [if reminders]\nLATER\nCore: Fallback plan [unless reminders]';
  const hash = Buffer.from(doc, 'utf8').toString('base64');

  const {page, errors} = await open('/roadmap/#' + hash, {viewport: {width: 1200, height: 800}, reducedMotion: 'reduce'});
  await page.addInitScript(() => {
    window.__wifProbe = {crossFadeSeen: false};
    new MutationObserver(muts => {
      for(const m of muts) for(const n of m.addedNodes)
        if(n.classList && n.classList.contains('mo-ghost')) window.__wifProbe.crossFadeSeen = true;
    }).observe(document, {subtree: true, childList: true});
  });
  await page.reload({waitUntil: 'networkidle'});
  await page.waitForTimeout(300);
  const wi = page.locator('#preview svg rect[data-whatif]').first();
  const box = await wi.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(500);   // well past the two-rAF window a motion-on flip would use
  const seen = await page.evaluate(() => window.__wifProbe.crossFadeSeen);
  check('what-if reduced-motion: hard cut — no cross-fade copy is made', !seen);
  check('what-if reduced-motion: the state still changes (chip announces the previewed world)',
    !(await page.locator('#whatifchip').isHidden()));
  check('what-if reduced-motion: no console errors', errors.length === 0);
  await page.close();
}

/* ---- roadmap what-if line: floats at the bottom of the viewport (nothing moves), enters once with motion, never with reduced motion ---- */
if(scope.wants("roadmap")){
  for(const [style, viewport, mobile] of [['focus', {width: 390, height: 844}, true], ['board', {width: 1280, height: 900}, false]])
    for(const reduced of [false, true]){
      const page = await browser.newPage({viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference'});
      const errors = trackErrors(page);
      for(const [name, ok] of await whatIfFloatChecks(page, BASE, {style, reduced, label: 'what-if line, ' + style + ' ' + viewport.width + 'px' + (reduced ? ' reduced motion' : '')})) check(name, ok);
      check('what-if line: no console errors', errors.length === 0);
      await page.close();
    }
}
/* ---- roadmap Spotlight on a phone: a group's rule that turns live DRAWS itself (roadmap/zone-motion.js, Web Animations on the real
   line, over a dashed underlay), only when it is on screen at that moment, and leaves the DOM exactly the painted SVG afterwards. Nothing else moves.
   The first doc gives every item a lane so the rows' facts are alike in every world; the second is tall, so a rule can sit below the fold. ---- */
const spotlightDoc = body => '/roadmap/#' + Buffer.from('style: focus\nNOW\nCore: Foundation\nCore: Reminders engine [bet: reminders]\nNEXT\n' + body, 'utf8').toString('base64');
const spotlightHash = spotlightDoc('Core: Nice UI [if reminders]\nCore: Fallback plan [unless reminders]');
const tallHash = spotlightDoc(Array.from({length: 9}, (_, i) => 'Core: Gain number ' + (i + 1) + ' [if reminders]').join('\n') + '\nCore: Fallback plan [unless reminders]');
const labels = '#preview svg rect[data-whatif][data-zone]';
const spotlightState = page => page.evaluate(() => ({
  rows: [...document.querySelectorAll('#preview svg g[data-key]')].map(g => g.dataset.key + '@' + Math.round(g.getBoundingClientRect().top + scrollY)),
  scrollY, height: document.querySelector('#preview svg').getAttribute('height'),
  rules: [...document.querySelectorAll('#preview svg [data-zone-rule]')].map(r => r.dataset.zone + '=' + r.dataset.zoneRule),
}));
/* the picture is its painted SVG again: no underlay, no inline dash style on a rule, nothing animating on one */
const settled = page => page.evaluate(() => !document.querySelector('#preview .zone-under') &&
  [...document.querySelectorAll('#preview svg [data-zone-rule]')].every(r => !(r.getAttribute('style') || '').includes('stroke-dasharray') && r.getAnimations().length === 0));
const drawing = page => page.waitForFunction(() => {
  const live = document.querySelector('#preview svg [data-zone-rule="live"]');
  return live && live.getAnimations().some(a => a.effect.getKeyframes().some(k => 'strokeDashoffset' in k)) && document.querySelector('#preview .zone-under');
}, null, {polling: 'raf', timeout: 1500}).then(() => true).catch(() => false);
if(scope.wants("roadmap")){
  const {page, errors} = await open(spotlightHash, {viewport: {width: 390, height: 844}});
  await page.waitForSelector('#preview svg[data-focus-layout="phone"] [data-zone-rule]', {state: 'attached'});
  check('spotlight what-if: the groups carry a label hit rect', await $count(page, labels) === 2);
  // Leave room for the chip. whatif-float covers the intentional scroll when the chip would cover the label.
  await page.locator(labels).first().evaluate(el => el.scrollIntoView({block: 'center', behavior: 'instant'}));
  const before = await spotlightState(page);
  check('spotlight what-if: both rules start open, and nothing animates at rest', before.rules.length === 2 && before.rules.every(r => r.endsWith('=open')) && await settled(page));
  await page.locator(labels).first().click();
  check('spotlight what-if: the live rule draws (a stroke-dashoffset animation) over a dashed underlay', await drawing(page));
  await page.waitForTimeout(500);
  check('spotlight what-if: 500ms later the DOM is the painted SVG again', await settled(page));
  const won = await spotlightState(page);
  check('spotlight what-if: nothing moves (rows, scroll, height)', JSON.stringify([won.rows, won.scrollY, won.height]) === JSON.stringify([before.rows, before.scrollY, before.height]));
  check('spotlight what-if: the if rule is live, the unless rule dropped', won.rules.join() === 'reminders|if=live,reminders|unless=dropped');
  await page.locator(labels).nth(1).click();       // won -> lost, then at once lost -> open: mid-draw flips leave nothing behind
  await page.locator(labels).nth(1).click();
  await page.waitForTimeout(500);
  const open_ = await spotlightState(page);
  check('spotlight what-if: flips mid-draw leave the DOM clean, back at open, nothing moved',
    await settled(page) && open_.rules.every(r => r.endsWith('=open')) && JSON.stringify([open_.rows, open_.height]) === JSON.stringify([before.rows, before.height]));
  /* keyboard: Enter on each kind of rect (the bet's own tag, then each group label) returns focus to that same rect */
  const where = el => [el.tagName, el.getAttribute('x'), el.getAttribute('y'), el.getAttribute('data-zone') || ''].join('|');
  for(const index of [0, 1, 2]){
    const rect = page.locator('#preview svg rect[data-whatif]').nth(index);
    await rect.focus();
    const was = await rect.evaluate(where);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#preview svg [data-zone-rule]:not([data-zone-rule="open"])'), null, {timeout: 1000}).catch(() => {});
    await page.waitForTimeout(100);
    check('spotlight what-if: Enter on rect ' + index + ' returns focus to the same rect', await page.evaluate(`(${where})(document.activeElement)`) === was);
    await page.keyboard.press('Enter'); if(index === 0) await page.keyboard.press('Enter'); await page.waitForTimeout(100);   // back to open for the next (a label clears on its second press, the bet's tag cycles)
  }
  await page.locator(labels).nth(1).click();
  await page.waitForTimeout(100);
  check('spotlight what-if: a click leaves no focus on the picture', await page.evaluate(() => !document.activeElement?.closest('#preview svg')));
  check('spotlight what-if: no console errors', errors.length === 0);
  await page.close();
}
if(scope.wants("roadmap")){
  const {page, errors} = await open(tallHash, {viewport: {width: 390, height: 844}});
  await page.waitForSelector('#preview svg[data-focus-layout="phone"] [data-zone-rule]', {state: 'attached'});
  await page.locator(labels).first().scrollIntoViewIfNeeded();
  await page.locator(labels).nth(1).dispatchEvent('click');      // the unless rule goes live, a screen or more below, and the page does not scroll to it
  await page.waitForTimeout(300);
  const offscreen = () => page.evaluate(() => { const r = document.querySelector('#preview svg [data-zone-rule="live"]'); return !!r && r.getBoundingClientRect().top > innerHeight && r.getAnimations().length === 0 && !document.querySelector('#preview .zone-under') && !r.hasAttribute('style') && !r.hasAttribute('stroke-dasharray'); });
  check('spotlight what-if: a rule off screen when its bet is previewed is left as painted (no animation, no underlay, no style)', await offscreen());
  await page.evaluate(() => document.querySelector('#preview svg [data-zone-rule="live"]').scrollIntoView({block: 'center'}));
  await page.waitForTimeout(300);
  check('spotlight what-if: scrolled to, it is solid and still does not animate', await settled(page) && await page.evaluate(() => { const r = document.querySelector('#preview svg [data-zone-rule="live"]'); return !r.hasAttribute('stroke-dasharray') && r.getAttribute('stroke-width') === '2'; }));
  check('spotlight what-if (tall): no console errors', errors.length === 0);
  await page.close();
}
if(scope.wants("roadmap")){
  const {page, errors} = await open(spotlightHash, {viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
  await page.waitForSelector('#preview svg[data-focus-layout="phone"] [data-zone-rule]', {state: 'attached'});
  await page.evaluate(() => {
    window.__underSeen = false;
    new MutationObserver(muts => { for(const m of muts) for(const n of m.addedNodes) if(n.classList && n.classList.contains('zone-under')) window.__underSeen = true; })
      .observe(document.getElementById('preview'), {subtree: true, childList: true});
  });
  await page.locator(labels).first().scrollIntoViewIfNeeded();
  await page.locator(labels).first().click();
  await page.waitForTimeout(500);
  check('spotlight what-if reduced-motion: no underlay and no animation is ever made', !(await page.evaluate(() => window.__underSeen)) && await settled(page));
  check('spotlight what-if reduced-motion: the rule state is still right', (await spotlightState(page)).rules.join() === 'reminders|if=live,reminders|unless=dropped');
  check('spotlight what-if reduced-motion: no console errors', errors.length === 0);
  await page.close();
}

/* What a page paints, frame by frame, while `act` runs. `read` runs in the page and returns one frame's reading. */
async function frames(page, read, act, ms = 900){
  await page.evaluate(source => {
    const read = (0, eval)('(' + source + ')'), out = [];
    let on = true;
    const tick = () => { if(!on) return; out.push(read()); requestAnimationFrame(tick); };
    tick();
    window.__framesDone = () => { on = false; out.push(read()); return out; };
  }, read.toString());
  await act();
  await page.waitForTimeout(ms);   // the motion's own length, with room: elapsed time is the contract here
  return page.evaluate(() => window.__framesDone());
}

/* ---- pairwise ranking: a choice glides the rows, tints the chosen one and grows the bar ---- */
if(scope.wants('duel')) for(const reducedMotion of ['no-preference', 'reduce']){
  const {page, errors} = await open('/duel/', {viewport: {width: 390, height: 844}, reducedMotion});
  await page.click('#start');
  for(let i = 0; i < 4; i++) await page.locator('.pickcard').first().click();
  await page.waitForFunction(() => !document.querySelector('#main').getAnimations({subtree: true}).length);
  const read = () => ({
    top: Math.round(new DOMMatrix(getComputedStyle([...document.querySelectorAll('.orow')].at(-1)).transform).f),
    bar: document.querySelector('.pfill').getBoundingClientRect().width, tinted: document.querySelector('.orow.chosen .olabel')?.textContent || ''});
  const chosen = await page.locator('.pickcard .cname').nth(1).textContent();
  const seen = await frames(page, read, () => page.locator('.pickcard').nth(1).click(), 1800), last = seen.at(-1);
  if(reducedMotion === 'reduce') check('duel (reduced motion): rows and bar land at once, with no tint', seen.every(f => f.top === 0 && !f.tinted) && new Set(seen.map(f => f.bar)).size === 2);
  else{
    check('duel: the option it beat drops to its new row', seen.some(f => f.top < -20));
    check('duel: only the chosen option is tinted', seen.some(f => f.tinted === chosen) && seen.every(f => !f.tinted || f.tinted === chosen));
    check('duel: the progress bar grows through the change', seen.some(f => f.bar > seen[0].bar + 1 && f.bar < last.bar - 1));
    check('duel: it settles with nothing left over', last.top === 0 && !last.tinted);
  }
  const placed = await page.evaluate(() => { const last = [...document.querySelectorAll('.orow')].at(-1).getBoundingClientRect(); return scrollY === 0 && last.bottom <= innerHeight; });
  check('duel (' + reducedMotion + '): on a phone the pair and the whole order share the screen', placed);
  check('duel (' + reducedMotion + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- wardley: a changed stage goes sideways, then the map settles; a drop never springs back ---- */
if(scope.wants('wardley')) for(const reducedMotion of ['no-preference', 'reduce']){
  const {page, errors} = await open('/wardley/', {viewport: {width: 1280, height: 900}, reducedMotion});
  await page.waitForSelector('#preview [data-name="Recommendations"] circle');
  const read = () => {
    const at = name => document.querySelector('#preview [data-name="' + name + '"] circle').getBoundingClientRect();
    const part = at('Recommendations'), below = at('Catalogue DB');
    const pin = document.querySelector('#preview [data-name="Recommendations"] circle'), id = pin.parentNode.dataset.strategicNode;
    /* where each line that leads to the part ends, against the middle of the part, in screen pixels */
    const joined = [...document.querySelectorAll('#preview path.edge')].filter(p => p.dataset.to === id).every(p => {
      const end = p.getPointAtLength(p.getTotalLength()).matrixTransform(p.getScreenCTM());
      return Math.hypot(end.x - (part.x + part.width / 2), end.y - (part.y + part.height / 2)) < 1.5;
    });
    return {x: part.x, y: below.y - document.querySelector('#preview g[data-wardley-strategic-field]').getCTM().f, joined, held: document.querySelectorAll('[data-strategic-edit-pair][transform]').length};
  };
  const seen = await frames(page, read, () => page.locator('[aria-label="Cycle evolution stage: Recommendations"]').dispatchEvent('click'), 1400);
  const first = seen[0], last = seen.at(-1);
  check('wardley (' + reducedMotion + '): the stage change moves the part and the map below it', last.x > first.x + 100 && last.y > first.y + 10);
  if(reducedMotion === 'reduce') check('wardley (reduced motion): it lands at once', new Set(seen.map(f => f.x)).size === 2 && seen.every(f => !f.held));
  else{
    const between = seen.filter(f => f.x > first.x + 5 && f.x < last.x - 5);
    check('wardley: the part slides (' + between.length + ' frames between)', between.length >= 2);
    check('wardley: the rest waits until the part has nearly arrived', seen.filter(f => f.x < first.x + (last.x - first.x) * .8).every(f => Math.abs(f.y - first.y) < 1) && seen.some(f => f.y > first.y + 2 && f.y < last.y - 2));
    check('wardley: the lines stay joined to the part they lead to', between.every(f => f.joined));
  }
  check('wardley (' + reducedMotion + '): the drawing is left as authored', last.held === 0);
  if(reducedMotion !== 'reduce'){
    const pin = page.locator('#preview [data-name="Library"] circle'), box = await pin.boundingBox(), y = box.y + box.height / 2, x = box.x + box.width / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 60, y, {steps: 3}); await page.mouse.move(x - 150, y, {steps: 3});
    const dropped = await frames(page, () => document.querySelector('#preview [data-name="Library"] circle').getBoundingClientRect().x, () => page.mouse.up(), 700);
    check('wardley: a dropped part stays where it was dropped', dropped.every(at => at < box.x - 120));
  }
  check('wardley (' + reducedMotion + '): no console errors', errors.length === 0);
  await page.close();
}
if(scope.wants('wardley')){
  const {page, errors} = await open('/wardley/', {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
  const track = page.locator('#preview [data-name="Library"] [data-track]');
  await track.scrollIntoViewIfNeeded();
  const box = await track.boundingBox();
  const seen = await frames(page, () => +document.querySelector('#preview [data-name="Library"] [data-dot]').getAttribute('cx'), () => page.touchscreen.tap(box.x + box.width * .2, box.y + 22));
  check('wardley (phone): a tapped dot slides along its line', seen.some(cx => cx < seen[0] - 5 && cx > seen.at(-1) + 5) && seen.at(-1) < seen[0] - 100);
  check('wardley (phone): no console errors', errors.length === 0);
  await page.close();
}

/* ---- signal vs noise: the verdict comes into view and the decline is drawn once ---- */
if(scope.wants('signal-vs-noise')) for(const reducedMotion of ['no-preference', 'reduce']){
  const {page, errors} = await open('/signal-vs-noise/', {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, reducedMotion});
  while(!/verdict/i.test(await page.locator('#next').textContent())) await page.locator('#next').tap();
  const read = () => ({undrawn: Math.max(0, ...[...document.querySelectorAll('#stage polyline')].map(l => parseFloat(l.style.strokeDashoffset) || 0)),
    lines: document.querySelectorAll('#stage polyline').length, said: !!document.querySelector('#stage .vfig'), red: [...document.querySelectorAll('#stage text')].some(t => t.textContent === 'The decline is a signal')});
  const seen = (await frames(page, read, () => page.locator('#next').tap(), 1700)).filter(f => f.said), last = seen.at(-1);
  if(reducedMotion === 'reduce') check('signal (reduced motion): the finished chart lands at once', seen.length > 0 && seen.every(f => !f.undrawn && f.lines === 6));
  else{
    check('signal: the decline is drawn', new Set(seen.map(f => Math.round(f.undrawn))).size >= 4);
    check('signal: every line and note is on the chart from the first frame', seen.every(f => f.red && f.lines >= 6) && seen.filter(f => f.undrawn).every(f => f.lines === 7));
  }
  check('signal (' + reducedMotion + '): the drawing is left as authored', last.lines === 6 && await page.evaluate(() => !document.querySelector('#stage svg :is(polyline, circle)[style]:not([style=""])')));
  check('signal (' + reducedMotion + '): a phone lands on the verdict', await page.evaluate(() => { const r = document.querySelector('#stage .vfig').getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight / 2; }));
  check('signal (' + reducedMotion + '): no console errors', errors.length === 0);
  await page.close();
}

/* an edit made in the source, as one change */
const edit = (page, from, to) => page.evaluate(([from, to]) => {
  const node = document.querySelector('.cm-content'), view = (node.cmTile || node.cmView).view, at = view.state.doc.toString().indexOf(from);
  if(at < 0) throw new Error('not in the source: ' + from);
  view.dispatch({changes: {from: at, to: at + from.length, insert: to}});
}, [from, to]);
/* nothing a change draws may outlast it */
const traces = page => page.evaluate(() => document.querySelectorAll('#preview svg :is([style*="color-mix"], [style*="dash"], [style*="visibility"], [transform^="translate"])').length);

/* ---- decision tree: values slide, then the colour moves to the new best route; a card off screen waits for its reader ---- */
if(scope.wants('tree')) for(const [name, opts] of [['computer', {viewport: {width: 1280, height: 900}}], ['phone', {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}], ['reduced motion', {viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'}]]){
  const {page, errors} = await open('/tree/', opts);
  await page.waitForFunction(() => /Submit bid/.test(document.querySelector('#preview [data-verdict]')?.textContent));
  await page.waitForTimeout(700);
  check('tree (' + name + '): the first drawing does not move', await traces(page) === 0);
  if(name === 'phone') await page.locator('#preview [data-memo-row]').first().evaluate(el => scrollTo(0, scrollY + el.getBoundingClientRect().top - 780));   // only the first card is on screen
  const read = () => { const all = [...document.querySelectorAll('#preview [data-tree-node], #preview [data-memo-row]')], mark = el => el?.querySelector('[data-value-strip] circle');
    return {first: +mark(all[0])?.getAttribute('cx'), rail: getComputedStyle(all.at(-1).querySelector('line[stroke-width="3"]')).stroke, chosen: /Choose No bid/.test(document.querySelector('#preview [data-verdict]').textContent),
      route: Math.max(0, ...[...document.querySelectorAll('#preview [data-tree-edge]')].map(e => parseFloat(e.style.strokeDashoffset) || 0)), waiting: all.at(-1).querySelector(':scope > rect').style.stroke || all.at(-1).querySelector('line[stroke-width="3"]').style.stroke}; };
  const seen = await frames(page, read, () => edit(page, '-150k', '-3M'), 2600), after = seen.filter(f => f.chosen), last = seen.at(-1);
  check('tree (' + name + '): the choice changes', after.length > 0);
  if(name === 'reduced motion') check('tree (reduced motion): it lands at once', new Set(after.map(f => f.first)).size === 1 && after.every(f => !f.route && !f.waiting));
  else check('tree (' + name + '): the expected value slides', new Set(seen.map(f => f.first)).size >= 5);
  if(name === 'computer'){
    check('tree: the new route is drawn from the decision outwards', new Set(after.map(f => Math.round(f.route))).size >= 4 && last.route === 0);
    check('tree: the values move before the colour does', after.filter(f => f.first !== last.first).every(f => !f.route || f.route === Math.max(...after.map(g => g.route))));
  }
  if(name === 'phone'){
    check('tree (phone): a card below the screen waits', !!last.waiting);
    const reached = await frames(page, read, () => page.evaluate(() => [...document.querySelectorAll('#preview [data-memo-row]')].at(-1).scrollIntoView({block: 'center'})), 1500);
    check('tree (phone): it changes when the reader gets to it', new Set(reached.map(f => f.rail)).size >= 4 && !reached.at(-1).waiting);
    await page.evaluate(() => document.querySelector('#preview').scrollIntoView()); await page.waitForTimeout(300);
    for(let i = 0; i < 6; i++){ await page.evaluate(i => document.querySelectorAll('#preview [data-memo-row]')[i]?.scrollIntoView({block: 'center'}), i); await page.waitForTimeout(150); }
    await page.waitForTimeout(900);
  }
  check('tree (' + name + '): the drawing is left as authored', await traces(page) === 0);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.waitForTimeout(300);
  check('tree (' + name + '): a theme change moves nothing', await traces(page) === 0);
  check('tree (' + name + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- assumption map: a changed place glides, a drop stays where the hand left it ---- */
if(scope.wants('map')) for(const [name, opts] of [['computer', {viewport: {width: 1280, height: 900}}], ['phone', {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}], ['reduced motion', {viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'}]]){
  const {page, errors} = await open('/map/', opts);
  await page.waitForSelector('#preview [data-plane]');
  await page.locator('#preview [data-plane]').evaluate(el => el.scrollIntoView({block: 'center'}));
  /* the fifth item, "Readers pay for clubs": its mark, and how far its words are from it */
  const read = () => { const marks = [...document.querySelectorAll('#preview rect[transform*="rotate(45"]')], words = document.querySelector('#preview g[data-geometry][data-line="7"] text') || [...document.querySelectorAll('#preview svg > text')].find(t => t.textContent === '5');
    const a = marks[4].getBoundingClientRect(), b = words.getBoundingClientRect();
    return {x: Math.round(a.x), fill: getComputedStyle(marks[4]).fill, near: Math.hypot(Math.max(0, b.left - a.right, a.left - b.right), Math.max(0, b.top - a.bottom, a.top - b.bottom)), other: Math.round(marks[0].getBoundingClientRect().x)}; };
  const seen = await frames(page, read, () => edit(page, '15,85', '66,85'), 1100), first = seen[0], last = seen.at(-1), between = seen.filter(f => f.x > first.x + 3 && f.x < last.x - 3);
  check('map (' + name + '): the item moves and nothing else does', last.x > first.x + 100 && seen.every(f => f.other === first.other));
  if(name === 'reduced motion') check('map (reduced motion): it lands at once', between.length === 0);
  else{
    check('map (' + name + '): it glides (' + between.length + ' frames between)', between.length >= 4);
    check('map (' + name + '): its words go with it', between.every(f => f.near < 30));
    check('map (' + name + '): it changes colour on the way', new Set(between.map(f => f.fill)).size >= 3);
  }
  check('map (' + name + '): the drawing is left as authored', await traces(page) === 0);
  if(name === 'computer'){
    const box = await page.locator('#preview g[data-line="3"] rect[transform^="rotate"]').first().boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 40, {steps: 3}); await page.mouse.move(x + 130, y + 90, {steps: 3});
    const places = (await frames(page, () => Math.round(document.querySelector('#preview g[data-line="3"] rect[transform*="rotate"]').getBoundingClientRect().x), () => page.mouse.up(), 1000));
    check('map: a dropped item goes straight to where it was dropped', new Set(places).size === 2 && places.at(-1) > places[0] + 100);
  }
  check('map (' + name + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- premortem: a new risk is brought into view and the rows below make room; Undo closes the gap ---- */
if(scope.wants('premortem')) for(const [name, opts] of [['computer', {viewport: {width: 1280, height: 900}}], ['phone', {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}], ['reduced motion', {viewport: {width: 390, height: 844}, reducedMotion: 'reduce'}]]){
  const {page, errors} = await open('/premortem/', opts);
  await page.locator('[data-view=board]').click();
  await page.locator('[data-add-kind=assumption]').fill('The licence is signed'); await page.locator('[data-add-kind=assumption]').press('Enter');
  await page.locator('[data-promote]').click();
  await page.waitForFunction(() => document.activeElement?.dataset.promoteimpact === 'lo');   // the form puts the cursor here a frame after it opens; typing sooner lands in the wrong box
  for(const [field, value] of [['promotep=lo', 30], ['promotep=hi', 50], ['promoteimpact=lo', 30], ['promoteimpact=hi', 110]]) await page.locator('[data-' + field + ']').fill(String(value));
  const read = () => { const rows = [...document.querySelectorAll('.register tr[data-id]')], i = rows.findIndex(r => /licence/.test(r.textContent)), next = rows[i + 1];
    return i < 0 ? {gap: next, moved: rows.filter(r => /translate/.test(r.style.transform + r.children[0].style.transform)).length} :
      {i, shown: +getComputedStyle(rows[i]).opacity, dy: Math.round(new DOMMatrix(getComputedStyle(getComputedStyle(next).display === 'table-row' ? next.children[0] : next).transform).f)}; };
  const seen = (await frames(page, read, () => page.locator('[data-promoteok]').click(), 2600)).filter(f => f.i !== undefined), last = seen.at(-1);
  if(name !== 'reduced motion' && seen[0].shown === 1) seen.shift();   // read earlier in the same frame than the change starts, so never painted
  if(name === 'reduced motion') check('premortem (reduced motion): it lands at once', seen.every(f => f.shown === 1 && f.dy === 0));
  else{
    check('premortem (' + name + '): the row below moves down to make room', seen[0].dy < -40 && new Set(seen.map(f => f.dy)).size >= 4);
    check('premortem (' + name + '): the new risk appears in the space', seen[0].shown === 0 && last.shown === 1);
  }
  check('premortem (' + name + '): it is on screen, third in the list', last.i === 2 && await page.evaluate(() => { const r = [...document.querySelectorAll('.register tr[data-id]')][2].getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  check('premortem (' + name + '): nothing is left over', last.dy === 0 && await page.evaluate(() => !document.querySelector('.register tr:is([style*="opacity"], [style*="background"], [style*="translate"])')));
  if(name === 'computer'){
    const undone = await frames(page, read, () => page.locator('#undo').click(), 700);
    check('premortem: Undo closes the gap', undone.some(f => f.moved === 3) && undone.at(-1).moved === 0);
  }
  check('premortem (' + name + '): no console errors', errors.length === 0);
  await page.close();
}

/* ---- a tested change in Timeline and four Lab models: each starts where the reader last saw it and ends as drawn ---- */
const SCREENS = [['computer', {viewport: {width: 1280, height: 900}}], ['phone', {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}], ['reduced motion', {viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'}]];
/* the page as a repaint leaves it, to compare with the page after a motion */
const remains = (page, sel) => page.evaluate(sel => { const box = document.querySelector(sel).cloneNode(true); for(const el of box.querySelectorAll('input')) el.removeAttribute('value'); return box.outerHTML.replaceAll(' style=""', '').replaceAll(' class=""', ''); }, sel);
const between = (values, a, b) => new Set(values.filter(v => v > Math.min(a, b) + .5 && v < Math.max(a, b) - .5)).size;
/* what to change, what to look at while it does, where the drawing is, and what must hold */
const CHANGES = {
  timeline: {path: '/timeline/', at: '#plot', draws: '#fcSurface', ms: 1500,
    act: page => page.getByRole('button', {name: '+1 week'}).evaluate(el => el.click()),
    read: () => { const lit = document.querySelector('#plot g[clip-path]'), bar = [...document.querySelectorAll('#fcRows .item.selected .bar')].at(-1); return {chance: parseInt(document.querySelector('#prob').textContent), curve: lit.children[1].getAttribute('d'), bar: parseFloat(bar.style.left)}; },
    holds: seen => [['the chance falls with the curve', between(seen.map(f => f.chance), 55, 41) >= 4 && new Set(seen.map(f => f.curve)).size >= 5]], ends: f => f.chance === 41},
  'lab/dist/reliability': {path: '/lab/reliability/', at: '[data-node=clock]', draws: '.board', ms: 2400,
    act: page => page.locator('[data-fail=clock]').evaluate(el => el.click()),
    read: () => ({down: ['clock', 'feed-a', 'data', 'decision', 'command', 'response'].filter(id => document.querySelector(`[data-node=${id}]`).matches('.failed, .blocked')).join('>')}),
    holds: seen => [['the failure passes from node to node in order', [...new Set(seen.map(f => f.down))].filter(Boolean).join(' ') === 'clock clock>feed-a clock>feed-a>data clock>feed-a>data>decision clock>feed-a>data>decision>command clock>feed-a>data>decision>command>response']], ends: f => f.down.endsWith('response')},
  'lab/dist/flexibility': {path: '/lab/flexibility/', at: '.energy-chart', draws: '.live-state', ms: 1500,
    act: page => page.locator('[data-offer]').first().evaluate(el => el.click()),
    read: () => ({low: +document.querySelector('.energy-chart path[fill="var(--accent-soft)"]').getAttribute('d').match(/-?[\d.]+/g).at(-7), dashed: document.querySelector('.energy-chart path[stroke-dasharray]')?.getAttribute('d')}),
    holds: seen => [['the range draws in', new Set(seen.map(f => f.low)).size >= 5], ['the dashed outline of the range before stays put', new Set(seen.map(f => f.dashed).filter(Boolean)).size === 1]], ends: f => f.low < 165},
  'lab/dist/accuracy': {path: '/lab/accuracy/', at: '.moment .bars', draws: '.accuracy-board', ms: 1700,
    act: page => page.locator('#swap-0').evaluate(el => { el.value = '1'; el.dispatchEvent(new Event('change')); }),
    read: () => { const card = document.querySelectorAll('.moment')[1]; return {height: parseFloat(card.querySelector('.forecast').style.height), says: card.querySelector('.decision').textContent, loss: card.querySelector(':scope > b').textContent, tile: Math.round(new DOMMatrix(getComputedStyle(card.querySelector('.error-tile button')).transform).e)}; },
    holds: seen => [['the errors cross before the bars move', new Set(seen.map(f => f.tile)).size >= 4 && seen.filter(f => Math.abs(f.tile) > 20).every(f => f.height < 38.5)], ['the decision turns as the bar passes the line', seen.every(f => (f.says === 'Act') === (f.height >= 50) && (f.loss === 'Loss 0') === (f.height >= 50))]], ends: f => f.says === 'Act'},
  'lab/dist/adoption': {path: '/lab/adoption/', at: '.network', draws: '.network', ms: 4300,
    before: async page => { await page.locator('#pilot-count').evaluate(el => { el.value = 4; el.dispatchEvent(new Event('change')); }); await page.locator('#bridge').evaluate(el => el.click()); },
    act: page => page.locator('#run').evaluate(el => el.click()),
    read: () => ({using: document.querySelectorAll('.person.adopted').length, reaching: document.querySelectorAll('.reach').length}),
    holds: seen => [['the rounds play in order', [...new Set(seen.map(f => f.using))].join() === '4,5,8,9,12']], ends: f => f.using === 12 && !f.reaching},
  /* `steady`: the first change on a page must not push the board down with its message */
  'lab/dist/context': {path: '/lab/context/', at: '.context-chain', draws: '.context-chain', ms: 1600, steady: true,
    act: page => page.locator('#context-decision-first').evaluate(el => el.click()),
    read: () => ({off: [0, 1, 2].map(i => Math.round(new DOMMatrix(getComputedStyle(document.querySelector(`[data-drag-id="${i}:blocker"]`)).transform).f)), says: document.querySelector('[data-drag-id="1:blocker"] small').textContent, choice: document.querySelector('[data-context-choice]').textContent}),
    holds: (seen, screen) => [['the blocker climbs in one report after another', new Set(seen.map(f => f.off[0])).size >= 4 && seen.some(f => !f.off[0] && f.off[2]) && seen.every(f => f.off[2] || !f.off[1])], ['a report says so once the fact has moved', seen.some(f => f.off[1] && f.says === 'Does not fit') && seen.at(-1).says === 'Carried forward'],
      ...(screen === 'computer' ? [['the decision answers last', seen.every(f => f.choice === 'launch' || !f.off[2])]] : [])], ends: f => !f.off[2] && f.says === 'Carried forward'},
  'lab/dist/possibilities': {path: '/lab/possibilities/', at: '.poss-plan', draws: '.poss-plan', ms: 2000, steady: true,
    act: page => page.locator('#poss-enable').evaluate(el => el.click()),
    read: () => ({first: Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.poss-step[data-drag-id=data]')).transform).f), last: document.querySelector('.poss-step[data-drag-id=alerts]') && +getComputedStyle(document.querySelector('.poss-step[data-drag-id=alerts]')).opacity, tasks: ['permission', 'connection', 'self'].map(id => document.querySelector(`.poss-task[data-drag-id=${id}]`).className.split(' ').at(-1)).join()}),
    holds: (seen, screen) => [['the kept step slides up', new Set(seen.map(f => f.first)).size >= 4], ['new steps arrive', seen.some(f => f.last > 0 && f.last < 1)],
      ...(screen === 'computer' ? [['finished steps open the tasks that need them, in order', [...new Set(seen.map(f => f.tasks))].join(' ') === 'reachable,reachable,locked completed,reachable,locked completed,completed,locked completed,completed,completed']] : [])], ends: f => !f.first && f.last === 1},
  'lab/dist/predictions': {path: '/lab/predictions/', at: '.signal-board', draws: '.signal-board', ms: 2000, steady: true,
    act: page => page.locator('#all-mixed').evaluate(el => el.click()),
    read: () => ({x: (m => Math.round(Math.hypot(m.e, m.f)))(new DOMMatrix(getComputedStyle(document.querySelector('[data-drag-id="23"]')).transform)), kept: getComputedStyle(document.querySelector('[data-drag-id="0"]')).transform, group: document.querySelector('[data-drag-id="23"]').closest('[data-drop-id]').dataset.dropId, line: document.querySelector('.chart path').getAttribute('d')}),
    holds: (seen, screen) => [['participants cross to the other group', new Set(seen.filter(f => f.group === 'private').map(f => f.x)).size >= 4], ['those who stay do not move', seen.every(f => f.kept === 'none')], ...(screen === 'computer' ? [['the price line settles into its new course', new Set(seen.map(f => f.line)).size >= 5]] : [])], ends: f => f.group === 'private' && !f.x},
  'lab/dist/knowledge': {path: '/lab/knowledge/', at: '#schedule', draws: '#schedule', ms: 1500, steady: true,
    act: page => page.locator('[data-template=relay]').evaluate(el => el.click()),
    read: () => { const all = document.querySelectorAll('.training-block'); return {wide: parseFloat(all[0].style.width), second: all[1] ? +getComputedStyle(all[1]).opacity : -1, count: all.length}; },
    holds: seen => [['the first period shortens', between(seen.map(f => f.wide), 25, 12.5) >= 4], ['the second arrives after it', seen.some(f => f.second > 0 && f.second < 1) && seen.every(f => f.second <= 0 || f.wide < 24)]], ends: f => f.wide === 12.5 && f.second === 1},
  'lab/dist/exceptions': {path: '/lab/exceptions/', at: '.board', draws: '.board', ms: 1600, steady: true,
    act: page => page.locator('#advance').evaluate(el => el.click()),
    read: () => { const card = document.querySelector('[data-drag-id=export]'), next = document.querySelector('[data-drag-id=audit]'); return {far: (m => Math.round(Math.hypot(m.e, m.f)))(new DOMMatrix(getComputedStyle(card).transform)), lane: card.closest('[data-drop-id]').dataset.dropId, next: next ? +getComputedStyle(next).opacity : -1}; },
    holds: (seen, screen) => [...(screen === 'computer' ? [['an expired request travels to its lane', new Set(seen.filter(f => f.lane === 'retired').map(f => f.far)).size >= 4]] : []), ['the new request arrives', seen.some(f => f.next > 0 && f.next < 1)]], ends: f => f.lane === 'retired' && !f.far && f.next === 1},
  'lab/dist/authority': {path: '/lab/authority/', at: '.authority-board', draws: '.authority-board', ms: 1500, steady: true,
    act: page => page.locator('[data-arrange=central]').evaluate(el => el.click()),
    read: () => { const card = document.querySelector('[data-card="deciders:0"]'); return {far: (m => Math.round(Math.hypot(m.e, m.f)))(new DOMMatrix(getComputedStyle(card).transform)), role: card.closest('[data-role]').dataset.role}; },
    holds: (seen, screen) => screen === 'computer' ? [['the decision moves to the desk', new Set(seen.filter(f => f.role === '2').map(f => f.far)).size >= 4]] : [], ends: f => f.role === '2' && !f.far, instant: true},
  'lab/dist/consistency': {path: '/lab/consistency/', at: '.standards-board', draws: '.standards-board', ms: 1800, steady: true,
    act: page => page.locator('#policy-terms').evaluate(el => { el.value = 'common'; el.dispatchEvent(new Event('change', {bubbles: true})); }),
    read: () => { const card = document.querySelector('[data-drag-id=terms]'); return {far: (m => Math.round(Math.hypot(m.e, m.f)))(new DOMMatrix(getComputedStyle(card).transform)), lane: card.closest('[data-drop-id]').dataset.dropId, first: document.querySelector('.handoff-outcome').textContent}; },
    holds: (seen, screen) => screen === 'computer' ? [['the standard crosses to its new column', new Set(seen.filter(f => f.lane === 'common').map(f => f.far)).size >= 4], ['the handoffs answer after it', seen.filter(f => f.far > 5).every(f => f.first === seen[0].first)]] : [], ends: f => f.lane === 'common' && !f.far, instant: true},
  'lab/dist/alignment': {path: '/lab/alignment/', at: '.response-paths', draws: '.response-stage', ms: 1900, steady: true, grows: true,   // on a phone the longer result takes more lines
    before: async page => { await page.locator('#event-delay').evaluate(el => el.click()); },
    act: page => page.locator('#reveal').evaluate(el => el.click()),
    read: () => { const p = document.querySelectorAll('.response-path')[1]; return {delay: p.querySelectorAll('dd strong')[2].textContent, check: p.querySelector('.decision-path li').className, action: p.querySelector('.response-action').textContent, verdict: document.querySelector('.alignment-verdict').textContent}; },
    holds: seen => { const at = test => seen.findIndex(test), order = [at(f => f.delay === '7'), at(f => f.check === 'triggered'), at(f => f.action === 'Reduce the scope'), at(f => f.verdict.startsWith('Different'))];
      return [['evidence, check, proposal and result change in that order', order.every((n, i) => n > 0 && (!i || n > order[i - 1]))]]; }, ends: f => f.verdict.startsWith('Different')},
  'lab/dist/teams': {path: '/lab/teams/', at: '#team-map', draws: '#team-columns', ms: 1300,
    act: page => page.locator('#layout-preset').evaluate(el => { el.selectedIndex = 2; el.dispatchEvent(new Event('change', {bubbles: true})); }),
    read: () => { const card = document.querySelector('#card-software'); return {far: (m => Math.round(Math.hypot(m.e, m.f)))(new DOMMatrix(getComputedStyle(card).transform)), team: card.closest('[data-drop-id]').dataset.dropId, route: document.querySelector('#route-overlay path')?.getAttribute('d')}; },
    holds: (seen, screen) => screen === 'computer' ? [['the capability moves to its new team', new Set(seen.filter(f => f.team === 'a').map(f => f.far)).size >= 4]] : [], ends: f => f.team === 'a' && !f.far, instant: true},
  why: {path: '/why/', at: '#preview', draws: '#preview', ms: 1300,
    act: page => page.locator('#viewmap').evaluate(el => el.click()),
    read: () => { const lens = document.querySelector('[data-readiness-lens]'), item = document.querySelector('[data-readiness-node] [data-raw="Reading reminders"]')?.closest('g'); return {at: item && item.getAttribute('transform'), others: lens && +getComputedStyle(lens).opacity}; },
    holds: seen => [['the items travel to their place in the other view', new Set(seen.map(f => f.at).filter(Boolean)).size >= 4], ['what is new comes in after them', seen.some(f => f.others > 0 && f.others < 1) && seen.every(f => !f.others || f.others === 1 || f.at !== seen.find(g => g.at)?.at)]], ends: f => f.others === 1 && !f.at},
};
for(const [tool, change] of Object.entries(CHANGES)) if(scope.wants(tool)) await Promise.all(SCREENS.map(async ([screen, opts]) => {
  const label = tool.split('/').at(-1) + ' (' + screen + '): ', {page, errors} = await open(change.path, opts);
  await page.waitForSelector(change.at); await change.before?.(page);
  const show = where => page.evaluate(([sel, where]) => { if(where) document.querySelector(sel).scrollIntoView({block: 'center'}); else scrollTo(0, 0); }, [change.at, where]);
  await show(true); await page.waitForTimeout(300);
  const top = () => page.evaluate(sel => Math.round(document.querySelector(sel).getBoundingClientRect().top + scrollY), change.at), stood = await top();
  if(screen === 'phone'){
    /* out of sight, it waits */
    await show(false);
    const hidden = await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().top >= innerHeight, change.at);
    if(hidden){
      const waited = await frames(page, change.read, () => change.act(page), 900);
      if(!change.instant) check(label + 'out of sight, it waits at the start', !change.ends(waited.at(-1)));   // instant: a journey longer than a phone's screen may not be shown
      const seen = await frames(page, change.read, () => show(true), change.ms);
      for(const [what, ok] of change.holds(seen, screen))check(label + what, ok);
    }else{ await show(true); await frames(page, change.read, () => change.act(page), change.ms); }
  }else{
    const seen = await frames(page, change.read, () => change.act(page), change.ms);
    if(screen === 'reduced motion') check(label + 'it lands at once', new Set(seen.map(f => JSON.stringify(f))).size <= 2);
    else for(const [what, ok] of change.holds(seen, screen)) check(label + what, ok);
  }
  check(label + 'it ends on the new result', change.ends(await page.evaluate('(' + change.read + ')()')));
  if(change.steady && !(change.grows && screen === 'phone')) check(label + 'its message does not push the page about', Math.abs(await top() - stood) <= 1);
  check(label + 'no console errors', errors.length === 0);
  const left = await remains(page, change.draws);
  check(label + 'the drawing is left as authored', !/translate\(-?[\d.]+px|class="[^"]*(passing|reach)|stroke-dashoffset|transition/.test(left));
  await page.close();
}));

for(const r of results) console.log(r);
await browser.close();
scope.report('motion', {...tally(results), min: 150});   // ~90% of the 166 measured 2026-08-16 (was 60, stale since before the what-if motion cases)
