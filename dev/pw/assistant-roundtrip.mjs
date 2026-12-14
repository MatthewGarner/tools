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
const line = name => `The tool did not read most of this as ${name} syntax. File > Copy syntax for an assistant gives a brief that turns notes like these into source.`;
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

// Count real parser calls through the next saved URL, including any observer
// microtasks and worker redraws. Direct typing has no separate paste preview.
for(const [tool, clean] of [
  ['map', 'title: Landmarks\nOne @ 10,20\nTwo @ 20,40\nThree @ 30,60'],
  ['bets', 'title: Launch\nG\n  One: stake 10, odds 40-60%, payoff 20-30\n  Two: stake 15, odds 30-40%, payoff 20-60'],
]){
  const page = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'});
  await page.route('**/'+tool+'/parse.js', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('export function parse(text){',
      'export function parse(text){ (globalThis.parsed ??= []).push(text);');
    await route.fulfill({response, body});
  });
  await page.goto(BASE+'/'+tool+'/', {waitUntil:'networkidle'});
  await openEditor(page, false);
  for(const text of [clean, 'invalid: option.\nunknown: setting.\nAnother sentence.\n- Last line.']){
    // Select the entire virtual document, including off-screen lines.
    await page.locator('.cm-content').press('ControlOrMeta+a');
    await page.keyboard.insertText(text);
    // Opening Map's rail can publish the URL at 100 ms, before the 120 ms
    // typing debounce. Its draft save proves the new revision was drawn.
    const saved = await until(() => page.evaluate(async ([key, expected]) =>
      localStorage.getItem(key) === expected &&
      (await (await import('/assets/series.js')).readHashState())?.t === expected, [tool + '-src', text]));
    const count = await page.evaluate(expected => window.parsed.filter(s => s === expected).length, text);
    console.log(tool, text === clean ? 'clean' : 'prose', 'parses', count);
    ok(tool + ' draws and checks the same revision with one parse (' + count + ')', saved && count === 1);
  }
  await page.close();
}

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
    ok(`${where}: the status says what happened, with no warnings (${await status(page)})`, await status(page) === `Source replaced (${lines} lines). Undo restores the earlier source.`);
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

