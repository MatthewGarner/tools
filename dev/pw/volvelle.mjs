import {treeNote} from './_tree-note.mjs';
import {linked,atTree} from './_linked.mjs';
import {branching} from './_branching.mjs';
import {decisionRecovery} from './_decision-recovery.mjs';
import {reopenTable} from './_reopen-table.mjs';
import {exerciseChallenge} from './_challenge.mjs';
import {figureEntry} from './_figure-entry.mjs';
import {exerciseStructure} from './_structure.mjs';
import {estimateJourney} from './_estimate.mjs';
import {getStarted,startFromTools} from './_getting-started.mjs';
import {exerciseWheel} from './_lunar-wheel.mjs';
import {galleryLinks,guideLinks} from './_guide-links.mjs';
import {authorNotes} from './_author-notes.mjs';
import {guideSlides} from './_guide-slide.mjs';
import {exerciseServiceRobustness} from './_service-robustness.mjs';
import {experimentReports} from './experiment-reports.mjs';
import {exerciseProposal} from './_proposed-edit.mjs';
import {exerciseCompletion} from './_reference-completion.mjs';
import {exerciseRegister} from './_decision-register.mjs';
import {workshopEstimate} from './group-estimate.mjs';
import {onDecision} from './_on-decision.mjs';
import {exerciseStudy} from './_decision-study.mjs';
import {exerciseCohort} from './_launch-cohort.mjs';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {trackErrors,report} from './_harness.mjs';
import {openEditor,fileMenuItem} from './assistant-roundtrip-helpers.mjs';
import {encodeHash} from '../../assets/series.js';
import {tools,specimen,toolState,describe,check,readBrand,links,blocks,fence} from '../../volvelle/api.js';
import {calculationTypes} from '../../volvelle/metric-info.js';
import {names as diagrams} from '../../volvelle/diagrams/fences.js';

