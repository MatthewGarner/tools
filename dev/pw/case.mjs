/* Case's source-backed native forms replace its former SVG edit-in-place surface.
   These flows cover the same phone/keyboard/undo contract plus reference history. */
import {chromium} from 'playwright';
import {SCHEMES} from '../../assets/schemes.js';
import {EXAMPLES} from '../../case/examples.js';
import {openExamples, trackErrors, report, tally, until, untilValue} from './_harness.mjs';
const BASE=process.env.BASE||'http://localhost:8087';
const [[lightPaper],[darkPaper]]=SCHEMES.house;
const darkRGB='rgb('+darkPaper.slice(1).match(/../g).map(h=>parseInt(h,16)).join(', ')+')';
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1500,height:1000},colorScheme:'light',reducedMotion:'reduce'});
const errors=trackErrors(page),results=[];
const check=(name,ok)=>results.push((ok?'PASS ':'FAIL ')+name);
const doc=()=>page.evaluate(()=>localStorage.getItem('case-src'));
// A saved document's theme and the origin-local page preference are separate.
const saved=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
await saved.addInitScript(()=>{
  localStorage.setItem('mg:appearance','light');
  localStorage.setItem('case-src','title: Saved decision\ntheme: dark\nquestion: Which route?\noption a: Keep the source\n');
});
const themed=await saved.newPage();await themed.goto(BASE+'/case/');await themed.locator('#preview svg').waitFor();
const paper=()=>themed.locator('#preview svg > rect').first().getAttribute('fill');
const pageTheme=()=>themed.locator('html').getAttribute('data-theme');
check('saved dark Case preserves shared light appearance',await pageTheme()==='light'&&await paper()===darkPaper);
const sourceBefore=await themed.evaluate(()=>localStorage.getItem('case-src'));
await themed.locator('.mg-appearance').click();await themed.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
await themed.locator('.mg-appearance').click();await themed.waitForFunction(()=>document.documentElement.dataset.theme==='light');
check('page appearance does not edit Case source',sourceBefore===await themed.evaluate(()=>localStorage.getItem('case-src')));
await themed.getByRole('button',{name:'Compare',exact:true}).click();
await themed.waitForFunction(()=>localStorage.getItem('case-src')?.includes('view: compare'));
check('Case repaint preserves shared appearance and document palette',await pageTheme()==='light'&&await paper()===darkPaper&&await themed.locator('#workspace').evaluate(el=>getComputedStyle(el).backgroundColor)===darkRGB);
await themed.getByRole('button',{name:'Export deck',exact:true}).click();await themed.locator('#deckcanvas svg').waitFor();
check('Case export retains document dark on a light page',await themed.locator('#deckcanvas svg > rect').first().getAttribute('fill')===darkPaper);
await themed.getByRole('button',{name:'Close deck preview'}).click();
await themed.locator('#appearance summary').click();await themed.getByLabel('Document theme',{exact:true}).selectOption('light');
await themed.waitForFunction(fill=>document.querySelector('#preview svg > rect')?.getAttribute('fill')===fill,lightPaper);
await themed.locator('.mg-appearance').click();await themed.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
check('explicit light document stays light on a dark page',await paper()===lightPaper);
await themed.getByLabel('Document theme',{exact:true}).selectOption('system');
await themed.waitForFunction(()=>localStorage.getItem('case-src')?.includes('theme: system'));
check('Case system theme follows OS instead of explicit page dark',await paper()===lightPaper);
await themed.emulateMedia({colorScheme:'dark'});
await themed.waitForFunction(fill=>document.querySelector('#preview svg > rect')?.getAttribute('fill')===fill,darkPaper);
check('Case system theme responds to OS changes without rewriting source',await pageTheme()==='dark'&&(await themed.evaluate(()=>localStorage.getItem('case-src'))).includes('theme: system'));
await saved.close();
await page.goto(BASE+'/case/',{waitUntil:'networkidle'});
await openExamples(page);
await page.locator('[data-shell-examples-list]').getByRole('button',{name:'Morrow · paid tier',exact:true}).click();
/* An untouched example is not saved work (assets/mobile.js shouldSaveSource), even
   when picked from the Examples menu: the document before the first edit is the
   example constant, and storage stays null until the text first differs from it. */
