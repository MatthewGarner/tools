/* The assistant round trip on real pages: File > Copy syntax for an assistant puts the tool's brief on the clipboard
   (also offline); File > Paste source puts a fenced answer back as one undoable change, draws it with no warnings,
   asks in a box when the clipboard is refused, and says so when there is nothing to paste; a fenced answer pasted
   over the whole document works too; a foreign document gets the line that points at Copy syntax. Roadmap, Timeline,
   Why and Risk transfer at 1280 and on an iPhone 13, Case for the foreign document. */
import {chromium, devices} from 'playwright';
import {readFileSync} from 'node:fs';
import {trackErrors, report, tally, until} from './_harness.mjs';
import {installClipboard, editorText, openEditor, fileMenuItem, status, exampleOf} from './assistant-roundtrip-helpers.mjs';

const BASE = process.env.BASE || 'http://localhost:8087';
const EBASE = process.env.EBASE || process.env.ENERGY_BASE || 'http://localhost:' + (process.env.EPORT || 8089);
const md = readFileSync(new URL('../../DSL.md', import.meta.url), 'utf8');
const results = [];
const ok = (name, pass) => { results.push((pass ? 'PASS ' : 'FAIL ') + name); if(!pass) console.log('FAIL ' + name); };

const TOOLS = [
  {section: 'roadmap', path: BASE + '/roadmap/', name: 'Roadmap', url: 'https://tools.matthewgarner.me/roadmap/'},
  {section: 'timeline', path: BASE + '/timeline/', name: 'Timeline', url: 'https://tools.matthewgarner.me/timeline/'},
  {section: 'why', path: BASE + '/why/', name: 'Why', url: 'https://tools.matthewgarner.me/why/'},
  {section: 'energy/risk', path: EBASE + '/risk/', name: 'Risk transfer', url: 'https://energy.matthewgarner.me/risk/'},
];
const CONTEXTS = [
  ['1280', {viewport: {width: 1280, height: 800}}, false],
  ['iPhone 13', {...devices['iPhone 13']}, true],
];

const browser = await chromium.launch();

