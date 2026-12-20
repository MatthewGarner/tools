import assert from 'node:assert/strict';
import {assess,serviceNote} from '../../decisions/service/assessment.js';
import {readServiceSettings} from '../../decisions/service/robustness.js';
import {demandNote} from '../../decisions/service/check-note.js';

// Use the same clipboard stub as exerciseStudy. Prove the optional
// comparison can leave and reopen independently of the rest of the note.
export async function exerciseServiceRobustness(page,decisions){
 await page.goto(decisions+'service/');
 const read=id=>page.locator('#'+id);
 const click=id=>read(id).click();
 const title=read('check-title');
 const loaded=()=>page.evaluate(()=>performance.getEntriesByType('resource')
  .some(e=>e.initiatorType==='script'&&e.name.endsWith('/service/check-panel.js')));
 await read('rides').filter({hasText:'179'}).waitFor();
 assert.equal(await loaded(),false);
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/diagrams/mount.js'))),false,
  'The timetable must work without loading folded charts');
 await page.locator('#demand-check > summary').click();
 await click('check-market');
 assert.ok(await loaded());
 assert.equal(await title.textContent(),'1 West / 3 East');
 await click('check-east');
 assert.equal(await title.textContent(),'2 West / 3 East');
 assert.equal(await read('total').inputValue(),'4','Adding an estimate cannot adopt a schedule');
 assert.deepEqual(await page.locator('#check-bars b').allTextContents(),['219','180','184']);
 assert.match(await read('check-binding').textContent(),/Estimate A.*180 rides.*25%.*60%/);
 assert.ok(await read('demand-check').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.locator('#check-answer summary').click();
 assert.match(await read('check-results').textContent(),/Estimate A15525% · Fail195100% · Pass/);
 await click('check-copy');
 const note=await page.evaluate(()=>window.block);
 const m=assess(readServiceSettings(note));
 assert.equal(note,demandNote(m));
 assert.equal(await read('preview').textContent(),serviceNote(m));
 await click('link');
 const url=await page.evaluate(()=>window.block);
 assert.equal(new URL(url).search,'');
 assert.equal(new URLSearchParams(new URL(url).hash.slice(1)).getAll('estimate').length,2);
 await click('check-use');
 assert.equal(await read('total').inputValue(),'5');
 assert.match(await read('check-current').textContent(),/works in every estimate/);
 await click('undo');
 assert.equal(await page.url(),url);
 await click('reset');
 assert.ok(await read('check-answer').isHidden());
 await click('reopen');
 await read('source').fill(note.replace('| Base | 260','| Base | 660'));
 assert.match(await read('impact').textContent(),/Demand check · 5 departures/);
 await click('apply');
 assert.equal(await read('preview').textContent(),serviceNote(m));
 await click('check-new');
 const field=name=>page.locator('#check-form input[name="'+name+'"]');
 await field('busy').fill('0');
 const save=page.locator('#check-form button[type=submit]');
 await save.click();
 assert.match(await read('check-error').textContent(),/quiet day cannot exceed/);
 assert.equal(await page.url(),url);
 await field('quiet').fill('0');
 await field('east').fill('0');
 await save.click();
 assert.equal(await title.textContent(),'No common split');
 assert.equal(await read('check-use').textContent(),'Try 70 rides');
 await click('check-use');
 assert.equal(await title.textContent(),'11 West / 1 East');
 assert.equal(await read('total').inputValue(),'4','Changing the target must preserve the selected schedule');
 await click('undo');
 await click('check-edit-2');
 await click('check-remove');
 assert.equal(await title.textContent(),'2 West / 3 East');
 await page.reload();
 await read('check-copy').waitFor();
 assert.equal(await read('preview').textContent(),serviceNote(m));
 assert.equal(await read('undo').isEnabled(),false);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
