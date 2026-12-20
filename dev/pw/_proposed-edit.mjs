import assert from 'node:assert/strict';

export async function exerciseProposal(page,decisions,snapshot){
 const source=page.locator('#source'),box=page.locator('.connections');
 const button=name=>box.getByRole('button',{name,exact:true});
 const review=async()=>{
  await page.locator('#connections').click();
  await button('Review a proposed edit').click();
 };
 const input=box.getByLabel('Or paste the request');
 const baseline='id: rate\nChance = 0.6';
 const Survey='Latest count.\n\n~~~volvelle-metrics\n'+baseline+'\n~~~\n\nKeep the source.';
 const Plan='~~~volvelle-decision\ntitle: Opening hours\nWeekend?\n  Book: -500\n    Demand\n      Busy (p=30% live [[Survey#rate]]): 2000\n      Quiet (p=rest): 100\n  Rotate: 250\n~~~';
 await page.goto(decisions+'linked/?proposal#open');
 const notes={Plan,Survey};
 await page.locator('.note-editor input[type=file]').setInputFiles(Object.entries(notes).map(([name,text])=>
  ({name:name+'.md',mimeType:'text/markdown',buffer:Buffer.from(text)})));
 await page.locator('.note-editor .accept').click();
 await page.locator('.choice').waitFor();
 assert.equal(await page.locator('.choice').textContent(),'Book');
 const change={note:'Survey',id:'rate',row:'Chance',value:.2,expectedSource:baseline};
 const trial=JSON.stringify({notes,change});
 // Edit another note, leaving the target measurement unchanged.
 notes.Plan=Plan.replace('250','260');
 await source.fill(notes.Plan);
 await review();
 await input.fill(trial);
 await button('Review changes').click();
 assert.match(await box.locator('[role=alert]').textContent(),/different notes/);
 assert.equal(await button('Apply to copy').count(),0);
 await input.fill(JSON.stringify({notes,change}));
 await button('Review changes').click();
 assert.match(await box.locator('.impact').innerText(),/Book · £740 → Rotate · £260/);
 assert.equal(await source.inputValue(),notes.Plan);
 assert.match(await box.locator('.impact').innerText(),/Option · Book · £740 → −£20/);
 await button('Change request').click();
 await input.fill('invalid');
 assert.equal(await button('Apply to copy').count(),0);
 await box.locator('input[type=file]').setInputFiles({name:'proposal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({notes,change}))});
 await button('Apply to copy').waitFor();
 assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 if(snapshot)await snapshot('proposal',false);
 await button('Apply to copy').click();
 assert.equal(await source.inputValue(),Survey.replace('0.6','0.2'));
 await page.locator('#note').selectOption('Plan');
 assert.equal(await page.locator('.choice').textContent(),'Rotate');
 await page.locator('[data-type=decision]').getByRole('button',{name:'Copy standalone Markdown'}).click();
 const standalone=await page.evaluate(()=>window.block);
 assert.match(standalone,/Busy \(p=0\.2\)/);
 assert.doesNotMatch(standalone,/Survey|Keep the source/);
 await page.locator('#undo').click();
 assert.equal(await source.inputValue(),notes.Plan);
 assert.equal(await page.locator('.choice').textContent(),'Book');
 await page.locator('#note').selectOption('Survey');
 assert.equal(await source.inputValue(),Survey);
 return standalone;
}