/* ---- Part C: a foreign document gets the line that points at Copy syntax (in the warnings list's own place, size and
   ink), and the status says so; its own source does not. The seven tools whose parsers can say "not read". ---- */
{
  const SEVEN = [
    ['proxy', BASE + '/proxy/', 'Proxy Hunt'], ['roadmap', BASE + '/roadmap/', 'Roadmap'], ['timeline', BASE + '/timeline/', 'Timeline'],
    ['gauge', BASE + '/gauge/', 'Gauge'], ['energy/cycles', EBASE + '/cycles/', 'Cycle budget'], ['energy/risk', EBASE + '/risk/', 'Risk transfer'],
    ['case', BASE + '/case/', 'Case file'],
  ];
  const note = `# Q2 build choice\n\nStatus: we are leaning to build.\n\n## Options\n- Build in house: 8 weeks, risky\n- Buy a vendor tool: 3 weeks, costs money\n- Do nothing\n\nOwner: Sam\nReview in March, see notes.\n`;
  const shots = process.env.SHOT_DIR;
  for(const [view, options, phone] of CONTEXTS){
    const context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'});
    for(const [section, path, name] of SEVEN){
      const where = `${section} at ${view}`, page = await context.newPage(), errors = trackErrors(page);
      page.setDefaultTimeout(8000);
      await page.goto(path, {waitUntil: 'networkidle'});
      await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
      await installClipboard(page, {text: note});
      await fileMenuItem(page, 'Paste source', phone);
      await page.locator('[data-unread-note]').waitFor({state: 'attached'});
      await page.waitForTimeout(1200);   // KEPT SETTLE: the page re-reads after 120ms, a worker may follow, and the status waits a quiet 250ms
      const warnings = await page.locator('#warns li').count(), said = await status(page);
      /* what the person can see before opening anything: is the list on screen, and is there a control named for the source */
      const listShown = await page.locator('#warns').isVisible();   // in the layout (a phone scrolls to it); false when the rail is collapsed
      const hasSourceControl = await page.locator('#railtab:visible, #editsource:visible').filter({hasText: /source/i}).count() + await page.locator('#railtab:visible[aria-label*="source" i], #editsource:visible[aria-label*="source" i]').count() > 0;
      process.stdout.write(`  ${where}: list on screen ${listShown}, control named for the source ${hasSourceControl}\n`);
      const count = `${warnings} warning${warnings === 1 ? '' : 's'}`;
      const want = `Source replaced (11 lines). The tool did not read most of it as ${name} syntax. Undo restores the earlier source. ${count}${!listShown && hasSourceControl ? ': open the source to read them.' : '.'}`;
      ok(`${where}: the status counts the warnings, says most of it was not read, and points at the source only when the list is out of sight and a control opens it ("${said}")`, said === want);
      if(await page.locator('#railtab:visible, #editsource:visible').count() || await page.locator('.cm-content').isVisible()) await openEditor(page, phone);
      if(!(await page.locator('#warns').isVisible())){
        /* Gauge on a phone keeps its editor collapsed and shows no control that opens it, so its authoring screen carries the
           same warnings in a block of its own (data-warnings-mirror): on screen, inside the viewport, the same words and order */
        const mirror = await page.evaluate(() => {
          const el = document.querySelector('[data-warnings-mirror]');
          if(!el) return null;
          const shown = n => n.checkVisibility() && getComputedStyle(n).visibility !== 'hidden', vw = document.documentElement.clientWidth;
          const inside = n => { const b = n.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= vw + 0.5; };
          const items = [...el.querySelectorAll('li')];
          return {visible: shown(el) && inside(el), head: el.querySelector('p')?.innerText, items: items.filter(shown).map(li => li.innerText), allInside: items.every(inside),
            source: [...document.querySelectorAll('#warns li')].map(li => li.textContent)};   // the source list is hidden here: read as the reference, not as what is shown
        });
        ok(`${where}: the warnings are on screen in a block of their own, inside the viewport`, !!mirror && mirror.visible && mirror.allInside);
        ok(`${where}: its heading counts them (${mirror?.head})`, !!mirror && mirror.head === `The source has ${warnings} warnings:`);
        const pointer = await page.evaluate(() => { const p = document.querySelector('[data-warnings-mirror] [data-unread-mirror]'); if(!p) return null;
          const b = p.getBoundingClientRect(), vw = document.documentElement.clientWidth; return {text: p.innerText, shown: p.checkVisibility() && b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= vw + 0.5}; });
        ok(`${where}: the block carries the pointer at File > Copy syntax for an assistant, on screen (${pointer?.text})`, !!pointer && pointer.shown && pointer.text === line(name));
        ok(`${where}: each warning reads as the source list's, in its order (${mirror?.items.length} of ${warnings})`, !!mirror && warnings > 0 && mirror.items.length === warnings && mirror.items.join('|') === mirror.source.join('|'));
        ok(`${where}: the status is the exact sentence, the list being on screen ("${said}")`, said === `Source replaced (11 lines). The tool did not read most of it as Gauge syntax. Undo restores the earlier source. ${warnings} warnings.`);
        if(shots){ await page.locator('[data-warnings-mirror]').scrollIntoViewIfNeeded(); await page.screenshot({path: `${shots}/gauge-390-warnings.png`}); }
        ok(`${where}: no console or page errors`, errors.length === 0);
        await page.close(); continue;
      }
      const note$ = page.locator('[data-unread-note]');
      await note$.scrollIntoViewIfNeeded();
      ok(`${where}: the line reads as written`, (await note$.textContent()) === line(name));
      const geo = await page.evaluate(() => {
        const note = document.querySelector('[data-unread-note]'), r = note.getBoundingClientRect(), first = document.querySelector('#warns li').getBoundingClientRect(),
          cs = getComputedStyle(note), ws = getComputedStyle(document.querySelector('#warns li'));
        const bad = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for(let n = walker.nextNode(); n; n = walker.nextNode()){
          const el = n.parentElement;
          if(note.contains(n) || !n.textContent.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName) || el.checkVisibility?.() === false) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          for(const t of range.getClientRects()){
            const ox = Math.min(t.right, r.right) - Math.max(t.left, r.left), oy = Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top);
            if(t.width >= 1 && t.height >= 1 && ox > 1 && oy > 1) bad.push(el.tagName.toLowerCase() + ':' + n.textContent.trim().slice(0, 30));
          }
        }
        return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, firstLeft: first.left, vw: document.documentElement.clientWidth, size: cs.fontSize, wsize: ws.fontSize, lh: cs.lineHeight, wlh: ws.lineHeight,
          colour: cs.color, wcolour: ws.color, bad, above: note.getBoundingClientRect().bottom <= first.top + 0.5};
      });
      ok(`${where}: the line's left edge is the first warning's (${geo.left.toFixed(1)} and ${geo.firstLeft.toFixed(1)})`, Math.abs(geo.left - geo.firstLeft) <= 1);
      ok(`${where}: the line is inside the viewport (${geo.left.toFixed(1)}-${geo.right.toFixed(1)} of ${geo.vw})`, geo.left >= 0 && geo.right <= geo.vw + 0.5);
      ok(`${where}: the line overlaps no other text (${geo.bad.join(', ')})`, geo.bad.length === 0);
      ok(`${where}: the line sits above the first warning and takes its size and line height (${geo.size}/${geo.lh} against ${geo.wsize}/${geo.wlh})`, geo.above && geo.size === geo.wsize && geo.lh === geo.wlh);
      ok(`${where}: the line is ink, not the error colour (${geo.colour} against ${geo.wcolour})`, geo.colour !== geo.wcolour);
      if(shots){ await page.screenshot({path: `${shots}/${section.replace('/', '-')}-${phone ? '390' : '1280'}.png`}); }
      ok(`${where}: no console or page errors`, errors.length === 0);
      await page.close();
    }
    await context.close();
  }
  /* the source open, the list is on screen: the plain count, and Case's own example takes the line away again */
  {
    const context = await browser.newContext({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce', serviceWorkers: 'block'});
    const page = await context.newPage(), errors = trackErrors(page);
    page.setDefaultTimeout(8000);
    await page.goto(BASE + '/timeline/', {waitUntil: 'networkidle'});
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await page.locator('#preview svg').first().waitFor();
    await openEditor(page, false);
    await installClipboard(page, {text: note});
    await fileMenuItem(page, 'Paste source', false);
    await page.waitForTimeout(1500);   // KEPT SETTLE: as above
    const warnings = await page.locator('#warns li').count();
    ok(`timeline with the source open: "${await status(page)}"`, (await status(page)) === `Source replaced (11 lines). The tool did not read most of it as Timeline syntax. Undo restores the earlier source. ${warnings} warning${warnings === 1 ? '' : 's'}.`);
    await installClipboard(page, {text: '```dsl\n' + exampleOf(md, 'timeline') + '\n```'});
    await fileMenuItem(page, 'Paste source', false);
    await until(async () => (await page.locator('[data-unread-note]').count()) === 0);
    ok('timeline: its own example takes the line away again and the status has no warnings', await page.locator('#warns li').count() === 0 && /^Source replaced \(\d+ lines\)\. Undo restores the earlier source\.$/.test(await status(page)));
    ok('timeline: no console or page errors', errors.length === 0);
    await context.close();
  }
  /* Why with its source closed: the status counts the warnings and points at the control called "Edit source". Why used to be a tool
     whose parser could not say "not read", so this line said nothing of the kind; since 2026-12-06 its warnings are counted, and it does. */
  {
    const context = await browser.newContext({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce', serviceWorkers: 'block'});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(BASE + '/why/', {waitUntil: 'networkidle'});
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await installClipboard(page, {text: note});
    await fileMenuItem(page, 'Paste source', false);
    await page.waitForTimeout(1500);   // KEPT SETTLE: as above
    const warnings = await page.locator('#warns li').count();
    ok(`why (the source closed, a control called "Edit source"): "${await status(page)}"`, (await status(page)) === `Source replaced (11 lines). The tool did not read most of it as Why syntax. Undo restores the earlier source. ${warnings} warnings: open the source to read them.`);
    await context.close();
  }
}

/* ---- Bets and Map take prose as something (a heading with no bets, a label with no position) and list no "not read" warning,
   so their parsers name the lines they made nothing of. A status email pasted through File > Paste source, or typed into the
   editor, gets the line and the status sentence; each tool's own example does not. ---- */
{
  const email = `Hi all,\n\nQuick update on the project. We are behind on the migration because the vendor was late.\nThe team is tired but positive.\nNext week we plan to finish testing and then decide on launch.\nLet me know if you have any questions or concerns about this.\n\nThanks,\nSam\n`;
  for(const [section, path, name] of [['bets', BASE + '/bets/', 'Bets'], ['map', BASE + '/map/', 'Map']]){
    for(const [view, options, phone] of CONTEXTS){
      const where = `${section} at ${view}`, context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'});
      const page = await context.newPage(), errors = trackErrors(page);
      page.setDefaultTimeout(8000);
      await page.goto(path, {waitUntil: 'networkidle'});
      await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
      await page.locator('#preview svg').first().waitFor();
      await installClipboard(page, {text: email});
      await fileMenuItem(page, 'Paste source', phone);
      await until(async () => (await status(page)).startsWith('Source replaced'), {timeout: 6000});
      await page.waitForTimeout(1200);   // KEPT SETTLE: the page re-reads after 120ms and the status waits a quiet 250ms
      ok(`${where}: a pasted status email says most of it was not read (${await status(page)})`, (await status(page)).includes(`The tool did not read most of it as ${name} syntax.`));
      await page.locator('[data-unread-note]').waitFor({state: 'attached'});
      ok(`${where}: and the line points at Copy syntax for an assistant`, (await page.locator('[data-unread-note]').textContent()) === line(name));
      await installClipboard(page, {text: '```dsl\n' + exampleOf(md, section) + '\n```'});
      await fileMenuItem(page, 'Paste source', phone);
      ok(`${where}: its own example takes the line away again`, !!(await until(async () => (await page.locator('[data-unread-note]').count()) === 0, {timeout: 6000})));
      /* typed straight into the editor: the line follows the document, with no warning list moving */
      await openEditor(page, phone);
      await page.locator('.cm-content').click();
      await page.keyboard.press('ControlOrMeta+a');
      await page.evaluate(text => { const data = new DataTransfer(); data.setData('text/plain', text);
        document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true})); }, email);
      ok(`${where}: the same email pasted into the editor gets the line`, !!(await until(async () => (await page.locator('[data-unread-note]').count()) === 1, {timeout: 6000})));
      ok(`${where}: no console or page errors`, errors.length === 0);
      await context.close();
    }
  }
}

