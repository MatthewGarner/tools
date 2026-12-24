/* Edit-in-place browser checks: paths. Run by dev/pw/check-eip.mjs. */
import {decodeHash, encodeHash} from '../../../assets/series.js';
import {trackErrors, until, untilValue, openExportMenu} from '../_harness.mjs';
import {scope, browser, check} from './_shared.mjs';

/* ---- paths overview receipt + Focus lens + explicit Tree inspector: Overview
   uses the evaluator-backed impact receipt while Tree retains its editable
   legacy receipt and source-rewrite behavior during the staged migration. ---- */
if(scope.wants("paths")){
  /* The Brief is laid out for the width beside the 350px margin and stays readable down to briefMinWidth (768px for three periods),
     so the rail is open at laptop widths: 1440px here. A stage too narrow for that puts the margin above the drawing (asserted at 1100px below). */
  const pctx = await browser.newContext({viewport:{width:1440, height:900}, reducedMotion:'reduce'});
  const p = await pctx.newPage();
  // This fixture asserts the pre-deadline announcement. Freeze wall time so
  // its 15 September deadline cannot turn a valid 'due' claim into 'overdue'.
  await p.clock.setFixedTime('2026-09-01T12:00:00Z');
  const perrors = trackErrors(p);
  const root = process.env.BASE || 'http://localhost:8087';
  const src = () => p.locator('#cmhost').textContent();
  await p.goto(root + '/paths/', {waitUntil:'networkidle'});
  await p.waitForTimeout(500);
  const autoFoldHash = await decodeHash((await p.evaluate(() => location.hash)).slice(1));
  check('paths: automatic review folding never persists an editor preference in the URL',
    !autoFoldHash || !Object.hasOwn(autoFoldHash, 'e'));
  check('paths: an unstyled plan offers rehearsal without changing the source',
    await p.getByRole('button',{name:'Try yes',exact:true}).first().isVisible() &&
    await p.getByRole('button',{name:'What if',exact:true,pressed:true}).isVisible());
  const press = name => p.getByRole('button',{name,exact:true}).first().click();
  await press('Try yes');
  check('paths: rehearsing an answer shows affected work without saving it',
    await p.locator('#workbench-panel .work.changed').count()>0 &&
    await p.locator('#workbench-panel aside').getByText(/groups · Trying yes/).isVisible() &&
    await p.evaluate(()=>!localStorage.getItem('paths-src')));
  await press('Work backwards');
  await press('Review for Roadmap');
  check('paths: a matching plan selects its delivery outcome with both assumptions still unconfirmed',
    await p.locator('input[name="roadmap-projection-world"]:checked').count()===1 &&
    await p.locator('.projection-assumption input:not(:checked)').count()===2 &&
    await p.locator('#createroadmap').isDisabled());
  await press('What if');
  await press('Clear rehearsal');
  check('paths: clearing the rehearsal restores the authored plan',
    await p.locator('#workbench-panel .work.changed').count()===0 &&
    await p.evaluate(()=>!localStorage.getItem('paths-src')));
  await press('Figures');
  check('paths: Figures opens the parallel overview with a deterministic receipt',
    await p.locator('[data-kind="roadmap-grid"]').count() === 1 &&
    await p.locator('#overview-receipt[data-decision-key="pricing"]').isVisible() &&
    /changes directly with this answer/i.test(await p.locator('#overview-receipt').innerText()) &&
    /also needs/i.test(await p.locator('#overview-receipt').innerText()) &&
    await p.locator('#decision-inspector').isHidden());
  check('paths: injected Fit advice cannot displace the roadmap or desktop receipt rail',
    await p.evaluate(() => {
      const live = document.querySelector('#overview-live');
      const main = document.querySelector('.overview-main');
      const preview = document.querySelector('#preview');
      const receipt = document.querySelector('#overview-receipt');
      const advice = document.querySelector('.fit-readability-advisory');
      const mainBox = main?.getBoundingClientRect();
      const previewBox = preview?.getBoundingClientRect();
      const receiptBox = receipt?.getBoundingClientRect();
      return live?.dataset.receiptLayout === 'rail' && (!advice || advice.parentElement === main) &&
        Math.abs(mainBox.x - previewBox.x) < 1 && previewBox.right <= receiptBox.left;
    }));
  const questionSelector = '[data-kind="attention-decision"][data-decision-key="groups"]';
  const overviewQuestion = p.locator(questionSelector);
  await overviewQuestion.focus();
  const originalQuestion = await overviewQuestion.elementHandle();
  await p.setViewportSize({width:1290,height:900});
  await p.waitForFunction(el => !el.isConnected, originalQuestion);
  // The first replacement can itself be replaced as the receipt rail
  // settles. Compare both live nodes in one task, without a stale locator.
  check('paths: the focused question survives a responsive SVG replacement',
    await p.evaluate(selector => document.activeElement === document.querySelector(selector), questionSelector));
  // Real keyboard input must work without a locator silently refocusing the question.
  await p.keyboard.press('Enter');
  check('paths: overview keyboard selection updates and focuses the evaluator-backed live receipt', await until(async () => (await p.locator('#overview-receipt[data-decision-key="groups"]').isVisible() &&
    await p.locator('[data-kind="attention-decision"][data-decision-key="groups"][data-selected="true"]').count() === 1 &&
    await p.evaluate(() => document.activeElement?.id) === 'overview-receipt-title' &&
    await p.locator('#decision-inspector').isHidden())));
  check('paths: decision selection announces the selected question and current state',
    /Selected question: Will people invite three friends without prompting\?. Unanswered: due/.test(
      await p.locator('#summary').innerText()));

  const originalTitle = await p.locator('#overview-receipt-title').elementHandle();
  await p.setViewportSize({width:1440,height:900});
  await p.waitForFunction(el => !el.isConnected, originalTitle);
  check('paths: the receipt retains keyboard focus after resizing back',
    await p.evaluate(() => document.activeElement?.id === 'overview-receipt-title'));
  await p.locator('#overview-receipt [data-open-closeout]').click();
  check('paths: Brief desktop Close-out is a full selected-decision layer, not the receipt rail', await until(async () => (await p.evaluate(() => {
      const live = document.querySelector('#overview-live').getBoundingClientRect();
      const receipt = document.querySelector('#overview-receipt').getBoundingClientRect();
      const host = document.querySelector('#overview-live');
      return host.dataset.mode === 'closeout' && receipt.width >= live.width - 1 &&
        getComputedStyle(document.querySelector('#overview-receipt')).position === 'static';
    }))));
  await p.locator('#overview-receipt [data-return-closeout]').click();
  check('paths: returning from Brief Close-out restores the roadmap and its normal receipt rail', await until(async () => (await p.evaluate(() => {
      const host = document.querySelector('#overview-live');
      const main = document.querySelector('.overview-main').getBoundingClientRect();
      const receipt = document.querySelector('#overview-receipt').getBoundingClientRect();
      return host.dataset.mode === 'overview' && !document.querySelector('#preview').hidden &&
        getComputedStyle(document.querySelector('#overview-receipt')).position === 'sticky' &&
        main.right <= receipt.left && document.activeElement?.hasAttribute('data-open-closeout');
    }))));

  await p.locator('#overview-receipt [data-open-focus]').click();
  check('paths: Open focus is a deliberate local lens with stable selected decision', await until(async () => (await p.locator('#focus-lens').isVisible() && await p.locator('#preview').isHidden() &&
    await p.evaluate(() => document.activeElement?.id) === 'focus-lens-title' &&
    /Will people invite three friends/.test(await p.locator('#focus-lens-title').innerText()))));
  check('paths: Focus names yes/no as counterfactuals and exposes compound outcomes',
    await p.locator('#focus-lens .focus-branch').count() === 2 &&
    /If answered yes/.test(await p.locator('#focus-lens').innerText()) &&
    /If answered no/.test(await p.locator('#focus-lens').innerText()) &&
    /AND · requires Groups = yes and Pricing = no/.test(await p.locator('#focus-lens').innerText()) &&
    /This is not today’s plan/.test(await p.locator('#focus-lens').innerText()));
  check('paths: Focus states honest export semantics',
    /Focus compares the plan under each answer\. Each export is the full plan/i.test(
      await p.locator('#view-method').innerText()));
  await openExportMenu(p);
  const focusDownload = p.waitForEvent('download');
  await p.locator('#dlsvg').click();
  const focusFile = await focusDownload;
  const focusSvg = await (await import('node:fs/promises')).readFile(await focusFile.path(), 'utf8');
  check('paths: Focus export remains the selected full overview with the rich receipt',
    focusSvg.includes('data-kind="roadmap-grid"') &&
    focusSvg.includes('data-kind="overview-receipt" data-decision-key="groups"') &&
    focusSvg.includes('CHANGES DIRECTLY WITH THIS ANSWER') &&
    !focusSvg.includes('data-kind="tree-body"'));
  await p.keyboard.press('Escape');
  check('paths: Escape returns to Overview, preserves selection and returns focus to the opener', await until(async () => (await p.locator('#preview').isVisible() && await p.locator('#focus-lens').isHidden() &&
    await p.locator('#overview-receipt[data-decision-key="groups"]').isVisible() &&
    await p.evaluate(() => document.activeElement?.hasAttribute('data-open-focus')))));

  await p.setViewportSize({width:390, height:844});
  check('paths: phone Overview keeps the agenda and omits the embedded SVG receipt', await until(async () => (await p.locator('[data-kind="roadmap-agenda"]').count() === 1 &&
    await p.locator('#preview [data-kind="overview-receipt"]').count() === 0 &&
    await p.locator('#overview-receipt').isHidden())));
  const phoneDecision = p.locator('[data-select-decision][data-decision-key="groups"]');
  await phoneDecision.click();
  await p.locator('#overview-receipt').waitFor({state:'visible'});
  check('paths: phone selection opens the rich receipt as a labelled modal bottom sheet',
    await p.locator('#overview-receipt').getAttribute('role') === 'dialog' &&
    await p.locator('#overview-receipt').getAttribute('aria-modal') === 'true' &&
    await p.locator('#overview-receipt').getAttribute('aria-labelledby') === 'overview-receipt-title' &&
    /latest reading/i.test(await p.locator('#overview-receipt').innerText()) &&
    /changes directly with this answer/i.test(await p.locator('#overview-receipt').innerText()) &&
    await p.evaluate(() => document.activeElement?.id) === 'overview-receipt-title');
  check('paths: phone receipt removes every background sibling from assistive navigation',
    await p.evaluate(() => {
      const host = document.querySelector('#overview-receipt');
      let branch = host;
      while(branch?.parentElement){
        const parent = branch.parentElement;
        for(const sibling of parent.children){
          if(sibling === branch) continue;
          if(!sibling.inert || sibling.getAttribute('aria-hidden') !== 'true') return false;
        }
        branch = parent;
        if(parent === document.body) break;
      }
      return true;
    }));
  await p.keyboard.press('Tab');
  check('paths: phone receipt traps focus inside the sheet',
    await p.evaluate(() => document.activeElement?.hasAttribute('data-receipt-close')));
  await p.keyboard.press('Tab');
  check('paths: phone receipt advances to its source doorway inside the focus trap',
    await p.evaluate(() => document.activeElement?.hasAttribute('data-edit-decision-source')));
  await p.keyboard.press('Tab');
  check('paths: phone receipt advances to its Close-out control inside the focus trap',
    await p.evaluate(() => document.activeElement?.hasAttribute('data-open-closeout')));
  await p.keyboard.press('Tab');
  check('paths: phone receipt wraps its three-control focus trap',
    await p.evaluate(() => document.activeElement?.hasAttribute('data-receipt-close')));
  await p.locator('#overview-receipt [data-open-closeout]').click();
  check('paths: phone Close-out remains the selected receipt sheet', await until(async () => (await p.locator('#overview-live').getAttribute('data-mode') === 'overview' &&
    await p.locator('#overview-receipt[data-closeout-detail="true"]').isVisible() &&
    /Learning close-out/i.test(await p.locator('#overview-receipt').innerText()))));
  await p.keyboard.press('Escape');
  check('paths: phone Escape returns from Close-out to its receipt opener', await until(async () => (await p.locator('#overview-receipt[data-closeout-detail="true"]').count() === 0 &&
    await p.locator('#overview-receipt[data-decision-key="groups"]').isVisible() &&
    await p.evaluate(() => document.activeElement?.hasAttribute('data-open-closeout')))));
  await p.locator('#overview-receipt [data-receipt-close]').click();
  check('paths: Close dismisses the phone sheet and returns focus to its decision', await until(async () => (await p.locator('#overview-receipt').isHidden() &&
    await p.evaluate(() => document.activeElement?.dataset.decisionKey) === 'groups' &&
    await p.evaluate(() => !document.querySelector('.overview-main').inert &&
      !document.querySelector('.overview-main').hasAttribute('aria-hidden')))));
  await p.keyboard.press('Enter');
  await p.locator('#overview-receipt').waitFor({state:'visible'});
  await p.keyboard.press('Escape');
  check('paths: Escape dismisses the phone sheet and returns focus to its decision', await until(async () => (await p.locator('#overview-receipt').isHidden() &&
    await p.evaluate(() => document.activeElement?.dataset.decisionKey) === 'groups')));

  await p.setViewportSize({width:901, height:900});
  check('paths: a 901px viewport keeps a readable selected artefact without a forced phone sheet', await until(async () => (await p.locator('#overview-live').getAttribute('data-receipt-layout') !== 'sheet' &&
    await p.locator('#preview svg').evaluate(svg => svg.scrollWidth <= svg.clientWidth + 1) &&
    await p.locator('#focus-lens').isHidden())));

  await p.setViewportSize({width:1100, height:900});
  check('paths: constrained non-narrow desktop folds source and keeps the whole Brief drawn, the margin above it and over nothing', await until(async () => (await p.locator('#workspace').evaluate(el => el.classList.contains('collapsed')) &&
    await p.locator('#overview-live').getAttribute('data-receipt-layout') === 'inline' &&
    await p.locator('[data-kind="roadmap-grid"]').count() === 1 &&
    await p.evaluate(() => { const r = document.querySelector('#overview-receipt'), s = document.querySelector('#preview svg').getBoundingClientRect(); return r.hidden || r.getBoundingClientRect().bottom <= s.top + 1; }))));
  await p.locator('[data-select-decision][data-decision-key="groups"]').click();
  await p.waitForTimeout(150);
  check('paths: selecting a constrained-desktop decision shows the decision margin above the drawing, over nothing',
    await p.locator('#overview-receipt[data-layout="inline"][data-decision-key="groups"]').isVisible() &&
    await p.locator('#overview-receipt [data-receipt-close]').count() === 0 &&
    await p.evaluate(() => { const r = document.querySelector('#overview-receipt').getBoundingClientRect(), s = document.querySelector('#preview svg').getBoundingClientRect(); return r.bottom <= s.top + 1; }));
  await p.locator('#overview-receipt [data-open-focus]').click();
  check('paths: Focus remains a deliberate local lens after review folding', await until(async () => (await p.locator('#focus-lens').isVisible() &&
    await p.locator('#focus-lens .focus-branch').count() === 2)));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);

  await p.setViewportSize({width:1440, height:900});
  check('paths: resizing across the receipt boundary reflows overlay into the rail', await until(async () => (await p.evaluate(() => {
      const main = document.querySelector('.overview-main').getBoundingClientRect();
      const receipt = document.querySelector('#overview-receipt').getBoundingClientRect();
      return document.querySelector('#overview-live').dataset.receiptLayout === 'rail' &&
        getComputedStyle(document.querySelector('#overview-receipt')).position === 'sticky' &&
        main.right <= receipt.left;
    }))));

  await p.setViewportSize({width:1280, height:900});
  check('paths: at 1280px the decision margin is a rail open on landing beside a Brief laid out for what is left, nothing under it', await until(async () => (await p.evaluate(() => {
      const live = document.querySelector('#overview-live'), rc = document.querySelector('#overview-receipt');
      const s = document.querySelector('#preview svg').getBoundingClientRect(), r = rc.getBoundingClientRect(), pane = document.querySelector('#preview').getBoundingClientRect();
      return live.dataset.receiptLayout === 'rail' && !rc.hidden && s.right <= r.left && s.width < 1100 && s.right <= pane.right + 1 &&
        Number(document.querySelector('#preview svg').getAttribute('width')) === Math.round(s.width);
    }))));

  await p.getByRole('button', {name:'Question lens'}).click();
  check('paths: visible Question lens switch edits the source and makes two answer outcomes explicit', await until(async () => (/style: question/.test(await src()) &&
    await p.locator('[data-kind="question-lens"]').count() === 1 &&
    await p.locator('[data-kind="question-outcome"][data-outcome="yes"]').count() === 1 &&
    await p.locator('[data-kind="question-outcome"][data-outcome="no"]').count() === 1 &&
    await p.locator('#decision-inspector').isHidden())));
  const dependencyQuestion = p.locator('[data-kind="parallel-question"][data-decision-key="groups"]');
  await dependencyQuestion.click();
  check('paths: Question lens shares selection with a visible current-state receipt', await until(async () => (await dependencyQuestion.getAttribute('data-selected') === 'true' &&
    await p.locator('#overview-receipt').isVisible() &&
    await p.locator('#overview-receipt .receipt-state').count() === 1 &&
    await p.locator('#overview-receipt .receipt-next').count() === 1 &&
    await p.locator('[data-kind="question-receipt"][data-decision-key="groups"]').count() === 1)));
  await p.locator('#overview-receipt [data-open-closeout]').click();
  check('paths: Close-out stays inside the selected receipt and not a fifth whole-plan view', await until(async () => (await p.locator('#overview-live').getAttribute('data-mode') === 'closeout' &&
    /Learning close-out/i.test(await p.locator('#overview-receipt').innerText()) &&
    /The author states these contents/i.test(await p.locator('#overview-receipt').innerText()) &&
    await p.locator('[data-paths-view="closeout"]').count() === 0)));
  await p.keyboard.press('Escape');
  check('paths: Close-out returns to its originating four-view receipt', await until(async () => (await p.locator('#overview-live').getAttribute('data-mode') !== 'closeout' &&
    await p.locator('#overview-receipt[data-decision-key="groups"]').isVisible() &&
    await p.evaluate(() => document.activeElement?.hasAttribute('data-open-closeout')))));
  await openExportMenu(p);
  const dependenciesDownload = p.waitForEvent('download');
  await p.locator('#dlsvg').click();
  const dependenciesFile = await dependenciesDownload;
  const dependenciesSvg = await (await import('node:fs/promises')).readFile(await dependenciesFile.path(), 'utf8');
  check('paths: Question lens export is the wide answer comparison, never Brief or Tree',
    dependenciesSvg.includes('data-kind="question-lens"') &&
    dependenciesSvg.includes('data-kind="question-outcome" data-outcome="yes"') &&
    /<title[^>]*>[^<]*question lens[^<]*groups/i.test(dependenciesSvg) &&
    !dependenciesSvg.includes('data-kind="roadmap-grid"') && !dependenciesSvg.includes('data-kind="tree-body"'));
  await p.setViewportSize({width:390, height:844});
  await p.waitForTimeout(400);
  await p.locator('details.paths-more-views').evaluate(element => { element.open = true; });
  check('paths: phone More views menu is anchored inside the view strip',
    await p.evaluate(() => {
      const strip = document.querySelector('.paths-views')?.getBoundingClientRect();
      const menu = document.querySelector('.paths-more-views > div')?.getBoundingClientRect();
      return !!strip && !!menu && menu.left >= strip.left - 1 && menu.right <= strip.right + 1;
    }));
  await p.locator('details.paths-more-views').evaluate(element => { element.open = false; });
  check('paths: phone Question lens stacks its readable outcomes without duplicate receipt sheet',
    await p.locator('[data-kind="question-lens-narrow"]').count() === 1 &&
    await p.locator('[data-kind="question-outcome"]').count() === 2 &&
    await p.locator('#overview-receipt').isHidden());
  await p.setViewportSize({width:1000, height:900});
  check('paths: review folding gives Question lens its full readable comparison, not a cropped export canvas', await until(async () => (await p.locator('[data-kind="question-lens"]').count() === 1 &&
    await p.locator('#preview svg').evaluate(svg => svg.scrollWidth <= svg.clientWidth + 1))));
  await p.setViewportSize({width:1280, height:900});

  await p.getByRole('button', {name:'Conditions'}).click();
  check('paths: visible Conditions switch edits source and opens a connector-free parallel grid', await until(async () => (/style: conditions/.test(await src()) &&
    await p.locator('[data-kind="conditions-grid"]').count() === 1 &&
    await p.locator('[data-kind="conditions-decision-header"]').count() >= 1 &&
    await p.locator('#preview path').count() === 0 &&
    await p.locator('#overview-receipt').isVisible() &&
    await p.locator('#overview-receipt .receipt-next').count() === 1)));
  await p.setViewportSize({width:390, height:844});
  check('paths: phone Conditions becomes a readable agenda-style grid with 44px questions', await until(async () => (await p.locator('[data-kind="conditions-narrow-grid"]').count() === 1 &&
    await p.locator('[data-kind="conditions-narrow-decision"] [data-hit]').count() >= 1 &&
    await p.locator('#overview-receipt').isHidden())));
  await p.setViewportSize({width:1100, height:900});
  check('paths: review folding gives Conditions its full readable audit, not cropped decision columns', await until(async () => (await p.locator('[data-kind="conditions-grid"]').count() === 1 &&
    await p.locator('#preview svg').evaluate(svg => svg.scrollWidth <= svg.clientWidth + 1))));
  await p.setViewportSize({width:1280, height:900});
  await p.waitForTimeout(400);

  await p.locator('details.paths-more-views').evaluate(element => { element.open = true; });
  await p.getByRole('button', {name:'Tree'}).click();
  await p.waitForTimeout(500);
  const question = p.locator('[data-select-decision][data-decision-key="groups"]');
  await question.focus();
  await question.press('Enter');
  await p.locator('#decision-inspector').waitFor({state:'visible'});
  check('paths: wide question is a keyboard-operable parsed-decision target',
    await question.getAttribute('role') === 'button' && /^\d+$/.test(await question.getAttribute('data-line')));
  check('paths: keyboard selection moves focus to the expanded inspector',
    await p.evaluate(() => document.activeElement?.id) === 'decision-inspector-title' &&
    await p.locator('[data-select-decision][data-decision-key="groups"]').getAttribute('aria-expanded') === 'true');
  check('paths: selection opens the complete decision receipt',
    await p.locator('#decision-inspector [data-edit]').count() === 10 &&
    (await p.locator('#decision-inspector h2').innerText()) === 'groups');

  await p.keyboard.press('Escape');
  check('paths: Tree Escape clears the decision margin and restores its question focus', await until(async () => (await p.locator('#decision-inspector').isHidden() &&
    await p.evaluate(() => document.activeElement?.dataset.decisionKey) === 'groups')));
  await question.press('Enter');
  await p.locator('#decision-inspector').waitFor({state:'visible'});
  await p.locator('#decision-inspector [data-edit-decision-source]').click();
  check('paths: Decision margin exposes the exact named source line through a deliberate author action', await until(async () => (await p.evaluate(() => !document.querySelector('#workspace').classList.contains('collapsed') &&
      [...document.querySelectorAll('.cm-activeLine')].some(line => /decision groups:/.test(line.textContent))))));
  await p.locator('#railtab').click();
  await question.press('Enter');
  await p.locator('#decision-inspector').waitFor({state:'visible'});

  const before = await src();
  await p.locator('#decision-inspector [data-edit="question"]').click();
  check('paths: question opens the shared EIP input prefilled',
    await p.locator('.eip-input').inputValue() === 'Will people invite three friends without prompting?');
  await p.locator('.eip-input').fill('Will people invite four friends?');
  await p.keyboard.press('Enter');
  check('paths: inspector edit rewrites source and refreshes the receipt', await until(async () => ((await src()).includes('question: Will people invite four friends?') &&
    (await p.locator('#decision-inspector [data-edit="question"]').innerText()) === 'Will people invite four friends?')));
  check('paths: the same decision remains selected after its source refresh',
    await p.locator('[data-select-decision][data-decision-key="groups"][data-selected="true"]').count() === 1 &&
    await p.locator('#decision-inspector').isVisible());
  await p.locator('#railtab').click();
  await p.locator('.cm-content').click();
  await p.keyboard.press('ControlOrMeta+z');
  check('paths: one Undo reverts the inspector text edit', await until(async () => ((await src()) === before)));
  await p.locator('#railtab').click();
  /* Wait for src to SETTLE — two consecutive equal reads — and nothing more. This
     predicate was originally a copy of the check() below, which also tests
     `.eip-input`'s draft text; but `.eip-input` does not exist until the
     [data-answer-direction="no"] click on the NEXT line, and inputValue() on a
     zero-match locator does not fail fast — it blocks for the full 30s action
     timeout, which untilValue's try/catch then swallowed. The check still passed, so
     the only symptom was ~30s of dead time per run inside a conversion whose entire
     point is to remove dead time. */
  /* A plain read, deliberately. The preceding check already polled this source to a
     known state, so there is nothing left to settle — and the "two consecutive equal
     reads" idiom would be a no-op here anyway: two reads agree instantly whenever a
     pending write has not STARTED, which is the very case a settle is meant to cover. */
  const beforeAnswer = await src();
  await p.locator('#decision-inspector [data-answer-direction="no"]').click();
  check('paths: Answer no opens an auditable dated draft and writes nothing yet',
    (await src()) === beforeAnswer && /^no \d{4}-\d{2}-\d{2} -- $/.test(await p.locator('.eip-input').inputValue()));
  await p.locator('.eip-input').fill('no 2026-08-11 -- experiment G-42');
  await p.keyboard.press('Enter');
  check('paths: confirming the dated receipt writes no bare answer', await until(async () => ((await src()).includes('  answer: no 2026-08-11 -- experiment G-42') &&
    await p.locator('#decision-inspector [data-answer-direction="no"]').getAttribute('aria-pressed') === 'true')));
  check('paths: inspector arms show real affected work and explicit empty state',
    await p.locator('#decision-inspector .inspector-arm').count() === 2 &&
    /if so[\s\S]*friend invite prompt[\s\S]*if not/i.test(await p.locator('#decision-inspector .inspector-arms').innerText()));
  await p.locator('#decision-inspector [data-clear-answer]').click();
  check('paths: Clear answer removes the authored answer without losing selection', await until(async () => (!(await src()).includes('  answer: no') && await p.locator('#decision-inspector').isVisible())));

  await p.setViewportSize({width:390, height:844});
  await p.waitForTimeout(400);
  const narrow = p.locator('[data-kind="outline-question"][data-decision-key="groups"]');
  check('paths: narrow question keeps keyboard semantics and a 44px row target',
    await narrow.getAttribute('tabindex') === '0' &&
    await narrow.locator('[data-hit]').getAttribute('height') === '44');

  /* The view key switches the renderer, not the semantic projection. Prove the
     phone relayout, inspector exclusion and — most importantly — that exports
     are routed through the selected WIDE renderer rather than serialising the
     narrow preview or silently retaining Tree. */
  await p.locator('details.paths-more-views').evaluate(element => { element.open = true; });
  await p.getByRole('button', {name:'Plans'}).click();
  check('paths: More views Plans switches to the semantic phone relayout and removes the Tree inspector', await until(async () => (await p.locator('[data-kind="plans-narrow"]').count() === 1 &&
    await p.locator('#decision-inspector').isHidden() &&
    /wide matrix/.test(await p.locator('#view-method').innerText()))));
  await openExportMenu(p);
  const plansDownload = p.waitForEvent('download');
  await p.locator('#dlsvg').click();
  const plansFile = await plansDownload;
  const plansSvg = await (await import('node:fs/promises')).readFile(await plansFile.path(), 'utf8');
  check('paths: a phone Plans export is the wide matrix, never the narrow stack or Tree',
    plansSvg.includes('data-kind="plans-matrix"') &&
    !plansSvg.includes('data-kind="plans-narrow"') && !plansSvg.includes('data-kind="tree-body"'));

  await p.locator('details.paths-more-views').evaluate(element => { element.open = true; });
  await p.getByRole('button', {name:'Tree'}).click();
  await p.waitForTimeout(500);
  await openExportMenu(p);
  const treeDownload = p.waitForEvent('download');
  await p.locator('#dlsvg').click();
  const treeFile = await treeDownload;
  const treeSvg = await (await import('node:fs/promises')).readFile(await treeFile.path(), 'utf8');
  check('paths: switching back keeps Tree exports Tree-only',
    treeSvg.includes('data-kind="tree-body"') && !treeSvg.includes('data-kind="plans-matrix"'));
  check('paths: no console/page errors', perrors.length === 0);
  await pctx.close();
}

