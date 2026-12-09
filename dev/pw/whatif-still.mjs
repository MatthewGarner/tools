/* A what-if preview moves nothing: pressing a bet's tag (won, then lost) leaves every row's box and the picture's height as the
   open view has them, and the row that is not needed keeps its struck title. Returns [name, ok] pairs.
   The 390 run uses a narrow window with a mouse, because the tag is only a press target for a fine pointer. */
const doc = style => 'style: ' + style + '\nNOW\nCore: Foundation\nCore: Reminders engine [bet: reminders] -- a note under the title\nGrowth: Referral flow [doing]\n' +
  'NEXT\nCore: Nice UI [if reminders]\nCore: Fallback plan [unless reminders]\nLATER\nCore: Book clubs';
const boxes = page => page.evaluate(() => ({
  h: document.querySelector('#preview svg').getAttribute('height'),
  rows: [...document.querySelectorAll('#preview svg g[data-key]')].map(g => { const r = g.querySelector('rect'); return g.dataset.key + ':' + ['x', 'y', 'width', 'height'].map(a => r.getAttribute(a)).join(','); }),
  struck: [...document.querySelectorAll('#preview svg g[data-world-state="dropped"] text[text-decoration="line-through"]')].map(t => t.textContent),
}));

export async function whatIfStillChecks(browser, base){
  const out = [];
  for(const [label, style, width] of [['Horizons at 1280', 'board', 1280], ['Time grid at 1280', 'grid', 1280], ['Register at 390', 'register', 390]]){
    const context = await browser.newContext({viewport: {width, height: 900}});
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    const ok = (name, v) => out.push([label + ': ' + name, !!v]);
    await page.goto(base + '/roadmap/#' + Buffer.from(doc(style), 'utf8').toString('base64'), {waitUntil: 'networkidle'});
    await page.reload({waitUntil: 'networkidle'});
    const target = '#preview svg rect[data-whatif]:not([data-zone])';
    await page.waitForFunction(t => document.querySelector(t), target);
    await page.waitForTimeout(300);
    const open = await boxes(page);
    ok('the open view has no struck row', open.struck.length === 0);
    for(const [world, dropped] of [['won', 'Fallback plan'], ['lost', 'Nice UI']]){
      await page.locator(target).first().scrollIntoViewIfNeeded();
      const b = await page.locator(target).first().boundingBox();
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForFunction(w => document.getElementById('whatifchip').textContent.includes(w === 'won' ? 'pays off' : 'does not pay off'), world);
      await page.waitForTimeout(500);
      const now = await boxes(page);
      ok('previewing ' + world + ' leaves the picture height as it was', now.h === open.h);
      ok('previewing ' + world + ' leaves every row box as it was', JSON.stringify(now.rows) === JSON.stringify(open.rows));
      ok('previewing ' + world + ' strikes ' + dropped, now.struck.join('|') === dropped);
    }
    await context.close();
  }
  return out;
}
