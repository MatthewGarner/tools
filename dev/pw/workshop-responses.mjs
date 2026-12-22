import {linked as decisionOn,atTree} from './_linked.mjs';
import assert from 'node:assert/strict';

async function premortem(page){
 await page.locator('#homebtn').click();
 await page.locator('#newbtn').click();
 await page.locator('[data-field=title]:focus').waitFor();
 await page.locator('[data-field=title]').fill('Weekend cover');
 await page.locator('[data-field=question]').fill('We closed on Saturday. What happened?');
 const next=page.locator('#next');
 await next.click();
 await page.locator('[data-act=skiptimer]').click();
 await page.locator('[data-phase=COLLECT] h2:focus').waitFor();
 const add=page.getByLabel('Add a risk');
 await add.fill('The cover cancels');
 await add.press('Enter');
 await page.getByText('The cover cancels',{exact:true}).waitFor();
 await next.click();
 await next.click();
 // The wizard focuses its heading on the next frame. In WebKit that can
 // steal focus halfway through the first numeric edit.
 await page.locator('[data-phase=SCORE] h2:focus').waitFor();
 for(const [attr,value] of [['p=lo',15],['p=hi',35],['impact=lo',1],['impact=hi',2]])
  await page.locator('[data-'+attr+']').fill(String(value));
 assert.deepEqual(await page.locator('.scrow input').evaluateAll(els=>els.map(el=>el.value)),['15','35','1','2']);
 await next.click();
 await page.locator('[data-actadd]').click();
 await page.locator('[data-action=text]:focus').waitFor();
 await page.locator('[data-action=text]').fill('Private action');
 await page.locator('[data-action=owner]').fill('Private owner');
 await page.getByRole('button',{name:'Risk register',exact:true}).click();
 await page.locator('#registerbrief').click();
 await page.locator('#brief-review [name=note]').fill('There is no reserve on call.');
 return {
  method:'Premortem',summary:/15–35%.*1 action/,subject:'Risk · The cover cancels',
  concern:'There is no reserve on call.',response:'Arrange a reserve shift.',
  followUp:'How will you reduce or detect this risk?',criterion:'Nobody confirms by Friday'
 };
}

async function duel(page){
 await page.locator('#question').fill('Which staffing plan first?');
 await page.locator('#items').fill('Rotate\nPrivate option\nPrivate alternative');
 await page.locator('#start').click();
 // The three pairwise preferences form a cycle.
 for(const pick of [0,2,1])await page.locator('[data-pick="'+pick+'"]').click();
 await page.locator('.tagbtn').first().click();
 const tag=page.locator('.tagedit input');
 await tag.fill('Discarded criterion');await tag.press('Escape');
 await page.locator('.tagbtn:focus').waitFor();
 assert.doesNotMatch(await page.locator('#loopwrap').innerText(),/Discarded criterion/);
 await page.locator('.tagbtn:focus').press('Enter');
 await tag.fill('Private criterion');await tag.press('Enter');
 await page.locator('#loopwrap').getByText(/Private criterion/).waitFor();
 await page.locator('#duelbrief').click();
 return {
  method:'Pairwise ranking',summary:/tied score.*in a loop/,subject:'Contender · Rotate',
  challenge:'Which trade-off could change the order?',concern:'Service quality may outweigh cost.',
  followUp:'How will you resolve it?',response:'Compare again on service alone.',
  criterion:'Rotation offers better service'
 };
}