for(const [view, options, phone] of CONTEXTS){
  const context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'});
  for(const tool of TOOLS){
    const where = `${tool.section} at ${view}`, page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = trackErrors(page);
    await page.goto(tool.path, {waitUntil: 'networkidle'});
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await page.locator('#preview svg').first().waitFor();
    const example = exampleOf(md, tool.section), fenced = '```dsl\n' + example + '\n```';
    const press = target => phone ? target.tap() : target.click();
    const before = await editorText(page);

    /* ---- the menu: the two items in order, tall enough to touch, inside the viewport ---- */
    await press(page.locator('[data-shell-file] summary'));
    const rows = await page.locator('[data-shell-file] .tool-menu').locator('button, a').evaluateAll(els => els.filter(el => el.checkVisibility()).map(el => ({label: el.textContent.trim(), h: el.getBoundingClientRect().height})));
    const labels = rows.map(r => r.label), at = labels.indexOf('Copy syntax for an assistant');
    ok(`${where}: Paste source sits directly after Copy syntax for an assistant`, at >= 0 && labels[at + 1] === 'Paste source');
    const menu = await page.locator('[data-shell-file] .tool-menu').boundingBox(), vp = page.viewportSize();
    ok(`${where}: the open File menu is inside the viewport (${Math.round(menu.x)},${Math.round(menu.y)} ${Math.round(menu.width)}x${Math.round(menu.height)} in ${vp.width}x${vp.height})`,
      menu.x >= 0 && menu.y >= 0 && menu.x + menu.width <= vp.width && menu.y + menu.height <= vp.height);
    if(phone) ok(`${where}: every File row is at least 44px tall (shortest ${Math.min(...rows.map(r => r.h)).toFixed(1)}px)`, rows.every(r => r.h >= 44 - 0.5));
    await page.keyboard.press('Escape');

    /* ---- Copy syntax: the brief carries this tool's own example, offline-independent here ---- */
    await installClipboard(page, {text: ''});
    await fileMenuItem(page, 'Copy syntax for an assistant', phone);
    await page.waitForFunction(() => window.clip.written);
    const brief = await page.evaluate(() => window.clip.written);
    ok(`${where}: the brief names ${tool.name} and its address`, brief.startsWith(`Write source for the ${tool.name} tool at ${tool.url}.\n`));
    ok(`${where}: the brief carries the tool's own worked example and the shared conventions`, brief.includes('```dsl tool=' + tool.section + '\n' + example) && brief.includes('## Shared conventions'));
    ok(`${where}: the brief asks for the source only and says how it comes back`, brief.includes('Reply with the source only, in one code block, with no commentary inside the block.') && brief.includes('File > Paste source'));
    ok(`${where}: the status says the syntax was copied and how it comes back`, /^Syntax copied\..*File > Paste source/.test(await status(page)));

    /* ---- Paste source: a fenced answer replaces the document, draws, undoes ---- */
    await installClipboard(page, {text: 'Here is the source:\n\n' + fenced + '\n\nLeft out: nothing.'});
    await fileMenuItem(page, 'Paste source', phone);
    const lines = example.split('\n').length;
    await until(async () => (await status(page)).startsWith('Source replaced'), {timeout: 6000});
    await page.waitForTimeout(1200);   // KEPT SETTLE: the page re-reads after 120ms and the status waits a quiet 250ms for the warnings list
    ok(`${where}: the status says what happened, with no warnings (${await status(page)})`, await status(page) === `Source replaced (${lines} lines). Undo brings the last one back.`);
    await openEditor(page, phone);
    ok(`${where}: the document is the fenced example, fence and lead-in gone`, await editorText(page) === example);
    ok(`${where}: it draws the artefact with no warnings`, await page.locator('#preview svg').count() >= 1 && await page.locator('#warns li').count() === 0 && await page.locator('[data-unread-note]').count() === 0);
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+z');
    ok(`${where}: Undo brings the last document back`, await until(async () => await editorText(page) === before, {timeout: 4000}));

    /* ---- nothing to paste ---- */
    await installClipboard(page, {text: ' \n '});
    await fileMenuItem(page, 'Paste source', phone);
    await until(async () => (await status(page)) === 'Nothing to paste. Copy the source first.');
    ok(`${where}: an empty clipboard says so and changes nothing`, await editorText(page) === before);

    /* ---- the clipboard is refused: a box, focus in it, Cancel changes nothing, Replace source does the work ---- */
    await installClipboard(page, {refuseRead: true});
    await fileMenuItem(page, 'Paste source', phone);
    const dialog = page.getByRole('dialog', {name: 'Paste source'});
    await dialog.waitFor();
    const box = dialog.getByLabel('Paste the source here');
    ok(`${where}: the box is labelled and has focus`, await box.evaluate(el => el === document.activeElement));
    await box.fill(fenced);
    await press(dialog.getByRole('button', {name: 'Cancel', exact: true}));
    await dialog.waitFor({state: 'detached'});
    ok(`${where}: Cancel changes nothing and gives focus back to File`, await editorText(page) === before && await page.evaluate(() => document.activeElement?.matches('[data-shell-file] summary')));
    await fileMenuItem(page, 'Paste source', phone);
    await dialog.waitFor();
    await dialog.getByLabel('Paste the source here').fill(fenced);
    await press(dialog.getByRole('button', {name: 'Replace source', exact: true}));
    await dialog.waitFor({state: 'detached'});
    await until(async () => (await status(page)).startsWith('Source replaced'));
    ok(`${where}: Replace source puts the cleaned text in`, await editorText(page) === example);
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+z');
    await until(async () => await editorText(page) === before, {timeout: 4000});

    /* ---- a fenced answer pasted over the whole document; a paste into the middle is left alone ---- */
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.evaluate(text => { const data = new DataTransfer(); data.setData('text/plain', text);
      document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true})); }, fenced);
    ok(`${where}: select all and paste of a fenced answer gives its source`, await until(async () => await editorText(page) === example, {timeout: 4000}));
    await page.keyboard.press('ControlOrMeta+z');
    await until(async () => await editorText(page) === before, {timeout: 4000});
    await page.keyboard.press('ControlOrMeta+End');
    await page.evaluate(text => { const data = new DataTransfer(); data.setData('text/plain', text);
      document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true})); }, fenced);
    ok(`${where}: a paste into the middle of a document is exactly as typed`, await until(async () => (await editorText(page)) === before + fenced, {timeout: 4000}));
    await page.keyboard.press('ControlOrMeta+z');

    ok(`${where}: no console or page errors`, errors.length === 0);
    if(errors.length) console.log(where, errors);
    await page.close();
  }
  await context.close();
}

