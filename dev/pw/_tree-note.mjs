import {linked} from './_linked.mjs';
import assert from 'node:assert/strict';
import {encodeHash,decodeHash} from '../../assets/series.js';
import {blocks} from '../../assets/figure-fence.js';

const note=`# Cover

Ask before Friday.

\`\`\`volvelle tree
title: Weekend cover
Hire?
  Book cover: -500
    Demand
      Busy (p=30% live [[#busy]]): 2000
      Quiet (p=rest): 100
  Rotate: 250
\`\`\`

\`\`\`volvelle-metrics
id: busy
Busy share = Busy / Observed
Busy = 6 days
Observed = 10 days
\`\`\`
`;
const plain='title: Bid\nRoot\n  Bid: -150k\n    Outcome\n      Win (p=0.3-0.45): 2M to 5M\n      Lose (p=rest): 0\n  No bid: 0';

// A decision and its estimates are one document wherever they enter or leave
// Decision tree. An ordinary tree keeps its own text and loads none of it.
export async function treeNote(browser,base,{width=390,theme='light'}={}){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:844},colorScheme:theme,hasTouch:true,reducedMotion:'reduce'});
 const page=await ctx.newPage(),errors=[],asked=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>asked.push(new URL(r.url()).pathname));
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s,readText:async()=>window.incoming}}));
 const doc=linked(page),{source}=doc;
 const file=async name=>{await page.locator('[data-shell-file]>summary').click();await page.getByRole('button',{name,exact:true}).click()};
 const paste=async text=>{await page.evaluate(t=>{window.incoming=t},text);await file('Paste source')};
 const exported=async()=>{
  const menu=page.locator('.action-disclosure').filter({has:page.locator('#exportmd')});
  await menu.locator('summary').click();
  await page.locator('#exportmd').click();
  const text=await page.locator('#mdtext').inputValue();
  await page.locator('#mdclose').click();
  return text;
 };
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 try{
  await page.goto(base+'/tree/#'+await encodeHash({t:plain}));
  await page.locator('#preview svg').first().waitFor();
  assert.ok(await doc.notes.isHidden());
  assert.deepEqual(asked.filter(p=>p.startsWith('/decisions/')),[],'an ordinary tree asks for none of the decision code');
  const fixed=await exported();
  assert.equal(blocks(fixed)[0].source,plain);
  await paste(fixed);
  await page.waitForFunction(()=>/Bid/.test(document.querySelector('#preview').textContent));
  assert.equal(await source.inputValue(),plain,'one ordinary figure loses its fence');

  await paste(note);
  await doc.ready();
  assert.equal(await source.inputValue(),note,'a linked decision keeps its words, fences and estimates');
  assert.equal(await doc.choice.innerText(),'Book cover');
  assert.ok(await fits());
  assert.equal(await exported(),note);
  // A phone edits a branch from its menu.
  if(width<520){
   await page.getByRole('button',{name:'More options: Busy'}).click();
   await page.getByText('Linked probability…',{exact:true}).click();
  }else await page.locator('#preview [data-edit=prob]').first().click();
  const panel=page.locator('dialog[open]');
  await panel.getByText(/Live\. It follows/).waitFor();
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth));
  assert.ok(await panel.locator('button:visible').evaluateAll(list=>list.every(b=>b.offsetHeight>=44)));
  await page.keyboard.press('Escape');

  // A new width or theme repaints the picture and leaves a trial alone.
  const trial=doc.card.locator('.study .rail input[type=number]').first();
  await trial.fill('3');await trial.press('Enter');
  await doc.choice.filter({hasText:'Rotate'}).waitFor();
  await page.emulateMedia({colorScheme:theme==='dark'?'light':'dark'});
  await page.setViewportSize({width:width<520?844:390,height:844});
  await page.waitForTimeout(500);
  assert.equal(await trial.inputValue(),'3');
  assert.equal(await doc.choice.innerText(),'Rotate');
  await page.setViewportSize({width,height:844});

  // A shared address carries the document. A reload keeps it.
  await page.waitForFunction(()=>location.hash.length>200);
  assert.equal((await decodeHash(new URL(page.url()).hash.slice(1))).t,note);
  await page.reload();
  await doc.ready();
  assert.equal(await source.inputValue(),note);

  // A link without its block says what it needs.
  await source.fill('Hire?\n  Book: 5 live [[#busy]]\n  Wait: 1');
  await page.locator('#warns').getByText(/line 2: .*volvelle tree.*block/).waitFor();
  assert.ok(await doc.notes.isHidden());
  await source.fill(note+'\n');
  await doc.ready();

  // An article draws one tree, so it takes today's numbers and no link.
  await file('Use in a Volvelle document');
  await page.waitForURL(/\/volvelle\//);
  await page.waitForFunction(()=>Object.values(sessionStorage).some(v=>v.includes('Weekend cover')));
  await page.locator('main svg').filter({hasText:'Book cover'}).first().waitFor();
  const stored=await page.evaluate(()=>JSON.stringify(Object.values(sessionStorage)));
  assert.match(stored,/Busy \(p=0\.6\)/);
  assert.doesNotMatch(stored,/\[\[#busy\]\]|volvelle-metrics/);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
}
