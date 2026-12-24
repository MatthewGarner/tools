/* Proxy Hunt reads one verdict everywhere, forgets a replaced document's verdict, accepts the syntax an
   assistant naturally writes, and prints as the light full-hunt drawing without site chrome. */
import {chromium} from 'playwright';
import {trackErrors, report, tally, until, untilValue} from './_harness.mjs';
import {readFile, writeFile, mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
const BASE=process.env.BASE||'http://localhost:8087';
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1400,height:1000},colorScheme:'dark',reducedMotion:'reduce'});
const errors=trackErrors(page),results=[];
const check=(name,ok)=>results.push((ok?'PASS ':'FAIL ')+name);
await page.goto(BASE+'/proxy/',{waitUntil:'networkidle'});
const switchView=name=>page.getByRole('button',{name,exact:true}).click();
await page.getByRole('button',{name:'Edit the target',exact:true}).waitFor();
await page.locator('#verdict .vline').waitFor();
const pageVerdict=()=>page.locator('#verdict .vline').innerText();
// Export widths differ from the live panel. A scoped receipt used to print
// the theory ID through its date and the reported-pattern caption off the page.
const clashes=await page.evaluate(async()=>{
  const [{INVITATION_HUNT,MONITOR_HUNT,TRADE_OFF_HUNT},{parse},{project},{renderHunt,renderHuntNarrow,renderHuntReceipt}]
    =await Promise.all(['example','parse','project','render-hunt'].map(name=>import('./'+name+'.js')));
  await document.fonts.ready;
  const context=document.createElement('canvas').getContext('2d');
  const measure=(text,font)=>{context.font=font;return context.measureText(text).width;};
  const host=document.body.appendChild(document.createElement('div')),bad=[];
  try{
    for(const example of [INVITATION_HUNT,MONITOR_HUNT,TRADE_OFF_HUNT]){
      const hunt=project(parse('// volvelle.body-font: Verdana\n// volvelle.number-font: Courier New\n'+example));
      for(const [width,draw] of [[300,renderHuntNarrow],[300,renderHuntReceipt],[520,renderHuntReceipt],[860,renderHunt],[1200,renderHunt]]){
        host.innerHTML=draw(hunt,{width,interactive:true,measure});
        const seen=[];
        for(const text of host.querySelectorAll('text')){
          const box=text.getBBox();
          if(+text.getAttribute('font-size')<12||box.x<0||box.x+box.width>width||
            seen.some(b=>Math.min(box.right,b.right)-Math.max(box.left,b.left)>1&&Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)>4))
            bad.push(draw.name+' at '+width+'px, '+text.textContent);
          seen.push(box);
        }
      }
    }
  }finally{host.remove();}
  return bad;
});
check('all exports fit their labels and keep 12px type '+clashes.join(', '),!clashes.length);

const visible=svg=>svg.replace(/<title[\s\S]*?<\/title>|<desc[\s\S]*?<\/desc>/g,'').replace(/<[^>]+>/g,'\n').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ');
async function fullSvg(){
  await page.locator('.action-disclosure summary', {hasText: /^Export$/}).click();
  const download=page.waitForEvent('download');await page.locator('#dlsvg').click();
  const text=await readFile(await (await download).path(),'utf8');
  await page.locator('.action-disclosure summary', {hasText: /^Export$/}).click();return text;
}
// X1: one verdict.
const first=await pageVerdict();
const exported=await fullSvg();
check('page and full export carry the same verdict, word for word',visible(exported).includes(first.replace(/\s+/g,' ')));
check('the verdict is not bookkeeping',!/fully stated|scoped receipt/i.test(first));
await switchView('Try guardrails');
await switchView('Qualified group retention after seven days');
check('guardrails mark the matching theory without rewriting the hunt',
  await page.locator('#workbench-panel .number').innerText()==='1 of 2' &&
  visible(await fullSvg())===visible(exported) && await page.evaluate(()=>!localStorage.getItem('proxy-src')));
await switchView('Pressure test');
await switchView('Edit outcomes');
await page.getByLabel('Protected outcome 1').fill('Returning groups');
await switchView('Apply edit');
check('an outcome edit follows references in the failure theory and the reported pattern',
  await page.locator('#workbench-panel .fact').filter({hasText:'Returning groups'}).count()===3);
