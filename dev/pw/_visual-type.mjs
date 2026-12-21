import assert from 'node:assert/strict';
import {trackErrors} from './_harness.mjs';

export async function visualTypeContract(browser, base){
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  const page = await context.newPage(), errors = trackErrors(page);
  const open = async () => {
    if(await page.locator('[data-shell-file]').count()) await page.locator('[data-shell-file] summary').first().click();
    await page.locator('.visual-type-button,[data-item="figure-fonts"]').click();
  };
  const done = () => page.locator('.visual-type-dialog > button').click();
  const pick = async (role, value) => {
    const input = page.locator('[data-typeface="'+role+'-font"]');
    await input.fill(value);
    await input.press('Tab');
  };
  const set = async () => {
    await pick('display','Georgia');
    await pick('body','Verdana');
    await pick('number','monospace');
  };
  const family = async (selector, name) => {
    const target = page.locator(selector).first();
    await target.waitFor({state:'visible'});
    const actual = await target.evaluate(el => getComputedStyle(el).fontFamily);
    assert.ok(actual.startsWith(name), selector + ' expected ' + name + ', saw ' + actual);
  };
  try {
    await page.goto(base+'/rank/');
    await family('#rrows .pos','"DM Sans"');
    const heading = await page.locator('h1').first().evaluate(el => getComputedStyle(el).fontFamily);
    await open();
    await pick('body','url(https://invalid.example)');
    assert.equal(await page.locator('[data-typeface="body-font"]').getAttribute('aria-invalid'),'true');
    await set(); await done();
    await family('#rrows .nmtext', 'Verdana');
    await family('#rrows .pos','monospace');
    await family('#results .vline','Georgia');
    await family('h1',heading);
    await page.locator('#mode-units').click();
    await family('#uresults .uval','monospace');
    await page.reload();
    await family('#uresults .uval','monospace');
    await open(); await page.locator('.pal-reset').click(); await done();
    await family('#uresults .uval','"DM Sans"');
    await page.reload();
    await family('#uresults .uval','"DM Sans"');

    await page.goto(base+'/fermi/');
    await page.locator('#results').waitFor({state:'visible'});
    const histogram = () => page.locator('#hist').evaluate(el => el.toDataURL());
    const before = await histogram();
    await open(); await set(); await done();
    assert.notEqual(await histogram(),before,'existing histogram is repainted when the fonts change');
    await page.locator('#viewtree').click();
    await page.waitForFunction(()=>document.querySelector('#driverwrap svg')?.getAttribute('font-family')?.includes('Verdana'));
    await family('#driverwrap text[font-family="monospace"]','monospace');
    await page.locator('#modecf').click();
    await family('#cfwrap text[font-family*="Georgia"]','Georgia');
    await family('#cfwrap text[font-family="monospace"]','monospace');

    await page.goto(base+'/lab/delay/');
    await open(); await set(); await done();
    await family('.instrument-heading h2','Georgia');
    await family('#chart text[data-visual-value]', 'monospace');
    await page.locator('[data-action="run"]').first().click();
    await page.waitForFunction(()=>document.querySelector('#clock')?.textContent.match(/Tick [1-9]/));
    await family('#chart text[data-visual-value]','monospace');

    await page.goto(base+'/decisions/service/');
    await open(); await set(); await done();
    await family('#rides','monospace');
    await family('.chapter .line h3','Georgia');
    // A denied session store must not disable customisation or imply a durable save.
    await page.addInitScript(() => Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Denied','SecurityError');}}));
    await page.goto(base+'/rank/');
    await open(); await set();
    assert.match(await page.locator('.visual-type-dialog > p').textContent(), /Storage is blocked/);
    await done();
    await family('#rrows .pos','monospace');
    await page.reload();
    await family('#rrows .pos','"DM Sans"');
    assert.deepEqual(errors,[]);
  } finally {
    await context.close();
  }
}
