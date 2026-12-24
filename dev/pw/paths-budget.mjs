import {evidenceDirectory} from './session.mjs';
const evidence = evidenceDirectory('paths-budget');
import {openExportMenu} from './_harness.mjs';
/* Browser-level Paths interaction budget. Unlike the pure render-compute
 * budget, these timings include a genuine UI edit/click, the 120ms debounce,
 * rAF refresh, DOM replacement, URL write, and PNG canvas work. It exercises
 * both a realistic planning model and hostile-but-parseable source text. */
import {chromium, devices} from 'playwright';
import {encodeHash} from '../../assets/series.js';
import {PATHS_INTERACTION_CASES} from '../../paths/tests/fixtures/interaction-budget.mjs';
import {trackErrors, report, speedLimit, tally} from './_harness.mjs';
import {describeBudget, sampleInteraction, withinBudget} from './interaction-budget.mjs';

const BASE = (process.env.BASE || 'http://localhost:8087') + '/paths/';
const SAMPLES = 7;
const browser = await chromium.launch();
const page = await browser.newPage({viewport:{width:1440, height:1000}, reducedMotion:'reduce'});
const errors = trackErrors(page);
const results = [];
const check = (name, ok) => {
  const result = (ok ? 'PASS ' : 'FAIL ') + name;
  results.push(result);
  if(!ok) console.error(result);
};

await page.addInitScript(() => {
  window.__pathsBudgetCanvas = {toBlob:0};
  const original = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function(...args){
    window.__pathsBudgetCanvas.toBlob++;
    return original.apply(this, args);
  };
});

async function hrefFor(text){
  return BASE + '#' + await encodeHash({t:text});
}

async function load(text, target = page){
  await target.goto(await hrefFor(text), {waitUntil:'networkidle'});
  await target.getByRole('button',{name:'Figures',exact:true}).click();
  await target.waitForSelector('#preview svg');
}

async function appendItem(marker){
  /* Paths opens with the plan visible and the source folded. Budget
   * edits are author work: enter that mode deliberately, as a real user does. */
  const workspace = page.locator('#workspace');
  if(await workspace.evaluate(element => element.classList.contains('collapsed'))){
    await page.getByRole('button',{name:'Edit source',exact:true}).click();
  }
  const editor = page.locator('.cm-content');
  await editor.waitFor({state:'visible'});
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(`Core: ${marker}`);
}

async function waitForPreview(marker){
  await page.waitForFunction(value => document.querySelector('#preview svg')?.textContent.includes(value), marker);
}

async function backToBrief(){
  await page.getByRole('button', {name:'Brief'}).click();
  await page.waitForFunction(() => /roadmap-grid|agenda-period/.test(
    document.querySelector('#preview svg')?.innerHTML || ''));
}

function checkBudget(label, sample, budget){
  results.push(speedLimit(`${label}: ${describeBudget(sample)} (median ≤ ${budget.median}ms, p95 ≤ ${budget.p95}ms)`,
    withinBudget(sample, budget)));
}

/* A canvas export is asynchronous and may be intentionally refused by the
 * shared raster guard. Race its two user-visible outcomes with a finite wait:
 * no test should hang because it assumed every SVG is small enough for PNG. */
async function activatePng(target = page){
  const download = target.waitForEvent('download', {timeout:7000})
    .then(async file => ({kind:'download', path:await file.path()})).catch(() => null);
  const status = target.waitForFunction(() => {
    const button = document.querySelector('#dlpng');
    return button?.textContent !== 'Download PNG' ? button?.textContent : null;
  }, {timeout:7000}).then(async handle => ({kind:'status', text:await handle.jsonValue()})).catch(() => null);
  const timeout = target.waitForTimeout(7000).then(() => ({kind:'timeout'}));
  const started = Date.now();
  await target.locator('#dlpng').click();
  return {elapsed:Date.now() - started, outcome:await Promise.race([download, status, timeout])};
}