/* ---- Part C: a foreign document gets the line that points at Copy syntax; its own source does not ---- */
{
  const context = await browser.newContext({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  const page = await context.newPage(), errors = trackErrors(page);
  page.setDefaultTimeout(8000);
  await page.goto(BASE + '/case/', {waitUntil: 'networkidle'});
  await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  const note = `# Q2 build choice\n\nStatus: we are leaning to build.\n\n## Options\n- Build in house: 8 weeks, risky\n- Buy a vendor tool: 3 weeks, costs money\n- Do nothing\n\nOwner: Sam\nReview in March, see notes.\n`;
  const line = 'Most of this was not read as Case file syntax. File > Copy syntax for an assistant gives you a brief that turns notes like these into it.';
  await installClipboard(page, {text: note});
  await fileMenuItem(page, 'Paste source', false);
  await page.locator('[data-unread-note]').waitFor(); 
  ok('case: a Markdown note shows the line above the warnings', await page.locator('[data-unread-note]').innerText() === line);
  ok('case: the line sits directly above the warnings list and is not a warning', await page.evaluate(() => document.querySelector('[data-unread-note]').nextElementSibling === document.getElementById('warns') && !document.getElementById('warns').contains(document.querySelector('[data-unread-note]'))));
  await page.waitForTimeout(1200);   // KEPT SETTLE: as above, the status waits a quiet 250ms for the warnings list
  const warnings = await page.locator('#warns li').count();
  ok(`case: the status counts the tool's own warnings only (${warnings})`, warnings > 0 && (await status(page)).endsWith(` ${warnings} warning${warnings === 1 ? '' : 's'} below the editor.`));
  await installClipboard(page, {text: '```dsl\n' + exampleOf(md, 'case') + '\n```'});
  await fileMenuItem(page, 'Paste source', false);
  await until(async () => (await page.locator('[data-unread-note]').count()) === 0);
  ok('case: its own example takes the line away again', await page.locator('#warns li').count() === 0);
  ok('case: no console or page errors', errors.length === 0);
  await context.close();
}

/* ---- the same Markdown note into every tool with a section in DSL.md: it never throws (a tokenizer that does not
   advance, an engine that cannot read the lines), and the line appears exactly where the tool can say "not read" ---- */
{
  const ALL = [
    ['proxy', BASE + '/proxy/', true], ['paths', BASE + '/paths/', false], ['roadmap', BASE + '/roadmap/', true], ['wardley', BASE + '/wardley/', false],
    ['bets', BASE + '/bets/', false], ['timeline', BASE + '/timeline/', true], ['map', BASE + '/map/', false], ['tree', BASE + '/tree/', false],
    ['why', BASE + '/why/', false], ['gauge', BASE + '/gauge/', true], ['energy/cycles', EBASE + '/cycles/', true], ['energy/risk', EBASE + '/risk/', true],
    ['case', BASE + '/case/', true],
  ];
  const note = `# Q2 build choice\n\nStatus: we are leaning to build.\n\n## Options\n- Build in house: 8 weeks, risky\n- Buy a vendor tool: 3 weeks, costs money\n- Do nothing\n\nOwner: Sam\nReview in March, see notes.\n`;
  const context = await browser.newContext({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce', serviceWorkers: 'block'});
  for(const [section, path, flagged] of ALL){
    const page = await context.newPage(), errors = trackErrors(page);
    page.setDefaultTimeout(8000);
    await page.goto(path, {waitUntil: 'networkidle'});
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await installClipboard(page, {text: note});
    await fileMenuItem(page, 'Paste source', false);
    ok(`${section}: a Markdown note is accepted as source`, !!(await until(async () => (await status(page)).startsWith('Source replaced (11 lines)'), {timeout: 6000})));
    await page.waitForTimeout(1200);   // KEPT SETTLE: the page re-reads after 120ms, a worker may follow, and the status waits a quiet 250ms
    const shown = await page.locator('[data-unread-note]').count();
    ok(`${section}: the "not read" line is ${flagged ? 'shown' : 'not shown (its parser reads every line as something, so its warnings cannot say "not read")'}`, flagged ? shown === 1 : shown === 0);
    if(shown){ const said = (await page.locator('[data-unread-note]').textContent()), head = (await page.locator('[data-shell-row] h1').textContent()).trim();
      ok(`${section}: the line names the tool as its header does ("${head}": "${said.slice(0, 60)}")`, said.startsWith('Most of this was not read as ' + head + ' syntax.')); }
    ok(`${section}: no console or page errors on a foreign document (${errors.join('; ')})`, errors.length === 0);
    await page.close();
  }
  await context.close();
}

/* ---- offline: the reference is in the installed cache on both origins ---- */
for(const tool of [TOOLS[0], TOOLS[3]]){
  const origin = new URL(tool.path).origin;
  const context = await browser.newContext({viewport: {width: 1280, height: 800}, serviceWorkers: 'allow'});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(origin + '/', {waitUntil: 'networkidle'});
  const installed = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 40000))]));
  ok(`${tool.section}: the origin's service worker installs`, installed);
  if(!installed){ await context.close(); continue; }
  await page.waitForFunction(async () => !!(await caches.match('/DSL.md')), null, {timeout: 40000});
  await page.goto(tool.path, {waitUntil: 'networkidle'});
  await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  await context.setOffline(true);
  await installClipboard(page, {text: ''});
  await fileMenuItem(page, 'Copy syntax for an assistant', false);
  await page.waitForFunction(() => window.clip.written, null, {timeout: 8000});
  const brief = await page.evaluate(() => window.clip.written);
  ok(`${tool.section}: offline, Copy syntax still gives the brief`, brief.startsWith(`Write source for the ${tool.name} tool at ${tool.url}.`) && brief.includes(exampleOf(md, tool.section)));
  ok(`${tool.section}: offline, the status says it was copied`, (await status(page)).startsWith('Syntax copied.'));
  await context.close();
}

await browser.close();
console.log(results.join('\n'));
report('assistant-roundtrip', {...tally(results), min: 60});