export async function workshopResponses(browser,base,{width,theme,shots}){
 for(const exercise of [premortem,duel]){
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:840},
   hasTouch:true,colorScheme:theme,reducedMotion:'reduce'});
  ctx.setDefaultTimeout(5000);
  const errors=[],sent=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  ctx.on('request',r=>{
   const url=new URL(r.url());
   if(url.origin!==new URL(base).origin||url.pathname.includes('/api/')||r.method()!=='GET')sent.push(url.pathname);
  });
  try{
   const page=await ctx.newPage();
   await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}}));
   await page.goto(new URL('/'+exercise.name+'/',base).href);
   const task=await exercise(page);
   const review=page.locator('#brief-review');
   const open=review.getByRole('button',{name:/Open Linked decisions/});
   await review.locator('.copy').click();
   const handoff=await page.evaluate(()=>window.copied);
   assert.match(handoff,task.summary);
   assert.doesNotMatch(handoff,/Private|https:|Illustrative/);
   assert.ok(await review.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.ok(await open.evaluate(el=>el.offsetHeight>=44));
   let file;
   if(width>600){
    const [download]=await Promise.all([page.waitForEvent('download'),review.locator('.save').click()]);
    file=await download.path();
   }
   if(shots){
    await open.scrollIntoViewIfNeeded();
    await page.screenshot({path:shots+'-'+exercise.name+'-copy-'+width+'-'+theme+'.png'});
   }
   const [linked]=await Promise.all([ctx.waitForEvent('page'),open.click()]);
   await linked.getByRole('button',{name:'Decision record'}).click();
   await atTree(linked,base);
   assert.equal(await linked.evaluate(()=>document.referrer),'');
   assert.equal(await linked.evaluate(()=>opener),null);
   const dialog=linked.getByRole('dialog',{name:'Decision record'});
   const note=decisionOn(linked).source,original=await note.inputValue();
   await dialog.getByText('Include a workshop finding').click();
   const paste=dialog.getByLabel('Paste the workshop Markdown');
   await paste.waitFor();
   // Both pages and the optional import module have loaded. No relay or
   // connection is necessary for the rest of the review.
   await ctx.setOffline(true);
   if(file)await dialog.locator('input[type=file]').setInputFiles(file);
   else{
    await paste.fill(handoff);
    await dialog.getByRole('button',{name:'Review finding'}).click();
   }
   const finding=dialog.locator('.estimate');
   await finding.getByText(task.subject,{exact:true}).waitFor();
   assert.match(await finding.innerText(),task.summary);
   assert.equal(await finding.getByText('Try two chances').count(),0);
   assert.equal(await dialog.locator('[name=chance]').inputValue(),'');
   assert.equal(await dialog.locator('[name=action]').inputValue(),'');
   await dialog.locator('[name=action]').selectOption('Book cover');
   await dialog.locator('[name=reason]').fill('The recent Saturdays are comparable.');
   const date=new Date(await dialog.locator('[name=made]').inputValue());
   date.setUTCDate(date.getUTCDate()+7);
   await dialog.locator('[name=review]').fill(date.toISOString().slice(0,10));
   if(task.challenge)await finding.getByLabel(task.challenge).fill(task.concern);
   else await finding.getByText('Concern · '+task.concern).waitFor();
   const submit=dialog.getByRole('button',{name:'Add decision to note'});
   await submit.click();
   await dialog.getByText(/Describe the concern/).waitFor();
   await finding.getByLabel(task.followUp).fill(task.response);
   await finding.getByRole('checkbox').check();
   await submit.click();
   await dialog.getByRole('alert').filter({hasText:/what would change your mind/}).waitFor();
   assert.equal(await note.inputValue(),original);
   await dialog.locator('[name=criterion]').fill(task.criterion);
   assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   if(shots){
    await finding.evaluate(f=>f.scrollIntoView({block:'start'}));
    await linked.screenshot({path:shots+'-'+exercise.name+'-'+width+'-'+theme+'.png'});
   }
   await submit.click();
   await dialog.waitFor({state:'detached'});
   const saved=await note.inputValue();
   assert.ok(saved.startsWith(original));
   for(const field of [task.subject,task.concern,task.response,task.criterion,'Workshop judgement** · '+task.method])
    assert.ok(saved.includes(field),field);
   assert.match(saved,/Busy probability · 60%/);
   assert.doesNotMatch(saved,/What if|Private|volvelle-forecast/);
   await linked.getByRole('button',{name:'Decision record'}).click();
   await dialog.getByText(/Workshop judgement ·/).click();
   await dialog.getByText(task.subject,{exact:true}).waitFor();
   assert.ok((await dialog.innerText()).includes(task.response));
   assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);
  }finally{await ctx.close()}
 }
}