async function downloadSvg(target = page){
  const download = target.waitForEvent('download', {timeout:7000});
  const started = Date.now();
  await target.locator('#dlsvg').click();
  const file = await download;
  await file.path();
  return Date.now() - started;
}

async function exerciseBudgetCase(testCase){
  const prefix = `paths ${testCase.id}`;
  const href = await hrefFor(testCase.text);

  const firstNavigation = await sampleInteraction(SAMPLES, async () => {
    const started = Date.now();
    await page.goto(href, {waitUntil:'networkidle'});
    await page.getByRole('button',{name:'Figures',exact:true}).click();
    await page.waitForSelector('#preview svg');
    return Date.now() - started;
  });
  checkBudget(`${prefix} first navigation → preview`, firstNavigation, {median:1000, p95:1800});

  await load(testCase.text);
  const editToDom = await sampleInteraction(SAMPLES, async index => {
    const marker = `${testCase.id} measured edit ${index}`;
    const started = Date.now();
    await appendItem(marker);
    await waitForPreview(marker);
    return Date.now() - started;
  });
  checkBudget(`${prefix} edit → debounce → refreshed DOM`, editToDom, {median:800, p95:1400});

  await load(testCase.text);
  const lensSwitch = await sampleInteraction(SAMPLES, async () => {
    const started = Date.now();
    await page.getByRole('button', {name:'Question lens'}).click();
    await page.waitForSelector('[data-kind="question-lens"]');
    const elapsed = Date.now() - started;
    await backToBrief();
    return elapsed;
  });
  checkBudget(`${prefix} Brief → Question lens → DOM`, lensSwitch, {median:800, p95:1400});

  /* Dense artefacts may deliberately exceed the shared raster limit. Exercise
   * that real button state rather than timing a download that the UI correctly
   * refuses; the bounded export case below measures the actual canvas flow. */
  await load(testCase.text);
  await openExportMenu(page);
  const exportOutcomes = [];
  const pngExport = await sampleInteraction(SAMPLES, async () => {
    const result = await activatePng();
    exportOutcomes.push(result.outcome);
    return result.elapsed;
  });
  checkBudget(`${prefix} PNG action → download or explicit raster limit`, pngExport, {median:1600, p95:3000});
  check(`${prefix} PNG action either downloads or reports its raster limit`, exportOutcomes.every(outcome =>
    outcome?.kind === 'download' || (outcome?.kind === 'status' && /^(The )?PNG (exceeds|could not|too large|cannot|has no)/.test(outcome.text))));

  await load(testCase.text);
  const urlWrite = await sampleInteraction(SAMPLES, async index => {
    const before = await page.evaluate(() => location.hash);
    const marker = `${testCase.id} measured URL ${index}`;
    const started = Date.now();
    await appendItem(marker);
    await page.waitForFunction(previous => location.hash !== previous, before);
    await waitForPreview(marker);
    return Date.now() - started;
  });
  checkBudget(`${prefix} edit → compressed URL encode/write`, urlWrite, {median:1300, p95:2200});
  check(`${prefix} URL writes the compressed shareable state`, await page.evaluate(() => location.hash.startsWith('#z:')));
}

for(const testCase of PATHS_INTERACTION_CASES) await exerciseBudgetCase(testCase);

/* The full-detail Paths artboard is intentionally too large for the shared
 * PNG guard, even on a small source. Time the explicit, truthful limit response
 * above; SVG is the exhaustive export the tool actually guarantees. */
await load(PATHS_INTERACTION_CASES[0].text);
await openExportMenu(page);
const svgExport = await sampleInteraction(SAMPLES, async () => {
  const elapsed = await downloadSvg();
  await page.waitForFunction(() => document.querySelector('#dlsvg')?.textContent === 'Download SVG');
  return elapsed;
});
checkBudget('paths full-detail SVG export → download', svgExport, {median:800, p95:1400});

