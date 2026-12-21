/* Chapter integration: real font metrics, live source edits and complete exports.
   BASE=http://localhost:8095 node dev/pw/chapter.mjs
   Screenshots are evidence for inspection, not a replacement for assertions. */
import {chromium} from 'playwright';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {evidenceDirectory} from './session.mjs';
import {join} from 'node:path';
import {encodeHash} from '../../assets/series.js';
import {waitChapterSource} from './chapter-state.mjs';
import {parse as parseChapter} from '../../roadmap/parse.js';
import {schemeColors} from '../../assets/chapter-schemes.js';
import {watchTrouble,troubleReport} from './_harness.mjs';
const base=process.env.BASE || 'http://localhost:8087';
// CI runs on Linux; evidence must use the host's writable temporary directory.
const out=process.env.CHAPTER_OUTPUT || evidenceDirectory('chapter');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
const page=await context.newPage();
watchTrouble(page);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200));});
const report=[];
try{
 // Separate the resources needed to read a cold link from the offline install.
 const cold = await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'});
 const sample='title: Reading review\nstyle: focus\nNOW\nRead the next chapter';
 const bundle='**/assets/vendor/codemirror.js';
 let requested=0;
 cold.on('request',req=>{ if(req.url().endsWith('/assets/vendor/codemirror.js')) requested++; });
 const linkedURL=base+'/roadmap/#'+await encodeHash({t:sample,e:0});
 const start=Date.now();
 await cold.goto(linkedURL);
 await cold.locator('#preview svg').first().waitFor();
 const read=Date.now();
 const beforeEdit=requested;
 await cold.locator('#railtab').click();
 await cold.waitForFunction(()=>document.activeElement.matches('.cm-content'));
 console.log('Cold linked read',read-start,'ms, first edit focus',Date.now()-read,'ms, bundle requests before edit',beforeEdit);
 assert.equal(beforeEdit,0,'a folded linked roadmap can be read without CodeMirror');
 assert.equal(requested,1);
 await cold.keyboard.press('ControlOrMeta+End');
 await cold.keyboard.insertText(' together');
 await waitChapterSource(cold,sample+' together');
 await cold.keyboard.press('ControlOrMeta+z');
 await waitChapterSource(cold,sample);
 await cold.close();

 // Native details can be opened while the initial editor is still loading.
 // The first tap must suffice, even when the toggle precedes app wiring.
 const early=await browser.newPage({serviceWorkers:'block',isMobile:true,hasTouch:true,
   viewport:{width:390,height:844},reducedMotion:'reduce'});
 const gate=Promise.withResolvers();
 await early.route('**/roadmap/editor.js',async route=>{await gate.promise;await route.continue();});
 await early.goto(base+'/roadmap/',{waitUntil:'domcontentloaded'});
 await early.locator('#appearance summary').tap();
 await early.locator('#appearance[open]').waitFor();
 gate.resolve();
 await early.locator('[data-typeface="number-font"]').waitFor({timeout:5000});
 await early.close();

 // Force two edits while the module is in flight. They must survive as
 // separate undoable transactions on the loaded document.
 const slow=await browser.newPage({serviceWorkers:'block', reducedMotion:'reduce'});
 let release;
 const barrier = new Promise(resolve => { release=resolve; });
 await slow.route(bundle,async route=>{await barrier; await route.continue();});
 await slow.goto(linkedURL);
 await slow.locator('#preview svg').first().waitFor();
 await slow.locator('[data-style=board]').click();
 await slow.locator('[data-style=register]').click();
 release();
 await slow.locator('.cm-editor').waitFor({state:'attached'});
 await waitChapterSource(slow,sample.replace('style: focus','style: register'));
 await slow.keyboard.press('ControlOrMeta+z');
 await waitChapterSource(slow,sample.replace('style: focus','style: board'));
 await slow.keyboard.press('ControlOrMeta+z');
 await waitChapterSource(slow,sample);
 await slow.close();
 await page.goto(base+'/roadmap/');
 await page.waitForFunction(()=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg'));
 const duplicateStyle='style: board\nNOW\nCore: Read together\nstyle: focus';
 if(await page.locator('.workspace').evaluate(el=>el.classList.contains('collapsed')))await page.locator('#railtab').click();
 await page.locator('.cm-content').fill(duplicateStyle);
 await waitChapterSource(page,duplicateStyle);
 await page.locator('#stylepicker [data-style="grid"]').click();
 const canonicalStyle='NOW\nCore: Read together\nstyle: grid';
 await waitChapterSource(page,canonicalStyle);
 await page.waitForFunction(()=>document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')==='grid');
 await page.locator('.cm-content').focus();
 await page.keyboard.press(process.platform==='darwin'?'Meta+z':'Control+z');
 await waitChapterSource(page,duplicateStyle);
 await page.waitForFunction(()=>document.querySelector('#stylepicker [aria-pressed="true"]')?.dataset.style==='focus');
 await page.locator('#stylepicker [data-style="grid"]').click();
 await waitChapterSource(page,canonicalStyle);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')==='grid');
 await waitChapterSource(page,canonicalStyle);
 for(const fixture of ['sparse','crowded','quarterly','export-70-spanning'])for(const font of ['Chapter','DM Sans'])for(const style of ['focus','board','register','grid'])for(const theme of ['light','dark']){
  const key=[fixture,font.replace(' ','-'),style,theme].join('-');
  if(process.env.CHAPTER_CASE && !key.includes(process.env.CHAPTER_CASE))continue;
  const source=readFileSync(new URL('../../roadmap/tests/fixtures/'+(fixture.startsWith('export-')?'':'chapter-')+fixture+'.txt',import.meta.url),'utf8').replace(/^style:.*$/m,'')+'\nstyle: '+style+'\nfont: '+font;
  await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({colorScheme:theme});
  if(await page.locator('#slidepreviewdialog').evaluate(el=>el.open))await page.locator('#slidepreviewdialog').getByRole('button',{name:'Close',exact:true}).click();
  if(fixture.startsWith('export-')){
   // CodeMirror virtualizes a large source: filling its visible contenteditable
   // after a phone scroll can replace only a document slice. Use the real URL
   // handoff for this export fixture and still assert the complete editor state.
   // A distinct query forces a document load; a hash-only navigation does not rerun boot.
   await page.goto(base+'/roadmap/?export-test='+encodeURIComponent(key)+'#'+await encodeHash({t:source,e:1}));
   await page.waitForFunction(()=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg'));
  }else{
   if(await page.locator('.workspace').evaluate(el=>el.classList.contains('collapsed')))await page.locator('#railtab').click();
   await page.locator('.cm-content').fill(source);
  }
  await waitChapterSource(page,source);
  await page.waitForFunction(style=>document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')===style,style);
  await page.waitForFunction(paper=>document.querySelector('#preview svg > rect')?.getAttribute('fill')?.toUpperCase()===paper,schemeColors(parseChapter(source),{dark:theme==='dark'}).bg.toUpperCase());
  assert.equal(await page.locator('#stylepicker [aria-pressed="true"]').getAttribute('data-style'),style,key+' DSL and picker agree');
  if(!await page.locator('.workspace').evaluate(el=>el.classList.contains('collapsed')))await page.locator('#railtab').click();
  assert.equal(await page.locator('#verdict').isVisible(),false,key+' automatic diagnosis belongs in the editing view');
  const diagnostics=await page.evaluate(async source=>{
   const [{parse},{renderChapterPages},{layoutChapter},{measure}]=await Promise.all([import('/roadmap/parse.js'),import('/roadmap/chapter-svg.js'),import('/roadmap/chapter-layout.js'),import('/assets/app-common.js')]);
   const model=parse(source),ctx={measure,today:'2026-09-04'};
   const set=renderChapterPages(model,ctx);
   return {appearances:set.plan.pages.flatMap(p=>p.sourceItemIndices),minTitle:Math.min(...set.plan.pages.flatMap(p=>layoutChapter(p.model,{...ctx,slide:true,sourceModel:model}).rows.flatMap(r=>r.blocks.filter(b=>b.kind==='title').map(b=>b.size)))),complete:set.complete,count:model.items.length,pages:set.pages.length,overflow:set.plan.pages.filter(p=>!p.geometryComplete).map(p=>p.model.items.map(i=>i.title)),fontsReady:document.fonts.check('24px "DM Sans"') && document.fonts.check('38px "Instrument Serif"'),geometry:set.plan.pages.map(p=>{const l=layoutChapter(p.model,{...ctx,slide:true,sourceModel:model});return {fits:l.fits,bottom:l.contentBottom}})};
  },source);
  assert.ok(diagnostics.fontsReady,key+' fonts');assert.ok(diagnostics.complete,key+' complete '+JSON.stringify(diagnostics));
  if(fixture==='crowded' && style==='grid')assert.ok(diagnostics.pages<=3,key+' should use free column space before adding slides');
  if(fixture==='quarterly' && style==='grid')assert.equal(diagnostics.pages,2,key+' should not orphan one item on an extra slide');
  if(fixture==='export-70-spanning'){
   assert.ok(diagnostics.pages<=({grid:7,board:6,focus:8,register:9}[style]),key+' keeps the approved compact density');
   assert.equal(new Set(diagnostics.appearances).size,70,key+' retains every source item');
   if(style!=='grid')assert.equal(diagnostics.appearances.length,70,key+' never repeats work');
   assert.ok(diagnostics.minTitle>=20,key+' retains the approved title floor');
  }
  if(fixture==='sparse')assert.equal(diagnostics.pages,1,key+' sparse plan should be a single composed slide');
  await page.locator('#exportdeck').click();
  // A closed dialog can still contain SVG from a previous fixture.
  await page.locator('#slidepreviewdialog[open]').waitFor();
  assert.equal(await page.locator('#slidecanvas svg').getAttribute('width'),'1920');
  assert.equal(await page.locator('#slidecanvas svg').getAttribute('data-chapter-layout'),style,key+' export and selected view agree');
  await page.locator('#slidecanvas svg').screenshot({path:out+'/'+key+'-slide.png'});
  for(let i=1;i<diagnostics.pages;i++){
    await page.locator('#slidenext').click();
    assert.equal(await page.locator('#slideposition').innerText(),`Slide ${i+1} of ${diagnostics.pages}`);
    await page.locator('#slidecanvas svg').screenshot({path:out+'/'+key+'-slide-'+(i+1)+'.png'});
  }
  await page.locator('#slidepreviewdialog').getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#preview svg').screenshot({path:out+'/'+key+'-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.querySelector('#preview svg')?.getAttribute('data-min-readable-scale')==='1');
  assert.ok(await page.locator('#railtab').isVisible(),key+' phone source return must remain available');
  const phone=await page.evaluate(()=>{const svg=document.querySelector('#preview svg'),r=svg.getBoundingClientRect();return {width:r.width,viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,rows:svg.querySelectorAll('[data-item-title]').length};});
  assert.ok(phone.pageWidth<=phone.viewport+1,key+' phone page overflows');assert.ok(phone.width<=390,key+' phone artifact overflows');
  if(style!=='board')assert.equal(phone.rows,diagnostics.count,key+' phone item coverage');
  await page.screenshot({path:out+'/'+key+'-phone.png',fullPage:true});
  report.push({key,...diagnostics,phone});console.log(key,diagnostics.pages+' slides');
 }
 /* Dependencies and fixed dates: the quiet lines sit on the card in every view, at desktop and phone width,
    with no card text over other card text and no sideways scroll. */
 const needsSource=readFileSync(new URL('../../roadmap/tests/fixtures/needs-lantern.txt',import.meta.url),'utf8');
 const overlaps=()=>page.evaluate(()=>{
  const svg=document.querySelector('#preview svg'),box=svg.getBoundingClientRect(),found=[];
  for(const card of svg.querySelectorAll('g[data-item-title]')){
   const texts=[...card.querySelectorAll('text')].map(t=>({t:t.textContent,r:t.getBBox()}));
   for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
    const a=texts[i].r,b=texts[j].r,w=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x),h=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
    if(w>1 && h>3)found.push(card.getAttribute('data-item-title')+': "'+texts[i].t+'" over "'+texts[j].t+'"');
   }
  }
  // a long line wraps onto several <text> rows: read each card's rows back as one sentence
  const text=[...svg.querySelectorAll('g[data-item-title]')].map(c=>[...c.querySelectorAll('text')].map(t=>t.textContent).join(' ')).join(' | ').replace(/\s+/g,' ');
  return {found,text,pageWidth:document.documentElement.scrollWidth,viewport:innerWidth,svgWidth:box.width};
 });
 for(const style of ['grid','board','focus','register'])for(const [width,height] of [[1280,900],[375,812]]){
  const key='needs-'+style+'-'+width,source=needsSource+'\nstyle: '+style;
  // a distinct query forces a real document load, as the export fixtures do (CodeMirror virtualizes a large previous source)
  await page.setViewportSize({width,height});
  await page.goto(base+'/roadmap/?needs-test='+key+'#'+await encodeHash({t:source,e:0}));
  try{await page.waitForFunction(style=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')===style && document.querySelector('#preview svg').textContent.includes('Sync engine rewrite'),style);}
  catch(error){
   // name which of the three conditions was false: a font that did not load leaves #fontstatus up for good
   const seen=await page.evaluate(style=>({fontStatusHidden:document.querySelector('#fontstatus').hidden,fontMessage:document.querySelector('#fontmessage').textContent,layout:document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')??null,hasSyncEngineText:!!document.querySelector('#preview svg')?.textContent.includes('Sync engine rewrite'),wanted:style}),style);
   throw new Error(key+' did not settle: '+JSON.stringify(seen)+'\n  '+await troubleReport(page),{cause:error});
  }
  if(width<500)await page.waitForFunction(()=>document.querySelector('#preview svg')?.getAttribute('data-min-readable-scale')==='1');
  const got=await overlaps();
  assert.deepEqual(got.found,[],key+' card text overlaps');
  // the phone Horizons view shows a window of columns, so it is held to the first column's facts; every other view shows them all
  const windowed=style==='board' && width<500;
  assert.ok(got.text.includes('3 wait on this'),key+' waits-on line: '+got.text.slice(0,600));
  if(!windowed){
   assert.ok(got.text.includes('needs Sync engine rewrite (at risk)'),key+' needs line: '+got.text.slice(0,900));
   assert.ok(got.text.includes('needs Publisher licensing sign-off (blocked)'),key+' blocked need');
   assert.ok(got.text.includes('1 waits on this'),key+' singular waits-on line');
   assert.ok(got.text.includes('Fixed 30 Nov 2027'),key+' fixed-date line: '+got.text.slice(0,900));
  }
  assert.ok(got.pageWidth<=got.viewport+1,key+' sideways scroll');
  await page.screenshot({path:out+'/'+key+'.png',fullPage:true});
 }
 /* The register's By status choice writes `group: status`, the sections appear in attention order, and By lane takes the line away again. */
 {
  await page.setViewportSize({width:1280,height:900});
  await page.goto(base+'/roadmap/?status-test=1#'+await encodeHash({t:needsSource+'\nstyle: register',e:0}));
  await page.waitForFunction(()=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')==='register' && document.querySelector('#preview svg').textContent.includes('Sync engine rewrite'));
  assert.ok(await page.locator('#grouppicker [data-group="status"]').isVisible(),'By status is offered on a register');
  await page.locator('#grouppicker [data-group="status"]').click();
  await page.waitForFunction(()=>document.querySelector('#grouppicker [data-group="status"]').getAttribute('aria-pressed')==='true' && document.querySelector('#preview svg').textContent.includes('Not started'));
  const heads=await page.evaluate(()=>[...document.querySelectorAll('#preview svg text')].map(t=>t.textContent).filter(t=>['Blocked','At risk','In progress','Not started','Done'].includes(t)));
  const order=['At risk','Blocked','Not started'].map(h=>heads.indexOf(h));
  assert.ok(order.every(v=>v>=0),'section headers drawn: '+heads);
  assert.ok(await page.evaluate(()=>(localStorage.getItem('roadmap-src')||document.querySelector('.cm-content')?.textContent||'').includes('group: status')),'By status writes group: status');
  await page.locator('#grouppicker [data-group="lane"]').click();
  await page.waitForFunction(()=>!document.querySelector('#preview svg').textContent.includes('Not started'));
 }
 /* The squeezed authoring pane (1280 wide, source editor open): no title or lane label is ever cut inside a word.
    Either the layout fits the words, or the page keeps the natural width and pans. */
 {
  const plan=`title: Lantern 2027 plan
horizons: quarterly from Q1 2027 x4
Q1 2027
Platform: Sync engine rewrite [at risk] x2 -- two engineers short
Reading: Resume position [in progress]
Q2 2027
Reading: Offline reading [needs: Sync engine rewrite]
Growth: Reading reminders [not started]
Q3 2027
Publishers: Data export for publishers [fixed: 30 Nov 2027] [needs: Sync engine rewrite] x2
Growth: Club challenges [needs: reading remind]
Q4 2027
Reading: Home widget [needs: Offline reading]
Platform: Legacy sync shutdown [blocked] [needs: Sync engine rewrite] -- waiting on contract`;
  const laneWords=['Platform','Reading','Growth','Publishers'];
  await page.setViewportSize({width:1280,height:900});
  for(const style of ['grid','board','focus','register']){
   await page.goto(base+'/roadmap/?squeeze-test='+style+'#'+await encodeHash({t:plan+'\nstyle: '+style}));
   await page.waitForFunction(style=>document.querySelector('#fontstatus').hidden && document.querySelector('#preview svg')?.getAttribute('data-chapter-layout')===style && document.querySelector('#preview svg').textContent.includes('Legacy'),style);
   // the source editor open beside the artefact: the page may land in the reading view, so open the editor if it did
   if(await page.evaluate(()=>document.querySelector('#preview').clientWidth)>1000){await page.getByRole('button',{name:'Edit source',exact:true}).click();}
   await page.waitForFunction(()=>document.querySelector('#preview').clientWidth<1000);
   await page.waitForTimeout(500);
   const got=await page.evaluate(laneWords=>{
    const svg=document.querySelector('#preview svg'),frag=[],broken=[];
    const tokens=el=>new Set([...el.querySelectorAll('text')].flatMap(t=>t.textContent.split(/\s+/).filter(Boolean)));
    // every word of a card title is on the card whole: a word cut across two lines leaves no token equal to it
    for(const g of svg.querySelectorAll('g[data-item-title]')){const have=tokens(g);for(const w of g.getAttribute('data-item-title').split(/\s+/))if(!have.has(w))broken.push(g.getAttribute('data-item-title')+' / '+w);}
    // lane labels: each lane word appears whole somewhere, and no leftover piece of one does
    const all=tokens(svg);
    for(const w of laneWords)if(!all.has(w))frag.push('missing '+w);
    for(const tok of all)if(!laneWords.includes(tok)&&tok.length>=2&&laneWords.some(w=>w.length>tok.length+1&&(w.startsWith(tok)||w.endsWith(tok))))frag.push(tok);
    return {broken,frag,svgWidth:svg.viewBox.baseVal.width,pane:document.querySelector('#preview').clientWidth,flag:svg.hasAttribute('data-words-break')};
   },laneWords);
   const titleSize=await page.evaluate(()=>document.querySelector('#preview svg text[data-edit="title"]')?.getAttribute('font-size'));
   console.log('squeeze',style,JSON.stringify({svgWidth:got.svgWidth,pane:got.pane,flag:got.flag,titleSize}));
   await page.screenshot({path:out+'/squeeze-'+style+'.png',fullPage:false,clip:{x:0,y:150,width:1280,height:900}});
   assert.deepEqual(got.broken,[],style+': titles cut inside a word');
   assert.deepEqual(got.frag,[],style+': lane label fragments');
   assert.equal(got.flag,false,style+': a layout that still breaks words must not be the one painted');
  }
 }
 await page.setViewportSize({width:1440,height:1000});
 assert.deepEqual(errors,[],'Browser errors');
}finally{writeFileSync(out+'/report'+(process.env.CHAPTER_CASE?'-'+process.env.CHAPTER_CASE:'')+'.json',JSON.stringify({report,errors},null,2));await browser.close();}
