import assert from 'node:assert/strict';

/* Roadmap's File > Copy syntax for an assistant, on the real page. The clipboard is replaced by one that reads the
   ClipboardItem the click handed it, as a browser does; it records what a person would paste. */
export async function checkAssistantBrief(page, {tap = false} = {}){
  const press = target => tap ? target.tap() : target.click();
  await page.evaluate(() => {
    window.pasted = null;
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
      write: async items => { window.pasted = await (await items[0].getType('text/plain')).text(); },
      writeText: async text => { window.pasted = text; },
    }});
  });
  const open = async () => {
    await press(page.locator('[data-shell-file] summary'));
    return page.getByRole('button', {name: 'Copy syntax for an assistant', exact: true});
  };
  const item = await open();
  assert.ok(await item.isEnabled(), 'the item is live once Roadmap has offered it');
  const labels = await page.locator('[data-shell-file] .tool-menu > *').allTextContents();
  assert.equal(labels[labels.findIndex(t => t.trim() === 'Import markdown') + 1].trim(), 'Copy syntax for an assistant', 'it sits directly after Import markdown');
  assert.equal(labels[labels.findIndex(t => t.trim() === 'Copy syntax for an assistant') + 1].trim(), 'Paste source', 'Paste source follows it');
  await press(item);
  await page.waitForFunction(() => window.pasted);
  const brief = await page.evaluate(() => window.pasted);
  assert.ok(brief.startsWith('Write source for the Roadmap tool at https://tools.matthewgarner.me/roadmap/.'), 'starts with the preamble');
  assert.ok(brief.includes('## roadmap') && brief.includes('## Shared conventions'), 'carries the reference');
  assert.ok(!brief.includes('## wardley'), 'no other tool');
  assert.ok(brief.endsWith('My material:\n\n'));
  await page.waitForFunction(() => document.querySelector('[data-tool-header] [role=status]').textContent.startsWith('Syntax copied'));

  /* the reference cannot be fetched: the person is told, nothing is copied */
  await page.evaluate(() => { window.pasted = null; });
  await page.route('**/DSL.md', route => route.abort());
  await press(await open());
  await page.waitForFunction(() => document.querySelector('[data-tool-header] [role=status]').textContent.includes('The tool cannot load the syntax reference'));
  assert.equal(await page.evaluate(() => window.pasted), null, 'nothing is copied when the reference is missing');
  await page.unroute('**/DSL.md');

  /* the clipboard refuses: the text is offered in a box to copy by hand */
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
    write: async () => { throw new Error('Denied'); }, writeText: async () => { throw new Error('Denied'); }}}); });
  await press(await open());
  const dialog = page.getByRole('dialog', {name: 'Copy syntax for an assistant'});
  await dialog.waitFor();
  assert.equal(await dialog.locator('textarea').inputValue(), brief, 'the box holds the same text');
  await page.waitForFunction(() => document.querySelector('[data-tool-header] [role=status]').textContent.startsWith('Copy blocked'));
  await press(dialog.getByRole('button', {name: 'Done'}));
  await page.evaluate(() => { delete navigator.clipboard; });
  console.log('assistant brief: copied, fetch failure message, denied-clipboard box');
}