/* This is deliberately a user-readable check, not a renderer-unit proxy: we
 * load a dense plan in the actual app, use its view toggle and SVG keyboard
 * control, and retain desktop/phone captures for the release review. */
const QUALITY_TODAY = '2026-08-13';
const qualityText = PATHS_INTERACTION_CASES.find(testCase => testCase.id === 'realistic').text
  .replace('date: 2026-08-11', `date: 2026-08-11\ntoday: ${QUALITY_TODAY}`)
  .replace('verdict: Keep the shared plan moving while the open questions resolve',
    'verdict: Next action: run the invitation pilot before expanding coach supply.')
  .replace('  reading: current pricing reading',
    '  reading: current pricing reading\n' +
    '  learn: Put both pricing offers to 20 publishers using the same script\n' +
    '  enough: Yes at 12 acceptances; no at 6 or fewer; otherwise keep the question open');

async function visibleArtefactText(target){
  return target.evaluate(() => {
    const svg = document.querySelector('#preview svg');
    const text = svg?.textContent || '';
    const rect = svg?.getBoundingClientRect();
    return {
      rendered: !!svg && !!rect && rect.width > 0 && rect.height > 0,
      openQuestion: text.includes('Should we continue groups?'),
  currentState: /Unanswered|Not open|Assumption|Answered/.test(text),
      conditionality: /Only if|Moves if|OPENS IF|YES/.test(text),
      nextAction: text.includes('Next action: run the invitation pilot'),
    };
  });
}