/* ---- Paths, Wardley, Tree, Why (and Map again) read a line of prose as something, so a meeting note about a reading app
   drew no "not read" line and a status that never said so. The same note, pasted at both widths, now gets both, and a
   legitimate first draft (a list of short names, which these tools hold) gets neither. ---- */
{
  const drafts = {
    paths: 'title: Lantern plan\nLaunch prep\nBeta\nStore review\n  Fix the login bug\n  Write release notes\n  Ask for feedback\n',
    wardley: 'title: Lantern platform\nReader\nLibrary\nSync\nOffline store\nPayments\nCloud hosting\n',
    tree: 'Bid for the contract\n  Bid\n    Win\n    Lose\n  No bid\n  Partner\n',
    why: 'Improve 90-day retention\nGrow paid readers\nReduce support load\nShip the offline library\nFix sync\n',
    map: 'title: Lantern\nReader trust\nOffline mode\nSearch\nPayments\nBookmarks\n',
  };
  const meeting = `Reading app sync, Tuesday\n\nAttendees: Priya, Tom, Aisha\n\nWe talked about the offline library. Priya thinks the download queue is the main risk.\nTom will look at the sync bug before the next release.\nAisha wants to cut the bookmarks redesign for now.\n\nNext steps\n- Priya to write up the queue problem\n- Tom to fix sync\n- Revisit bookmarks in the spring\n`;
  for(const [section, path, name] of [['paths', BASE + '/paths/', 'Paths'], ['wardley', BASE + '/wardley/', 'Wardley'], ['tree', BASE + '/tree/', 'Tree'], ['why', BASE + '/why/', 'Why'], ['map', BASE + '/map/', 'Map']]){
    for(const [view, options, phone] of CONTEXTS){
      const where = `${section} at ${view}`, context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'});
      const page = await context.newPage(), errors = trackErrors(page);
      page.setDefaultTimeout(8000);
      await page.goto(path, {waitUntil: 'networkidle'});
      await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
      await installClipboard(page, {text: meeting});
      await fileMenuItem(page, 'Paste source', phone);
      await until(async () => (await status(page)).includes('The tool did not read most of it'), {timeout: 6000});
      await page.waitForTimeout(1200);   // KEPT SETTLE: the page re-reads after 120ms and the status waits a quiet 250ms
      ok(`${where}: a pasted meeting note says most of it was not read (${await status(page)})`, (await status(page)).includes(`The tool did not read most of it as ${name} syntax.`));
      await page.locator('[data-unread-note]').waitFor({state: 'attached'});
      ok(`${where}: and the line points at Copy syntax for an assistant`, (await page.locator('[data-unread-note]').textContent()) === line(name));
      await installClipboard(page, {text: drafts[section]});
      await fileMenuItem(page, 'Paste source', phone);
      ok(`${where}: a first draft of short names takes the line away`, !!(await until(async () => (await page.locator('[data-unread-note]').count()) === 0, {timeout: 6000})));
      await page.waitForTimeout(1200);   // KEPT SETTLE: the status waits a quiet 250ms after the list stops changing
      ok(`${where}: and the status does not say it was not read ("${await status(page)}")`, !(await status(page)).includes('not read'));
      ok(`${where}: no console or page errors`, errors.length === 0);
      await context.close();
    }
  }
}

