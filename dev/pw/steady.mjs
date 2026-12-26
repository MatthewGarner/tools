/* A page keeps still and keeps its place. Three promises: nothing jumps while a tool loads (the page below the title waits
   unpainted for the first drawing: assets/page.css data-boot, assets/identity-lab.css for the Lab), a refresh comes back to
   the view the reader chose (assets/last-view.js) without saving an untouched example, and a fresh visit or a shared link
   opens on its own view. Run with both servers up, or set BASE / EBASE like the sibling suites. */
import {chromium} from 'playwright';
import {report, tally, until} from './_harness.mjs';
import {LAB_ROUTES} from '../suite-pages.mjs';

const T = process.env.BASE || 'http://localhost:8087';
const E = process.env.EBASE || process.env.ENERGY_BASE || 'http://localhost:' + (process.env.EPORT || 8089);
const results = [];
const ok = (name, pass, detail = '') => { const line = (pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? ' — ' + detail : ''); results.push(line); console.log(line); };
const browser = await chromium.launch();
const WIDE = {viewport: {width: 1440, height: 760}}, PHONE = {viewport: {width: 390, height: 780}, isMobile: true, hasTouch: true};
async function open(options){
  const context = await browser.newContext({serviceWorkers: 'block', ...options});
  context.setDefaultTimeout(10000); context.setDefaultNavigationTimeout(20000);
  return context;
}
async function pool(jobs, size = 4){
  const queue = [...jobs];
  await Promise.all(Array.from({length: size}, async () => { while(queue.length) await queue.shift()(); }));
}

/* ---- nothing jumps ---- */
/* The files arrive one at a time, 50ms late, as they do on a network: a local server hides the jump. */
async function shift(url, options, wait = true){
  const context = await open(options);
  try{
    await context.route('**/*', async route => { await new Promise(done => setTimeout(done, 50)); 
      if(wait || route.request().resourceType() !== 'document') return route.continue().catch(() => {});
      const page = await route.fetch();
      return route.fulfill({response: page, body: (await page.text()).replaceAll('data-boot="hold"', '')});
    });
    await context.addInitScript(() => {
      window.moved = 0;
      new PerformanceObserver(list => { for(const entry of list.getEntries()) if(!entry.hadRecentInput) window.moved += entry.value; })
        .observe({type: 'layout-shift', buffered: true});
    });
    const page = await context.newPage();
    await page.goto(url, {waitUntil: 'load'});
    /* the first drawing has released the page itself, not the 2s fallback */
    const released = await until(() => page.evaluate(() => !document.querySelector('[data-boot=hold],body[data-boot]')), {timeout: 6000});
    await page.waitForTimeout(700);
    return {released, moved: await page.evaluate(() => window.moved)};
  }finally{ await context.close(); }
}
const TOOLS = ['rank', 'tree', 'roadmap', 'timeline', 'case', 'gauge', 'premortem', 'fermi', 'bets', 'duel', 'why', 'map', 'wardley', 'paths',
  'proxy', 'alarm', 'signal-vs-noise', 'flow'].map(tool => [tool, T + '/' + tool + '/']);
const ENERGY = ['cycles', 'risk', 'frequency', 'merit-order'].map(tool => [tool, E + '/energy/' + tool + '/']);
const LAB = LAB_ROUTES.map(tool => ['lab ' + tool, T + '/lab/' + tool + '/']);
const LIMIT = .05;   // half of what a browser calls good; most pages measure 0
await pool([...TOOLS, ...ENERGY, ...LAB].flatMap(([name, url]) => [['desktop', WIDE], ['phone', PHONE]].map(([seen, options]) => async () => {
  const {released, moved} = await shift(url, options);
  ok(`${name} (${seen}): nothing jumps while it loads`, released && moved <= LIMIT, released ? moved.toFixed(3) : 'never released');
})));
/* the control: the same page, painted from the start, moves */
const {moved} = await shift(T + '/why/', WIDE, false);
ok('control: without the wait, a page does jump', moved > .1, moved.toFixed(3));

/* ---- a refresh keeps the view ---- */
const on = selector => page => page.evaluate(sel => { const el = document.querySelector(sel); return !!el && (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true'); }, selector);
const surface = name => page => page.evaluate(want => document.getElementById('workspace').dataset.surface === want, name);
const VIEWS = [
  ['premortem', T, '#viewtoggle [data-view=board]'], ['bets', T, '[data-view=quadrant]'], ['why', T, '#viewmap'], ['gauge', T, '#viewparticipant'],
  ['fermi', T, '#viewtree'], ['flow', T, '#lens-expedite'], ['timeline', T, '#stylepicker [data-style=field]'],
  ['roadmap', T, '[data-do="tab:Proposals"]'], ['paths', T, '[data-act=reverse]', surface('reverse')], ['proxy', T, '[data-act=watch]', surface('watch')],
  ['energy/cycles', E, '#tab-battery'], ['energy/risk', E, '#tab-market'], ['energy/frequency', E, '#tab-batt'], ['energy/merit-order', E, '#tabs button:nth-of-type(2)'],
];
await pool(VIEWS.map(([name, base, button, shown = on(button)]) => async () => {
  const context = await open(WIDE), url = `${base}/${name}/`;
  try{
    const page = await context.newPage();
    await page.goto(url, {waitUntil: 'networkidle'});
    const before = await shown(page);
    await page.locator(button).first().click();
    const chosen = await until(() => shown(page));
    await page.waitForTimeout(700);   // past the 400ms write of the address
    await page.reload({waitUntil: 'networkidle'});
    ok(`${name}: a refresh comes back to the chosen view`, !before && chosen && await until(() => shown(page)));
    const saved = await page.evaluate(() => Object.keys(localStorage).filter(key => key.endsWith('-src') || key.startsWith('premortem:') || key.startsWith('mg:work-meta:')));
    ok(`${name}: and the untouched example is still not saved`, saved.length === 0, saved.join(', '));
    await page.goto('about:blank');
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForTimeout(300);
    ok(`${name}: a new visit opens on the first view`, !await shown(page));
  }catch(error){ ok(`${name}: the view check ran`, false, error.message.split('\n')[0]); }
  finally{ await context.close(); }
}));

/* ---- Premortem: the open register survives, and a link carries its view ---- */
{
  const context = await open(WIDE);
  const page = await context.newPage();
  await page.goto(T + '/premortem/', {waitUntil: 'networkidle'});
  await page.locator('#homebtn').click();
  await page.locator('#newbtn').click();
  await page.locator('[data-field=title]').fill('Harbour launch');
  await page.locator('[data-view=board]').click();
  await page.waitForTimeout(500);   // past the 300ms autosave
  await page.reload({waitUntil: 'networkidle'});
  ok('premortem: a refresh reopens the same register, not the list', await until(() => page.evaluate(() =>
    !document.getElementById('workspace').hidden && document.getElementById('workspace').dataset.view === 'board')));
  const link = await page.evaluate(async () => {
    const {toShareLink} = await import('./links.js'), {exampleDoc} = await import('./register.js');
    return toShareLink(exampleDoc(), 'board');
  });
  const reader = await context.newPage();
  await reader.goto(T + '/premortem/' + link, {waitUntil: 'networkidle'});
  ok('premortem: a shared link opens on the view it was shared from', await until(() => reader.evaluate(() =>
    document.getElementById('workspace').dataset.view === 'board' && !document.getElementById('importstrip').hidden)));
  await context.close();
}

await browser.close();
report('steady', {...tally(results), min: (TOOLS.length + ENERGY.length + LAB.length) * 2 + 1 + VIEWS.length * 3 + 2});