async function runLegibilityCase(name, contextOptions, screenshotPath){
  const context = await browser.newContext({...contextOptions, reducedMotion:'reduce'});
  const qualityPage = await context.newPage();
  const qualityErrors = trackErrors(qualityPage);
  await load(qualityText, qualityPage);
  await qualityPage.getByRole('button', {name:'Brief'}).click();
  await qualityPage.waitForFunction(() => /roadmap-grid|agenda-period/.test(
    document.querySelector('#preview svg')?.innerHTML || ''));
  const brief = await visibleArtefactText(qualityPage);
  check(`${name} Brief visibly renders an open question`, brief.rendered && brief.openQuestion);
  check(`${name} Brief visibly renders a current state`, brief.currentState);
  check(`${name} Brief visibly renders the next action`, brief.nextAction);

  const phone = contextOptions.isMobile === true;
  let captured = false;
  async function selectAndInspect(view, artefactPattern, key, question, capture = false){
    let sheetClosedForExport = false;
    if(view!=='Learning agenda') await qualityPage.getByRole('button',{name:'Figures',exact:true}).click();
    await qualityPage.getByRole('button', {name:view==='Learning agenda'?'Learning':view,exact:true}).click();
    await qualityPage.waitForFunction(pattern => new RegExp(pattern).test(
      document.querySelector('#preview svg')?.innerHTML || ''), artefactPattern);
    const decision = qualityPage.locator(`#preview svg [data-select-decision][data-decision-key="${key}"]`).first();
    await decision.scrollIntoViewIfNeeded();
    await decision.focus();
    await qualityPage.keyboard.press('Enter');
    try{
      await qualityPage.waitForFunction(({selectedQuestion, agenda, phone}) => {
        const summary = document.querySelector('#summary')?.textContent || '';
        const receipt = document.querySelector('#overview-receipt');
        const dossier = document.querySelector('#preview svg [data-kind="agenda-dossier"]');
        return summary.includes(`Selected question: ${selectedQuestion}`) &&
          (agenda && !phone ? !!dossier : !receipt?.hidden);
      }, {selectedQuestion:question, agenda:view === 'Learning agenda', phone}, {timeout:6000});
    }catch(error){
      console.error(`Selection diagnostic (${name} / ${view}):`, await qualityPage.evaluate(() => ({
        summary:document.querySelector('#summary')?.textContent,
        receiptHidden:document.querySelector('#overview-receipt')?.hidden,
        selected:[...document.querySelectorAll('[data-select-decision][data-selected="true"]')]
          .map(element => element.dataset.decisionKey),
      })));
      throw error;
    }
    const receipt = qualityPage.locator('#overview-receipt');
    const dossier = qualityPage.locator('#preview svg [data-kind="agenda-dossier"]');
    const detail = view === 'Learning agenda' && !phone ? dossier : receipt;
    const receiptText = await detail.textContent();
    const openedAccessibleSheet = !phone ||
      await receipt.getAttribute('role') === 'dialog' &&
      await receipt.getAttribute('aria-modal') === 'true' &&
      await qualityPage.evaluate(() => document.activeElement?.id === 'overview-receipt-title');
    check(`${name} ${view} keyboard selection announces ${key}`,
      await qualityPage.locator('#summary').textContent().then(text => text.includes(`Selected question: ${question}`) && /Unanswered/.test(text)));
    check(`${name} ${view} keeps the selected receipt on-screen`,
      await detail.isVisible() && (view === 'Learning agenda' && !phone || /Decision margin/.test(receiptText || '')) &&
      /Unanswered/.test(receiptText || '') &&
      (view === 'Learning agenda' ? /LEARNING CONTRACT/i.test(receiptText || '') : /Next action/.test(receiptText || '')));
    if(view === 'Learning agenda'){
      const agenda = await qualityPage.evaluate(expectedToday => {
        const svg = document.querySelector('#preview svg');
        const text = svg?.textContent || '';
        const selected = svg?.querySelector(
          '[data-kind="agenda-roster-entry"][data-selected="true"], [data-kind="agenda-dossier"]');
        const receipt = document.querySelector('#overview-receipt');
        const dossier = svg?.querySelector('[data-kind="agenda-dossier"]');
        const detail = receipt?.hidden ? dossier : receipt;
        const onScreen = rect => !!rect && rect.top < innerHeight && rect.bottom > 0;
        return {learningMove:text.includes('Put both pricing offers to 20 publishers'),
          evaluation:text.includes(`Evaluated ${expectedToday}`) &&
            /follow from the current conditions on the evaluation date\. They are not a delivery commitment/.test(text),
          readableState:/unanswered/i.test(selected?.textContent || '') &&
            /unanswered/i.test(detail?.textContent || ''),
          stateSurfaceOnScreen:onScreen(detail?.getBoundingClientRect()) || onScreen(selected?.getBoundingClientRect())};
      }, QUALITY_TODAY);
      check(`${name} Learning agenda visibly states its evaluation basis`, agenda.evaluation);
      check(`${name} Learning agenda shows a next learning move`, agenda.learningMove);
      check(`${name} Learning agenda keeps selected current state in the viewport`,
        agenda.readableState && agenda.stateSurfaceOnScreen);
      const agendaDetailText = await detail.textContent();
      check(`${name} Learning agenda exposes the authored learning contract`,
        /Put both pricing offers to 20 publishers/.test(agendaDetailText || '') &&
        /Yes at 12 acceptances; no at 6 or fewer/.test(agendaDetailText || ''));
      if(phone){
        check(`${name} Learning agenda exposes both editable learning-contract fields`,
          await receipt.locator('[data-edit="learn"]').isVisible() &&
          await receipt.locator('[data-edit="enough"]').isVisible());
        await receipt.locator('[data-edit="learn"]').click();
        const learningInput = qualityPage.locator('.eip-input');
        check(`${name} Learning agenda opens the authored move for editing`,
          await learningInput.isVisible() &&
          await learningInput.inputValue() === 'Put both pricing offers to 20 publishers using the same script');
        await qualityPage.keyboard.press('Escape');
      }
      check(`${name} Learning agenda receipt names both modeled outcome directions`,
        /IF YES/i.test(agendaDetailText || '') && /IF NO/i.test(agendaDetailText || ''));
      check(`${name} Learning agenda live summary uses the Agenda current state`,
        await qualityPage.evaluate(() => {
          const summary = document.querySelector('#summary')?.textContent || '';
          const receiptState = document.querySelector('#overview-receipt .receipt-state')?.textContent || '';
          return receiptState ? summary.includes(receiptState) : /Unanswered/.test(summary);
        }));
      const exportMenu = qualityPage.locator('details.action-disclosure').filter({
        has: qualityPage.locator('summary').filter({hasText: /^Export$/})
      });
      /* The review receipt is a real reading layer, including at constrained
       * desktop widths. Dismiss it before exercising the global export menu. */
      const closeReceipt = receipt.getByRole('button', {name:/Close decision receipt/});
      if(await closeReceipt.count() && await closeReceipt.isVisible()){
        await closeReceipt.click();
        await qualityPage.waitForFunction(() => document.querySelector('#overview-receipt')?.hidden);
        await qualityPage.waitForFunction(selectedKey => document.activeElement?.dataset?.decisionKey === selectedKey, key);
      }
      if(phone){
        check(`${name} Learning agenda receipt restores focus before export`,
          await qualityPage.evaluate(selectedKey => document.activeElement?.dataset?.decisionKey === selectedKey, key));
        sheetClosedForExport = true;
      }
      await exportMenu.locator('summary').click();
      check(`${name} Learning agenda offers a scoped PNG and SVG decision receipt`,
        await qualityPage.locator('#agenda-receipt-png').isVisible() &&
        await qualityPage.locator('#agenda-receipt-svg').isVisible());
      await exportMenu.locator('summary').click();
    }
    if(capture){
      await qualityPage.screenshot({path:screenshotPath, fullPage:true, animations:'disabled'});
      captured = true;
    }
    if(phone){
      check(`${name} ${view} opens an accessible decision sheet`, openedAccessibleSheet);
      if(await receipt.isVisible()){
        await receipt.getByRole('button', {name:/Close decision receipt/}).click();
        await qualityPage.waitForFunction(() => document.querySelector('#overview-receipt')?.hidden);
      }
      if(!sheetClosedForExport)
        await qualityPage.waitForFunction(selectedKey => document.activeElement?.dataset?.decisionKey === selectedKey, key);
      check(`${name} ${view} returns focus to the selected SVG decision`,
        sheetClosedForExport || await qualityPage.evaluate(selectedKey => document.activeElement?.dataset?.decisionKey === selectedKey, key));
    }
  }

  await selectAndInspect('Question lens', 'question-lens', 'groups', 'Should we continue groups?');
  await selectAndInspect('Learning agenda', 'agenda-section', 'pricing', 'Should we continue pricing?', true);
  await selectAndInspect('Conditions', 'conditions-grid|conditions-narrow-grid', 'pricing', 'Should we continue pricing?');
  const conditions = await visibleArtefactText(qualityPage);
  check(`${name} Conditions visibly renders authored conditionality`, conditions.conditionality);

  if(!captured) await qualityPage.screenshot({path:screenshotPath, fullPage:true, animations:'disabled'});
  check(`${name} deterministic review capture written to ${screenshotPath}`, true);
  check(`${name} quality interaction leaves no console or page errors`, qualityErrors.length === 0);
  await qualityPage.close();
  await context.close();
}

await runLegibilityCase('desktop', {viewport:{width:1440, height:1000}}, evidence + '/desktop.png');
await runLegibilityCase('phone', devices['iPhone 13'], evidence + '/phone.png');
await runLegibilityCase('dark desktop', {viewport:{width:1440, height:1000}, colorScheme:'dark'}, evidence + '/dark-desktop.png');
await runLegibilityCase('dark phone', {...devices['iPhone 13'], colorScheme:'dark'}, evidence + '/dark-phone.png');

check('paths app interaction budget leaves no console or page errors', errors.length === 0);
await page.close();
await browser.close();
report('paths-budget', {...tally(results), min: 89});   // 90% of the 99 checks that can fail; the 11 speed limits only warn
