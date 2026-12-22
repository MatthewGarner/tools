/* Observatory: source-backed presentation, actual starts, inspection and complete decks. */
import {installClipboard} from './assistant-roundtrip-helpers.mjs';
import {openExamples} from './_harness.mjs';
import {decodeHash} from '../../assets/series.js';
import {readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {evidenceDirectory} from './session.mjs';
import {join} from 'node:path';
// CI uses the shared 8087 origin; evidence belongs in the host's writable temp directory.
const BASE=process.env.BASE||'http://localhost:8087',out=process.env.TIMELINE_EVIDENCE||evidenceDirectory('timeline');mkdirSync(out,{recursive:true});
const source=`title: Lantern — launch forecast
style: field
font: Chapter
accent: #315D48
today: 2026-09-05
App: Beta cut 2026-09-18 .. 2026-10-02 [started: 2026-08-10]
App: Store review 2026-10-19 .. 2026-11-16 // External review timing
Assurance: Privacy audit 2026-10-12 .. 2026-11-23 [started: 2026-08-24] // Independent assessment
Launch: Campaign ready 2026-11-02 .. 2026-11-16
Launch: Launch forecast 2026-11-20 .. 2026-12-11
Launch: Conference 2026-12-15 [fixed]`;
const enc=t=>Buffer.from(JSON.stringify({t,e:0})).toString('base64');
const browser=await chromium.launch();const errors=[],evidence=[];
async function ready(page,count=6){await page.waitForFunction(n=>document.querySelectorAll('#preview [data-field-item]').length===n,count);}
async function open(t,options={}){const c=await browser.newContext({viewport:{width:1440,height:1024},reducedMotion:'reduce',...options});const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(BASE+'/timeline/#'+enc(t),{waitUntil:'networkidle'});await ready(p,t.includes('Milestone 23')?24:6);return [p,c];}
try{
 for(const theme of ['light','dark'])for(const phone of [false,true]){
  const [page,c]=await open(source,{colorScheme:theme,...(phone?devices['iPhone 13']:{})});
  const initialPaper=await page.locator('#preview svg > rect').first().getAttribute('fill');
  assert.equal(await page.locator('#themechoice').inputValue(),'system','Timeline selector represents the page preference, not its resolved scheme');
  assert.equal(await page.evaluate(()=>document.body.style.getPropertyValue('--bg')),'','authored Timeline paper must not replace shared page tokens');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page fits viewport');
  await page.getByRole('button',{name:'Inspect milestone: Privacy audit',exact:true}).click();
  await page.locator('#inspector').waitFor({state:'visible'});
  const detail=await page.locator('#inspector').innerText();assert.match(detail,/24 Aug 2026/);assert.match(detail,/12 days/);assert.match(detail,/7 weeks at P50 · 13 weeks at P90/);
  await page.waitForFunction(()=>document.querySelector('[data-selection]'));
  await page.screenshot({path:`${out}/${theme}-${phone?'phone':'desktop'}-focus.png`,fullPage:false});
  if(phone)assert.equal(await page.locator('#inspector').getAttribute('role'),'dialog');
  await page.getByRole('button',{name:'Close milestone details'}).click();
  await page.getByRole('button',{name:'Export deck',exact:true}).click();
  await page.locator('#slidepreviewdialog').waitFor({state:'visible'});assert.match(await page.locator('#slideposition').innerText(),/Slide 1 of 1/);
  assert.equal(await page.locator('#slidecanvas svg').getAttribute('width'),'1920');
  if(!phone){const download=page.waitForEvent('download');await page.locator('#slidedownload').click();await (await download).saveAs(`${out}/${theme}-slide.png`);}
  await page.locator('#slideclose').click();
  for(const style of ['review','decisions','register','field']){
   await page.locator(`#stylepicker [data-style="${style}"]`).click();
   await page.waitForFunction(s=>document.querySelector('#preview svg')?.dataset.direction===s,style);
   const state=await page.evaluate(async()=>{const {decodeHash}=await import('/assets/series.js');return decodeHash(location.hash.slice(1));});
   // Hash persistence is debounced; observable canonical source follows next.
   await page.waitForFunction(s=>localStorage.getItem('timeline-src')?.includes('style: '+s),style);
   assert.equal(await page.locator('#preview [data-field-item]').count(),6);
   await page.screenshot({path:`${out}/${theme}-${phone?'phone':'desktop'}-${style}.png`,fullPage:false});
  }
  await page.locator('.appearance summary').click();await page.locator('[data-typeface=display-font]').fill('DM Sans');await page.locator('[data-typeface=display-font]').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#preview svg')?.dataset.font==='DM Sans');
  await page.locator('#themechoice').selectOption(theme==='light'?'dark':'light');
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme==='light'?'dark':'light');
  assert.equal(await page.evaluate(()=>localStorage.getItem('mg:appearance')),theme==='light'?'dark':'light','Timeline appearance selector updates the shared preference');
  const sourceBefore=await page.evaluate(()=>localStorage.getItem('timeline-src'));
  await page.locator('.mg-appearance').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  await page.waitForFunction(fill=>document.querySelector('#preview svg > rect')?.getAttribute('fill')===fill,initialPaper);
  assert.equal(await page.locator('#themechoice').inputValue(),theme,'masthead keeps Timeline appearance selector in sync');
  assert.equal(await page.evaluate(()=>localStorage.getItem('timeline-src')),sourceBefore,'page appearance preserves authored Timeline palette and source');
  assert.equal(await page.locator('#preview svg').getAttribute('data-field-accent'),'#315D48');
  /* pressing the masthead's appearance button was a press outside this menu, which closed it: open it again */
  if(!(await page.locator('#themechoice').isVisible())) await page.locator('.appearance summary').click();
  await page.locator('#themechoice').selectOption('system');
  assert.equal(await page.evaluate(()=>localStorage.getItem('mg:appearance')),null,'Timeline system option clears the shared preference');
  await page.emulateMedia({colorScheme:theme==='light'?'dark':'light'});
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme==='light'?'dark':'light');
  assert.equal(await page.locator('#themechoice').inputValue(),'system','system selection survives an OS scheme change');
  await page.locator('.appearance summary').click();
  await page.getByRole('button',{name:'Inspect milestone: Privacy audit',exact:true}).click();
  await page.getByRole('button',{name:'Edit milestone',exact:true}).click();
  await page.locator('#inspectform [name=started]').fill('2026-08-17');await page.getByRole('button',{name:'Save changes'}).click();
  await page.waitForFunction(()=>document.querySelector('#inspector')?.textContent.includes('19 days'));
  if(phone){await page.getByRole('button',{name:'Close milestone details'}).click();await page.locator('.touch-undo').click();}
  else{await page.getByRole('button',{name:'Close milestone details'}).click();await page.getByRole('button',{name:'Edit source',exact:true}).click();await page.locator('.cm-content').focus();await page.keyboard.press('ControlOrMeta+z');}
  await page.waitForFunction(()=>document.querySelector('[data-field-item="assurance|privacy audit"]')?.dataset.fieldStartedDay==='2026-08-24');
  evidence.push({theme,phone,inspection:true,config:true,startsUndo:true,deck:true});await c.close();
 }
 const busy=`title: Six quarter programme\ntoday: 2026-09-05\n`+Array.from({length:24},(_,i)=>`Lane ${i%4}: Milestone ${i} 2026-10 .. 2028-03 // Complete commentary ${i}`).join('\n');
 const [page,c]=await open(busy);
 await page.getByRole('button',{name:'Export deck',exact:true}).click();
 const pages=Number((await page.locator('#slideposition').innerText()).match(/of (\d+)/)[1]);assert.ok(pages>1);
 const seen=new Set(),domains=new Set();for(let i=0;i<pages;i++){for(const key of await page.locator('#slidecanvas [data-field-item]').evaluateAll(els=>els.map(el=>el.dataset.fieldItem)))seen.add(key);domains.add(await page.locator('#slidecanvas svg').evaluate(el=>el.dataset.domainLo+' '+el.dataset.domainHi));if(i<pages-1)await page.locator('#slidenext').click();}
 assert.equal(seen.size,24);assert.equal(domains.size,1);
 const download=page.waitForEvent('download');await page.locator('#slidedownload').click();await(await download).saveAs(`${out}/six-quarter-slides.zip`);
 evidence.push({sixQuarters:true,pages,complete:seen.size});await c.close();
 /* dependencies and durations: the chain, its receipt, the Comes after… checklist that stays open, the duration edit */
 {
  const chain=`title: Offline launch\ntoday: 2027-02-01\nEngineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]\nEngineering: Offline reading [after: Sync engine] [takes: 6w..8w]\nEngineering: QA [after: Offline reading] [takes: 3w]\nApp: Store review [after: QA] [takes: 1w..3w]`;
  const c=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE+'/timeline/#'+enc(chain),{waitUntil:'networkidle'});await ready(p,4);
  assert.equal(await p.locator('#preview [data-ms="link"]').count(),3,'one link per [after:]');
  assert.equal(await p.locator('#preview [data-ms="expected-start"]').count(),3,'an expected start for each derived milestone');
  await p.getByRole('button',{name:'Inspect milestone: Offline reading',exact:true}).click();
  const receipt=await p.locator('#inspector').innerText();
  assert.match(receipt,/Starts after\s+Sync engine/);assert.match(receipt,/Takes\s+6 to 8 weeks/);assert.match(receipt,/3 May 2027/);assert.match(receipt,/the 90% date is 17 Jun 2027/);
  await p.getByRole('button',{name:'Close milestone details'}).click();
  const qa=()=>p.evaluate(()=>(localStorage.getItem('timeline-src')||'').split('\n').find(l=>l.startsWith('Engineering: QA')));
  await p.getByRole('button',{name:'More options: QA'}).click();await p.getByText('Comes after…').click();
  await p.locator('.eip-needs .need-row',{hasText:'Sync engine'}).click();
  await p.waitForFunction(()=>(localStorage.getItem('timeline-src')||'').includes('[after: Offline reading] [after: Sync engine]'));
  assert.equal(await p.locator('.eip-needs').count(),1,'the checklist stays open across a tick');
  await p.locator('.eip-needs .need-row',{hasText:'Offline reading'}).click();
  await p.waitForFunction(()=>!(localStorage.getItem('timeline-src')||'').includes('[after: Offline reading]'));
  assert.match(await qa(),/\[after: Sync engine\] \[takes: 3w\]/);
  await p.keyboard.press('Escape');
  await p.getByRole('button',{name:'More options: QA'}).click();await p.getByText('Duration…').click();
  await p.keyboard.press('ControlOrMeta+a');await p.keyboard.type('5w..9w');await p.keyboard.press('Enter');
  await p.waitForFunction(()=>localStorage.getItem('timeline-src').includes('[takes: 5w..9w]'));
  /* a rename carries the links that pointed at the old name, and one undo restores everything */
  const srcNow=()=>p.evaluate(()=>localStorage.getItem('timeline-src'));
  await p.waitForTimeout(800);   // elapsed time matters here: CodeMirror's history joins edits made within its 500ms group delay into one undo step
  const before=await srcNow();
  await p.getByRole('button',{name:'More options: QA'}).click();await p.getByText('Rename…').click();
  await p.keyboard.press('ControlOrMeta+a');await p.keyboard.type('Quality checks');await p.keyboard.press('Enter');
  await p.waitForFunction(()=>localStorage.getItem('timeline-src').includes('[after: Quality checks]'));
  const renamed=await srcNow();
  assert.match(renamed,/App: Store review \[after: Quality checks\] \[takes: 1w\.\.3w\]/);
  assert.equal((renamed.match(/\bQA\b/g)||[]).length,0,'no reference to the old name is left behind');
  await ready(p,4);
  assert.equal(await p.locator('#preview [data-ms="link"]').count(),3,'every link still resolves after the rename');
  await p.getByRole('button',{name:'Edit source',exact:true}).click();await p.locator('.cm-content').focus();await p.keyboard.press('ControlOrMeta+z');
  await p.waitForFunction(b=>localStorage.getItem('timeline-src')===b,before);
  await c.close();
  const n=await browser.newContext({...devices['iPhone 13'],reducedMotion:'reduce'}),q=await n.newPage();q.on('pageerror',e=>errors.push(e.message));
  await q.goto(BASE+'/timeline/#'+enc(chain),{waitUntil:'networkidle'});await ready(q,4);
  assert.equal(await q.locator('#preview [data-ms="link"]').count(),0,'the narrow layout draws no links');
  assert.match(await q.locator('#preview svg').innerHTML(),/>after Sync engine</,'and names them under the label');
  await n.close();evidence.push({chain:true});
 }
 /* deadlines: at 1280 no deadline, After or Takes line breaks mid-phrase in Field or the Register, the Deadlines group is its own list, and the panels open under their row */
 {
  const REVIEW=`title: Offline launch\ntoday: 2027-02-01\nProduct: Spec signed off 2027-01-20 [done]\nEngineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]\nEngineering: Offline reading [after: Sync engine] [takes: 6w..8w]\nEngineering: QA [after: Offline reading] [takes: 3w] [before: Publisher conference by 2w] // marketing need the build two weeks before\nApp: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference]\nApp: Beta with 200 readers [after: QA] [takes: 2w] [before: Publisher conference by 2w]\nMarketing: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]\nMarketing: Landing page 2027-05-01 .. 2027-06-20 [before: Publisher conf by 10d]\nPublisher conference 2027-07-10 [fixed] [lead: 2w]`;
  const WHOLE=['≈ 83% to finish by 26 Jun 2027','2 weeks before Publisher conference','the day of Publisher conference','Start by 12 Jun 2027','to finish 1 week before Publisher conference','19 Jun gives even odds','After Offline reading','Takes 3 weeks'];
  for(const dark of [false,true])for(const style of ['field','register']){
   const c=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',colorScheme:dark?'dark':'light'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto(BASE+'/timeline/#'+enc(REVIEW+'\nstyle: '+style),{waitUntil:'networkidle'});await ready(p,9);
   const texts=await p.locator('#preview svg text').allTextContents();
   const wanted=style==='field'?WHOLE.filter(t=>!/^(After|Takes)/.test(t)):WHOLE;
   for(const line of wanted)assert.ok(texts.includes(line),`${style}${dark?' dark':''}: "${line}" is one whole line, in ${JSON.stringify(texts.filter(t=>/finish|before|Start|odds|After|Takes/.test(t)))}`);
   const [plotW,W]=await p.locator('#preview svg').evaluate(el=>[+el.dataset.plot.split(' ')[1],el.viewBox.baseVal.width]);   // drawn at one width and scaled to fit: measure in drawing units
   assert.ok(plotW>=W*0.42-1,`${style}: the plot keeps 42% of the width (${Math.round(plotW)} of ${Math.round(W)})`);
   await p.locator('summary',{hasText:'Forecast analysis'}).click();
   const list=await p.locator('#deadlinelist li').allTextContents();
   assert.equal(list[0].startsWith('Beta with 200 readers: ≈ 72% to finish by 26 Jun 2027'),true,'worst first: '+list[0]);
   assert.ok(list.at(-1).startsWith('Press kit: start by'),'start-by last');
   assert.ok(!(await p.locator('#readout').innerText()).includes('to finish by'),'the run-on readout holds no deadline');
   if(!dark&&style==='field')await p.screenshot({path:join(out,'deadlines-1280.png'),fullPage:true});
   await c.close();
  }
  evidence.push({deadlines:true});
 }
 /* the status note and the milestone sheet share the foot of a phone: the note must not sit on the sheet's controls (a long note, 390x844, light and dark) */
 for(const dark of [false,true]){
  const c=await browser.newContext({...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion:'reduce',colorScheme:dark?'dark':'light'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE+'/timeline/#'+enc(source),{waitUntil:'networkidle'});await ready(p,6);
  await p.evaluate(()=>{document.querySelector('.tool-status').textContent='Source replaced (8 lines). The tool did not read most of it as Timeline syntax. Undo restores the earlier source. 7 warnings: open the source to read them.';});
  await p.getByRole('button',{name:'Inspect milestone: Privacy audit',exact:true}).click();await p.locator('#inspector').waitFor({state:'visible'});
  await p.locator('#inspector').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await p.waitForTimeout(150);
  const hit=await p.evaluate(()=>{const n=document.querySelector('.tool-status').getBoundingClientRect(),sheet=document.querySelector('#inspector').getBoundingClientRect();
   const over=[...document.querySelectorAll('#inspector button,#inspector input,#inspector select,#inspector textarea,#inspector a')].filter(e=>e.checkVisibility()).map(e=>({n:(e.textContent||e.name).trim().slice(0,24),r:e.getBoundingClientRect()}))
    .filter(({r})=>r.bottom>n.top&&r.top<n.bottom&&r.right>n.left&&r.left<n.right).map(o=>o.n);
   return {over,noteInView:n.top>=0&&n.bottom<=innerHeight,sheetTop:sheet.top};});
  assert.deepEqual(hit.over,[],`${dark?'dark':'light'}: the status note covers the sheet's controls: ${hit.over}`);
  assert.equal(hit.noteInView,true,'the note stays on screen');
  await p.screenshot({path:join(out,`phone-note-and-sheet-${dark?'dark':'light'}.png`)});
  await c.close();
 }
 /* the Forecast analysis summary says how many deadlines and the tightest, and keeps one line at a tap-sized height */
 {
  const REVIEW5=`today: 2027-02-01\nEngineering: Sync engine 2027-03-15 .. 2027-04-30 [started: 2027-02-01]\nEngineering: Offline reading [after: Sync engine] [takes: 6w..8w]\nEngineering: QA [after: Offline reading] [takes: 3w] [before: Publisher conference by 2w]\nApp: Store review [after: QA] [takes: 1w..3w] [before: Publisher conference]\nApp: Beta with 200 readers [after: QA] [takes: 2w] [before: Publisher conference by 2w]\nMarketing: Press kit [takes: 2w..3w] [before: Publisher conference by 1w]\nMarketing: Landing page 2027-05-01 .. 2027-06-20 [before: Publisher conf by 10d]\nPublisher conference 2027-07-10 [fixed]`;
  for(const phone of [false,true]){
   const c=await browser.newContext({...(phone?{...devices['iPhone 13'],viewport:{width:390,height:844}}:{viewport:{width:1280,height:900}}),reducedMotion:'reduce'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto(BASE+'/timeline/#'+enc(REVIEW5),{waitUntil:'networkidle'});await p.locator('#preview svg').first().waitFor();
   const sum=p.locator('.forecast-analysis summary');
   assert.match(await sum.innerText(),/^Forecast analysis: 5 deadlines, tightest \d+%$/);
   const doc=()=>sum.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,height:r.height};});
   const before=await doc();assert.ok(before.height>=(phone?44:28)-1,'tap height '+before.height);
   assert.notEqual(await sum.evaluate(e=>getComputedStyle(e).display),'flex','a flex summary loses its disclosure marker');
   assert.equal(await sum.evaluate(e=>getComputedStyle(e).display),'list-item');
   assert.notEqual(await sum.evaluate(e=>getComputedStyle(e,'::marker').content),'none','the marker is drawn');
   const textX=()=>sum.evaluate(e=>{const r=document.createRange();r.selectNodeContents(e.firstChild);return Math.round(r.getBoundingClientRect().left);});
   const about=await p.locator('.about summary').evaluate(e=>getComputedStyle(e).display);assert.equal(about,'list-item','the other disclosure is a list-item too');
   const tx=await textX();
   await sum.click();const after=await doc();assert.equal(await textX(),tx,'the text does not move when it opens');
   assert.equal(await p.locator('.forecast-analysis').evaluate(e=>e.open),true);assert.deepEqual([after.x,after.y,after.height],[before.x,before.y,before.height],'opening it moves nothing');
   await c.close();
  }
  const c=await browser.newContext({viewport:{width:1280,height:900}}),p=await c.newPage();
  await p.goto(BASE+'/timeline/#'+enc('A: x 2027-03 .. 2027-04'),{waitUntil:'networkidle'});await p.locator('#preview svg').first().waitFor();
  assert.equal(await p.locator('.forecast-analysis summary').innerText(),'Forecast analysis','no deadlines: the summary is unchanged');
  await c.close();
 }
 /* closing the source rail from its own tab used to leave focus on nothing (document.body) */
 {
  const c=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE+'/timeline/',{waitUntil:'networkidle'});await p.locator('#preview svg').first().waitFor();
  const focus=()=>p.evaluate(()=>document.activeElement.id||document.activeElement.tagName);
  assert.equal(await focus(),'BODY','a plain load leaves focus where it was');
  await p.locator('#editsource').click();await p.locator('.cm-content').waitFor({state:'visible'});
  await p.locator('#railtab').click();await p.waitForFunction(()=>document.getElementById('editsource').getAttribute('aria-expanded')==='false');
  await p.waitForFunction(()=>document.activeElement.id==='editsource',null,{timeout:3000}).catch(()=>{});
  assert.equal(await focus(),'editsource','closing the rail from its tab returns focus to Edit source');
  await c.close();evidence.push({railFocus:true});
 }
 /* The forecast is a projection. A share is the visible plan, a private
    baseline is never in the link, and only Apply changes the editor. */
 {
  const c=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  const requests=[];p.on('request',r=>requests.push(r.url()));
  const button=name=>p.getByRole('button',{name,exact:true});
  const click=name=>button(name).click();
  const at=s=>p.locator(s);
  await p.goto(BASE+'/timeline/');
  await at('#impact .impact').first().waitFor();
  assert.equal(await at('#prob').innerText(),'56%');
  assert.ok(!requests.some(u=>u.includes('codemirror.js')),'initial forecast is independent of the source editor');
  const day=at('#scrub');
  await day.press('ArrowRight');assert.equal(await at('#by').innerText(),'13 Mar 2027');
  await day.press('ArrowLeft');assert.equal(await at('#by').innerText(),'12 Mar 2027');
  await at('#shift').press('ArrowRight');await at('#shift').press('ArrowRight');
  assert.equal(await at('#shiftValue').innerText(),'+2 days');
  await at('#fcBanner [data-action=reset]').click();
  await click('Explore a path to 80%');
  await at('[data-action=constraints]').click();
  await p.getByRole('checkbox',{name:'Safety inspection'}).uncheck();
  await click('Recalculate path');await at('#fcHeading:text("Best path tested")').waitFor();
  await at('[data-action=constraints]').click();
  await p.getByRole('checkbox',{name:'Safety inspection'}).check();
  await click('Recalculate path');await at('#fcHeading:text("Best path tested")').waitFor(); // 79.9%, short of the target; the 80% below is rounded
  await click('Try these changes');assert.equal(await at('#prob').innerText(),'80%');
  await click('Save scenario');await at('#fcDialog [name=name]').fill('Recovery');await click('Save');
  await click('Decisions');await at('#field [data-field-item]').first().waitFor();
  assert.equal(await at('#field [data-edit]').count(),0,'a proposed plan cannot edit the original');
  await click('Forecast');await at('#scrub').waitFor();assert.equal(await at('#prob').innerText(),'80%');
  assert.equal(await p.evaluate(()=>localStorage.getItem('timeline-src')),null);
  await installClipboard(p,{});
  await click('Share');
  await p.waitForFunction(()=>window.clip?.written?.includes('#'));
  const link=await p.evaluate(()=>window.clip.written);
  const state=await decodeHash(new URL(link).hash.slice(1));
  assert.equal(state.view,'forecast');assert.ok(!('changes' in state));
  assert.match(state.t,/Safety inspection 2027-02-17/);assert.doesNotMatch(state.t,/Recovery/);
  const copy=await c.newPage();
  await copy.goto(link);await copy.locator('#prob').waitFor({timeout:8000});
  assert.equal(await copy.locator('#prob').innerText(),'80%');
  assert.equal(await copy.locator('.fc-draft').count(),0);
  await copy.close();
  await click('Present');await at('#slidecanvas svg').waitFor();
  assert.match(await at('#slidecanvas').innerText(),/80%/);
  await p.keyboard.press('ArrowRight');await at('#slidecanvas [data-field-item]').first().waitFor();
  await p.keyboard.press('Escape');
  await p.getByText('Export',{exact:true}).click();
  const [dl]=await Promise.all([p.waitForEvent('download'),at('#dlsvg').click()]);
  const art=await readFile(await dl.path(),'utf8');
  assert.match(art,/80%/);assert.match(art,/Opening night/);
  assert.ok(await p.evaluate(xml=>{
    const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
    return !doc.querySelector('parsererror')&&doc.querySelectorAll('[data-field-item]').length===8;
  },art),'the full export includes the forecast and every milestone');
  const tested=await at('.fc-draft').innerText();
  await click('Review & apply');assert.match(await at('#fcDialog').innerText(),/Downstream/);
  await click('Apply to plan');
  await p.waitForFunction(()=>localStorage.getItem('timeline-src')?.includes('Safety inspection 2027-02-17'));
  /* Undo returns the original estimates and the editable test that Apply replaced */
  await click('Undo');await p.waitForFunction(()=>document.getElementById('prob')?.textContent==='80%'&&document.querySelector('.fc-draft'));
  assert.equal(await at('.fc-draft').innerText(),tested);
  /* a font change undone keeps the test in hand, not the older test remembered for that source */
  await at('#fcBanner [data-action=reset]').click();await click('−1 week');await at('.fc-draft').waitFor();
  const inHand=await at('.fc-draft').innerText();assert.notEqual(inHand,tested);
  await at('#appearance summary').click();await at('[data-typeface=display-font]').fill('DM Sans');await at('[data-typeface=display-font]').press('Enter');
  await p.waitForFunction(()=>document.querySelector('.forecast-ui')?.dataset.font==='DM Sans');await at('#appearance summary').click();
  await click('Undo');await p.waitForFunction(()=>document.querySelector('.forecast-ui')?.dataset.font!=='DM Sans');
  assert.equal(await at('.fc-draft').innerText(),inHand,'Undo keeps the test in hand');
  await at('#fcBanner [data-action=reset]').click();await p.waitForFunction(()=>document.getElementById('prob')?.textContent==='56%');
  await click('Scenarios');await at('[data-action="load:0"]').click();
  await p.waitForFunction(()=>document.getElementById('prob')?.textContent==='80%');
  await at('#fcBanner [data-action=reset]').click();
  await click('Edit Lighting installed');await at('#fcDialog [name=label]').fill('Spotlights');
  await click('Save milestone');
  await p.waitForFunction(()=>localStorage.getItem('timeline-src')?.includes('[after: Spotlights]'));
  await click('Add');await at('#fcDialog [name=label]').fill('Temporary task');await click('Add milestone');
  await click('Edit Temporary task');await click('Remove');await at('[data-action^="drop:"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('#fcRows .item').length===8);
  await click('Undo');await p.waitForFunction(()=>document.querySelectorAll('#fcRows .item').length===9);
  await c.close();evidence.push({forecast:true});
 }
 /* Timeline quality plan (docs/plans/timeline-quality): the questions a reader asks of the forecast keep
    their meaning across views, keyboard use, scope, repeated names and days. */
 {
  const c=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  const at=s=>p.locator(s),click=name=>p.getByRole('button',{name,exact:true}).click();
  const link=(t,view='forecast')=>BASE+'/timeline/?q#'+Buffer.from(JSON.stringify({t,...view?{view}:{}})).toString('base64');
  await p.goto(BASE+'/timeline/');await at('#impact .impact').first().waitFor();
  // 1. each workstream's figure is its chance of finishing by the date
  await click('Forecast assumptions');await at('#fcHeading:text("How the forecast works")').waitFor();
  const method=await at('#fcDialog').innerText();
  assert.match(method,/Workstream\s+By 12 Mar 2027/);assert.match(method,/Building\s+76%/);assert.match(method,/Exhibition\s+92%/);
  await at('#fcDialog [data-action=close]').first().click();
  // 5. a view round trip, with and without a test, and a typography change keep the chosen date
  for(let k=0;k<8;k++)await at('#scrub').press('ArrowRight');
  assert.equal(await at('#by').innerText(),'20 Mar 2027');const at20=await at('#prob').innerText();
  await click('Decisions');await at('#field [data-field-item]').first().waitFor();
  await click('Forecast');await at('#scrub').waitFor();
  assert.equal(await at('#by').innerText(),'20 Mar 2027','the question survives a view change');assert.equal(await at('#prob').innerText(),at20);
  await at('#shift').press('ArrowLeft');await at('.fc-draft').waitFor();
  await click('Decisions');await at('#field [data-field-item]').first().waitFor();await click('Forecast');await at('#scrub').waitFor();
  assert.equal(await at('#by').innerText(),'20 Mar 2027');assert.equal(await at('.fc-draft').count(),1,'and so does the test');
  await at('#appearance summary').click();await at('[data-typeface=display-font]').fill('DM Sans');await at('[data-typeface=display-font]').press('Enter');
  await p.waitForFunction(()=>document.querySelector('.forecast-ui')?.dataset.font==='DM Sans');
  assert.equal(await at('#by').innerText(),'20 Mar 2027');assert.equal(await at('.fc-draft').count(),1,'a typography change keeps both');
  await at('#appearance summary').click();
  // 8. two Enter presses make two adjustments without refocusing
  await at('#fcBanner [data-action=reset]').click();await p.waitForFunction(()=>!document.querySelector('.fc-draft'));
  await at('#shift').focus();await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'−1 week');
  await p.keyboard.press('Enter');await p.keyboard.press('Enter');
  assert.equal(await at('#shiftValue').innerText(),'−14 days');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'−1 week','focus stays on the control');
  assert.match(await at('#fcLive').textContent(),/^−14 days\./);
  // a redraw for a new width (a scrollbar appearing, a window resized) keeps the focused control
  await p.setViewportSize({width:1300,height:900});await p.waitForTimeout(150);
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'−1 week','a width redraw keeps focus');
  await p.setViewportSize({width:1366,height:900});
  // an example starts clean, even when it is the plan already open
  await openExamples(p);await p.locator('[data-shell-examples-list] button',{hasText:'East Wing reopening'}).click();
  await p.waitForFunction(()=>!document.querySelector('.fc-draft')&&/^#z:/.test(location.hash),null,{timeout:4000}).catch(()=>{});
  assert.equal(await at('.fc-draft').count(),0,'an example opens without a test');
  assert.equal(await at('#by').innerText(),'12 Mar 2027');
  await click('−1 week');await at('.fc-draft').waitFor();   // the same example again, so the source does not change
  await openExamples(p);await p.locator('[data-shell-examples-list] button',{hasText:'East Wing reopening'}).click();
  await p.waitForFunction(()=>!document.querySelector('.fc-draft'),null,{timeout:4000}).catch(()=>{});
  assert.equal(await at('.fc-draft').count(),0,'the open plan\'s own example also opens without a test');
  // a reset from the keyboard leaves focus on the workspace, not on the page
  await click('−1 week');await at('.fc-draft').waitFor();
  await at('#fcBanner [data-action=reset]').focus();await p.keyboard.press('Enter');
  await p.waitForFunction(()=>!document.querySelector('.fc-draft'));
  assert.match(await p.evaluate(()=>document.activeElement.id),/^(scrub|shift)$/,'focus lands on the workspace');
  // 4. work left out of the combined chance is named in the workspace and on the cover
  await p.goto(link('title: Spring release\ntoday: 2027-01-01\nProduct: Checks 2027-03-01 .. 2027-03-02\nEvent: Launch 2027-03-04 [fixed]\nOperations: Deployment 2027-05-01'));
  await at('#prob').waitFor();
  assert.match(await at('#fcMessage').innerText(),/Left out of the combined chance: Operations/);
  await p.getByRole('button',{name:/1 of 2 workstreams modelled/}).waitFor();
  await click('Present');await at('#slidecanvas svg').first().waitFor();
  assert.match(await at('#slidecanvas').innerText(),/Left out: Operations/);await p.keyboard.press('Escape');
  // 3. the recovery search finds a move shorter than a week
  await p.goto(link('title: Five-day launch\ntoday: 2027-01-01\nTest 2027-01-05 .. 2027-01-08\nRelease 2027-01-05 [fixed]'));
  await at('#impact .solid').waitFor();await click('Explore a path to 80%');
  await at('#fcHeading:text("A path to 80%")').waitFor();assert.match(await at('#fcDialog').innerText(),/3 days earlier/);
  // 2. a deadline states its current chance and, labelled, the range as written
  await p.goto(link('title: Handover\ntoday: 2027-01-01\nSign-off 2027-01-02 .. 2027-01-10 [before: Handover]\nHandover 2027-01-02 [fixed]',null));
  await at('#preview [data-field-item]').first().waitFor();
  assert.match(await at('#preview').innerText(),/≈ 11% to finish by 2 Jan 2027\s+As written ≈ 50%, including days already past\s+the day of Handover/);
  await c.close();evidence.push({qualityDesktop:true});
 }
 /* 6. a saved scenario reads as it was calculated after midnight, and says when it no longer fits */
 {
  const c=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  const at=s=>p.locator(s),click=name=>p.getByRole('button',{name,exact:true}).click();
  await p.clock.setFixedTime(new Date('2027-01-01T10:00:00'));
  await p.goto(BASE+'/timeline/?q#'+Buffer.from(JSON.stringify({t:'title: Cutover\nCutover 2027-01-09 .. 2027-01-12\nLaunch 2027-01-09 [fixed]',view:'forecast'})).toString('base64'));
  await at('#shift').waitFor();await click('−1 week');await at('.fc-draft').waitFor();
  const saved=await at('#prob').innerText();
  await click('Save scenario');await at('#fcDialog [name=name]').fill('Week earlier');await click('Save');
  await p.clock.setFixedTime(new Date('2027-01-02T10:00:00'));await p.reload();await at('#scrub').waitFor();
  await click('Scenarios');await at('#fcDialog [data-action="load:0"]').waitFor();
  assert.match(await at('#fcDialog [data-action="load:0"]').innerText(),/As of 1 Jan/);
  await at('#fcDialog [data-action="load:0"]').click();
  await p.waitForFunction(()=>/Figures as of 1 Jan 2027/.test(document.querySelector('.fc-draft')?.textContent));
  assert.equal(await at('#prob').innerText(),saved,'the saved scenario reads as it was calculated');
  await click('Recalculate for 2 Jan');await at('#fcHeading:text("Cannot recalculate for today")').waitFor();
  assert.match(await at('#fcDialog').innerText(),/Cutover\s*7 days earlier/);
  await at('#fcDialog [data-action=restore]').click();await p.waitForFunction(()=>!document.querySelector('.fc-draft'));
  await c.close();evidence.push({datedScenario:true});
 }
 /* 7. on a phone, a repeated milestone name carries its workstream through selection and review */
 {
  const c=await browser.newContext({...devices['iPhone 13'],viewport:{width:390,height:844},colorScheme:'dark',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  const at=s=>p.locator(s);
  const sites='today: 2026-12-15\n'+Array.from({length:24},(_,k)=>`Site ${k+1}: Readiness review ${[1,12,23].includes(k+1)?'2027-03-05 .. 2027-03-25':'2027-02-0'+(1+k%9)+' .. 2027-02-2'+(k%9)}`).join('\n');
  await p.goto(BASE+'/timeline/?q#'+Buffer.from(JSON.stringify({t:sites,view:'forecast'})).toString('base64'));
  await at('#choice').waitFor({state:'attached'});
  await at('#choice').selectOption({label:'Readiness review · Site 1'});
  await p.getByRole('button',{name:'−1 week',exact:true}).click();await at('.fc-draft').waitFor();
  await at('#fcBanner [data-action=apply]').click();await at('#fcHeading:text("Review changes")').waitFor();
  const review=await at('#fcDialog').innerText();
  assert.match(review,/Readiness review · Site 1\s+Changed: 5 Mar – 25 Mar → 26 Feb – 18 Mar/);assert.doesNotMatch(review,/Site 12|Site 23/,'only that site changes');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await c.close();evidence.push({repeatedNames:true});
 }
 {
  const c=await browser.newContext({...devices['iPhone 13'],colorScheme:'dark',serviceWorkers:'block'});
  const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE+'/timeline/');await p.locator('#scrub').waitFor();
  await p.getByRole('button',{name:'Test a change',exact:true}).click();
  await p.getByRole('button',{name:'+1 week',exact:true}).click();
  await p.locator('.fc-draft').waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const many='today: 2026-12-15\n'+Array.from({length:120},(_,k)=>'Track '+k+': Milestone '+k+' 2027-02-11 .. 2027-03-12').join('\n');
  await p.goto(BASE+'/timeline/?many#'+Buffer.from(JSON.stringify({t:many,view:'forecast'})).toString('base64'));
  await p.locator('#fcRows .item').last().waitFor();assert.equal(await p.locator('#fcRows .item').count(),120);
  await p.getByRole('button',{name:'Filter milestones'}).click();await p.locator('#fcSearch').fill('Milestone 119');
  assert.equal(await p.locator('#fcRows .item:visible').count(),1);
  await p.locator('.item-body:visible').click();
  assert.equal(await p.locator('#choice option:checked').innerText(),'Milestone 119');
  await c.close();evidence.push({phoneForecast:true});
 }
 assert.deepEqual(errors,[]);writeFileSync(`${out}/report.json`,JSON.stringify({passed:true,evidence,errors},null,2));console.log('PASS Timeline Observatory: themes, phone, four views, source controls, starts, undo, complete PNG and ZIP exports.');
}finally{await browser.close();}
