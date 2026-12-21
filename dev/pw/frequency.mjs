/* Frequency's instrument in a real browser: the replay (slow motion, pause and resume), the moment
   resting on the lowest point until the reader moves it, scrubbing, reduced motion, a page whose
   animation frames never come, and the controls sheet on a phone held upright. */
import {chromium} from 'playwright';
import {trackErrors, report, tally} from './_harness.mjs';

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);

async function open(opts = {}, init = null){
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  const errors = trackErrors(page);
  if(init) await page.addInitScript(init);
  await page.goto(BASE + '/energy/frequency/', {waitUntil: 'networkidle'});
  await page.waitForFunction(() => document.getElementById('fnow').textContent === '48.80');
  return {ctx, page, errors};
}
const text = (page, id) => page.locator('#' + id).textContent();
const secs = async page => parseFloat((await text(page, 'tnow')).replace('at ', ''));
const slide = (page, id, v) => page.locator('#k-' + id).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); }, v);

{
  const {ctx, page, errors} = await open({viewport: {width: 1280, height: 900}, reducedMotion: 'no-preference'});
  try{
    check('frequency: the page opens at the lowest point and leaves its URL clean', await text(page, 'tag') === 'the lowest point' && await page.evaluate(() => location.hash.length < 2));
    /* replay: from the trip, slowly at first */
    await page.locator('#play').click();
    await page.waitForTimeout(1200);
    const early = await secs(page);
    check('frequency replay: starts from the trip and is in slow motion (' + early + ' s after 1.2 s)', early > 0 && early < 1.2);
    check('frequency replay: the button turns to Pause', await page.locator('#play').getAttribute('aria-pressed') === 'true' && await text(page, 'playtxt') === 'Pause');
    check('frequency replay: before the lowest point the frequency is falling', await text(page, 'tag') === 'falling');
    await page.locator('#play').click();
    const held = await secs(page); await page.waitForTimeout(500);
    check('frequency replay: Pause holds the moment and offers Resume', await secs(page) === held && await text(page, 'playtxt') === 'Resume');
    await page.locator('#play').click();
    await page.waitForFunction(() => document.getElementById('play').getAttribute('aria-pressed') === 'false', null, {timeout: 15000});
    check('frequency replay: Resume carries on from the pause to the end (' + await text(page, 'tnow') + ')', await text(page, 'tnow') === 'at 30 s');
    await page.waitForFunction(async () => (await (await import('/assets/series.js')).readHashState())?.at === 3000);
    check('frequency replay: where it stopped is written to the URL', true);
    /* a fresh press after the end replays from the start */
    await page.locator('#play').click(); await page.waitForTimeout(300);
    check('frequency replay: a fresh press after the end starts again', await secs(page) < 1);
    await page.locator('#play').click();

    /* a moment the reader chose stays where it is when the grid changes */
    await page.locator('#cv').focus(); await page.keyboard.press('Home');
    await page.waitForFunction(() => document.getElementById('cv').getAttribute('aria-valuenow') === '0');
    await slide(page, 'sync', '150');
    await page.waitForFunction(() => document.getElementById('rocof').textContent === '0.30');
    check('frequency: a chosen moment stays put when a slider moves', await text(page, 'tnow') === 'at 0.0 s');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => Number(document.getElementById('cv').getAttribute('aria-valuenow')) > 0);
    check('frequency: ArrowRight moves off the first instant', true);
    /* a new grid puts the moment back on its lowest point */
    await page.getByRole('button', {name: '2030 with batteries'}).click();
    // Both rounded labels arrive a frame or two before the cursor reaches the actual minimum.
    await page.waitForFunction(() => document.getElementById('cv').getAttribute('aria-valuenow') === '1.66' && document.getElementById('fnow').textContent === '49.65', null, {timeout: 3000});
    check('frequency: a starting grid rests the moment on its lowest point again', await text(page, 'tag') === 'the lowest point');

    /* scrub across the stretched time: the middle of the plot is 7.5 s, not 15 */
    const box = await page.locator('#cv').boundingBox();
    const l = 56, w = box.width - 56 - 24;
    await page.mouse.move(box.x + l + w * .5, box.y + 200); await page.mouse.down(); await page.mouse.up();
    await page.waitForFunction(() => document.getElementById('tnow').textContent === 'at 7.5 s');
    check('frequency scrub: the middle of the plot is 7.5 s (' + await text(page, 'tnow') + ')', Math.abs(await secs(page) - 7.5) <= .1);
    check('frequency scrub: after the lowest point the hero names it', await text(page, 'tag') === 'lowest 49.65 Hz');
    check('frequency: no console errors', errors.length === 0);
  }catch(error){ check('frequency: the motion journey reports instead of crashing (' + error.message + ')', false); }
  await ctx.close();
}