const url=(process.env.BASE||'http://localhost:8087')+'/volvelle/';
const decisions=new URL('/decisions/',url).href;
const browser=await chromium.launch();
let pass=0;
try{
 // Old notes must reach the single Tools workspace with their selection intact.
 const legacy=await browser.newPage({serviceWorkers:'block',viewport:{width:320,height:740},colorScheme:'light'});
 const redirects={examples:'',buses:'service/',launch:'launch/',metrics:'metrics/','metric-decision':'linked/'};
 const errors=trackErrors(legacy);
 async function switchTheme(){
  const theme=await legacy.locator('html').getAttribute('data-theme');
  await legacy.locator('.mg-appearance').click();
  await legacy.locator('html[data-theme='+(theme==='light'?'dark':'light')+']').waitFor({timeout:3000});
 }
 for(const [old,path] of Object.entries(redirects)){
  await legacy.goto(url+old+'.html?example#entry',{waitUntil:'commit'});
  if(path==='linked/'){
   // Decisions are edited in one place. The old address hands over.
   await atTree(legacy,url);
   await linked(legacy).ready();
   continue;
  }
  await legacy.waitForURL(decisions+path+'?example#entry');
  assert.match(await legacy.title(),/ · Tools$/);
  assert.equal(await legacy.locator('header .wordmark').getAttribute('href'),'/');
  await legacy.evaluate(()=>document.fonts.ready);
  assert.ok(await legacy.locator('header a, header button').evaluateAll(list=>list.every(e=>e.offsetWidth>=44&&e.offsetHeight>=44)));
  await switchTheme();
 }
 for(const page of ['notes.html','diagrams.html','wheel.html']){
  await legacy.goto(url+page);
  await switchTheme();
 }
 await legacy.goto(url);
 await legacy.getByRole('link',{name:'Linked decision · Language guide',exact:true}).click();
 await legacy.locator('#plot article').first().waitFor();
 assert.equal(legacy.url(),url+'guide.html#decision');
 const [calculation]=await Promise.all([legacy.waitForEvent('popup'),legacy.locator('#worked').click()]);
 await atTree(calculation,url);
 await linked(calculation).ready();
 assert.equal(await linked(calculation).choice.textContent(),'Book cover');
 await calculation.close();
 assert.deepEqual(errors,[]);
 await legacy.close();
 // A change in supply must not revise the pinned decision or its stored fallback.
 const metric=await browser.newPage({serviceWorkers:'block',viewport:{width:320,height:740}});
 await metric.goto(new URL('/',url).href);
 await metric.locator('.tools-links a[href="/decisions/"]').click();
 await metric.locator('footer a[href="/decisions/metrics/"]').click();
 const totals=()=>metric.locator('.root output').allTextContents();
 await metric.locator('#balance').filter({hasText:'6 hours spare'}).waitFor();
 await metric.locator('#staff').press('ArrowRight');
 assert.deepEqual(await totals(),['52 hours','10 hours','-2 hours']);
 await metric.locator('#undo').click();
 assert.deepEqual(await totals(),['48 hours','6 hours','-2 hours']);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await metric.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/tree/engine.js'))),false);
 await metric.getByRole('button',{name:/Try Volunteers/}).click();
 const count=metric.locator('.rehearse input');
 await count.fill('10');
 await count.press('Enter');
 const draft=metric.locator('.rehearse');
 assert.match(await draft.textContent(),/6 hours → -2 hours.*Pinned.*-2 hours · unchanged/);
 await draft.getByRole('button',{name:'Apply to Markdown'}).click();
 assert.equal(await metric.locator('#staff').inputValue(),'10');
 await metric.locator('#undo').click();
 assert.equal(await metric.locator('#staff').inputValue(),'12');
 await metric.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.block=t}}));
 // A separate example leaves the current draft alone.
 const [popup]=await Promise.all([metric.waitForEvent('popup'),metric.locator('a[href="/decisions/linked/"]').click()]);
 await atTree(popup,url);
 await linked(popup).ready();
 assert.equal(await popup.evaluate(()=>window.opener),null);
 await popup.close();
 assert.equal(await metric.locator('#staff').inputValue(),'12');
 await metric.goto(decisions+'linked/');
 const doc=linked(metric);
 await doc.ready();
 const choice=()=>doc.choice.textContent();
 const weekend=await doc.source.inputValue();
 assert.equal(await choice(),'Book cover');
 await doc.source.fill(weekend.replace('live [[#busy]]','pinned [[#busy]]'));
 assert.equal(await choice(),'Rotate');
 await doc.undo();
 assert.equal(await choice(),'Book cover');
 await doc.card.getByRole('button',{name:'Copy standalone Markdown'}).click();
 const [standalone]=blocks(await metric.evaluate(()=>window.block));
 assert.equal(standalone.tool,'tree');
 assert.ok(standalone.source.includes('Busy (p=0.6)')&&!standalone.source.includes('[['));
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // A choice outside the recommendation keeps its own fixed tree on review.
 const journal=metric.getByRole('button',{name:'Decision record',exact:true});
 await journal.click();
 const field=name=>metric.locator('.journal [name="'+name+'"]');
 await field('action').selectOption('Rotate');
 await field('reason').fill('Capacity is tight.');
 await field('criterion').fill('Demand doubles.');
 await field('made').fill('2027-01-01');
 await field('review').fill('2027-01-08');
 await metric.locator('.journal button[type=submit]').click();
 const frozen=await doc.source.inputValue();
 assert.match(frozen,/Choice\*\* · Rotate/);
 await doc.source.fill(frozen.replace('6 days','2 days'));
 await journal.click();
 assert.match(await metric.locator('.record-summary').textContent(),/Model then · Book cover.*Model now · Rotate/);
 await field('when').fill('2027-01-10');
 await field('evidence').fill('Two busy days.');
 await field('judgement').selectOption('Unsure');
 await field('reflection').fill('Check seasonality.');
 await metric.locator('.journal button[type=submit]').click();
 assert.match(await doc.source.inputValue(),/Check seasonality/);
 await doc.undo();
 assert.equal(await doc.source.inputValue(),frozen.replace('6 days','2 days'));
 // A dated decision remains independent as the linked work and pilot change.
 await exerciseCompletion(metric,decisions);
 await exerciseProposal(metric,decisions);
 await exerciseRegister(metric,decisions);
 await workshopEstimate(browser,url);
 await exerciseStudy(metric,decisions);
 await onDecision(browser,decisions);
 await exerciseServiceRobustness(metric,decisions);
 await experimentReports(browser,url);
 await exerciseCohort(metric,decisions);
 await metric.goto(decisions+'launch/');
 assert.match(await metric.locator('#now').textContent(),/Launch leads by £19,200/);
 await metric.getByLabel('We chose').selectOption('Launch');
 await metric.locator('textarea[name=reason]').fill('A small commitment.');
 await metric.locator('#commit button').click();
 await metric.locator('#compare-inputs').click();
 await metric.locator('.ranges .calculate').click();
 await metric.locator('.ranges svg[data-tool="sensitivity"]').waitFor();
 await metric.getByRole('button',{name:'Copy sensitivity chart'}).click();
 assert.match(await metric.evaluate(()=>window.block),/Conversion = 0.04: -14400 \| 0.12: 52800/);
 await metric.locator('#july').click();
 assert.equal(await metric.locator('.ranges').count(),0);
 assert.match(await metric.locator('#steps').textContent(),/Keep the waiting list/);
 await metric.locator('#copy').click();
 const review=await metric.evaluate(()=>window.block);
 assert.match(review,/Launch · Pinned/);
 assert.match(review,/p=0.6\)/);
 assert.match(review,/Chance = 0.2/);
 await metric.locator('[data-edit=setup]').click();
 assert.equal(await metric.locator('#source').evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd)),'48000');
 await metric.getByRole('button',{name:'Cancel'}).click();
 await metric.locator('#pin').check();
 assert.match(await metric.locator('#steps').textContent(),/Open paid enrolment/);
 await metric.locator('#undo').click();
 assert.match(await metric.locator('#now').textContent(),/Wait leads/);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await metric.goto(decisions+'linked/');
 await doc.ready();
 await doc.source.fill(review);
 await metric.locator('.plan').filter({hasText:'Keep the waiting list'}).waitFor();
 assert.match(await metric.locator('.test').textContent(),/£1,840 more/);
 await doc.card.getByText('Recorded and current values').click();
 await metric.getByText('Go to Chance of strong retention →').click();
 await metric.locator('#figures > div').nth(4).getByText('Find in source ↓').click();
 assert.match(await doc.source.selected(),/^id: renewal\n.*\nChance = 0.2$/);
 await metric.getByRole('button',{name:'Copy roadmap Markdown'}).click();
 assert.equal(blocks(await metric.evaluate(()=>window.block))[0].tool,'roadmap');
 await doc.source.fill(review.replace('id: renewal','id: old'));
 assert.equal(await metric.locator('.plan, .test').count(),0);
 // Opened notes become one document. Review the effect from either end of a
 // link. Metrics on their own keep their separate notes and exact bytes.
 {
  const upload=(name,text)=>({name,mimeType:'text/markdown',buffer:Buffer.from(text)});
  const busy='\uFEFF# Survey\r\n~~~volvelle-metrics\r\nid: rate\r\ntitle: Demand\r\nRate = Busy / Total\r\nBusy = 6 days\r\nTotal = 10 days\r\n~~~\r\nPrivate paragraph.';
  const choiceNote='Private brief.\n~~~volvelle tree\ntitle: Opening hours\nWeekend?\n  Hire: -500\n    Demand\n      Busy (p=30% live [[Area/Survey#rate]]): 2000\n      Quiet (p=rest): 100\n  Rotate: 250\n~~~';
  const open=async(page,notes)=>{
   // Reset to the example before opening the dialog via same-page navigation.
   await metric.goto(page==='metrics'?decisions+page+'/?example':'about:blank');
   await metric.goto(decisions+page+'/?example#open');
   await metric.locator('.note-editor input[type=file]').setInputFiles(notes);
  };
  const press=name=>metric.getByRole('button',{name,exact:true}).click();
  const accept=()=>metric.locator('.note-editor .accept').click();
  const combine=async()=>{
   await metric.locator('#combine').click();
   await metric.locator('.note-editor .copy').click();
   const text=await metric.evaluate(()=>window.block);
   await metric.locator('.note-editor .close').click();
   return text;
  };
  // A source that was not supplied keeps its link and its saved value, and the
  // page says which. A later note can take its place.
  const fixed='~~~volvelle-metrics\nid: old\nRecord = .3 pinned [[Survey#rate]]\n~~~';
  await open('linked',[upload('Brief.md',choiceNote),upload('Survey.md',busy),upload('History.md',fixed)]);
  await accept();
  await atTree(metric,url);
  await metric.locator('#notes .figures>div').first().waitFor();
  assert.equal(await doc.source.inputValue(),choiceNote+'\n');
  assert.match(await metric.locator('#warns').innerText(),/line 7: Missing or ambiguous source.*saved value/);
  await metric.locator('[data-do=add]').click();
  await metric.locator('.note-editor input[type=file]').setInputFiles([upload('Survey.md',busy)]);
  await accept();
  const both=await doc.source.inputValue();
  assert.ok(both.startsWith(choiceNote)&&both.includes('Busy = 6 days'));
  assert.doesNotMatch(both,/Private paragraph/);
  const trace=metric.locator('.connections');
  await doc.trace();
  await press('Repair link');
  assert.equal(await trace.locator('.locator').isVisible(),false);
  await trace.locator('.replacement select').selectOption('#rate');
  assert.equal(await doc.source.inputValue(),both);
  assert.match(await trace.locator('.impact').textContent(),/Unverified.*Hire/);
  assert.equal(await trace.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  await press('Apply to copy');
  assert.equal(await choice(),'Hire');
  assert.equal(await doc.source.inputValue(),both.replace('Area/Survey',''));
  await doc.trace();
  await trace.locator('.live .follow').click();
  assert.equal(await trace.locator('h3').textContent(),'Demand');
  assert.match(await trace.locator('.live .reading').textContent(),/60%.*30%/);
  await press('← Back');
  await press('Show line');
  assert.equal((await doc.source.selected()).trim(),'Busy (p=30% live [[#rate]]): 2000');
  await doc.undo();
  assert.equal(await doc.source.inputValue(),both);
  await open('linked',[upload('Brief.md',choiceNote),upload('Survey.md',busy)]);
  const path=metric.locator('.note-editor input[type=text]').nth(1);
  await path.fill('Brief');
  await accept();
  assert.match(await metric.locator('.note-editor [role=alert]').textContent(),/already exists/);
  await path.fill('Area/Survey');
  await accept();
  await atTree(metric,url);
  await doc.ready();
  await doc.card.getByText('Recorded and current values').click();
  await press('Pin saved value');
  assert.match(await metric.locator('.impact').textContent(),/Hire.*Rotate/);
  assert.equal(await choice(),'Hire');
  await press('Apply to Markdown');
  assert.equal(await choice(),'Rotate');
  await doc.undo();
  await press('Go to Demand →');
  await metric.getByRole('button',{name:/Try Busy/}).click();
  await count.fill('2');
  await count.press('Enter');
  assert.match(await draft.textContent(),/Hire.*Rotate/);
  await press('Apply to Markdown');
  assert.equal(await choice(),'Rotate');
  const download=metric.waitForEvent('download');
  await metric.locator('[data-do=save]').click();
  const merged=await readFile(await (await download).path(),'utf8');
  assert.equal(merged,await doc.source.inputValue());
  assert.match(merged,/^Private brief\.[^]*live \[\[#rate\]\][^]*Busy = 2 days/);
  assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  // The lightweight metrics page starts without the decision reader.
  const demand='~~~volvelle-metrics\nid: plan\nEstimate = .3 live [[Survey#rate]]\n~~~';
  await open('metrics',[upload('Plan.md',demand),upload('Survey.md',busy)]);
  await accept();
  assert.equal((await combine()).match(/volvelle-metrics/g).length,2);
  await press('Pin saved value');
  await press('Apply to Markdown');
  assert.deepEqual(await totals(),['0.3']);
 }
 // The entry point previews a choice. Continue with the very same inputs.
 await metric.goto(decisions);
 await metric.locator('#retention input[value="20"]').check();
 await metric.locator('#club .follow').click();
 // A link can commit before the destination module fills its result.
 await metric.locator('#now:not(:empty)').waitFor();
 assert.match(await metric.locator('#now').textContent(),/Wait leads by £9,600/);
 await metric.goto(decisions);
 await metric.locator('#departures input[value="1"]').check();
 await metric.locator('#service .follow').click();
 await metric.locator('#rides:not(:empty)').waitFor();
 assert.equal(await metric.locator('#rides').textContent(),'183');
 await metric.locator('#reset').click();
 assert.equal(await metric.locator('#rides').textContent(),'179');
 await metric.locator('#undo').click();
 assert.equal(await metric.locator('#rides').textContent(),'183');
 await metric.goto(decisions);
 await metric.locator('#compare').click();
 const loadedNote=()=>metric.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/bets/funding-record.js')));
 await metric.locator('#fund .review:enabled').waitFor();
 assert.equal(await loadedNote(),false);
 await metric.locator('#fund .review').click();
 await metric.locator('#fund .markdown').waitFor();
 assert.equal(await loadedNote(),true);
 const fundingNote=await metric.locator('#fund .markdown').inputValue();
 assert.match(fundingNote,/Expected net \+£27k/);
 await metric.locator('#fund .close').click();
 await metric.locator('#reopen summary').click();
 await metric.locator('#source').fill(fundingNote.replace('Budget = 11','Budget = 10'));
 await metric.locator('#recalculate').click();
 assert.match(await metric.locator('#fund .return').textContent(),/\+£26k/);
 assert.equal(await metric.locator('#fund .existing .rule').count(),2);
 await metric.locator('#fund .close').click();
 // A changed funding trial is safe to recompute but cannot silently
 // replace a different funded set in a retrospective.
 await metric.locator('#outcomes').click();
 await metric.locator('#warning').filter({hasText:'disagree'}).waitFor();
 await metric.locator('#source').fill(fundingNote);
 await metric.locator('#outcomes').click();
 await metric.locator('[data-bet="2"] [data-key="received"]').fill('20');
 await metric.locator('#bridge svg[data-tool="waterfall"]').waitFor();
 assert.match(await metric.locator('.score').textContent(),/1 of 3 resolved.*\+£16k/);
 await metric.locator('.confirm input').check();
 await metric.locator('#assessment [name=evidence]').fill('January receipts');
 await metric.locator('#assessment [name=judgement]').last().check();
 await metric.locator('#assessment [name=next]').fill('Review sales next month.');
 await metric.locator('#append').click();
 await metric.locator('#copy-review').click();
 assert.match(await metric.evaluate(()=>window.block),/volvelle-waterfall[\s\S]*Audio"\] spent 4 received 20/);
 await metric.locator('#restore').click();
 await metric.locator('#back').click();
 assert.equal(await metric.locator('#source').inputValue(),fundingNote);
 await metric.locator('#recalculate').click();
 await metric.locator('#fund .pick-set summary').click();
 await metric.locator('#fund .set-list label').filter({hasText:'Marketing'}).click();
 await metric.locator('#fund .review').click();
 await metric.locator('#fund .markdown').waitFor();
 const different=await metric.locator('#fund .markdown').inputValue();
 assert.match(different,/Chosen = \[4\]\nRecommended = \[1,2,3\]/);
 assert.match(different,/Chosen set loss risk · Independent bets 0%/);
 await metric.locator('#fund .close').click();
 await metric.locator('#source').fill(different);
 await metric.locator('#outcomes').click();
 await metric.locator('#assessment .original-choice').waitFor();
 assert.equal(await metric.locator('[data-bet] legend').textContent(),'Marketing');
 await metric.locator('#back').click();
 await metric.setViewportSize({width:1024,height:800});
 assert.ok(await metric.locator('.cases section').evaluateAll(list=>list.length===3&&list.every(s=>
  s.querySelector('.result').getBoundingClientRect().bottom<=s.querySelector('.follow').getBoundingClientRect().top)));
 await metric.setViewportSize({width:320,height:740});
 const origin=new URL('/',url).origin;
 await reopenTable(metric,origin);
 await exerciseChallenge(metric,origin);
 await figureEntry(metric,origin);
 await exerciseStructure(metric,origin);
 await branching(metric,origin);
 await decisionRecovery(browser,origin);
 await estimateJourney(metric,origin);
 await treeNote(browser,origin);
 await treeNote(browser,origin,{width:1344,theme:'dark'});
 await startFromTools(metric,origin);
 await getStarted(metric,url);
 await metric.locator('#copy').click();
 await metric.locator('#status').filter({hasText:'Markdown copied'}).waitFor();
 const [example]=blocks(await metric.evaluate(()=>window.block));
 assert.equal(example.tool,'tree');
 assert.match(example.source,/Busy \(p=60%\)/);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await metric.getByRole('link',{name:'Set up Obsidian ↓'}).click();
 assert.equal(await metric.evaluate(()=>location.hash),'#obsidian');
 assert.ok(await metric.locator('#obsidian').getByRole('link',{name:/Download the plugin/}).isVisible());
 await metric.getByRole('link',{name:'Style a note ↓'}).click();
 await metric.locator('#style[open]').waitFor();
 await metric.locator('#sample').click();
 const originalNote=await metric.locator('#note').inputValue();
 await metric.locator('#prepare').click();
 await metric.getByLabel('Preview figure',{exact:true}).selectOption('2');
 await metric.getByLabel('Apply style to',{exact:true}).selectOption('one');
 await metric.locator('[data-style="set:Studio"]').click();
 await metric.locator('.style-proof svg[data-tool=boundary]').waitFor();
 await metric.locator('[data-style=apply]').click();
 await metric.locator('#copy-note').click();
 const styledNote=await metric.evaluate(()=>window.block);
 assert.equal(styledNote.split('palette: ocean').length,2);
 assert.equal(styledNote.split('volvelle-boundary')[0],originalNote.split('volvelle-boundary')[0]);
 assert.equal(await metric.locator('#note').inputValue(),originalNote);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await metric.goto(url);
 await metric.getByRole('link',{name:'Style and export · Sensitivity chart',exact:true}).click();
 await metric.waitForURL(url+'diagrams.html#sensitivity');
 assert.equal(await metric.locator('#worked').getAttribute('href'),'/decisions/launch/#ranges');
 const tornado=metric.locator('#drawing svg[data-tool=sensitivity]');
 assert.ok((await tornado.boundingBox()).y<180,'The working figure should start just below the mobile picker');
 assert.deepEqual(await metric.locator('#pick option').evaluateAll(options=>options.map(o=>o.value)),Object.keys(diagrams));
 assert.match(await tornado.getAttribute('aria-label'),/Riders.*span 400.*Fare.*span 208/);
 await metric.getByRole('button',{name:'Narrow demand'}).press('Enter');
 assert.match(await tornado.getAttribute('aria-label'),/Fare.*Crew cost.*Riders.*span 80/);
 await metric.locator('#copy').click();
 assert.equal(await metric.locator('#status a').getAttribute('href'),'./notes.html');
 assert.match(await metric.evaluate(()=>window.block),/^```volvelle-sensitivity[\s\S]*500 rides: 80/);
 await metric.locator('#undo').click();
 assert.match(await tornado.getAttribute('aria-label'),/Riders.*span 400.*Fare.*span 208/);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await metric.goto(url+'diagrams.html#histogram');
 const histogram=metric.locator('#drawing svg[data-tool=histogram]');
 assert.match(await histogram.getAttribute('aria-label'),/120 observations.*20 inclusive to 25 exclusive, 13 observations/);
 await metric.getByRole('button',{name:'Shorten 12 waits'}).click();
 assert.match(await histogram.getAttribute('aria-label'),/120 observations.*20 inclusive to 25 exclusive, 1 observation/);
 await metric.locator('#palette').selectOption('ocean');
 await metric.locator('#copy').click();
 const waits=await metric.evaluate(()=>window.block);
 assert.match(waits,/^```volvelle-histogram\n/);
 assert.match(waits,/counts: 8 \| 24 \| 38 \| 39 \| 1 /);
 assert.match(waits,/palette: ocean/);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // A long counts line must produce 32 readable rows on a phone, even
 // when the exact edges would leave no room for the bar lengths.
 await metric.locator('#source').fill('// volvelle.body-font: Courier New\nunit: ms\nstart: -1000000000000000\nwidth: 62500000000000\ncounts: '+Array(32).fill(31250000).join(' | '));
 await histogram.getByText('Band 1 starts',{exact:false}).waitFor({timeout:3000});
 assert.equal(await histogram.getByText('31,250,000',{exact:true}).count(),32);
 assert.ok(await histogram.evaluate(svg=>{
  const boxes=[...svg.querySelectorAll('text')].map(t=>t.getBBox());
  const {width,height}=svg.viewBox.baseVal;
  return boxes.every(a=>a.x>=0&&a.y>=0&&a.x+a.width<=width&&a.y+a.height<=height&&boxes.every(b=>
   a===b||a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y));
 }), 'Histogram labels must fit the note without overlapping');
 await metric.goto(url+'diagrams.html#matrix');
 const scoring=metric.locator('#drawing svg[data-tool=matrix]');
 await scoring.waitFor();
 const scale='scale: 1 .. 5\nweights: Value = 60% | Sound = 40%\nHall = 3 | 4\nMill = 5 | 5\nveto: Mill | Stairs';
 await metric.locator('#source').fill(scale);
 assert.match(await scoring.getAttribute('aria-label'),/Only eligible option · Hall.*Mill, vetoed because Stairs\. Score 5/);
 await metric.locator('#source').fill(scale+'\nveto: Hall | Closed');
 assert.match(await scoring.getAttribute('aria-label'),/No eligible options/);
 assert.ok(await scoring.getByText('No eligible options').isVisible());
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // A matrix has no matching worked decision. Forecasts have one, in a fresh tab.
 assert.equal(await metric.locator('#worked').isVisible(),false);
 await metric.goto(url+'diagrams.html#calibration');
 await metric.locator('#drawing svg[data-tool=calibration]').waitFor();
 await metric.locator('#source').fill('// Private draft\n'+await metric.locator('#source').inputValue());
 const [forecasts]=await Promise.all([metric.waitForEvent('popup'),metric.locator('#worked').click()]);
 await forecasts.locator('#group').selectOption('0');
 assert.equal(forecasts.url(),decisions+'register/#forecasts');
 assert.equal(await forecasts.locator('.report input:checked').count(),0);
 assert.equal(await forecasts.locator('.report input').count(),3);
 await forecasts.locator('#close').click();
 assert.equal(forecasts.url(),decisions+'register/');
 await forecasts.close();
 assert.match(await metric.locator('#source').inputValue(),/^\/\/ Private draft/);
 await metric.goto(url+'diagrams.html#forecast');
 const log=metric.locator('#drawing svg[data-tool=forecast]');
 await log.waitFor();
 assert.equal(await metric.locator('#worked').getAttribute('href'),'/decisions/register/#forecasts');
 assert.ok(await metric.locator('#worked').isVisible());
 const record=metric.locator('#records');
 const snapshot=await metric.locator('#source').inputValue();
 assert.match(await log.getAttribute('aria-label'),/Brier score 0.2175.*Overdue.*Open/);
 await record.getByText('Record result',{exact:true}).press('Enter');
 assert.ok(await metric.locator('#source').isDisabled());
 await record.getByLabel('Outcome').selectOption('yes');
 await record.getByLabel('Evidence or reason').fill('518 rides');
 await record.getByText('Add result',{exact:true}).press('Enter');
 assert.match(await log.getAttribute('aria-label'),/Brier score 0.19375.*Yes on 30 Mar.*518 rides/);
 await metric.locator('#copy').click();
 assert.equal(await metric.evaluate(()=>window.block),'```volvelle-forecast\n'+snapshot+'\nresult 2027-03-27 yes on 2027-03-30 | 518 rides\n```');
 await metric.locator('#undo').click();
 assert.equal(await metric.locator('#source').inputValue(),snapshot);
 await record.getByText('New forecast',{exact:true}).click();
 await record.getByLabel('Target day').fill('2027-04-10');
 await record.getByLabel('Forecast made on').fill('2027-04-05');
 await record.getByLabel('Chance of yes').fill('51.5');
 await record.getByText('Add forecast',{exact:true}).click();
 assert.match(await log.getAttribute('aria-label'),/As of 5 Apr 2027.*51.5% for 10 Apr 2027/);
 await metric.locator('#undo').click();
 assert.equal(await metric.locator('#source').inputValue(),snapshot);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await metric.goto(url+'diagrams.html#boundary');
 const boundary=metric.locator('#drawing svg[data-tool=boundary]');
 const chance=metric.getByRole('slider',{name:'Chance of Busy'});
 const originalRoute=await metric.locator('#source').inputValue();
 assert.match(await boundary.getAttribute('aria-label'),/At 65% for Busy, West/);
 await chance.press('Home');
 assert.match(await boundary.getAttribute('aria-label'),/At 0% for Busy, East/);
 assert.ok(await metric.locator('#copy').isDisabled());
 assert.equal(await metric.locator('#source').inputValue(),originalRoute);
 await chance.press('Escape');
 assert.match(await boundary.getAttribute('aria-label'),/At 65% for Busy, West/);
 await metric.getByRole('button',{name:'Try tie at 4/7'}).press('Enter');
 assert.match(await boundary.getAttribute('aria-label'),/At 4\/7 .* for Busy, Tie/);
 // From an exact tie, either adjacent whole percentage is reachable.
 await chance.press('ArrowLeft');
 assert.match(await boundary.getAttribute('aria-label'),/At 57% for Busy, East/);
 await chance.press('ArrowRight');
 assert.match(await boundary.getAttribute('aria-label'),/At 58% for Busy, West/);
 await metric.getByRole('button',{name:'Try tie at 4/7'}).press('Enter');
 await metric.getByRole('button',{name:'Keep chance'}).click();
 await metric.locator('#copy').click();
 assert.equal(await metric.evaluate(()=>window.block),'```volvelle-boundary\n'+originalRoute.replace('65%','4/7')+'\n```');
 await metric.locator('#undo').click();
 assert.equal(await metric.locator('#source').inputValue(),originalRoute);
 assert.ok(await metric.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // An example from a standalone diagram should land at its actual comparison.
 for(const family of ['boundary','frontier','scenarios']){
  await metric.goto(url+'diagrams.html#'+family);
  const [opened]=await Promise.all([metric.waitForEvent('popup'),metric.locator('#worked').click()]);
  assert.equal(new URL(opened.url()).pathname,'/decisions/service/');
  await opened.locator('#'+family+' svg').first().waitFor({timeout:4000});
  assert.ok(await opened.locator('#'+family).evaluate(el=>el.closest('details').open&&el.getBoundingClientRect().top<innerHeight));
  await opened.close();
 }
 await metric.close();
 pass++;
 // Count page imports separately from the worker's deliberate offline installation.
 const cold=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
 const scripts=new Set();
 cold.on('request',r=>{if(r.resourceType()==='script')scripts.add(new URL(r.url()).pathname)});
 await cold.goto(url);
 await cold.getByRole('link',{name:'Volvelle gallery'}).waitFor();
 // A longer wordmark can squeeze a button below touch size even when
 // the page itself still fits. Exercise both sides of the icon cutoffs.
 const checkMast=async()=>{
  await cold.evaluate(()=>document.fonts.ready);
  for(const width of [320,366,376,390,401,426,441,521,641,741]){
   await cold.setViewportSize({width,height:844});
   assert.equal(await cold.locator('header .suite-home:visible').getAttribute('href'),'/');
   assert.equal(await cold.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'No clipped actions at '+width);
   assert.deepEqual(await cold.locator('.top').evaluate(top=>{
    const edge=top.getBoundingClientRect().right;
    return [...top.querySelectorAll('a,button')].filter(item=>{
     const {width,height,right}=item.getBoundingClientRect();
     return width&&(width<44||height<44||right>edge+1||item.scrollWidth>width+2);
    }).map(el=>el.getAttribute('aria-label')||el.textContent);
   }),[],'Masthead fits at '+width);
  }
  await cold.setViewportSize({width:390,height:844});
 };
 await checkMast();
 const finder=cold.getByRole('searchbox',{name:'Find a figure'});
 for(const [term,family] of [['how to win','cascade'],['heat map','capability'],['workload','allocation'],['mcda','matrix'],['confounding','causal'],['actors','sequence'],['quadrant','worlds'],['expiry','options']]){
  await finder.fill(term);
  const match=cold.locator('.sample:visible[href="./guide.html#'+family+'"]');
  assert.equal(await match.count(),1,term);
  if(family==='cascade'){
   // The miniature's alternatives must not run into the chosen approach.
   assert.ok(await match.locator('svg text').evaluateAll(labels=>labels.every(el=>{
    const box=el.getBBox();
    return box.x<218?box.x+box.width<213:box.x+box.width<=360;
   })));
  }
 }
 await finder.fill('bins');
 assert.equal(await cold.locator('.sample:visible').getAttribute('href'),'./guide.html#histogram');
 await finder.fill('tornado');
 assert.equal(await cold.locator('.sample:visible').count(),1);
 assert.equal(await cold.locator('.sample:visible').getAttribute('href'),'./guide.html#sensitivity');
 await finder.fill('unrecognised subject');
 assert.equal(await cold.locator('.sample:visible').count(),0);
 await cold.getByRole('button',{name:'Show all figures'}).click();
 assert.ok(await finder.evaluate(el=>document.activeElement===el));
 assert.equal(await finder.inputValue(),'');
 // New registrations must appear in exactly one problem group as well
 // as the complete gallery. Counts alone hid missing or duplicate entries.
 const routes=()=>cold.locator('.tiles a.sample').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
 const complete=await routes(),included=[];
 for(const [group,expected] of Object.entries({
  Explore:['capability','causal','worlds'],Plan:['allocation','sequence'],Estimate:['fermi','sensitivity','distribution','histogram','forecast','calibration','waterfall'],
  Decide:['cascade','matrix','boundary','options']
 })){
  await cold.locator('[data-do="filter:'+group+'"]').click();
  const selected=await routes();
  included.push(...selected);
  for(const key of expected)assert.ok(selected.includes('./guide.html#'+key),key+' in '+group);
  if(group==='Explore')assert.equal(await cold.locator('.plate [data-do^="briefWith:"]').count(),3);
  if(group==='Estimate')assert.ok(selected.includes('./guide.html#metrics'));
 }
 assert.deepEqual(included.sort(),complete.sort());
 const mini=cold.locator('.tiles a[href="./guide.html#boundary"]');
 assert.equal(await mini.count(),1);
 assert.ok(await mini.locator('svg text').evaluateAll(labels=>{
  // The monospace probability title used to run into the 100% tick.
  const edge=labels.find(l=>l.textContent==='100%');
  const others=labels.filter(l=>l!==edge&&l.getAttribute('y')===edge.getAttribute('y'));
  return others.length>0&&others.every(l=>l.getBBox().x+l.getBBox().width+4<=edge.getBBox().x);
 }));
 await cold.getByRole('link',{name:'Drafts',exact:true}).click();
 await cold.locator('.shelf').waitFor();
 assert.equal(await cold.locator('.shelf h1').textContent(),'Drafts');
 await cold.locator('a.logo').click();
 await cold.locator('.sample').first().waitFor();
 assert.ok(scripts.has('/volvelle/gallery.js'));
 assert.ok(!scripts.has('/volvelle/studio.js'));
 assert.ok(![...scripts].some(path=>path.includes('/figures/')||path.endsWith('/editor.js')));
 // The story is optional. Its wheel and clock must cost no gallery JS.
 assert.ok(!scripts.has('/volvelle/wheel.js')&&!scripts.has('/volvelle/lunar.js'));
 await cold.getByRole('link',{name:'Why Volvelle?'}).click();
 const dial=cold.getByRole('slider',{name:'Days since new moon'});
 await dial.waitFor();
 assert.ok(scripts.has('/volvelle/wheel.js')&&scripts.has('/volvelle/lunar.js'));
 assert.ok(!scripts.has('/volvelle/studio.js'));
 await exerciseWheel(cold);
 await dial.press('Home');
 assert.equal(await cold.locator('output strong').textContent(),'New moon');
 await cold.getByRole('button',{name:'Previous day'}).click();
 assert.equal(await dial.getAttribute('aria-valuenow'),'29');
 await dial.press('ArrowLeft');
 assert.equal(await dial.getAttribute('aria-valuenow'),'28');
 const {width:diameter}=await dial.boundingBox();
 await dial.click({position:{x:diameter/2,y:diameter*.9}});
 assert.equal(await dial.getAttribute('aria-valuenow'),'15');
 await cold.getByRole('link',{name:'Volvelle gallery'}).click();
 await cold.locator('.sample').first().waitFor();
 await cold.locator('[data-do=example]:visible').click();
 await cold.locator('#section3').waitFor();
 assert.ok(scripts.has('/volvelle/studio.js'));
 assert.ok(!scripts.has('/assets/vendor/codemirror.js'));
 await cold.locator('[data-do=edit]').click();
 await cold.locator('.cm-content').waitFor();
 assert.ok(scripts.has('/assets/vendor/codemirror.js'));
 await checkMast();
 await cold.locator('a.logo').click();
 await cold.locator('[data-do="filter:Plan"]').click();
 await finder.fill('roadmap');
 const drafts=await cold.evaluate(()=>sessionStorage.getItem('volvelle:studio:1'));
 await cold.evaluate(()=>localStorage.setItem('roadmap-src','title: Prior work'));
 await finder.press('Enter');
 await cold.waitForURL(url+'guide.html#roadmap');
 await cold.locator('#plot img').evaluate(el=>el.decode());
 assert.equal(await cold.locator('#family').inputValue(),'roadmap');
 assert.ok(!scripts.has('/roadmap/app.js'),'The guide does not open a Tools workspace');
 assert.equal(await cold.evaluate(()=>sessionStorage.getItem('volvelle:studio:1')),drafts);
 assert.equal(await cold.evaluate(()=>localStorage.getItem('roadmap-src')),'title: Prior work');
 await cold.goBack();
 await finder.waitFor();
 assert.equal(await finder.inputValue(),'roadmap');
 assert.equal(await cold.locator('[data-do="filter:Plan"]').getAttribute('aria-pressed'),'true');
 assert.equal(await cold.locator('.sample:visible').count(),1);
 await cold.goto('about:blank');
 scripts.clear();
 await cold.goto(url+'#paths');
 // A bookmarked gallery fragment also stays in Volvelle. A deliberate
 // handoff opens the same full editor and keeps the original lesson.
 await cold.waitForURL(url+'guide.html#paths');
 await cold.locator('#plot img').evaluate(el=>el.decode());
 assert.equal(await cold.locator('#view').inputValue(),'ripple');
 assert.ok(scripts.has('/volvelle/app.js')&&!scripts.has('/paths/app.js'));
 const [pathsPage]=await Promise.all([cold.waitForEvent('popup'),cold.locator('#openTool[href]').click()]);
 await pathsPage.locator('.split.ripple').waitFor();
 await pathsPage.locator('#workbench-bar [data-act="figures"]').click();
 await pathsPage.locator('#workspace[data-surface="figures"]').waitFor();
 await pathsPage.close();
 assert.equal(cold.url(),url+'guide.html#paths');
 await cold.close();
 pass++;
 // Use the actual fence registries. A guide and gallery derived from the
 // same incomplete menu would agree while both omitted a new language.
 const guideKeys=[...tools,...Object.keys(diagrams),...calculationTypes].sort();
 const book=await browser.newPage({viewport:{width:320,height:800},serviceWorkers:'block'});
 const bookErrors=trackErrors(book);
 book.setDefaultTimeout(5000);
 await book.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}));
 const lesson=await browser.newPage({viewport:{width:320,height:800},serviceWorkers:'block'});
 lesson.setDefaultTimeout(6000);
 try{await guideLinks(lesson,url)}finally{await lesson.close()}
 await guideSlides(browser,url);
 await authorNotes(browser,url);
 await book.goto(url+'guide.html#frontier');
 await book.locator('#index a[href="#frontier"][aria-current=page]').waitFor({state:'attached'});
 assert.deepEqual(await book.locator('#index a').evaluateAll(a=>a.map(t=>t.hash.slice(1)).sort()),guideKeys);
 assert.deepEqual(await book.locator('#family option').evaluateAll(a=>a.map(t=>t.value).sort()),guideKeys);
 for(const tool of guideKeys){
  await book.locator('#family').selectOption(tool);
  await book.waitForFunction(id=>document.querySelector('#index a[aria-current=page]')?.hash==='#'+id,tool);
  const linked=calculationTypes.includes(tool),core=tools.includes(tool);
  if(linked){
   await book.locator('#plot article').first().waitFor();
   assert.equal(await book.locator('#worked').getAttribute('href'),tool==='decision'?'/decisions/linked/':'/decisions/metrics/');
  }
  else await book.locator('#plot img').evaluate(el=>el.decode());
  assert.equal(await book.locator('#automation').evaluate(el=>el.hidden),!core,tool);
  const choices=core?Object.keys(describe(tool).views):[];
  assert.equal(await book.locator('#viewLabel').isVisible(),choices.length>1,tool);
  if(choices.length>1)assert.deepEqual(await book.locator('#view option').evaluateAll(opts=>opts.map(o=>o.value)),choices);
  const sample=await book.locator('#source').inputValue();
  await book.locator('#try').click();
  const changed=await book.locator('#source').inputValue();
  assert.notEqual(changed,sample,tool);
  await book.locator('#copy').click();
  const copy=await book.evaluate(()=>window.copied);
  if(core){
   const [figure]=blocks(copy);
   assert.equal(figure.tool,tool);
   assert.equal(figure.source,changed);
  }else{
   assert.ok(copy.includes(tool==='decision'?'volvelle tree':'volvelle-'+tool),tool);
   assert.ok(copy.includes(changed.trim()),tool);
  }
  assert.ok(await book.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tool);
  await book.locator('#try').click();
  assert.equal(await book.locator('#source').inputValue(),sample,tool);
 }
 await book.setViewportSize({width:1280,height:900});
 await book.locator('#index a[href="#roadmap"]').click();
 await book.locator('#view').selectOption('focus');
 await book.locator('#copy').click();
 assert.equal(check(blocks(await book.evaluate(()=>window.copied))[0]).view,'focus');
 await book.locator('#view').selectOption('register');
 await book.locator('#copy').click();
 assert.equal(check(blocks(await book.evaluate(()=>window.copied))[0]).view,'register');
 assert.deepEqual(bookErrors,[]);
 await book.close();
 pass++;
 // A note can return one editable figure without sharing its ID, references
 // or other prose. Preview, copy and download carry the same source.
 for(const [tool,filename,source,view] of [
  ['roadmap','the-next-six-weeks',"title: The next six weeks\nstyle: grid\nNOW\nProduct: Reading circles pilot [doing] [bet: circles]\nTrust: Private invites [doing]\nNEXT\nProduct: Expand circles [needs: Reading circles pilot] [if circles]\nTrust: Review reports [needs: Reading circles pilot]\nLATER\nProduct: Club discovery [if circles]"],
  ['timeline','evidence-for-the-february-review',"title: Evidence for the February review\ntoday: 2027-01-05\nstyle: field\nResearch: Retention analysis 2027-02-05 .. 2027-02-09 [started: 2027-01-04]\nTrust: Invitation audit [after: Retention analysis] [takes: 1w..2w]\nTeam: Review meeting 2027-02-19 [fixed] [lead: 3d]",'forecast'],
  ['bets','retention-experiments',specimen('bets').source,'quadrant'],
  ['case','private-reading-circles',specimen('case').source],
  ['why','return-visit','title: Return visit\noutcome: People return\n\tMissed updates\n\t\tEmail [pilot]\n\t\t\t? Readers want email [broken]','map'],
  ['wardley','return-map','title: Return map\nanchor: Reader\nEmail @ .38125  // trial\nReader -> Email'],
  ['map','digest-risks','title: Digest risks\npreset: assumptions\n// Pilot cohort\nReaders want updates @ 72.5,91 :: test: Run a small pilot\nAlerts feel welcome @ 39,71'],
  ['paths','pilot-plan','title: Pilot plan\nstyle: tree\n// First cohort\ndecision demand:\n  question: Is there demand?\n  owner: Product\n  signal: Signups\n  enough: At least 35 of 100\n  answer-by: 2027-02-01\n  assume: no 2027-02-08\n\nNOW\n  Team: Invite readers\nNEXT\n  Team: Expand [if demand]\n  Team: Pause [unless demand]'],
  ['tree','weekend-cover','title: Weekend cover\n// Rota assumptions\nHire?\n  Book: -500\n    Demand\n      Busy (p=60%): 2000\n      Quiet (p=rest): 100\n  Rotate: 250']
 ]){
  const toolPage=await browser.newPage({serviceWorkers:'block',hasTouch:true,viewport:{width:390,height:844}});
  const figure={tool,source,...(view?{view}:{}),...(view==='forecast'?{target:20868,level:90}:{})};
  const override=tool==='roadmap'?{view:'focus'}:tool==='paths'?{view:'ripple'}:{};
  const incoming=fence({...figure,...override,id:'local',from:'private'},{language:'volvelle'});
  if(tool==='paths')figure.view='ripple';
  if(tool==='roadmap')figure.source=source.replace('style: grid','style: focus');
  await toolPage.addInitScript(text=>Object.defineProperty(navigator,'clipboard',{value:{
   readText:async()=>text,writeText:async value=>{window.copied=value}
  }}),incoming);
  const loads=[];
  toolPage.on('request',r=>{if(new URL(r.url()).pathname==='/assets/markdown-export.js')loads.push(r.url())});
  await toolPage.goto(new URL('/'+tool+'/',url).href);
  await toolPage.locator('[data-shell-ready]').waitFor();
  await fileMenuItem(toolPage,'Paste source',true);
  await toolPage.locator('.tool-status').filter({hasText:/Source replaced/}).waitFor({state:'attached'});
  if(tool==='why')assert.equal(await toolPage.locator('#viewmap').getAttribute('aria-selected'),'true');
  if(tool==='paths')await toolPage.locator('#workspace[data-surface=what] .split.ripple').waitFor();
  if(tool==='timeline')await toolPage.locator('#forecastTab[aria-pressed=true]').waitFor();
  if(tool!=='case')await toolPage.locator('summary').filter({hasText:/^Export$/}).click();
  assert.equal(loads.length,0);
  await toolPage.locator('#exportmd').click();
  const md=toolPage.locator('#mdpreview[open]');
  const title=await toolPage.locator('[data-shell-row] h1').textContent();
  assert.equal((await md.locator('label').textContent()).trim(),title+' source, including comments');
  const text=await md.locator('textarea').inputValue();
  assert.equal(loads.length,1);
  assert.deepEqual(blocks(text),[figure]);
  assert.equal(text,fence(figure,{language:'volvelle'}));
  await toolPage.setViewportSize({width:320,height:680});
  assert.ok(await md.evaluate(d=>d.scrollWidth<=d.clientWidth&&
   d.querySelector('#mdclose').getBoundingClientRect().bottom<=d.getBoundingClientRect().bottom),'all export actions fit a short phone');
  await md.getByRole('button',{name:'Copy Markdown'}).click();
  assert.equal(await toolPage.evaluate(()=>window.copied),text);
  const [file]=await Promise.all([toolPage.waitForEvent('download'),md.locator('#mdsave').click()]);
  assert.equal(file.suggestedFilename(),filename+'.md');
  assert.equal(await readFile(await file.path(),'utf8'),text);
  // Refuse one attempt only. The summary still needs a working clipboard.
  await toolPage.evaluate(()=>{
   const write=navigator.clipboard.writeText;
   navigator.clipboard.writeText=async()=>{navigator.clipboard.writeText=write;throw Error('denied')};
  });
  await md.locator('#mdcopy').click();
  await md.getByText('Copy the selected block manually.').waitFor();
  assert.equal(await md.locator('textarea').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),text);
  await toolPage.keyboard.press('Escape');
  await md.waitFor({state:'hidden'});
  if(tool==='why'){
   const foreign=fence(specimen('wardley'),{language:'volvelle'});
   await toolPage.evaluate(value=>navigator.clipboard.readText=async()=>value,foreign);
   await fileMenuItem(toolPage,'Paste source',true);
   await toolPage.locator('.tool-status').filter({hasText:/different tool/}).waitFor({state:'attached'});
   assert.equal(await toolPage.locator('#viewmap').getAttribute('aria-selected'),'true');
   await toolPage.locator('summary').filter({hasText:/^Export$/}).click();
   await toolPage.locator('#exportmd').click();
   assert.equal(await md.locator('textarea').inputValue(),text);
  }
  if(tool==='map'||tool==='wardley'){
   await toolPage.locator('summary').filter({hasText:/^Export$/}).click();
   await toolPage.locator('#copymd').click();
   await toolPage.waitForFunction(text=>window.copied&&window.copied!==text,text);
   assert.match(await toolPage.evaluate(()=>window.copied),tool==='map'?/Readers want updates/:/Email/);
  }
  await toolPage.close();
  pass++;
 }
 // Open from a direct activation, without a preceding hover or press. A
 // single diagram should work before any other family's code is requested.
 const direct=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
 const requested=new Set();
 direct.on('request',r=>{if(r.resourceType()==='script')requested.add(new URL(r.url()).pathname)});
 // While the top-level modules are in flight, start the dependencies
 // that would otherwise hold up a third round of network requests.
 const pendingEngine=Promise.withResolvers();
 for(const script of ['studio','engine','figures/map','map-studio'])
  await direct.route('**/volvelle/'+script+'.js',async route=>{await pendingEngine.promise;await route.continue()});
 await direct.goto(url);
 try{
  await Promise.all([
   ...['volvelle/figures/map','map/editor','map/zone-map','volvelle/notation','volvelle/map-reader']
    .map(script=>direct.waitForRequest('**/'+script+'.js',{timeout:5000})),
   direct.locator('[data-do="briefWith:map"]').evaluate(btn=>btn.click())
  ]);
 }finally{pendingEngine.resolve()}
 await direct.locator('.map-surface [data-pin]').first().waitFor();
 await direct.locator('.cm-content').waitFor();
 const families=()=>tools.filter(tool=>requested.has('/volvelle/figures/'+tool+'.js'));
 const editors=()=>tools.filter(tool=>requested.has('/'+tool+'/editor.js'));
 assert.deepEqual(families(),['map']);
 assert.deepEqual(editors(),['map']);
 // A dismissed picker must not append to the draft when its delayed
 // import completes. Reopening and choosing the same diagram adds one.
 const hold=Promise.withResolvers(),tree='**/volvelle/figures/tree.js';
 await direct.route(tree,async route=>{await hold.promise;await route.continue()});
 await direct.locator('[data-do="tab:order"]').click();
 await direct.locator('#margin [data-do=add]').click();
 await Promise.all([direct.waitForRequest(tree),direct.locator('[data-do="append:tree"]').click()]);
 await direct.keyboard.press('Escape');
 await direct.locator('#margin [data-do=add]').click();
 await direct.locator('[data-do="append:tree"]').click();
 hold.resolve();
 await direct.locator('#section1 .native svg').first().waitFor();
 assert.equal(await direct.locator('.piece').count(),2);
 assert.deepEqual(families(),['map','tree']);
 assert.deepEqual(editors(),['map','tree']);
 // A keyboard opening on mobile must not discard the focused controls.
 const original=await direct.locator('#plot1 .native svg').elementHandle();
 await direct.setViewportSize({width:390,height:560});
 await direct.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 assert.ok(await original.evaluate(el=>el.isConnected));
 await direct.setViewportSize({width:420,height:560});
 await direct.waitForFunction(el=>!el.isConnected,original);
 // Simulate changing the active figure inside the same task as a source
 // edit. The old figure must update even before the queued frame fires.
 const next=await direct.locator('.cm-editor').evaluate(async el=>{
  // Use a real editor transaction. A browser DOM edit is observed later
  // by CodeMirror, after the switch we want to exercise.
  const {EditorView}=await import('/assets/vendor/codemirror.js');
  const view=EditorView.findFromDOM(el);
  view.dispatch({changes:{from:0,to:view.state.doc.line(1).to,insert:'title: Revised pilot'}});
  document.querySelector('[data-do="editFig:0"]').click();
  return document.querySelector('#plot1 .native svg')?.textContent;
 });
 assert.match(next,/Revised pilot/);
 await direct.close();
 pass++;
 // A slow family in another section must not block reopening a brief or
 // steal the next source edit when the delayed import eventually lands.
 const staged=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
 staged.setDefaultTimeout(8000);
 const delayed=Promise.withResolvers();
 try{
  const sections=['why','tree'].map(specimen);
  await staged.addInitScript(data=>sessionStorage.setItem('volvelle:studio:1',JSON.stringify([data])),
   {id:'staged',brief:true,title:'Delivery options',figures:sections});
  await staged.route(tree,async route=>{await delayed.promise;await route.continue()});
  const requested=staged.waitForRequest(tree);
  await staged.goto(url+'#edit/staged');
  await requested;
  await staged.locator('#plot0 .native svg').waitFor();
  await staged.locator('#plot1[aria-busy=true]').waitFor();
  await staged.locator('[data-do="editFig:1"]').click();
  await staged.locator('.cm-content').focus();
  await staged.keyboard.press('Control+Home');
  await staged.keyboard.press('End');
  await staged.keyboard.insertText(' revised');
  await staged.locator('#plot0 .native svg').filter({hasText:'revised'}).waitFor();
  delayed.resolve();
  await staged.locator('#plot1 .native svg').waitFor();
  assert.equal(await staged.locator('#section0.selected').count(),1);
  const after=await staged.evaluate(()=>JSON.parse(sessionStorage.getItem('volvelle:studio:1'))[0].figures);
  assert.match(after[0].source,/revised/);
  assert.equal(after[1].source,sections[1].source);
  pass++;
 }finally{delayed.resolve();await staged.close()}
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},colorScheme:width===390?'dark':'light'});
  const errors=trackErrors(page);
  page.setDefaultTimeout(8000);
  const press=name=>page.locator('[data-do="'+name+'"]:visible').first().click();
  const saved=(tab=page)=>tab.evaluate(()=>JSON.parse(sessionStorage.getItem('volvelle:studio:1'))[0]);
  await page.goto(url);
  await page.locator('.sample').first().waitFor();
  assert.equal(await page.locator('.plate [data-do^="briefWith:"]').count(),tools.length);
  await galleryLinks(page,url);
  for(const tool of tools){
   await press('briefWith:'+tool);
   await page.locator('.cm-content').waitFor();
   assert.equal((await saved()).brief,true);
   const model=specimen(tool);
   assert.deepEqual((await saved()).figures,[model]);
   assert.equal(await page.locator('#status .ok').count(),1);
   if(tool!=='paths'&&tool!=='map')
    assert.equal(await page.locator('.native svg[data-volvelle-layout="article"]').count(),1,tool+' opens with its article drawing');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,tool+' fits the page');
   // Every published projection must be reachable on the figure, without
   // hunting through Design. Reading mode must leave even header-only DSL alone.
   const controls=page.locator('#plot0 .vvl-picker select');
   const modes=Object.keys(describe(tool).views);
   assert.equal(await controls.count(),Number(modes.length>1),tool);
   if(modes.length>1){
    assert.deepEqual(await controls.locator('option').evaluateAll(opts=>opts.map(o=>o.value)),modes);
    const first=await controls.inputValue();
    const next=tool==='roadmap'?'focus':modes.find(v=>v!==first);
    await controls.selectOption(next);
    const written=await saved();
    assert.equal(check(written.figures[0]).view,next);
    await press('read');
    await page.locator('body[data-mode=read] .vvl-picker select').first().waitFor();
    const alternative=tool==='roadmap'?'register':first;
    await controls.selectOption(alternative);
    assert.equal(await controls.inputValue(),alternative);
    assert.deepEqual(await saved(),written);
    await page.locator('#plot0 .vvl-picker button').click();
    assert.equal(await controls.inputValue(),next);
    await press('edit');
    await page.locator('.cm-content').waitFor();
    await press('undo');
    assert.deepEqual((await saved()).figures,[model],tool+' restores authored view and text together');
   }
   if(tool==='roadmap'&&width===390){
    await page.setViewportSize({width:320,height:660});
    // The toolbar itself can fit while a switch label breaks mid-word.
    for(const action of ['explore:0','figure:0']){
     // Resize can detach a visible locator between its resolution and
     // evaluate(). Query and measure the live DOM in one browser task.
     const metrics=await page.evaluate(()=>{
      const bar=document.querySelector('#plot0 .figurebar');
      return {width:bar.clientWidth,overflow:bar.scrollWidth-bar.clientWidth,
       buttons:[...bar.querySelectorAll('.toggle button')].map(t=>{
        const label=document.createRange();label.selectNodeContents(t.lastChild);
        return {height:t.clientHeight,lines:label.getClientRects().length};
       })};
     });
     assert.ok(metrics.width>0&&metrics.overflow<=0&&metrics.buttons.length===2&&
      metrics.buttons.every(t=>t.lines===1&&t.height>=44),JSON.stringify(metrics));
     await press(action);
    }
    await page.setViewportSize({width,height:850});
    pass++;
   }
   if(tool==='paths'){
    await press('publishing:0');
    const opening=page.locator('dialog .vvl-picker select');
    assert.equal(await opening.inputValue(),'ripple');
    await opening.selectOption('tree');
    assert.equal(check((await saved()).figures[0]).view,'tree');
    await opening.selectOption('ripple');
    await press('close');
    assert.equal((await saved()).figures[0].view,'ripple');
   }
   if(['case','paths','map'].includes(tool)&&width===390){
    const before=await saved();
    await press('export');
    for(const layout of ['375','660','wide']){
     await page.locator('#image-layout').selectOption(layout);
     const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#modal [data-do="saveSvg:0"]').click()]);
     const svg=await readFile(await download.path(),'utf8');
     if(layout==='wide')assert.doesNotMatch(svg,/data-(volvelle|map)-layout="article"/);
     else{
      assert.ok(svg.includes('viewBox="0 0 '+layout+' '),tool+' at '+layout);
      if(tool!=='paths')assert.match(svg,/data-(volvelle|map)-layout="article"/);
     }
     if(tool==='case')assert.match(svg,/Approve £12,000/);
     if(tool==='paths')assert.match(svg,/The pilot decision/);
    }
    await press('close');
    assert.deepEqual(await saved(),before);
    pass++;
   }
   await press('tab:design');
   if(tool==='roadmap'){
    const before=await saved();
    const style=name=>page.locator('[data-style="'+name+'"]');
    await press('style');
    await style('set:Press').click();
    await style('theme').click();
    await style('expand').click();
    await page.locator('.is-expanded .style-proof svg').waitFor();
    await style('expand').click();
    await page.locator('[data-hex="paper"]').fill('#fffffc');
    await page.locator('[data-hex="ink"]').fill('#fffffd');
    await page.locator('.style-contrast').filter({hasText:'legibility'}).waitFor();
    const display=page.locator('[data-type="display-font"]');
    await display.fill('wrong;font');
    await page.locator('[data-style="apply"]:disabled').waitFor();
    await display.fill('No Such Local Typeface');
    await page.locator('.style-advice').filter({hasText:'fallback'}).waitFor();
    await display.fill('Georgia');
    await style('palette:plum').click();
    const [file]=await Promise.all([page.waitForEvent('download'),style('export').click()]);
    const data=JSON.parse(await readFile(await file.path(),'utf8'));
    assert.deepEqual(data,{format:'volvelle-style/1',brand:{'display-font':'Georgia','body-font':'Arial',paper:'#fffffc',ink:'#fffffd',palette:'plum'}});
    await style('cancel').click();
    assert.deepEqual(await saved(),before);
    await press('style');
    // setInputFiles can target the previous dialog's hidden input before
    // the freshly opened panel is mounted.
    await page.locator('#modal[open] .style-files input').setInputFiles({name:'style.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    await page.locator('[data-style="palette:plum"][aria-pressed=true]').waitFor();
    assert.ok(await page.locator('.style-proof').evaluate(el=>
     el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().bottom<=document.querySelector('.style-footer').getBoundingClientRect().top));
    await style('apply').click();
    const styled=(await saved()).figures[0].source;
    assert.match(styled,/volvelle\.display-font: Georgia/);
    assert.match(styled,/ink: #fffffd/);
    assert.ok(await page.locator('#plot0 .native svg').evaluate(el=>el.innerHTML.includes('Georgia')&&el.dataset.ink!=='#fffffd'));
    await press('undo');
    assert.deepEqual(await saved(),before);
    pass++;
   }
   if(tool==='timeline'){
    await page.locator('[data-setting="layout"]').selectOption('forecast');
    assert.equal(await page.locator('[data-setting="level"]').inputValue(),'80');
    await page.locator('[data-setting="level"]').selectOption('90');
    assert.equal((await saved()).figures[0].level,90);
    assert.match(await page.locator('.native').textContent(),/90%/);
    await press('tab:dsl');
    const tokens=await page.locator('.cm-editor').evaluate(async el=>{
     const {EditorView}=await import('/assets/vendor/codemirror.js');
     const view=EditorView.findFromDOM(el);
     const insert='Start 2027-01-01 [done]\nDraft [after: Start] [takes: 1w..3w] [before: Review by 1w]\nReview 2027-02-01 [fixed]\nLate [after:] [takes: 0w] [before:]';
     view.dispatch({changes:{from:0,to:view.state.doc.length,insert}});
     return Object.fromEntries([...el.querySelectorAll('.cm-line span')].filter(s=>s.textContent.startsWith('['))
      .map(s=>[s.textContent,getComputedStyle(s).color]));
    });
    assert.ok(tokens['[done]']&&tokens['[after:]']);
    assert.notEqual(tokens['[done]'],tokens['[after:]']);
    for(const value of ['[after: Start]','[takes: 1w..3w]','[before: Review by 1w]'])assert.equal(tokens[value],tokens['[done]']);
    for(const value of ['[takes: 0w]','[before:]'])assert.equal(tokens[value],tokens['[after:]']);
    pass++;
   }
   if(tool==='map'){
    const pin=page.locator('[data-pin]').first();
    const original=(await saved()).figures[0].source;
    await pin.press('ArrowRight');
    assert.notEqual((await saved()).figures[0].source,original);
    await press('undo');
    assert.equal((await saved()).figures[0].source,original);
    if(width===390){
     await press('tab:dsl');
     await page.locator('.cm-editor').evaluate(async el=>{
      const {EditorView}=await import('/assets/vendor/codemirror.js');
      const view=EditorView.findFromDOM(el);
      view.dispatch({changes:{from:0,to:view.state.doc.length,insert:'Early @ 20,80\nLater @ 90,20\nAlso early @ 20,80'}});
     });
     const keys=page.locator('.mp-pin text');
     await keys.filter({hasText:'M01 +1'}).waitFor();
     assert.equal(await page.locator('.mp-pin').count(),3);
     assert.match(await page.locator('.mp-audit').last().textContent(),/with M01/);
     await page.locator('.mp-pin').last().press('ArrowRight');
     assert.match((await saved()).figures[0].source,/Early @ 20,80\nLater @ 90,20\nAlso early @ 21,80/);
     // Tap actual centres without bypassing the overlapping SVG hit
     // areas. Each nudge and each selection must retain its own item.
     const inspector=page.locator('.mp-inspect select');
     await page.locator('.mp-inspect input[name=x]').fill('25');
     await page.locator('.mp-inspect form button').click();
     await page.locator('.mp-audit').last().filter({hasText:'25, 80'}).waitFor();
     for(const index of [0,2,1,0]){
      const target=page.locator('.mp-pin path').nth(index);
      await target.scrollIntoViewIfNeeded();
      const box=await target.boundingBox();
      await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      assert.equal(await inspector.inputValue(),String(index));
     }
    }
    pass++;
   }
   await page.locator('a.logo').click();
   await page.locator('.sample').first().waitFor();
   pass++;
  }
  await press('example');
  await page.locator('.document').waitFor();
  assert.equal(await page.locator('.piece').count(),4);
  assert.equal(await page.locator('.related').count(),3);
  // Mobile masthead rules used to hide the first link in every list item.
  const route=page.url();
  await page.locator('#contents [data-jump="1"]').click();
  await page.locator('#section1 [data-jump="2"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'section2');
  assert.equal(page.url(),route);
  await page.locator('#section2 [data-jump="contents"]').click();
  pass++;
  await press('edit');
  const original=await saved();
  await press('tab:design');
  await press('style');
  const scope=page.getByRole('combobox',{name:'Apply style to'});
  assert.equal(await scope.inputValue(),'one');
  await scope.selectOption('all');
  await page.locator('[data-style="set:Studio"]').click();
  await page.getByRole('combobox',{name:'Preview figure'}).selectOption('1');
  await page.locator('.style-proof [data-map-layout="article"]').waitFor();
  assert.deepEqual(await saved(),original);
  await page.locator('[data-style="apply"]').click();
  const styled=await saved();
  assert.deepEqual(links(styled.figures),links(original.figures));
  assert.ok(styled.figures.every(f=>readBrand(f).palette==='ocean'&&readBrand(f)['display-font']==='DM Sans'));
  await press('read');
  await page.locator('.document[data-brief-style=colour]').waitFor();
  assert.match(await page.locator('.dochead h1').evaluate(el=>getComputedStyle(el).fontFamily),/DM Sans/);
  await press('edit');
  await press('undoStyle');
  assert.deepEqual(await saved(),original);
  await press('tab:dsl');
  pass++;
  await press('feedback');
  const [review]=await Promise.all([page.waitForEvent('download'),press('reviewHTML')]);
  const reviewPath=(await review.path())+'-review.html';
  await review.saveAs(reviewPath);
  await press('close');
  const reader=await browser.newPage({viewport:{width,height:850}});
  const readerErrors=trackErrors(reader);
  reader.setDefaultTimeout(8000);
  await reader.context().setOffline(true);
  await reader.goto(pathToFileURL(reviewPath).href);
  await reader.locator('#section3 .try select').first().selectOption('won');
  await reader.locator('#section3 .try li').first().waitFor();
  const view=reader.locator('#section3 .vvl-picker select');
  const authored=await view.inputValue();
  await view.selectOption('register');
  assert.equal(await reader.locator('#section3 .try select').first().inputValue(),'won');
  await reader.locator('#section3 .vvl-picker button').click();
  assert.equal(await view.inputValue(),authored);
  await reader.locator('#contents [data-jump="0"]').click();
  await reader.locator('#section0 [data-jump="1"]').click();
  await reader.locator('#section1 [data-notes]').click();
  const note=reader.locator('.brief-dialog');
  assert.equal(await note.locator('select[name=section]').inputValue(),'1');
  const message='Should we ask <em>solo readers</em> first?';
  await note.locator('textarea').fill(message);
  await note.locator('input').fill('Alex');
  await note.locator('[data-close]').click();
  await reader.locator('#contents [data-notes]').click();
  await note.locator('textarea').fill('Agree with the pilot.');
  const [response]=await Promise.all([reader.waitForEvent('download'),note.locator('[data-download]').click()]);
  const raw=await readFile(await response.path(),'utf8');
  assert.equal(JSON.parse(raw).notes.length,2);
  assert.doesNotMatch(raw,/Readers want company|decision lift/);
  assert.deepEqual(readerErrors,[]);
  await reader.close();
  pass++;

  await press('compose');
  const row=page.locator('.compose [data-index="1"]');
  await row.locator('[name=heading]').fill('Discard this');
  await press('close');
  assert.deepEqual(await saved(),original);
  await press('compose');
  await row.locator('[name=heading]').fill('Which belief comes first?');
  await row.locator('[data-move=up]').click();
  await row.locator('[data-jump="0"]').click();
  assert.equal(await page.evaluate(()=>document.activeElement.closest('li').dataset.index),'0');
  await page.locator('.compose-actions .primary').click();
  const revised=await saved();
  const [why,map,...others]=original.figures;
  assert.deepEqual(revised.figures,[{...map,heading:'Which belief comes first?'},why,...others]);
  await press('feedback');
  await page.locator('.inbox textarea').fill(raw);
  await page.locator('[data-action=preview]').click();
  assert.match(await page.locator('.feedback-item').first().innerText(),/Section changed/);
  assert.equal(await page.locator('.feedback-item em').count(),0);
  await page.locator('[data-action=add]').click();
  await page.locator('[data-action="toggle:1"]').click();
  assert.match(await page.locator('.feedback').innerText(),/Resolved · 1/);
  await page.locator('[data-action="jump:0"]').click();
  assert.equal(await page.locator('#section0 .editor-notes[open] p').innerText(),message);
  assert.deepEqual(await saved(),revised);
  await press('undoCompose');
  assert.deepEqual(await saved(),original);
  assert.equal(await page.locator('#section1 .editor-notes').count(),1);
  assert.equal(await page.locator('#section0 .editor-notes').count(),0);
  await press('feedback');
  assert.match(await page.locator('.feedback-item').first().innerText(),/02 · Which belief should we test first/);
  await press('close');
  pass++;
  await page.locator('[data-causal-node="4"]').first().click();
  await page.locator('.card-form input[data-key="label"]').fill('Reading with friends');
  await page.locator('.card-form .primary').click();
  assert.match((await saved()).figures[1].source,/Readers want company/);
  assert.match(await page.locator('#section1 .related').innerText(),/review change/);
  await press('review:0,1');
  await press('accept:0,1,apply');
  assert.match((await saved()).figures[1].source,/Reading with friends @ 19,88/);
  assert.match(await page.locator('#section2 .related').innerText(),/review change/);
  pass++;
  // Leave one linked figure, change both its DSL and view, then review
  // before writing. The entire rest of the strategy must survive intact.
  const before=await saved();
  const first=before.figures[0];
  await press('editFig:0');
  const edited=first.source.replace('Reading with friends','Readers return for their club');
  await press('tool');
  await page.locator('[data-volvelle-return]:visible').waitFor();
  assert.equal(new URL(page.url()).pathname,'/why/');
  await page.locator('#viewmap').click();
  await openEditor(page,false);
  const cm=page.locator('#cmhost .cm-content');
  await cm.click();
  await cm.press('ControlOrMeta+a');
  await page.keyboard.insertText(edited);
  await page.locator('[data-volvelle-return]').click();
  await page.locator('dialog.native-review[open]').waitFor();
  assert.match(await page.locator('ins').textContent(),/their club/);
  assert.match(await page.locator('.lens').textContent(),/Delivery lens/);
  assert.deepEqual(await saved(),before);
  await press('applyNative');
  assert.deepEqual(await saved(),{...before,figures:[{...first,source:edited,view:'map'},...before.figures.slice(1)]});
  await press('undo');
  assert.deepEqual(await saved(),before);
  pass++;
  await press('export');
  const [download]=await Promise.all([page.waitForEvent('download'),press('briefHTML')]);
  // Ordinary tool visits never offer a return target. Every File menu
  // must be able to start an independent Volvelle figure from live source.
  if(width===390)for(const model of [...tools.map(specimen),
   {...specimen('bets'),view:'quadrant'},{...specimen('timeline'),view:'forecast',level:90,target:20900}]){
   const {tool}=model;
   let native=page;
   if(model.view==='quadrant'||model.view==='forecast'){
    const pageUrl=new URL('/'+tool+'/',url);
    pageUrl.hash=await encodeHash(toolState(model));
    await page.goto(pageUrl.href);
   }else{
    // The lesson opens first. Only a deliberate action sends a copy
    // into Tools. Opening either page must leave prior work in place.
    const before=await saved();
    await page.goto(url);
    await page.locator('a.sample[href="./guide.html#'+tool+'"]').click();
    await page.waitForURL(url+'guide.html#'+tool);
    [native]=await Promise.all([page.waitForEvent('popup'),page.locator('#openTool[href]').click()]);
    assert.deepEqual(await saved(),before);
   }
   await native.locator('[data-shell-ready]').waitFor();
   assert.equal(await native.locator('[data-volvelle-return]').isVisible(),false);
   await fileMenuItem(native,'Use in a Volvelle document',false);
   await native.locator('#margin').waitFor();
   const brief=await saved(native);
   if(native!==page)await native.close();
   assert.equal(brief.brief,true);
   const [f]=brief.figures;
   assert.equal(f.tool,tool);
   assert.equal(f.source,model.source);
   assert.deepEqual(toolState(f),toolState(model));
   pass++;
  }
  if(width===390){
   // Wait for actual activation before testing a new offline navigation.
   // The first page remains uncontrolled for the lifetime of that page.
   await page.evaluate(()=>Promise.race([
    navigator.serviceWorker.ready.then(({active})=>active.state==='activated'||new Promise(resolve=>{
     active.addEventListener('statechange',()=>resolve(true),{once:true});
    })),
    new Promise((_,reject)=>setTimeout(()=>reject(Error('Offline release did not activate')),15000))
   ]));
   await page.context().setOffline(true);
   await press('tool');
   await page.locator('[data-volvelle-return]:visible').click();
   await page.locator('#margin').waitFor();
   assert.equal(await page.locator('dialog[open]').count(),0);
   assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true);
   await page.goto(url+'diagrams.html#histogram');
   assert.match(await page.locator('#drawing svg[data-tool=histogram]').getAttribute('aria-label'),/120 observations/);
   pass++;
  }else await page.context().setOffline(true);
  // A raw Playwright download path has no suffix. Chromium reads it as
  // text/plain. Exercise the actual file type the browser saves for an author.
  const path=(await download.path())+'-'+download.suggestedFilename();
  await download.saveAs(path);
  assert.doesNotMatch(await readFile(path,'utf8'),/Alex|solo readers|Agree with the pilot/);
  await page.goto(pathToFileURL(path).href);
  await page.locator('.map-ui').waitFor();
  assert.equal(await page.locator('[data-notes]').count(),0);
  const pathViews=page.locator('.paths-ui .vvl-picker select').first();
  await pathViews.selectOption('conditions');
  await page.locator('.paths-ui .p-native svg').first().waitFor();
  await page.locator('.paths-ui [data-path="open"]').first().click();
  await page.locator('.paths-ui [data-path="close"]').first().waitFor();
  await page.locator('.try select').first().selectOption('won');
  assert.match(await page.locator('.try').textContent(),/Expand circles/);
  assert.equal(await page.locator('section>figure').count(),4);
  assert.deepEqual(errors,[]);
  pass++;
  await page.close();
 }
}finally{await browser.close()}
report('Volvelle',{pass,fail:0,min:45});
