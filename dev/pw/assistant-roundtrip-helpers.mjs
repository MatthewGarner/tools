/* Shared by the assistant round trip suites: a clipboard the test controls, the editor's text, File items by name. */

/* The page's clipboard, replaced by one that records what a click wrote (reading the ClipboardItem it was handed, as a
   browser does) and answers readText with `text`, or refuses it (Firefox, a denied permission). */
export async function installClipboard(page, {text = '', refuseRead = false}){
  await page.evaluate(({text, refuseRead}) => {
    window.clip = {written: null};
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
      write: async items => { window.clip.written = await (await items[0].getType('text/plain')).text(); },
      writeText: async value => { window.clip.written = value; },
      readText: async () => { if(refuseRead) throw new DOMException('Read permission denied.', 'NotAllowedError'); return text; },
    }});
  }, {text, refuseRead});
}

/* the source editor, opened if the page keeps it behind its tab (a phone, a reading view) */
export async function openEditor(page, phone){
  const content = page.locator('.cm-content');
  if(await content.isVisible()) return;
  const tab = page.locator('#railtab:visible, #editsource:visible').first();   // the rail's own tab, or the header's Edit source
  if(phone) await tab.tap(); else await tab.click();
  await content.waitFor({state: 'visible'});
}
export async function editorText(page){
  await openEditor(page, (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)));
  return page.evaluate(() => [...document.querySelectorAll('.cm-content .cm-line')].map(line => line.textContent).join('\n'));
}

export async function fileMenuItem(page, name, phone){
  const file = page.locator('[data-shell-file]');
  if(!(await file.evaluate(el => el.open))){ const summary = file.locator('summary'); if(phone) await summary.tap(); else await summary.click(); }
  const item = file.getByRole('button', {name, exact: true});
  if(phone) await item.tap(); else await item.click();
}
export const status = page => page.locator('.tool-status').innerText();

/* the worked example under `## <section>` in DSL.md, without the fence */
export function exampleOf(md, section){
  const m = new RegExp('```dsl\\s+tool=' + section.replace('/', '\\/') + '\\s*\\n([\\s\\S]*?)```').exec(md);
  if(!m) throw new Error('DSL.md has no worked example for ' + section);
  return m[1].replace(/\n$/, '');
}