/* reduced motion: a change lands at once */
{
  const {ctx, page, errors} = await open({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
  try{
    await page.getByRole('button', {name: 'A 2010 grid'}).click();
    const after = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(document.getElementById('fnow').textContent)))));
    check('frequency reduced motion: a new grid lands within two frames (' + after + ')', after === '49.71');
    check('frequency reduced motion: no console errors', errors.length === 0);
  }catch(error){ check('frequency reduced motion: reports instead of crashing (' + error.message + ')', false); }
  await ctx.close();
}

/* a page whose animation frames never come (hidden, throttled) still ends on the true picture */
{
  const {ctx, page, errors} = await open({viewport: {width: 1280, height: 900}, reducedMotion: 'no-preference'},
    () => { const raf = window.requestAnimationFrame.bind(window); window.__noFrames = false; window.requestAnimationFrame = cb => window.__noFrames ? 0 : raf(cb); });
  try{
    await page.evaluate(() => { window.__noFrames = true; });
    await page.getByRole('button', {name: 'Three times the batteries'}).click();
    /* polled on a timer: the default poll waits for animation frames, which this page never gets */
    await page.waitForFunction(() => document.getElementById('fnow').textContent === '49.78', null, {timeout: 3000, polling: 100});
    check('frequency without frames: the change still lands on the true picture', true);
    check('frequency without frames: no console errors', errors.length === 0);
  }catch(error){ check('frequency without frames: lands on the true picture (' + error.message + ')', false); }
  await ctx.close();
}

/* a phone held upright: the instrument stays on screen above the controls sheet */
{
  const {ctx, page, errors} = await open({viewport: {width: 375, height: 812}, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  try{
    check('frequency phone: nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= 375));
    await page.locator('#tab-batt').click();
    await page.waitForFunction(() => document.getElementById('knobs').classList.contains('open'));
    await page.waitForFunction(() => {
      const top = document.getElementById('top').getBoundingClientRect(), sheet = document.getElementById('knobs');
      return top.top <= 1 && !sheet.getAnimations().length && sheet.getBoundingClientRect().top >= top.bottom - 1;
    });
    const g = await page.evaluate(() => ({top: document.getElementById('top').getBoundingClientRect(), sheet: document.getElementById('knobs').getBoundingClientRect()}));
    check('frequency phone: the open sheet sits under the instrument (' + Math.round(g.top.bottom) + ' / ' + Math.round(g.sheet.top) + ')', g.top.top >= -1 && g.sheet.top >= g.top.bottom - 1);
    await slide(page, 'dc', '1.5');
    await page.waitForFunction(() => document.getElementById('shed').textContent === '0%');
    check('frequency phone: a slider in the sheet moves the picture above it', true);
    await page.locator('#close').click();
    await page.waitForFunction(() => !document.getElementById('knobs').classList.contains('open'));
    check('frequency phone: the sheet closes', true);
    await page.setViewportSize({width:320,height:568});
    await page.locator('[data-shell-file] summary').first().click();
    await page.locator('[data-item="figure-fonts"]').click();
    for(const role of ['body','number']){
      const field=page.locator('[data-typeface="'+role+'-font"]');
      await field.fill('monospace');
      await field.press('Tab');
    }
    await page.locator('.visual-type-dialog > button').click();
    check('frequency phone: wide local fonts leave Replay on screen at 320px',await page.evaluate(()=>{
      const button=document.querySelector('#play').getBoundingClientRect();
      return getComputedStyle(document.querySelector('#fnow')).fontFamily.startsWith('monospace') &&
        button.right<=innerWidth && button.width>=44 && document.documentElement.scrollWidth<=innerWidth;
    }));
    check('frequency phone: no console errors', errors.length === 0);
  }catch(error){ check('frequency phone: reports instead of crashing (' + error.message + ')', false); }
  await ctx.close();
}

console.log(results.join('\n'));
await browser.close();
report('frequency', {...tally(results), min: 22});
