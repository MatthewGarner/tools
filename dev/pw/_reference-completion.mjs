import assert from 'node:assert/strict';

// Exercise completion in the two existing editors, including a decision
// with no link yet, an already linked line and one literal selected in situ.
export async function exerciseCompletion(page,decisions){
 const open=async(tool,files)=>{
  await page.goto(decisions+tool+'/?completion#open');
  await page.locator('.note-editor input[type=file]').setInputFiles(files.map(
   ([name,text])=>({name:name+'.md',mimeType:'text/markdown',buffer:Buffer.from(text)})));
  await page.locator('.note-editor .accept').click();
  await page.locator('#figures > div').first().waitFor();
 };
 const source=page.locator('#source'),box=page.locator('.connections');
 const literal=box.locator('.literal'),target=box.locator('.target'),impact=box.locator('.impact');
 const mode=name=>box.getByRole('radio',{name}).check();
 const apply=()=>impact.getByRole('button',{name:'Apply to copy'}).click();
 const button=name=>page.getByRole('button',{name,exact:true});
 const metric=body=>'~~~volvelle-metrics\n'+body+'\n~~~';
 const decision='~~~volvelle tree\ntitle: Opening hours\nmax: £\nWeekend?\n  Book: -500\n    Demand\n      Busy (p=30%): 2000.00\n      Quiet (p=rest): 100\n  Rotate: 250\n~~~';
 await open('linked',[['Plan',decision],['Survey',metric('id: share\nBusy = .60')],
  ['Other',metric('id: high\nRate = 2')+'\n'+metric('id: sales\nSales = 800 £')]]);
 assert.equal(await page.locator('.choice').textContent(),'Rotate');
 await page.locator('#connections').click();
 await box.getByRole('button',{name:'Link a value'}).click();
 await literal.selectOption('1');
 assert.deepEqual(await target.locator('option').evaluateAll(os=>os.map(o=>o.value)),['','Survey#share']);
 await target.selectOption('Survey#share');
 assert.equal(await box.locator('input:checked').count(),0);
 assert.equal(await impact.locator('button').count(),0);
 await mode(/Pinned/);
 assert.match(await impact.textContent(),/30% pinned.*Rotate.*unchanged/);
 await mode(/Live/);
 assert.match(await impact.textContent(),/30% live.*Rotate.*Book.*£740/);
 assert.equal(await source.inputValue(),decision);
 assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await apply();
 const linked=decision.replace('30%','30% live [[Survey#share]]');
 assert.equal(await source.inputValue(),linked);
 assert.equal(await page.locator('.choice').textContent(),'Book');
 await page.locator('#connections').click();
 await box.getByRole('button',{name:'Link a value'}).click();
 await literal.selectOption('1');
 await target.selectOption('Other#sales');
 await mode(/Live/);
 assert.match(await impact.textContent(),/2000\.00 live.*Book.*Rotate/);
 await apply();
 assert.equal(await source.inputValue(),linked.replace('2000.00','2000.00 live [[Other#sales]]'));
 await page.locator('#undo').click();
 assert.equal(await source.inputValue(),linked);
 await page.locator('#undo').click();
 assert.equal(await source.inputValue(),decision);
 await source.fill(decision.replace('max: £\n',''));
 await page.getByText('Add a goal such as “max: £”').waitFor();

 const base=metric('id: budget\nTotal = Days * Daily\nDays = 2 days\nDaily = 10.00 £/days');
 // A numeric note name sorts first as an object key, while the user
 // opened Budget first. Its selected row must still belong to Budget.
 await open('metrics',[['Budget',base],['2027',metric('id: price\nAverage = 12.5 £/days')],
  ['Fixed',metric('id: history\nSaved = 20 £ pinned [[Budget#budget]]')]]);
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/reference-review.js'))),false);
 await page.getByRole('button',{name:/Try Daily/}).click();
 await button('Link to metric').click();
 assert.equal(await literal.inputValue(),'1');
 await target.selectOption('2027#price');
 await mode(/Live/);
 assert.match(await impact.textContent(),/£20 → £25.*Pinned.*unchanged/);
 await apply();
 assert.equal(await source.inputValue(),base.replace('£/days','£/days live [[2027#price]]'));
 await page.locator('#undo').click();
 assert.equal(await source.inputValue(),base);
 await page.locator('#connections').click();
 await box.getByRole('button',{name:'Link a value'}).click();
 await literal.selectOption('1');
 await target.selectOption('2027#price');
 await mode(/Pinned/);
 await source.evaluate(el=>{el.value+='\nNew text.';el.dispatchEvent(new Event('input'))});
 await apply();
 assert.match(await box.locator('[role=alert]').textContent(),/notes changed/);
 assert.equal(await source.inputValue(),base+'\nNew text.');
 await box.locator('.close').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
