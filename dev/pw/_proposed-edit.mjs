import {linked,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

export async function exerciseProposal(page,decisions,snapshot){
 const doc=linked(page),{source}=doc,box=page.locator('.connections');
 const button=name=>box.getByRole('button',{name,exact:true});
 const review=async()=>{
  await doc.trace();
  await button('Review a proposed edit').click();
 };
 const input=box.getByLabel('Or paste the request');
 const baseline='id: rate\nChance = 0.6';
 const Survey='Latest count.\n\n~~~volvelle-metrics\n'+baseline+'\n~~~\n\nKeep the source.';
 const Plan='~~~volvelle tree\ntitle: Opening hours\nWeekend?\n  Book: -500\n    Demand\n      Busy (p=30% live [[Survey#rate]]): 2000\n      Quiet (p=rest): 100\n  Rotate: 250\n~~~';
 await page.goto(decisions+'linked/?proposal#open');
 await page.locator('.note-editor input[type=file]').setInputFiles(Object.entries({Plan,Survey}).map(([name,text])=>
  ({name:name+'.md',mimeType:'text/markdown',buffer:Buffer.from(text)})));
 await page.locator('.note-editor .accept').click();
 await atTree(page,decisions);
 await doc.ready();
 assert.equal(await doc.choice.textContent(),'Book');
 const opened=await source.inputValue();
 assert.doesNotMatch(opened,/Keep the source/,'only the estimate travels, never the prose around it');
 const change={id:'rate',row:'Chance',value:.2,expectedSource:baseline};
 const trial=JSON.stringify({notes:{Plan:opened},change});
 // Edit the document, leaving the target measurement unchanged.
 const text=opened.replace('250','260');
 await source.fill(text);
 await review();
 await input.fill(trial);
 await button('Review changes').click();
 assert.match(await box.locator('[role=alert]').textContent(),/different notes/);
 assert.equal(await button('Apply to copy').count(),0);
 const request=JSON.stringify({notes:{Plan:text},change});
 await input.fill(request);
 await button('Review changes').click();
 assert.match(await box.locator('.impact').innerText(),/Book · £740 → Rotate · £260/);
 assert.equal(await source.inputValue(),text);
 assert.match(await box.locator('.impact').innerText(),/Option · Book · £740 → −£20/);
 await button('Change request').click();
 await input.fill('invalid');
 assert.equal(await button('Apply to copy').count(),0);
 await box.locator('input[type=file]').setInputFiles({name:'proposal.json',mimeType:'application/json',buffer:Buffer.from(request)});
 await button('Apply to copy').waitFor();
 assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 if(snapshot)await snapshot('proposal',false);
 await button('Apply to copy').click();
 assert.equal(await source.inputValue(),text.replace('0.6','0.2'));
 assert.equal(await doc.choice.textContent(),'Rotate');
 await doc.card.getByRole('button',{name:'Copy standalone Markdown'}).click();
 const standalone=await page.evaluate(()=>window.block);
 assert.match(standalone,/Busy \(p=0\.2\)/);
 assert.doesNotMatch(standalone,/Survey|Keep the source/);
 await doc.undo();
 assert.equal(await source.inputValue(),text);
 assert.equal(await doc.choice.textContent(),'Book');
 return standalone;
}
