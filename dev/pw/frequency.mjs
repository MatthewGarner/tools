/* Frequency's live canvas is intentionally not a miniature SVG export. This
   browser path checks its time-based reveal, reduced/hidden completion rules,
   and the actual downloadable SVG's shared semantic teaching set. */
import {chromium} from 'playwright';
import {trackErrors, report, tally} from './_harness.mjs';

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);

async function open(opts = {}){
  const page = await browser.newPage(opts);
  const errors = trackErrors(page);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.__frequencyPaint = {paints: 0, frames: [], labels: []};
    HTMLCanvasElement.prototype.getContext = function(...args){
      const context = getContext.apply(this, args);
      if(this.id !== 'trace' || !context || context.__frequencyPainted) return context;
      context.__frequencyPainted = true;
      const clear = context.clearRect.bind(context), text = context.fillText.bind(context);
      context.clearRect = (...a) => {
        const paint = window.__frequencyPaint;
        paint.paints++; paint.frames.push([]);
        return clear(...a);
      };
      context.fillText = (...a) => {
        const paint = window.__frequencyPaint, label = String(a[0]);
        paint.labels.push(label); paint.frames.at(-1)?.push(label);
        return text(...a);
      };
      return context;
    };
  });
  await page.goto(BASE + '/energy/frequency/', {waitUntil: 'networkidle'});
  return {page, errors};
}

async function downloadSvg(page){
  await page.locator('details.action-disclosure > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#dlsvg').click()]);
  const stream = await download.createReadStream();
  const chunks = [];
  for await(const chunk of stream) chunks.push(chunk);
  return {name: download.suggestedFilename(), svg: Buffer.concat(chunks).toString('utf8')};
}

{
  const {page, errors} = await open({viewport: {width: 1200, height: 860}, reducedMotion: 'no-preference'});
  try{
    /* open() waits for network, not the page-load rAF trace. Its final frame
       can otherwise arrive after this reset and masquerade as the click's
       opening frame. Wait for that trace to stop painting before clearing the
       probe. The nadir appears before the trace's last frame. */
    await page.waitForFunction(() => window.__frequencyPaint.labels.some(label => label.startsWith('nadir ')), null, {timeout: 5000});
    await page.evaluate(async () => {
      let idleFrames = 0;
      let paints = window.__frequencyPaint.paints;
      while(idleFrames < 3){
        await new Promise(requestAnimationFrame);
        const next = window.__frequencyPaint.paints;
        if(next === paints) idleFrames += 1;
        else { paints = next; idleFrames = 0; }
      }
    });
    await page.evaluate(() => { window.__frequencyPaint = {paints: 0, frames: [], labels: []}; });
    await page.locator('#tripbtn').click();
    await page.waitForFunction(() => window.__frequencyPaint.labels.includes('48.8 Hz: load shed'));
    const initial = await page.locator('#trace').evaluate(canvas => canvas.toDataURL());
    const first = await page.evaluate(() => window.__frequencyPaint);
    check('frequency live: initial frame paints static nominal and load-shed teaching labels',
      first.paints > 0 && first.labels.includes('50 Hz') && first.labels.includes('48.8 Hz: load shed'));
    check('frequency live: initial frame withholds the progressive nadir marker',
      !first.frames.find(frame => frame.includes('48.8 Hz: load shed'))?.some(label => label.startsWith('nadir ')));

    await page.waitForFunction(() => window.__frequencyPaint.paints >= 20);
    const middle = await page.locator('#trace').evaluate(canvas => canvas.toDataURL());
    check('frequency live: mid-animation trace differs from its opening frame', initial !== middle);

    await page.waitForFunction(() => window.__frequencyPaint.labels.some(label => label.startsWith('nadir ')), null, {timeout: 5000});
    const completed = await page.evaluate(() => window.__frequencyPaint);
    check('frequency live: completed animation reveals the nadir marker', completed.labels.some(label => label.startsWith('nadir ')));

    await page.locator('button', {hasText: 'Battery stack'}).click();
    await page.waitForFunction(() => window.__frequencyPaint.labels.includes('same grid, no battery'));
    const stack = await page.evaluate(() => window.__frequencyPaint.labels);
    check('frequency live: a service-enabled scene draws its static counterfactual immediately',
      stack.includes('same grid, no battery'));
    const exportFile = await downloadSvg(page);
    const exportState = await page.evaluate(svg => ({
      parseError: new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror') !== null,
      labels: ['50 Hz', '49.2 Hz: FRCR limit', '48.8 Hz: load shed', 'same grid, no battery'].every(label => svg.includes(label)),
      tiles: [...document.querySelectorAll('#t-rocof, #t-nadir, #t-shed')].map(el => el.textContent.trim()),
    }), exportFile.svg);
    check('frequency export: SVG download names the trace artefact', exportFile.name === 'frequency-inertia.svg');
    check('frequency export: XML decodes and carries the live scene labels', !exportState.parseError && exportState.labels);
    const firstTexts = await page.evaluate(svg => [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('text')].slice(0, 4).map(t => t.textContent), exportFile.svg);
    check('frequency export: it opens with the kicker, the title, one sub-line and the export date (' + firstTexts.join(' | ') + ')',
      firstTexts[0] === 'E3 · FREQUENCY' && firstTexts[1] === 'Frequency & inertia' && /^Trip a generator\./.test(firstTexts[2]) && /^Exported \d/.test(firstTexts[3]));
    /* the chart sits a normal gap under the sub-line, as on Merit order and Intraday: the scene's own empty top is
       tucked under the header (2026-12-11; it was ~95 units, nearly twice the others) */
    const headerGap = await page.evaluate(svg => {
      /* from the file's own coordinates (rendering it here would load its embedded font against the page's CSP):
         the band's top in the scene plus the scene's offset, less the sub-line's baseline */
      const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      const sub = Number(root.querySelectorAll('text')[2].getAttribute('y'));
      const group = root.querySelector('g[transform^="translate(0 "]'), dy = Number(group.getAttribute('transform').match(/translate\(0 ([\d.]+)\)/)[1]);
      const band = [...group.querySelectorAll('rect')].find(r => r.getAttribute('opacity') === '0.06');
      return Math.round(Number(band.getAttribute('y')) + dy - sub);
    }, exportFile.svg);
    check(`frequency export: the chart starts a normal gap under the sub-line (${headerGap} units, at most 64)`, headerGap > 16 && headerGap <= 64);
    check('frequency live: screen-reader summary remains in the RoCoF, nadir and shedding tiles',
      /Hz\/s/.test(exportState.tiles[0]) && /Hz/.test(exportState.tiles[1]) && exportState.tiles[2].length > 0);
    check('frequency live: no console errors', errors.length === 0);
  }catch(error){
    check('frequency live: complete motion and export flow reports instead of crashing (' + error.message + ')', false);
  }finally{ await page.close(); }
}

