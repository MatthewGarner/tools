/* The tool's findings go to the writer. The figure takes one only on request, and gives it back. */
import assert from 'node:assert/strict';

const finding=/The plan forks there/;
export async function authorNotes(browser,url){
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 await page.goto(url+'guide.html#roadmap');
 const drawing=page.locator('#plot img'),notes=page.locator('#authorNotes');
 await drawing.waitFor();
 assert.match(await notes.innerText(),finding);
 assert.doesNotMatch(await drawing.getAttribute('alt'),finding,'the figure opens without the tool’s line');
 await notes.getByRole('button',{name:'Show in figure'}).press('Enter');
 const remove=notes.getByRole('button',{name:'Remove from figure'});
 await remove.waitFor();
 assert.match(await drawing.getAttribute('alt'),finding);
 assert.ok(await remove.evaluate(node=>node===document.activeElement),'a keyboard user stays on the control');
 await remove.press('Enter');
 await notes.getByRole('button',{name:'Show in figure'}).waitFor();
 assert.doesNotMatch(await drawing.getAttribute('alt'),finding);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // A reader never sees the notes, in the studio or in a published document.
 await page.goto(url);
 await page.getByText('Sample document',{exact:true}).click();
 await page.waitForURL(/#read\//);
 await page.locator('svg[data-tool=why]').first().waitFor();
 assert.equal(await page.locator('.author-notes').count(),0);
 await page.goto(page.url().replace('#read/','#edit/'));
 await page.locator('.author-notes').waitFor({state:'attached'});
 await page.close();
}
