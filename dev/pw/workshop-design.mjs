/* Design-bar regressions. Uses a separate local, ephemeral Gauge relay. */
import {chromium} from 'playwright';
import {startServer, evidenceDirectory} from './session.mjs';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const OUT = process.env.WORKSHOP_CAPTURE || evidenceDirectory('workshop-design');
const server = await startServer('dev/gauge-dev.mjs');
const BASE = server.base;
await mkdir(OUT, {recursive:true});
let browser;
try{
  browser = await chromium.launch();
  for(const width of [1440,390]) for(const colorScheme of ['light','dark']){
    const ctx=await browser.newContext({viewport:{width,height:width===390?844:1000},isMobile:width===390,hasTouch:width===390,colorScheme,reducedMotion:'reduce',acceptDownloads:true});
    const p=await ctx.newPage(), errors=[]; p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}}));
    const review=p.locator('#brief-review');
    const preview=review.locator('[readonly]');
    async function beginReview(control){
      await p.locator('#'+control).click();
      await review.waitFor();
      assert.ok(await review.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.ok(await review.locator('select').evaluate(el=>el.getBoundingClientRect().height>=44));
    }
    async function closeReview(){
      await review.getByRole('button',{name:'Close',exact:true}).click();
      await review.waitFor({state:'detached'});
    }
    const shot=async name=>{await p.screenshot({path:OUT+'/'+name+'-'+width+'-'+colorScheme+'.png',fullPage:true});const target={flow:'#verdictwrap',premortem:'#phasepanel',duel:'#readoutcard',gauge:'#coverlay'}[name];if(target) await p.locator(target).screenshot({path:OUT+'/'+name+'-artefact-'+width+'-'+colorScheme+'.png'});};
    await p.goto(BASE+'/flow/');
    await p.locator('[data-preset="overloaded"]').click();
    await p.locator('#demand').focus(); await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('#demandout').textContent(), '5.5/week');
    await p.waitForFunction(()=>document.querySelector('#verdictwrap svg')?.textContent.includes('demand 5.5/week'));
    if(width===390){
      const summary = p.locator('#quick-result');
      assert.ok(await summary.evaluate(e => e.getBoundingClientRect().bottom <= innerHeight));
      assert.ok((await p.locator('#verdictwrap svg').getAttribute('aria-label')).startsWith(await summary.textContent()));
    }
    assert.match((await p.locator('#verdictwrap').innerText()).replace(/\s+/g,' '),/Demand exceeds capacity/);
    assert.match(await p.locator('#core-transfer').innerText(),/lower intake/);
    if(width===390) assert.ok(await p.locator('#verdictwrap').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await shot('flow');
    await p.goto(BASE+'/premortem/'); await p.getByRole('button',{name:'Risk register',exact:true}).click(); await p.locator('.register').waitFor();
    if(width===390) assert.ok(await p.locator('.rtext').first().evaluate(e=>e.clientWidth)>250);
    await shot('premortem');
    await beginReview('registerbrief');
    assert.match(await preview.inputValue(),/30–55%/);
    assert.match(await preview.inputValue(),/Illustrative example/);
    await review.locator('select').selectOption('1');
    assert.match(await preview.inputValue(),/10–30%/);
    assert.doesNotMatch(await preview.inputValue(),/30–55%|onboarding|Shadow-write/);
    await review.locator('[name=subject]').fill('Data loss');
    const note=review.locator('[name=note]');
    await note.fill('A participant flagged a missing test.');
    const reviewed=await preview.inputValue();
    assert.ok(reviewed.startsWith('```volvelle case\n'));
    assert.match(reviewed,/basis: judgement/);
    assert.match(reviewed,/Data loss/);
    assert.doesNotMatch(reviewed,/sync-engine/);
    await review.locator('.copy').click();
    assert.equal(await p.evaluate(()=>window.copied),reviewed);
    const [file]=await Promise.all([p.waitForEvent('download'),review.locator('.save').click()]);
    assert.equal(await readFile(await file.path(),'utf8'),reviewed);
    await note.fill('// hidden');
    assert.ok(await review.locator('.copy').isDisabled());
    assert.ok(await review.locator('.save').isDisabled());
    assert.equal(await review.locator('a[href]').count(),0);
    await review.locator('select').selectOption('0');
    assert.equal(await note.inputValue(),'');
    await review.locator('select').selectOption('1');
    assert.equal(await note.inputValue(),'// hidden');
    await note.fill('Reconsider after a load test.');
    await p.evaluate(()=>localStorage.setItem('case-src','title: A separate draft'));
    const [brief]=await Promise.all([ctx.waitForEvent('page'),review.locator('a[href]').click()]);
    await brief.locator('#preview').getByText(/Data loss/i).first().waitFor();
    assert.equal(await brief.evaluate(()=>localStorage.getItem('case-src')),'title: A separate draft');
    assert.equal(new URL(brief.url()).pathname,'/case/');
    assert.equal(await brief.evaluate(()=>window.opener),null);
    assert.equal(await brief.evaluate(()=>document.referrer),'');
    await brief.close();
    await closeReview();
    const duel={q:'Which library improvement first?',items:['Search','Borrowing','Returns'],duels:[{a:0,b:1,w:0},{a:0,b:2,w:2},{a:1,b:2,w:1}],finished:false};
    await p.goto(BASE+'/duel/#'+Buffer.from(JSON.stringify(duel)).toString('base64'));
    await p.getByRole('button',{name:'Criterion for Search over Borrowing',exact:true}).waitFor();
    assert.match(await p.locator('#duelwrap').innerText(),/Resolve the loops/);
    assert.equal(await p.locator('.tagbtn').count(),3);
    await shot('duel');
    await beginReview('duelbrief');
    assert.match(await preview.inputValue(),/tied score.*in a loop/);
    assert.doesNotMatch(await preview.inputValue(),/Borrowing|Returns/);
    await closeReview();
    await p.goto(BASE+'/alarm/'); await p.locator('#distwrap svg').waitFor();
    await shot('alarm');
    if(width===1440){
      await p.getByText('Export',{exact:true}).click();
      const download=p.waitForEvent('download'); await p.locator('#dlpng').click();
      await (await download).saveAs(OUT+'/alarm-export-'+colorScheme+'.png');
    }
    await p.goto(BASE+'/gauge/',{waitUntil:'networkidle'});
    await p.locator('#preview svg').waitFor();
    const sent=[];
    p.on('request',r=>{if(r.url().includes('/api/gauge'))sent.push(r.url());});
    await beginReview('groupbrief');
    assert.equal(await preview.inputValue(),'');
    assert.ok(await review.locator('.save').isDisabled());
    await review.locator('[name=finding]').fill('We disagreed by a week.');
    assert.match(await preview.inputValue(),/disagreed by a week/);
    await closeReview();
    assert.deepEqual(sent,[]);
    await p.locator('#startbtn').click(); await p.waitForFunction(()=>document.getElementById('joinlink').value.includes('#'));
    const link=await p.locator('#joinlink').inputValue();
    const participant=await ctx.newPage(); await participant.goto(link);
    await participant.locator('.q[data-q="0"] input[type=range]').focus(); await participant.keyboard.press('ArrowRight');
    for(const [q,lo,hi] of [[1,12,20],[2,100,200]]){await participant.locator(`.q[data-q="${q}"] input[data-part=low]`).fill(String(lo));await participant.locator(`.q[data-q="${q}"] input[data-part=high]`).fill(String(hi));}
    await participant.locator('#psubmit').click(); await participant.waitForFunction(()=>document.getElementById('pstatus').textContent.includes('Submitted'));
    await p.locator('#creveal').click(); await p.locator('#creveal').click();
    await p.locator('.discussion-queue').waitFor();
    assert.match(await p.locator('.discussion-queue').innerText(),/not enough to assess agreement/);
    assert.doesNotMatch(await p.locator('.discussion-queue').innerText(),/aligned enough/);
    await shot('gauge');
    await participant.locator('#pview').click(); await participant.locator('#presult svg').waitFor();
    assert.ok(await participant.locator('#psubmit').isDisabled());
    assert.equal(await participant.locator('#pform input:enabled').count(),0);
    assert.match(await participant.locator('#pintro').innerText(),/revealed and locked/);
    await participant.screenshot({path:OUT+'/gauge-participant-'+width+'-'+colorScheme+'.png',fullPage:true});
    await p.locator('#cround2').click(); await p.locator('#cround2').click();
    await p.waitForFunction(()=>document.getElementById('crole').textContent.includes('gathering · round 2'));
    await participant.locator('#pview').click(); await participant.waitForFunction(()=>!document.getElementById('psubmit').disabled);
    assert.ok(await participant.locator('#pform input:enabled').count()>0);
    await p.locator('#cend').click(); await p.locator('#cend').click();
    await p.waitForFunction(()=>document.getElementById('csessionstatus').textContent.includes('The server has deleted the responses'));
    assert.deepEqual(errors,[]);
    console.log('PASS workshop design '+width+' '+colorScheme);
    await ctx.close();
  }
}finally{await browser?.close();server.stop();}