await switchView('Undo');
check('one undo restores the original full hunt before opening the source editor',visible(await fullSvg())===visible(exported));
await switchView('Report');
await page.locator('#preview svg').waitFor();
const cards=page.locator('[data-select-theory]');
const n=await cards.count();
const seen=new Set([first]);
for(let i=0;i<n;i++){
  await cards.nth(i).click();
  await switchView('Pressure test');
  seen.add(await pageVerdict());
  if(i+1<n)await switchView('Report');
}
check('the report offers each failure theory',n===2);
check('selecting a theory does not change the verdict ('+seen.size+' distinct)',seen.size===1);
const afterSelect=await fullSvg();
check('a full export after selecting a card is unchanged',visible(afterSelect)===visible(exported));
await page.locator('.action-disclosure summary', {hasText: /^Export$/}).click();
const rdl=page.waitForEvent('download');await page.locator('#receiptsvg').click();
const receipt=await readFile(await (await rdl).path(),'utf8');
check('a receipt export says it is a receipt for that theory',/Receipt for failure theory/.test(receipt));
await page.locator('.action-disclosure summary', {hasText: /^Export$/}).click();
// X8: replacing a document replaces its author verdict.
const type=async text=>{
  if(!await page.locator('.cm-content').isVisible())await switchView('Edit source');
  await page.locator('.cm-content').waitFor({state:'visible'});await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');await page.keyboard.press('Delete');await page.keyboard.insertText(text);
  await page.waitForTimeout(500);   // KEPT SETTLE: the editor's 120ms change debounce plus one animation frame
};
const mark=await page.locator('#authorverdict').innerText();
check('the default example shows its author verdict (known positive)',mark.includes('Keep invitation rate paired'));
await type('outcome: Retention\nproxy: Invites\naction: Prompt people\nintended-theory:\n  mechanism: Friends join');
check('no stale author verdict text remains anywhere in the DOM after a paste with none',!(await page.evaluate(()=>document.body.innerHTML)).includes('Keep invitation rate paired')&&await page.locator('#authorverdict .vline').count()===0);
// X2: assistant-style syntax.
await type(['Title: Auto-accept','Outcome: Revenue','Proxy: Bids auto-accepted','Action: Push to 90%','Mode: Optimize','','Intended theory:','    Mechanism: faster bids','','Protects:','    * Battery warranty','','Failure theory one:','    Mechanism: traders stop looking','    Harmed outcome: battery warranty.','    Guardrail: cycles per day','    Basis: Reasoned mechanism','    Weaken with: cycles stay flat'].join('\n'));
check('assistant-style source gives no warnings',await page.locator('#warns li').count()===0);
check('assistant-style source reads as a complete hunt',/Do not optimise/.test(await pageVerdict()));
// X6: print.
await page.emulateMedia({media:'print',colorScheme:'dark'});
const printed=await page.evaluate(()=>{const v=document.querySelector('#printview'),svg=v.querySelector('svg');return {shown:getComputedStyle(v).display!=='none'&&v.getBoundingClientRect().height>200,bg:svg?.querySelector('rect')?.getAttribute('fill'),fits:v.getBoundingClientRect().width<=innerWidth+1,chrome:[...document.querySelectorAll('.mg-masthead,#workspace,.mg-footer,.about')].every(el=>el.getBoundingClientRect().height===0)};});
check('print shows the full-hunt drawing, fitted, with no site chrome or editor',printed.shown&&printed.fits&&printed.chrome);
check('print is on the light theme although the page is dark ('+printed.bg+')',/^#?f/i.test(printed.bg||'')||/^rgb\(2[0-9]{2}/.test(printed.bg||''));
const tmp=await mkdtemp(tmpdir()+'/proxy-print-');const pdf=await page.pdf({format:'A4'});await writeFile(tmp+'/p.pdf',pdf);
const pages=(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;
let text=null;try{text=execFileSync('pdftotext',[tmp+'/p.pdf','-'],{encoding:'utf8'}).replace(/\s+/g,' ');}catch{}
check('printed PDF is one page and carries the verdict'+(text===null?' (pdftotext unavailable: page count only)':''),pages===1&&(text===null||text.includes('Do not optimise')));
await page.emulateMedia({media:'screen'});
/* Copy PNG says what happened in a status region (role=status), not only on the button label for two seconds. */
{
  const ctx=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',serviceWorkers:'block'});const p=await ctx.newPage();
  await p.goto(BASE+'/proxy/',{waitUntil:'networkidle'});await p.locator('#preview svg, svg').first().waitFor();
  await p.evaluate(()=>{window.__png=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{window.__png=(await items[0].getType('image/png')).size;},writeText:async()=>{}}});});
  await p.locator('#copypng').click();
  const said=await p.waitForFunction(()=>{const s=document.getElementById('exportstatus');return s&&!s.hidden&&s.textContent.trim()?s.textContent.trim():false;},null,{timeout:8000}).then(h=>h.jsonValue()).catch(()=>'');
  check('proxy: Copy PNG puts a PNG on the clipboard',(await p.evaluate(()=>window.__png))>1000);
  check('proxy: Copy PNG says so in a status region ("'+said+'")',/^PNG copied/.test(said)&&(await p.locator('#exportstatus').getAttribute('role'))==='status');
  await ctx.close();
}
if(errors.length)console.log('Browser errors:',errors);
check('no console or page errors',errors.length===0);
await browser.close();console.log(results.join('\n'));report('proxy',{...tally(results),min:10});