const original=EXAMPLES.find(e=>e.id==='morrow').text;
await until(()=>page.locator('#preview').textContent().then(t=>t.includes('Paid-tier launch remains undecided')));
check('picked example is not saved work until edited',await doc()===null);
check('Brief separates the approved pilot from the unresolved launch',(await page.locator('#preview').textContent()).includes('Paid-tier launch remains undecided'));
await page.locator('[data-kind="claim"]').first().focus();
await page.keyboard.press('Enter');
check('keyboard selection opens its reason inspector',await page.getByRole('button',{name:'Edit reason',exact:true}).isVisible());
check('inspection preserves keyboard focus through repaint',await page.evaluate(()=>document.activeElement?.dataset.kind==='claim'));
// CodeMirror groups edits within 500ms; isolate the form transaction from fixture load.
await page.waitForTimeout(550);
await page.getByRole('button',{name:'Edit reason',exact:true}).click();
await page.getByLabel('Qualification',{exact:true}).fill('Conditional on the authored inputs; no guarantee.');
await page.getByRole('button',{name:'Save changes',exact:true}).click();
await untilValue(doc,d=>d.includes('no guarantee.'));
check('native form updates portable source',(await doc()).includes('qualification: Conditional on the authored inputs; no guarantee.'));
check('first form edit is saved as work, not the bare example',(await doc())!==null&&(await doc())!==original);
const edited=await doc();
await page.getByRole('button',{name:'Edit source',exact:true}).click();
await page.locator('.cm-content').click();await page.keyboard.press('ControlOrMeta+z');
await untilValue(doc,d=>d!==edited);
check('one undo restores the exact pre-form source',(await doc())===original);
await page.getByRole('button',{name:'Edit source',exact:true}).click();
await page.getByRole('button',{name:'Compare',exact:true}).click();
await untilValue(doc,d=>d.includes('view: compare'));
check('view picker edits the DSL',(await doc()).includes('view: compare'));
check('comparison exposes conditions and downside',(await page.locator('#preview').textContent()).includes('What must be true'));
await page.locator('#appearance summary').click();
await page.getByLabel('Display',{exact:true}).fill('DM Sans');
await page.getByLabel('Display',{exact:true}).press('Enter');
await untilValue(doc,d=>d.includes('font: dm-sans'));
await page.getByLabel('Document theme',{exact:true}).selectOption('dark');
await untilValue(doc,d=>d.includes('theme: dark'));
check('font and theme use the same source',(await doc()).includes('font: dm-sans')&&(await page.locator('#preview svg > rect').first().getAttribute('fill'))===darkPaper);
await page.locator('#appearance summary').click();
await page.getByRole('button',{name:'Brief',exact:true}).click();
await untilValue(doc,d=>d.includes('view: brief'));
await until(()=>page.getByRole('button',{name:'Replace reference',exact:true}).count());
await page.getByRole('button',{name:'Replace reference',exact:true}).click();
await page.getByLabel('New reference URL',{exact:true}).fill('https://example.com/pilot-review');
await page.getByRole('button',{name:'Compare references',exact:true}).click();
await until(()=>page.locator('#referencecomparison').isVisible());
check('replacement reveals both references before adoption',(await page.locator('#previousstate').inputValue()).includes('title:')&&(await page.locator('#nextstate').inputValue()).includes('External reference'));
await page.getByLabel('What changed?',{exact:true}).fill('Pilot costs increased.');
await page.getByLabel('What does this mean for the decision?',{exact:true}).fill('Revisit the pilot budget before approval.');
await page.getByRole('button',{name:'Adopt reference and record review',exact:true}).click();
await untilValue(doc,d=>d.includes('previous:'));
const reviewed=await doc();
check('adoption keeps previous reference and adds a dated review',/previous: (?:https:\/\/[^/]+)?\/tree\/#/.test(reviewed)&&reviewed.includes('url: https://example.com/pilot-review')&&reviewed.includes('review '));
check('reference adoption does not silently revise authorisation',reviewed.split('\n').find(l=>l.startsWith('decision:'))===original.split('\n').find(l=>l.startsWith('decision:')));
await page.getByRole('button',{name:'Reviews',exact:true}).click();
await untilValue(doc,d=>d.includes('view: review'));
check('dated review shows change and implication',(await page.locator('#preview').textContent()).includes('Pilot costs increased.'));
await until(()=>page.url().includes('#'));
await until(async()=>{const {decodeHash}=await import('../../assets/series.js');return (await decodeHash(page.url().split('#')[1])).t===await doc();});
const roundtrip=await browser.newPage();await roundtrip.goto(page.url(),{waitUntil:'networkidle'});
await roundtrip.locator('#preview svg').waitFor();
await roundtrip.getByRole('button',{name:'Edit source',exact:true}).click();
const sourceDownload=roundtrip.waitForEvent('download');await roundtrip.getByRole('button',{name:'Save source',exact:true}).click();
const sourceFile=await sourceDownload;const {readFile:readSource}=await import('node:fs/promises');
check('URL reopens the reviewed source exactly',await readSource(await sourceFile.path(),'utf8')===await doc());
await roundtrip.close();
await page.setViewportSize({width:390,height:844});
await page.getByRole('button',{name:'Brief',exact:true}).click();
await untilValue(doc,d=>d.includes('view: brief'));
check('phone page has no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
await page.locator('[data-kind="claim"]').first().click();
await page.getByRole('button',{name:'Edit reason',exact:true}).click();
check('phone selected reason has a usable native editor',await page.getByLabel('Qualification',{exact:true}).isVisible());
await page.getByRole('button',{name:'Cancel',exact:true}).click();
await page.getByRole('button',{name:'Close detail',exact:true}).click();
await page.setViewportSize({width:1500,height:1000});
await page.getByRole('button',{name:'Export deck',exact:true}).click();
await until(()=>page.locator('#deckdialog').isVisible());
check('deck preview has a real 16:9 slide',await page.locator('#deckcanvas svg').getAttribute('viewBox')==='0 0 1600 900');
const download=page.waitForEvent('download');await page.getByRole('button',{name:'SVG slides',exact:true}).click();
const file=await download;const {readFile}=await import('node:fs/promises');const zip=await readFile(await file.path());
check('SVG deck ZIP includes source and embedded typography',zip.includes(Buffer.from('case-source.txt'))&&zip.includes(Buffer.from('data-chapter-fonts="embedded"'))&&zip.readUInt32LE(0)===0x04034b50);

/* The deck dialog keeps its actions in view without scrolling the page or the dialog. */
for(const [name,size] of [['1280x900',{width:1280,height:900}],['1024x768',{width:1024,height:768}],['iPhone 13',{width:390,height:844}]]){
  await page.setViewportSize(size);await page.waitForTimeout(150);
  const fit=await page.evaluate(()=>{const d=document.querySelector('#deckdialog').getBoundingClientRect();return {dialogBottom:d.bottom,vh:innerHeight,buttons:[...document.querySelectorAll('#deckdialog .dialog-actions button')].map(b=>{const r=b.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0&&r.width>0;})};});
  check('deck dialog actions are in view at '+name+' ('+fit.buttons.length+' buttons, dialog bottom '+Math.round(fit.dialogBottom)+' of '+fit.vh+')',fit.buttons.length===3&&fit.buttons.every(Boolean)&&fit.dialogBottom<=fit.vh+1);
}
await page.setViewportSize({width:1500,height:1000});
// The deck's own Print / PDF: record what the print path produces.
await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed++;};});
await page.getByRole('button',{name:'Print / PDF',exact:true}).click();
await page.emulateMedia({media:'print'});
const deckPdf=await page.pdf({preferCSSPageSize:true});
const {writeFile:wf,mkdtemp}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {execFileSync}=await import('node:child_process');
const tmp=await mkdtemp(tmpdir()+'/case-print-');
await wf(tmp+'/deck.pdf',deckPdf);
const pageCount=pdf=>(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;
check('deck Print / PDF prints the slides, one per page ('+pageCount(deckPdf)+' pages)',await page.evaluate(()=>window.__printed)===1&&pageCount(deckPdf)>=2);
await page.emulateMedia({media:'screen'});await page.evaluate(()=>document.body.classList.remove('print-deck'));
// Browser print of the page: the current view of the brief, on the light theme, without chrome or the editor.
await page.emulateMedia({media:'print'});
const printed=await page.evaluate(()=>{const v=document.querySelector('#printview'),r=v.getBoundingClientRect(),svg=v.querySelector('svg');return {shown:getComputedStyle(v).display!=='none'&&r.height>100,fill:svg.querySelector('rect').getAttribute('fill'),chrome:[...document.querySelectorAll('.mg-masthead,#workspace,#inspector,.mg-footer')].every(el=>el.getBoundingClientRect().height===0)};});
check('Case source is dark while print is light: '+(await doc()).includes('theme: dark'),(await doc()).includes('theme: dark'));
check('print media shows the brief on the light theme with the site chrome and editor hidden',printed.shown&&printed.fill===lightPaper&&printed.chrome);
const pagePdf=await page.pdf({format:'A4'});await wf(tmp+'/page.pdf',pagePdf);
let pdfText='';try{pdfText=execFileSync('pdftotext',[tmp+'/page.pdf','-'],{encoding:'utf8'});}catch{pdfText=null;}
const question=(await doc()).match(/^question:\s*(.+)$/m)?.[1]||'';const verdictLine=(await doc()).match(/^headline:\s*(.+)$/m)?.[1]||(await doc()).match(/^verdict:\s*(.+)$/m)?.[1]||'';   // the page leads with the headline when there is one, else the verdict
check('printed PDF carries the question and the verdict'+(pdfText===null?' (pdftotext unavailable: DOM assertion only)':''),pdfText===null?(await page.locator('#printview').textContent()).includes(question.slice(0,30)):pdfText.replace(/\s+/g,' ').includes(question.slice(0,30))&&pdfText.replace(/\s+/g,' ').includes(verdictLine.slice(0,30)));
await page.emulateMedia({media:'screen'});
// The closed rail has no tab at desktop width (a chevron there sat on the decision's kicker): Edit source opens it,
// says so to assistive technology, and closing from the tab hands focus back to that button.
{
  const rail=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  await rail.goto(BASE+'/case/',{waitUntil:'networkidle'});await rail.locator('#preview svg').first().waitFor();
  const state=()=>rail.evaluate(()=>{const tab=document.getElementById('railtab'),btn=document.getElementById('editsource'),cm=document.querySelector('.cm-content');
    const seen=e=>!!e&&e.checkVisibility()&&getComputedStyle(e).visibility!=='hidden';
    return{tab:seen(tab),expanded:btn.getAttribute('aria-expanded'),controls:btn.getAttribute('aria-controls'),editor:seen(cm),focus:document.activeElement.id||document.activeElement.tagName};});
  const closed=await state();
  check('rail closed at 1280: no tab is drawn, Edit source is the control and reports collapsed',!closed.tab&&closed.expanded==='false'&&closed.controls==='cmhost'&&!closed.editor);
  check('a plain load leaves focus where it was',closed.focus==='BODY');
  await rail.locator('#editsource').click();await until(async()=>(await state()).editor);
  const open=await state();
  check('Edit source opens the rail, reports expanded and shows the tab that closes it',open.editor&&open.expanded==='true'&&open.tab);
  /* With the rail open the chevron that closes it has room beside the text it sits against (the other workspace tools leave
     28px from its centre to the first text) and reads in the page's ink at rest, in both themes. */
  for(const scheme of ['light','dark']){
    await rail.emulateMedia({colorScheme:scheme});
    await rail.mouse.move(640,4);await rail.waitForTimeout(500);   // KEPT SETTLE: the chevron's opacity eases back from hover (workspace.css .railtab transition)
    const geo=await rail.evaluate(()=>{const tab=document.getElementById('railtab'),t=tab.getBoundingClientRect(),cx=t.left+t.width/2,cs=getComputedStyle(tab);
      let left=Infinity;const w=document.createTreeWalker(document.querySelector('.stage'),NodeFilter.SHOW_TEXT);
      for(let n=w.nextNode();n;n=w.nextNode()){if(!n.textContent.trim()||!n.parentElement.checkVisibility())continue;const r=document.createRange();r.selectNodeContents(n);
        for(const q of r.getClientRects())if(q.width>0&&q.top<t.bottom&&q.bottom>t.top&&q.left>cx)left=Math.min(left,q.left);}
      const num=c=>c.match(/[\d.]+/g).map(Number),mix=(a,b,k)=>a.slice(0,3).map((v,i)=>v*k+b[i]*(1-k)),lum=c=>{const[f]=[v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}];return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
      const ink=num(cs.color),bg=num(getComputedStyle(document.getElementById('workspace')).backgroundColor),seen=mix(ink,bg,+cs.opacity),a=lum(seen),b=lum(bg);
      return{gap:left-cx,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),opacity:cs.opacity};});
    check(`case ${scheme}: the open rail's chevron has 24px or more to the text beside it (${geo.gap.toFixed(1)}px)`,geo.gap>=24);
    check(`case ${scheme}: the chevron reads at 4.5:1 or better at rest (${geo.contrast.toFixed(2)}:1, opacity ${geo.opacity})`,geo.contrast>=4.5);
  }
  await rail.locator('#railtab').click();await until(async()=>!(await state()).editor);await until(async()=>(await state()).focus==='editsource').catch(()=>{});
  const shut=await state();
  check('closing from the tab hides it again and returns focus to Edit source',!shut.tab&&shut.expanded==='false'&&shut.focus==='editsource');
  await rail.close();
}
/* Copy PNG says what happened in a status region (role=status), not only on the button label for two seconds. */
{
  const ctx=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',serviceWorkers:'block'});const p=await ctx.newPage();
  await p.goto(BASE+'/case/',{waitUntil:'networkidle'});await p.locator('#preview svg, svg').first().waitFor();
  await p.evaluate(()=>{window.__png=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{window.__png=(await items[0].getType('image/png')).size;},writeText:async()=>{}}});});
  await p.locator('#copypng').click();
  const said=await p.waitForFunction(()=>{const s=document.getElementById('appstatus');return s&&!s.hidden&&s.textContent.trim()?s.textContent.trim():false;},null,{timeout:8000}).then(h=>h.jsonValue()).catch(()=>'');
  check('case: Copy PNG puts a PNG on the clipboard',(await p.evaluate(()=>window.__png))>1000);
  check('case: Copy PNG says so in a status region ("'+said+'")',/Decision slide copied/.test(said)&&(await p.locator('#appstatus').getAttribute('role'))==='status');
  await ctx.close();
}
if(errors.length)console.log('Browser errors:',errors);
check('no console or page errors',errors.length===0);
await browser.close();console.log(results.join('\n'));report('case',{...tally(results),min:30});