{
  const {page, errors} = await open({reducedMotion: 'reduce'});
  try{
    await page.locator('button', {hasText: 'Battery stack'}).click();
    await page.waitForFunction(() => window.__frequencyPaint.labels.includes('same grid, no battery'));
    const state = await page.evaluate(() => window.__frequencyPaint);
    check('frequency reduced-motion: a service-enabled first paint is complete',
      state.labels.some(label => label.startsWith('nadir ')) && state.labels.includes('same grid, no battery'));
    check('frequency reduced-motion: no console errors', errors.length === 0);
  }catch(error){
    check('frequency reduced-motion: completed first frame reports instead of crashing (' + error.message + ')', false);
  }finally{ await page.close(); }
}

{
  const {page, errors} = await open({reducedMotion: 'no-preference'});
  try{
    await page.evaluate(() => { window.__frequencyPaint = {paints: 0, frames: [], labels: []}; });
    await page.locator('button', {hasText: 'Battery stack'}).click();
    await page.locator('#tripbtn').click();
    await page.waitForFunction(() => window.__frequencyPaint.labels.includes('same grid, no battery'));
    await page.evaluate(() => {
      window.__frequencyHidden = true;
      Object.defineProperty(document, 'hidden', {configurable: true, get: () => window.__frequencyHidden});
      document.dispatchEvent(new Event('visibilitychange'));
      window.__frequencyHidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const restored = await page.evaluate(() => window.__frequencyPaint);
    check('frequency hidden-tab restore: paints the completed service scene immediately',
      restored.labels.some(label => label.startsWith('nadir ')) && restored.labels.includes('same grid, no battery'));
    check('frequency hidden-tab restore: no console errors', errors.length === 0);
  }catch(error){
    check('frequency hidden-tab restore: completed restore reports instead of crashing (' + error.message + ')', false);
  }finally{ await page.close(); }
}

/* Trip brings the trace into view: on a short desktop and on a phone the button is far from the trace, so
   the run used to play out of sight. The button must stay on the page, and a trace already in view must not move. */
for(const [name, viewport, reducedMotion] of [
  ['desktop 1280x900', {width: 1280, height: 900}, 'no-preference'],
  ['desktop 1280x900 reduced motion', {width: 1280, height: 900}, 'reduce'],
  ['phone 375x812', {width: 375, height: 812}, 'no-preference'],
]){
  const {page, errors} = await open({viewport, reducedMotion});
  try{
    const view = () => page.evaluate(() => {
      const t = document.getElementById('trace').getBoundingClientRect(), b = document.getElementById('tripbtn').getBoundingClientRect();
      return {traceTop: t.top, traceBottom: t.bottom, btnTop: b.top, btnBottom: b.bottom, vh: innerHeight, scrollY};
    });
    await page.locator('#tripbtn').scrollIntoViewIfNeeded();
    await page.locator('#tripbtn').click();
    await page.waitForFunction(() => window.__frequencyPaint.labels.some(label => label.startsWith('nadir ')), null, {timeout: 5000});
    await page.waitForTimeout(900);   // the smooth scroll settles within a second
    const after = await view();
    check(`frequency trip ${name}: the whole trace is in view after Trip`, after.traceTop >= 0 && after.traceBottom <= after.vh);
    check(`frequency trip ${name}: the Trip button is still on the page, within reach of a scroll`, after.btnTop < after.vh + 200 && after.btnBottom > 0);
    if(name.startsWith('desktop 1280x900') && !name.includes('reduced')){
      await page.evaluate(() => scrollTo(0, 0));
      const before = await view();
      check('frequency trip desktop: a trace already in view does not move the page', before.traceTop >= 0 && before.traceBottom <= before.vh);
      await page.locator('#tripbtn').evaluate(el => el.click());   // click without Playwright's own scrolling
      await page.waitForTimeout(900);
      check('frequency trip desktop: clicking Trip with the trace in view leaves the scroll position alone', (await view()).scrollY === 0);
    }
    check(`frequency trip ${name}: no console errors`, errors.length === 0);
  }catch(error){
    check(`frequency trip ${name}: reports instead of crashing (${error.message})`, false);
  }finally{ await page.close(); }
}

console.log(results.join('\n'));
await browser.close();
report('frequency', {...tally(results), min: 24});