/* ---- the same Markdown note into every tool with a section in DSL.md: it never throws (a tokenizer that does not
   advance, an engine that cannot read the lines), and the line appears exactly where the tool can say "not read" ---- */
{
  const ALL = [
    ['proxy', BASE + '/proxy/', true], ['paths', BASE + '/paths/', false], ['roadmap', BASE + '/roadmap/', true], ['wardley', BASE + '/wardley/', true],
    ['bets', BASE + '/bets/', true], ['timeline', BASE + '/timeline/', true], ['map', BASE + '/map/', true], ['tree', BASE + '/tree/', true],
    ['why', BASE + '/why/', true], ['gauge', BASE + '/gauge/', true], ['energy/cycles', EBASE + '/cycles/', true], ['energy/risk', EBASE + '/risk/', true],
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
      ok(`${section}: the line names the tool as its header does ("${head}": "${said.slice(0, 60)}")`, said.startsWith('The tool did not read most of this as ' + head + ' syntax.')); }
    ok(`${section}: no console or page errors on a foreign document (${errors.join('; ')})`, errors.length === 0);
    await page.close();
  }
  await context.close();
}

/* ---- Rank: Copy syntax only, in both modes; its table goes into the page's own paste box in Pounds and weeks mode ---- */
{
  const table = (/```table tool=rank\s*\n([\s\S]*?)```/.exec(md) || [])[1].replace(/\n$/, '');
  for(const [view, options, phone] of CONTEXTS){
    const where = `rank at ${view}`, context = await browser.newContext({...options, reducedMotion: 'reduce', serviceWorkers: 'block'});
    const page = await context.newPage(), errors = trackErrors(page), press = target => phone ? target.tap() : target.click();
    page.setDefaultTimeout(8000);
    await page.goto(BASE + '/rank/', {waitUntil: 'networkidle'});
    await page.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await installClipboard(page, {text: ''});
    for(const mode of ['scores', 'units']){
      if(mode === 'units'){ await press(page.locator('#mode-units')); await page.locator('#upastebtn').waitFor({state: 'visible'}); }
      await page.evaluate(() => { window.clip.written = null; });
      await fileMenuItem(page, 'Copy syntax for an assistant', phone);
      await page.waitForFunction(() => window.clip.written, null, {timeout: 8000});
      const brief = await page.evaluate(() => window.clip.written);
      ok(`${where}, ${mode} mode: Copy syntax puts the Rank brief, with its table, on the clipboard`, brief.startsWith('Write a table for the Rank tool at https://tools.matthewgarner.me/rank/, for its Pounds and weeks mode.') && brief.includes(table));
      ok(`${where}, ${mode} mode: the brief ends by saying where the table goes`, brief.endsWith('“Paste from spreadsheet” box, in Pounds and weeks mode.'));
      ok(`${where}, ${mode} mode: the status says where to paste the table ("${await status(page)}")`, (await status(page)).includes('Paste from spreadsheet box, in Pounds and weeks mode.'));
      ok(`${where}, ${mode} mode: File has no Paste source`, await page.locator('[data-shell-file]').getByRole('button', {name: 'Paste source', exact: true}).count() === 0);
    }
    await press(page.locator('#upastebtn'));
    await page.locator('#upastearea').fill(table);
    await press(page.locator('#upastego'));
    await page.locator('#uverdict').waitFor({state: 'visible'});
    const rows = await page.locator('#urows tr').count(), verdict = (await page.locator('#uverdict').innerText()).replace(/\s+/g, ' ').trim();
    ok(`${where}: the table imports every row (${rows}), with nothing skipped or flagged ("${await page.locator('#uperr').innerText()}")`, rows === 7 && /^7 imported\./.test(await page.locator('#uperr').innerText()) && !/Skipped|needs? a|match no/.test(await page.locator('#uperr').innerText()));
    ok(`${where}: and Rank gives a verdict ("${verdict.slice(0, 80)}")`, verdict.length > 20);
    ok(`${where}: no console or page errors`, errors.length === 0);
    await context.close();
  }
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
