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

for(const r of results) console.log(r);
await browser.close();
scope.report('motion', {...tally(results), min: 150});   // ~90% of the 166 measured 2026-08-16 (was 60, stale since before the what-if motion cases)