/* ---- engine-audit fixes (PA-1, PA-3): a shared link naming a decision "constructor" loads, and the Tree-view inspector
   lists an item in the state the evaluator gives it ---- */
if(scope.wants("paths")){
  const origin = process.env.BASE || 'http://localhost:8087';
  const decision = (name, extra = '') => 'decision ' + name + ':\n  question: Does ' + name + ' hold?\n  signal: a signal\n  owner: someone\n  answer-by: 2026-10-01\n' + extra;
  const open = async (src, viewport = {width: 1440, height: 900}) => {
    const ctx = await browser.newContext({viewport, reducedMotion: 'reduce'});
    const page = await ctx.newPage();
    await page.clock.setFixedTime('2026-11-13T12:00:00Z');
    const errs = trackErrors(page);
    await page.goto(origin + '/paths/#' + await encodeHash({t: src}), {waitUntil: 'networkidle'});
    await page.waitForTimeout(600);
    return {page, errs, ctx};
  };

  /* PA-1: both a declared "constructor" and an undeclared one in an item condition */
  for(const [label, src] of [
    ['an undeclared name', 'NOW\n  Core: Work [if constructor]\n  Core: Other'],
    ['a declared decision', decision('constructor', '  answer: yes 2026-09-01\n') + 'NOW\n  Core: Work [if constructor]\n  Core: Fallback [unless constructor]'],
  ]){
    const {page, errs, ctx} = await open(src);
    check('paths: a link naming "constructor" in an item condition loads (' + label + ')',
      await until(async () => (await page.locator('#preview svg').count() === 1 && /Work/.test(await page.locator('#preview svg').innerHTML()))));
    check('paths: a link naming "constructor" leaves no console/page errors (' + label + ')', errs.length === 0);
    await ctx.close();
  }

  /* PA-3: the inspector in Tree style. host answered no, so child never arose: "fallback" [unless child] is INCLUDED
     (and says why), "main" [if child] is not needed */
  {
    const {page, errs, ctx} = await open('style: tree\ntoday: 2026-11-13\n' + decision('host', '  answer: no 2026-09-01\n') + decision('child', '  when: host\n') +
      'NOW\n  Core: fallback [unless child]\n  Core: main [if child]');
    const question = page.locator('[data-select-decision][data-decision-key="child"]');
    await question.waitFor();
    await question.focus();
    await question.press('Enter');
    await page.locator('#decision-inspector').waitFor({state: 'visible'});
    const arms = (await page.locator('#decision-inspector .inspector-arms').innerText()).replace(/\s+/g, ' ');
    check('paths: the Tree inspector lists the fallback as Included because its question never arose', /fallback[^]*INCLUDED[^]*never arose/i.test(arms) && !/fallback[^]*NOT NEEDED[^]*main/i.test(arms), arms);
    check('paths: the Tree inspector lists the work that needs that question as Not needed', /main[^]*Not needed/i.test(arms), arms);
    check('paths: the Tree inspector checks leave no console/page errors', errs.length === 0);
    await ctx.close();
  }
}
