/* Gauge relay flow: facilitator + two participants against dev/gauge-dev.mjs.
   Run from dev/pw:  node gauge.mjs */
import {chromium, devices} from 'playwright';
import {inflateRawSync} from 'node:zlib';
import {report, tally, openExamples, openFileMenu} from './_harness.mjs';
import {startServer, evidenceDirectory} from './session.mjs';
import {installClipboard, fileMenuItem, status as toolStatus} from './assistant-roundtrip-helpers.mjs';
import {NO_STORE} from '../../api/gauge/_response.js';

const OUT = evidenceDirectory('gauge');
let BASE;
const results = [];
const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);
const watchErrors = page => {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  /* non-2xx fetches (the deliberate post-reveal 409) log as resource errors — not JS errors */
  page.on('console', m => {
    if(m.type() === 'error' && !m.text().includes('Failed to load resource'))
      errors.push('console: ' + m.text());
  });
  return errors;
};

let server;
let browser;
try{
  server = await startServer('dev/gauge-dev.mjs');
  BASE = server.base;
  browser = await chromium.launch();

  const relayProbe = await fetch(BASE + '/api/gauge', {
    method: 'POST', headers: {'content-type': 'application/json'}, body: '{}',
  });
  check('relay: API responses are explicitly non-cacheable',
    relayProbe.headers.get('cache-control') === NO_STORE);

  /* facilitator composes and starts a session */
  const pageF = await (await browser.newContext()).newPage();
  const errF = watchErrors(pageF);
  await pageF.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
  await pageF.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
  check('compose: File is offered (New, Examples, Your work, Save a copy) and Share is not',
    await pageF.locator('[data-shell-file]').isVisible() && await pageF.locator('[data-tool-header] [data-act=share]').count() === 0
    && await pageF.locator('[data-shell-file] button:not([disabled])[data-act=new], [data-shell-file] button:not([disabled])[data-act=work]').count() === 2);
  await openExamples(pageF);
  await pageF.locator('[data-shell-examples-list]').getByRole('button', {name: 'Q3 commitment review'}).click();
  await pageF.waitForTimeout(400);
  await pageF.locator('#startbtn').click();
  await pageF.waitForSelector('#console:not([hidden])', {timeout: 10000});
  check('facilitator: console mode after start',
    await pageF.locator('#console').isVisible() && !(await pageF.locator('#compose').isVisible()));
  /* the live console and the participant page offer nothing to file or share: the title alone */
  const bare = async page => ({
    file: await page.locator('[data-shell-file]').isVisible(), share: await page.locator('[data-tool-header] [data-act=share]').isVisible(),
    title: await page.locator('[data-tool-header] h1').innerText(), kickers: await page.locator('[data-tool-header] .kicker').count(),
    ready: await page.locator('[data-tool-header][data-shell-ready]').count(),
  });
  const consoleBare = await bare(pageF);
  check('console: header shows the title alone, no File and no Share',
    !consoleBare.file && !consoleBare.share && consoleBare.title === 'Group estimates' && consoleBare.kickers === 0 && consoleBare.ready === 1);

  /* The console generates the compressed participant URL asynchronously.
     Waiting on its value—not an incidental button state—keeps this check
     deterministic on slower CI runners. */
  await pageF.waitForFunction(() => document.getElementById('joinlink').value.includes('#'),
    null, {timeout: 10000});
  const joinUrl = await pageF.locator('#joinlink').inputValue();
  check('join link: Copy enables only after the encoded join URL exists',
    joinUrl.length > 20 && await pageF.locator('#copylink').isEnabled());
  /* z: = deflate-raw + base64url (2026-08-02); the legacy branch keeps the check honest if the format reverts */
  const rawHash = joinUrl.split('#')[1];
  const decoded = rawHash.startsWith('z:')
    ? JSON.parse(inflateRawSync(Buffer.from(rawHash.slice(2), 'base64url')).toString('utf8'))
    : JSON.parse(Buffer.from(rawHash, 'base64').toString('utf8'));
  check('join link: session id but no facilitator key', /^[0-9a-f]{32}$/.test(decoded.id) && !('key' in decoded));

  /* two participants in isolated contexts (B runs the dark theme) */
  /* Answer BOTH range questions. Leaving "Active teams at end of quarter"
     blank made the room untransferable and cost this suite every assertion
     about the Fermi landing, for no reason other than the fixture being short
     an input — a Fermi draft transfers every range or none, so one blank
     question refuses the lot. The refusal wording itself is unit-tested in
     gauge/tests/handoff.test.mjs; what only a browser can check is the hop. */
  async function participant(colorScheme, prob, low, high, teamsLow, teamsHigh, interrupt=false){
    const page = await (await browser.newContext({colorScheme})).newPage();
    const errors = watchErrors(page);
    await page.goto(joinUrl, {waitUntil: 'networkidle'});
    await page.locator('.q[data-q="0"] input[type=range]').evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', {bubbles: true}));
    }, prob);
    await page.locator('.q[data-q="1"] input[data-part=low]').fill(String(low));
    await page.locator('.q[data-q="1"] input[data-part=high]').fill(String(high));
    await page.locator('.q[data-q="2"] input[data-part=low]').fill(String(teamsLow));
    await page.locator('.q[data-q="2"] input[data-part=high]').fill(String(teamsHigh));
    if(interrupt){
      await page.context().setOffline(true);
      await page.locator('#psubmit').click();
      await page.waitForFunction(()=>document.getElementById('pstatus').textContent.includes('Submit failed'));
      check('participant: a failed submission keeps the draft and enables a deliberate retry',
        await page.locator('#psubmit').isEnabled() &&
        await page.locator('.q[data-q="2"] input[data-part=high]').inputValue()===String(teamsHigh));
      await page.context().setOffline(false);
    }
    await page.locator('#psubmit').click();
    await page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Submitted'));
    return {page, errors};
  }
  const A = await participant('light', 80, 4, 8, 120, 200, true);
  const B = await participant('dark', 20, 30, 50, 90, 260);
  check('participants: both submitted',
    /Submitted/.test(await A.page.locator('#pstatus').innerText()) &&
    /Submitted/.test(await B.page.locator('#pstatus').innerText()));
  const partBare = await bare(A.page);
  check('participant: header shows the title alone, no File and no Share',
    !partBare.file && !partBare.share && partBare.title === 'Group estimates' && partBare.kickers === 0 && partBare.ready === 1);
  await A.page.reload({waitUntil: 'networkidle'});
  check('participant: reload restores the local draft before relay status can repaint it',
    await A.page.locator('.q[data-q="0"] input[type=range]').inputValue() === '80' &&
    await A.page.locator('.q[data-q="1"] input[data-part=low]').inputValue() === '4' &&
    await A.page.locator('.q[data-q="1"] input[data-part=high]').inputValue() === '8' &&
    await A.page.locator('.q[data-q="2"] input[data-part=low]').inputValue() === '120');

  /* facilitator poll picks the count up (5s ± jitter cadence) */
  await pageF.waitForFunction(() => document.getElementById('ccount').textContent.includes('2'),
    null, {timeout: 20000});
  check('facilitator: poll shows 2 responses',
    (await pageF.locator('#ccount').innerText()).trim() === '2 people have responded');

  check('facilitator: exports hidden before reveal', !(await pageF.locator('#cexports').isVisible()));
  check('facilitator: round-2 button hidden before reveal', !(await pageF.locator('#cround2wrap').isVisible()));

  check('brief review requires a facilitator and a revealed result',
    !(await pageF.locator('#groupbrief').isVisible()) && !(await A.page.locator('#groupbrief').isVisible()));

  /* pre-reveal independence on a participant device */
  await A.page.locator('#pview').click();
  await A.page.waitForFunction(() =>
    document.getElementById('pstatus').textContent.includes('Not revealed yet'));
  check('participant: pre-reveal shows only a count', await A.page.locator('#presult svg').count() === 0);
  check('participant: no add/remove affordances', await A.page.locator('.addq, .qdel').count() === 0);

  /* reveal: two-step arm, then overlay */
  await pageF.locator('#creveal').click();
  await pageF.locator('#creveal').click();
  await pageF.waitForSelector('#coverlay svg', {timeout: 10000});
  const overlay = await pageF.locator('#coverlay svg').innerHTML();
  check('facilitator: overlay has a headline', /median|group splits|agree|wider than/i.test(overlay));
  check('facilitator: reveal carries a static textual receipt for every question',
    await pageF.locator('#coverlay [data-result-receipt]').count() === 1 &&
    await pageF.locator('#coverlay [data-result-receipt] li').count() === 3);
  check('facilitator: SVG is the sole visible verdict (the status line does not repeat it)',
    (await pageF.locator('#chead').innerText()).trim() === '');
  await pageF.waitForFunction(() => document.activeElement === document.getElementById('coverlay'));
  check('facilitator: reveal moves focus to the visible result and leaves a compact reading route',
    await pageF.locator('#coverlay').evaluate(el => document.activeElement === el) &&
    await pageF.locator('#coverlay .receipt-disclosure summary').count() === 1);
  check('facilitator: exports offered', await pageF.locator('#cexports').isVisible());
  async function takeBrief(){
    await pageF.locator('#groupbrief').click();
    const review=pageF.locator('#brief-review');
    await review.locator('a[href]').waitFor();
    const text=await review.locator('[readonly]').inputValue();
    await review.getByRole('button',{name:'Close',exact:true}).click();
    await review.waitFor({state:'detached'});
    return text;
  }
  const pairBrief=await takeBrief();
  check('review covers one question and the split, excluding session and participant values',
    /Round 1 · 2 responses. Estimates diverged/.test(pairBrief) &&
    !pairBrief.includes(decoded.id) && !/20%|80%|\/gauge\//.test(pairBrief));

  /* actually click the exports — the quoted-font-stack bug (fixed 2026-07-06) made
     PNG export silently dead while 'exports offered' still passed */
  {
    await pageF.locator('#cexports').getByText('Export', {exact: true}).click();
    const [svgDl] = await Promise.all([pageF.waitForEvent('download', {timeout: 5000}),
      pageF.locator('#dlsvg2').click()]);
    check('facilitator: Download SVG produces a file', /\.svg$/.test(svgDl.suggestedFilename()));
    const [pngDl] = await Promise.all([pageF.waitForEvent('download', {timeout: 8000}),
      pageF.locator('#dlpng2').click()]);
    check('facilitator: Download PNG produces a file (SVG decoded)', /\.png$/.test(pngDl.suggestedFilename()));
    /* Close the disclosure the way a person would. A native <details> action menu
       stays open until dismissed and floats over the controls beneath it — left
       open, #dlsvg2 sits on top of #cend and swallows its clicks. This used to be
       hidden because the Fermi hop below navigated away and back, reloading the
       console; with that hop gone (D1) the menu persists, so the suite has to
       close it. Asserting it closed keeps this honest rather than incidental. */
    const coveringBefore = await pageF.locator('#dlsvg2').isVisible();
    await pageF.locator('#cexports').getByText('Export', {exact: true}).click();
    /* isVisible() answers false for an element that does not exist, so pin the
       count too: without it this passes if #dlsvg2 is renamed or the console
       fails to render at all. coveringBefore makes it a real transition rather
       than a state that was already true. */
    check('facilitator: the export disclosure closes and stops covering the session controls',
      coveringBefore &&
      await pageF.locator('#cexports details').evaluate(node => !node.open) &&
      await pageF.locator('#dlsvg2').count() === 1 &&
      !await pageF.locator('#dlsvg2').isVisible());
  }

  /* a participant who looked away while the room revealed: coming back to the page asks the relay once (not a poll), and the
     page says what is true instead of "you can edit them until then" or "Not revealed yet". A's last word was "Not revealed yet". */
  check('participant: before they look again, a page left open still carries its old words (the premise of the next check)',
    /Not revealed yet/.test(await A.page.locator('#pstatus').innerText()) && /you can edit them until then/.test(await A.page.locator('#pintro').innerText()));
  /* The page ignores a look within 3 s of its last one, and its clock starts when it loads. A fast machine reaches this
     line sooner than that after A's reload, and the single focus below was then dropped for good (CI, 2026-12-06). */
  await A.page.waitForFunction(() => performance.now() > 3500);
  await A.page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await A.page.waitForFunction(() => /locked/.test(document.getElementById('pintro').textContent));
  check('participant: coming back after the reveal, the page says the answers are locked and the form is read-only',
    /revealed and locked/.test(await A.page.locator('#pintro').innerText()) && await A.page.locator('#psubmit').isDisabled() &&
    !/Not revealed yet|you can edit/i.test(await A.page.locator('#pstatus').innerText() + await A.page.locator('#pintro').innerText()));

  /* post-reveal edit rejected by the server */
  await B.page.locator('#psubmit').click();
  await B.page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('locked'));
  check('participant: post-reveal edit rejected',
    /locked/.test(await B.page.locator('#pstatus').innerText()));

  /* participant pulls the overlay on demand */
  await B.page.locator('#pview').click();
  await B.page.waitForSelector('#presult svg', {timeout: 5000});
  check('participant: results pulled on demand',
    await B.page.locator('#presult').isVisible() && await B.page.locator('#presult svg').count() === 1);
  check('participant: revealed result includes the same textual receipt',
    await B.page.locator('#presult [data-result-receipt]').count() === 1);

  await pageF.screenshot({path: OUT + '/gauge-console-light.png', fullPage: true});
  await B.page.screenshot({path: OUT + '/gauge-participant-dark.png', fullPage: true});

  /* Revealed room ranges become a review-needed Fermi draft, never an automatic
     estimate. D1 deprioritised handoff WORK; it did not ask for this coverage to
     be dropped, and only a browser can check that the hop lands and returns. */
  check('facilitator: Draft Fermi inputs appears after reveal with an explicit review-needed warning',
    await pageF.locator('#tofermi').isVisible() &&
    await pageF.locator('#fermiDraftNote').isVisible() &&
    /It is not a calibrated 90% belief/.test(await pageF.locator('#fermiDraftNote').innerText()));
  {
    await Promise.all([
      pageF.waitForNavigation({timeout: 8000}),
      pageF.locator('#tofermi').click(),
    ]);
    check('facilitator: Draft Fermi inputs lands with provenance and blocks simulation until restated', await (async () => {
      if(!pageF.url().includes('/fermi/')) return false;
      await pageF.waitForTimeout(600);
      const formula = await pageF.locator('#formula').inputValue();
      /* Both ranges transfer, so there is a receipt per variable — assert the
         provenance on every one rather than on whichever the locator resolved
         to first. A single-.vreceipt locator was a strict-mode violation here. */
      const reviews = await pageF.locator('.vreceipt').allInnerTexts();
      const placeholder = await pageF.locator('#ph').innerText().catch(() => '');
      return formula === '' && reviews.length === 2 &&
        reviews.every(review => /Group estimates → review needed/.test(review)) &&
        /aren’t your own 90% ranges yet/.test(placeholder);
    })());
    await pageF.goBack();
    await pageF.waitForTimeout(800);
    check('facilitator: console restores after the hop', await pageF.locator('#coverlay svg').count() === 1);
  }

  /* Delphi round 2: open (two-step arm), A revises, B stands pat, reveal both rounds */
  await pageF.locator('#cround2').click();
  await pageF.locator('#cround2').click();
  await pageF.waitForFunction(() => {
    const reveal = document.getElementById('creveal');
    return reveal.textContent === 'Reveal round 2' && !reveal.disabled;
  });
  const round2Reveal = await pageF.locator('#creveal').evaluate(el => ({
    text: el.textContent,
    disabled: el.disabled,
    visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
  }));
  check('facilitator: round 2 opens and reveal re-arms',
    round2Reveal.text === 'Reveal round 2' && !round2Reveal.disabled && round2Reveal.visible);

  /* A saw the reveal lock its round-1 form (above), so it learns that round 2 is open the way B does below: View results */
  await A.page.locator('#pview').click();
  await A.page.waitForFunction(() => !document.getElementById('psubmit').disabled);
  await A.page.locator('.q[data-q="0"] input[type=range]').evaluate(el => {
    el.value = '40';
    el.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await A.page.locator('#psubmit').click();
  await A.page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Submitted'));
  check('participant: round-2 resubmission accepted',
    /Submitted/.test(await A.page.locator('#pstatus').innerText()));

  await B.page.locator('#pview').click();
  await B.page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Round 2'));
  check('participant: round-2 notice on view',
    /Round 2/.test(await B.page.locator('#pstatus').innerText()));

  await pageF.waitForFunction(() => document.getElementById('ccount').textContent.includes('1 of 2'),
    null, {timeout: 20000});
  check('facilitator: round-2 count shows revisions vs carry-forward',
    /1 of 2/.test(await pageF.locator('#ccount').innerText()));

  /* Bug-2 regression: a newcomer who skipped round 1 submits in round 2. The
     denominator is the whole final room (A,B,C = 3), never the round-1 count — it
     must read "2 of 3", never "2 of 2" (pre-fix) or the "2 of 1" nonsense. */
  const C = await participant('light', 55, 10, 14, 100, 240);
  check('participant C: newcomer submits in round 2',
    /Submitted/.test(await C.page.locator('#pstatus').innerText()));
  await pageF.waitForFunction(() => document.getElementById('ccount').textContent.includes('2 of 3'),
    null, {timeout: 20000});
  check('facilitator: round-2 newcomer counts into the final room (no "N of fewer")',
    /2 of 3/.test(await pageF.locator('#ccount').innerText()));

  await pageF.locator('#creveal').click();
  await pageF.locator('#creveal').click();
  await pageF.waitForFunction(() => document.getElementById('coverlay').innerHTML.includes('Delphi'),
    null, {timeout: 10000});
  const dOverlay = await pageF.locator('#coverlay svg').innerHTML();
  check('facilitator: delphi overlay carries pooled + round-1 strip',
    /pooled/i.test(dOverlay) && /round 1/i.test(dOverlay));
  check('facilitator: no NaN in delphi overlay', !/NaN|undefined/.test(dOverlay));

  await B.page.locator('#pview').click();
  await B.page.waitForFunction(() => document.getElementById('presult').innerHTML.includes('Delphi'));
  check('participant: delphi results pulled on demand',
    await B.page.locator('#presult').isVisible() &&
    /Delphi/.test(await B.page.locator('#presult').innerText()));
  check('facilitator: round-2 button gone once round 2 is open',
    !(await pageF.locator('#cround2wrap').isVisible()));

  const revisedBrief=await takeBrief();
  check('review preserves first round disagreement and the second round carry count',
    /Round 1 · 2 responses.*Round 2 · 3 responses.*1 carried/.test(revisedBrief) &&
    !(await B.page.locator('#groupbrief').isVisible()));

  await pageF.screenshot({path: OUT + '/gauge-console-delphi-light.png', fullPage: true});

  /* facilitator ends the session early: relay entry deleted, exports keep working */
  await pageF.locator('#cend').click();
  await pageF.locator('#cend').click();
  await pageF.waitForFunction(() => document.getElementById('cend').textContent === 'Session ended');
  check('facilitator: end session deletes relay entry',
    (await pageF.locator('#cend').textContent()).trim() === 'Session ended' &&
    /The server has deleted the responses/.test(await pageF.locator('#csessionstatus').innerText()));
  check('after deletion, the facilitator can retain the same local finding', (await takeBrief())===revisedBrief);
  check('facilitator: end confirmation remains visible after the reveal action is removed',
    await pageF.locator('#csessionstatus').isVisible() &&
    /The server has deleted the responses/.test(await pageF.locator('#csessionstatus').innerText()));
  await A.page.locator('#pview').click();
  await A.page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('ended'));
  check('participant: view after end says session ended',
    /ended/.test(await A.page.locator('#pstatus').innerText()));
  check('facilitator: exports still offered after end', await pageF.locator('#cexports').isVisible());

  check('no console errors (facilitator)', errF.length === 0);
  check('no console errors (participant A)', A.errors.length === 0);
  check('no console errors (participant B)', B.errors.length === 0);
  check('no console errors (participant C)', C.errors.length === 0);

  /* ---- round 2 shown as a move: answers start where round 1 left them, and a question further down waits ---- */
  for(const reducedMotion of ['no-preference', 'reduce']){
    const page = await (await browser.newContext({viewport: {width: 390, height: 844}, reducedMotion})).newPage(), errors = watchErrors(page);
    await page.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await page.locator('#startbtn').click();
    await page.waitForFunction(() => document.getElementById('joinlink').value.includes('#'));
    const hash = (await page.locator('#joinlink').inputValue()).split('#')[1];
    const {id} = JSON.parse(inflateRawSync(Buffer.from(hash.slice(2), 'base64url')).toString('utf8'));
    const answer = answers => Promise.all(answers.map((values, i) => fetch(BASE + '/api/gauge/' + id + '/response', {method: 'PUT', headers: {'content-type': 'application/json'},
      body: JSON.stringify({participantId: String(i + 1).repeat(32), values})}).then(r => { if(!r.ok) throw new Error('response refused: ' + r.status); })));
    const reveal = async () => { await page.locator('#creveal').click(); await page.locator('#creveal').click(); };
    await answer([[18, [4, 9], [100, 200]], [25, [5, 11], [120, 220]], [60, [8, 16], [150, 300]], [80, [18, 34], [90, 260]]]);
    await reveal();
    await page.waitForSelector('#coverlay svg');
    const read = () => page.evaluate(() => [...document.querySelectorAll('#coverlay [data-gauge-question-index]')].map(mark => {
      let el = mark; while(el.tagName !== 'g') el = el.nextElementSibling;
      return [...el.querySelectorAll('circle')].slice(0, 4).map(c => Math.round(c.getAttribute('cx')));
    }));
    const round1 = await read();
    await page.locator('#cround2').click(); await page.locator('#cround2').click();
    await page.waitForFunction(() => document.getElementById('creveal').textContent === 'Reveal round 2');
    /* the first and last people swap ends: paired by person their dots would cross */
    await answer([[55, [10, 18], [130, 230]], [38, [7, 12], [130, 220]], [45, [8, 13], [140, 240]], [35, [6, 11], [120, 210]]]);
    await page.evaluate(() => { window.__dots = []; const tick = () => { if(/Delphi round 2/.test(document.getElementById('coverlay').textContent)) window.__dots.push([...document.querySelectorAll('#coverlay svg g circle')].slice(0, 4).map(c => Math.round(c.getAttribute('cx')))); requestAnimationFrame(tick); }; tick(); });
    await reveal();
    await page.waitForFunction(() => /Delphi round 2/.test(document.getElementById('coverlay').textContent));
    await page.waitForTimeout(1700);   // the hold and the slide, with room
    const dots = await page.evaluate(() => window.__dots), shown = await read();
    if(reducedMotion === 'reduce') check('round 2 (reduced motion): the answers land at once', new Set(dots.map(String)).size === 1);
    else{
      check('round 2: every answer starts where round 1 left it', String(dots[0]) === String(round1[0]) && new Set(dots.map(String)).size >= 5);
      check('round 2: answers keep their order throughout, so nobody can be picked out', dots.every(row => row.every((x, i) => !i || x >= row[i - 1])));
      await page.evaluate(() => document.querySelectorAll('#coverlay [data-gauge-question-index]')[2].scrollIntoView({block: 'center'}));
      await page.waitForTimeout(1700);
      const later = await read();
      check('round 2: a question below the screen waits until it is reached', String(shown[2]) !== String(later[2]) && String(shown[0]) === String(later[0]));
    }
    check('round 2 (' + reducedMotion + '): the drawing is left as authored', await page.evaluate(() => !document.querySelector('#coverlay svg g [style*="opacity"]')));
    check('round 2 (' + reducedMotion + '): no console errors', errors.length === 0);
    await page.close();
  }

  /* ---- confidence auction (chips): a divergent room + phone-width form ---- */
  {
    const cf = await (await browser.newContext()).newPage();
    const errCF = watchErrors(cf);
    await cf.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await openExamples(cf);
    await cf.locator('[data-shell-examples-list]').getByRole('button', {name: 'Confidence auction'}).click();
    await cf.waitForTimeout(400);
    await cf.locator('#startbtn').click();
    await cf.waitForSelector('#console:not([hidden])', {timeout: 10000});
    await cf.waitForFunction(() => document.getElementById('joinlink').value.includes('#'),
      null, {timeout: 10000});
    const cJoin = await cf.locator('#joinlink').inputValue();
    // The join link must use this run's owned relay, not a fixed development port.
    const cJoinUrl = new URL(cJoin);
    check('chips: session composed and started',
      await cf.locator('#console').isVisible() && cJoinUrl.origin === BASE &&
      cJoinUrl.pathname === '/gauge/' && cJoinUrl.hash.length > 1);

    /* submit is blocked while the chips sum ≠ 100; a + stepper adds 5, clamped */
    {
      const p = await (await browser.newContext()).newPage();
      await p.goto(cJoin, {waitUntil: 'networkidle'});
      await p.locator('.q[data-q="0"] input[data-part=chip]').nth(0).fill('40');   // sum 40 ≠ 100
      await p.locator('#psubmit').click();
      await p.waitForTimeout(400);
      check('chips: submit blocked while sum ≠ 100 (qerr shown)',
        await p.locator('.q[data-q="0"] .qerr:not([hidden])').count() === 1);
      await p.locator('.q[data-q="0"] .chipstep[data-dir="1"]').nth(1).click();
      check('chips: + stepper adds 5 (clamped)',
        +(await p.locator('.q[data-q="0"] input[data-part=chip]').nth(1).inputValue()) === 5);
      await p.close();
    }

    async function chipsParticipant(alloc){
      const page = await (await browser.newContext()).newPage();
      const errs = watchErrors(page);
      await page.goto(cJoin, {waitUntil: 'networkidle'});
      const chips = page.locator('.q[data-q="0"] input[data-part=chip]');
      for(let j = 0; j < alloc.length; j++) await chips.nth(j).fill(String(alloc[j]));
      await page.locator('.q[data-q="1"] input[type=range]').evaluate(el => {
        el.value = '70'; el.dispatchEvent(new Event('input', {bubbles: true}));
      });
      await page.locator('#psubmit').click();
      await page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Submitted'));
      return {page, errs};
    }
    /* stated = Offline downloads (2 first choices), conviction = Book clubs (165 chips) */
    const cA = await chipsParticipant([40, 30, 30]);
    const cB = await chipsParticipant([45, 35, 20]);
    const cC = await chipsParticipant([0, 100, 0]);
    await cf.waitForFunction(() => document.getElementById('ccount').textContent.includes('3'),
      null, {timeout: 20000});
    await cf.locator('#creveal').click();
    await cf.locator('#creveal').click();
    await cf.waitForSelector('#coverlay svg', {timeout: 10000});
    const cOverlay = await cf.locator('#coverlay svg').innerHTML();
    check('chips: reveal headline says-but-bets', /has most first choices/.test(cOverlay) && /has most chips/.test(cOverlay));
    check('chips: most first choices named on the overlay',
      /first choices, the most/.test(cOverlay) && /first choice/.test(cOverlay));
    check('chips: no NaN in overlay', !/NaN|undefined/.test(cOverlay));
    await cf.screenshot({path: OUT + '/gauge-chips-reveal.png', fullPage: true});
    check('chips: no console errors',
      errCF.length === 0 && cA.errs.length === 0 && cB.errs.length === 0 && cC.errs.length === 0);

    /* phone-width form: 44px steppers, 16px chip input, no page h-scroll */
    const mctx = await browser.newContext({...devices['iPhone 13']});
    const mp = await mctx.newPage();
    await mp.goto(cJoin, {waitUntil: 'networkidle'});
    await mp.waitForTimeout(500);
    const step = await mp.locator('.q[data-q="0"] .chipstep').first().boundingBox();
    check('chips phone: stepper ≥44px', !!step && step.width >= 44 && step.height >= 44);
    const fs = await mp.locator('.q[data-q="0"] input[data-part=chip]').first()
      .evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    check('chips phone: chip input ≥16px', fs >= 16);
    const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
    const vw = await mp.evaluate(() => document.documentElement.clientWidth);
    check('chips phone: no page h-scroll (' + sw + ' <= ' + vw + ')', sw <= vw + 1);
    await mctx.close();
  }

  /* ---- rank: authored in source, answered by tapping on phones, revealed, copied, exported ---- */
  {
    const RANK_SRC = 'title: Lantern order\nnames: off\nWhat should we build first? :: rank Offline reading | Book clubs | Onboarding polish | Reading goals';
    const fctx = await browser.newContext({viewport: {width: 1280, height: 900}, permissions: ['clipboard-read', 'clipboard-write']});
    const rf = await fctx.newPage();
    const errRF = watchErrors(rf);
    await rf.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    /* authoring in source: the editor text becomes a Rank card with four renamable options */
    await rf.locator('#railtab').click();
    await rf.locator('#cmhost .cm-content').click();
    await rf.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await rf.keyboard.insertText(RANK_SRC);
    await rf.locator('#viewform').click();
    await rf.waitForSelector('.author-question[data-type="rank"]');
    check('rank source: the form editor shows a Rank card with its four options',
      (await rf.locator('.author-question .qtypepill').innerText()) === 'Rank' &&
      await rf.locator('.author-question .chipopt').count() === 4 &&
      /most important first/.test(await rf.locator('.author-question .hint').innerText()));
    check('rank source: no parser warnings', await rf.locator('#warns li').count() === 0);
    await rf.locator('#viewreveal').click();
    await rf.waitForSelector('#preview svg');
    check('rank source: the sample reveal draws the ranking picture and its W line',
      /agreement W \d\.\d\d \(0 = none, 1 = identical orders\)/.test(await rf.locator('#preview svg').innerHTML()));
    await rf.locator('#startbtn').click();
    await rf.waitForSelector('#console:not([hidden])', {timeout: 10000});
    await rf.waitForFunction(() => document.getElementById('joinlink').value.includes('#'), null, {timeout: 10000});
    const rJoin = await rf.locator('#joinlink').inputValue();
    check('rank: session started against the local relay', new URL(rJoin).origin === BASE);

    const phone = {...devices['iPhone 13']};
    const optBtn = (page, name) => page.locator('.rankopt', {hasText: name});
    const places = page => page.locator('input[data-part=rank]').evaluateAll(els => els.map(e => +e.value || 0));
    async function rankPage(){
      const page = await (await browser.newContext(phone)).newPage();
      const errs = watchErrors(page);
      await page.goto(rJoin, {waitUntil: 'networkidle'});
      await page.waitForSelector('.rankopt');
      return {page, errs};
    }
    const submit = async page => {
      await page.locator('#psubmit').click();
      await page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Submitted'));
    };

    /* participant 1: labels, live region, validation, draft restore, then the order A B C (D automatic) */
    const p1 = await rankPage();
    check('rank form: every option is a real button of at least 44px, labelled with what a press does',
      await p1.page.locator('.rankopt').evaluateAll(bs => bs.every(b => b.tagName === 'BUTTON' && b.getBoundingClientRect().height >= 44)) &&
      (await optBtn(p1.page, 'Offline reading').getAttribute('aria-label')) === 'Put Offline reading 1st');
    await optBtn(p1.page, 'Offline reading').click();
    check('rank form: tapping gives the next place, relabels the button and announces the order',
      (await optBtn(p1.page, 'Offline reading').getAttribute('aria-label')) === 'Remove Offline reading from 1st place' &&
      (await optBtn(p1.page, 'Book clubs').getAttribute('aria-label')) === 'Put Book clubs 2nd' &&
      /Order so far: 1st Offline reading\. 3 left\./.test(await p1.page.locator('.rankstate').innerText()));
    await optBtn(p1.page, 'Book clubs').click();
    await p1.page.locator('#psubmit').click();
    check('rank form: an unfinished order blocks submit with the count left',
      (await p1.page.locator('.q[data-q="0"] .qerr').innerText()) === 'put every option in order (2 left)');
    await p1.page.reload({waitUntil: 'networkidle'});
    await p1.page.waitForSelector('.rankopt');
    await p1.page.waitForFunction(() => document.querySelector('.rankopt.placed'));
    check('rank form: a reload restores the draft order', (await places(p1.page)).join() === '1,2,0,0' &&
      (await p1.page.locator('.rankopt').first().innerText()).includes('Offline reading'));
    await optBtn(p1.page, 'Onboarding polish').click();
    check('rank form: the last option left takes the last place on its own', (await places(p1.page)).join() === '1,2,3,4');
    await submit(p1.page);

    /* participant 2: A C B (D automatic) */
    const p2 = await rankPage();
    for(const n of ['Offline reading', 'Onboarding polish', 'Book clubs']) await optBtn(p2.page, n).click();
    check('rank form: placed options rise to the top in order',
      (await p2.page.locator('.rankopt .ranklab').allInnerTexts()).join('|') === 'Offline reading|Onboarding polish|Book clubs|Reading goals');
    await submit(p2.page);

    /* participant 3: release closes the order up. A, B, release A (B is first again), A again: B A C (D automatic) */
    const p3 = await rankPage();
    await optBtn(p3.page, 'Offline reading').click();
    await optBtn(p3.page, 'Book clubs').click();
    await optBtn(p3.page, 'Offline reading').click();
    check('rank form: releasing an option closes the later ones up', (await places(p3.page)).join() === '0,1,0,0');
    await optBtn(p3.page, 'Offline reading').click();
    await optBtn(p3.page, 'Onboarding polish').click();
    check('rank form: the order given is B A C D', (await places(p3.page)).join() === '2,1,3,4');
    await p3.page.locator('.rankreset').click();
    check('rank form: Start again clears every place', (await places(p3.page)).join() === '0,0,0,0' &&
      await p3.page.locator('.rankreset').isHidden());
    for(const n of ['Book clubs', 'Offline reading', 'Onboarding polish']) await optBtn(p3.page, n).click();
    await submit(p3.page);

    /* a keyboard works: Enter on a focused option places it, and focus stays on it */
    const p4 = await rankPage();
    await optBtn(p4.page, 'Reading goals').focus();
    await p4.page.keyboard.press('Enter');
    check('rank form: the keyboard places an option and focus stays on it',
      (await places(p4.page)).join() === '0,0,0,1' && await p4.page.evaluate(() => document.activeElement.classList.contains('rankopt') &&
        document.activeElement.textContent.includes('Reading goals')));
    await p4.page.context().close();

    /* 375 wide: no sideways scroll on the form, 44px targets */
    {
      const c = await browser.newContext({...devices['iPhone 13'], viewport: {width: 375, height: 812}});
      const pg = await c.newPage();
      await pg.goto(rJoin, {waitUntil: 'networkidle'});
      await pg.locator('.rankopt').first().click();
      await pg.waitForTimeout(250);
      const boxes = await pg.locator('.rankopt, .rankreset').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).map(r => [r.width, r.height]));
      check('rank form 375: targets ≥44px and no page sideways scroll',
        boxes.every(([w, h]) => w >= 44 && h >= 44) && await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await c.close();
    }
    {
      const c = await browser.newContext({...devices['iPhone 13']});
      const pg = await c.newPage();
      await pg.goto(rJoin, {waitUntil: 'networkidle'});
      await optBtn(pg, 'Offline reading').click();
      await optBtn(pg, 'Book clubs').click();
      await pg.waitForTimeout(300);
      await pg.screenshot({path: OUT + '/gauge-rank-form-midway-iphone13.png'});
      await c.close();
    }

    /* reveal: 1 2 3 4 / 1 3 2 4 / 2 1 3 4 — totals 4, 6, 8, 12, S = 35, W = 12·35/(9·60) = 0.78 */
    await rf.waitForFunction(() => /3 people/.test(document.getElementById('ccount').textContent), null, {timeout: 20000});
    await rf.locator('#creveal').click();
    await rf.locator('#creveal').click();
    await rf.waitForSelector('#coverlay svg', {timeout: 10000});
    const rSvg = await rf.locator('#coverlay svg').innerHTML();
    const receipt = await rf.locator('#coverlay .result-receipt').evaluate(e => e.textContent);
    check('rank reveal: headline is the hand-computed one',
      /Strong agreement on the order: Offline reading first, Reading goals last\./.test(receipt));
    check('rank reveal: W prints as 0.78 in the small print', rSvg.includes('agreement W 0.78 (0 = none, 1 = identical orders)'));
    check('rank reveal: mean place and first places on the first row', rSvg.includes('mean 1.3 · 2 of 3 first'));
    const rowOrder = [...rSvg.matchAll(/>(Offline reading|Book clubs|Onboarding polish|Reading goals)<\/text>/g)].map(m => m[1]);
    check('rank reveal: rows are in pooled order', rowOrder.join('|') === 'Offline reading|Book clubs|Onboarding polish|Reading goals');
    check('rank reveal: no NaN or undefined', !/NaN|undefined/.test(rSvg));
    check('rank reveal: no contested pair claimed (every adjacent pair has two thirds)', !/split \d/.test(rSvg));
    await rf.screenshot({path: OUT + '/gauge-rank-reveal-1280.png', fullPage: true});

    await rf.locator('.rc-btn').click();
    await rf.waitForFunction(() => document.querySelector('.rc-btn').textContent === 'Copied');
    check('rank Copy order: the pooled order, one option per line',
      (await rf.evaluate(() => navigator.clipboard.readText())) === 'Offline reading\nBook clubs\nOnboarding polish\nReading goals');
    await rf.locator('#cexports').getByText('Export', {exact: true}).click();
    await rf.locator('#copymd2').click();
    await rf.waitForTimeout(300);
    const md = await rf.evaluate(() => navigator.clipboard.readText());
    check('rank Markdown export: headline, W and the table',
      md.includes('Strong agreement on the order: Offline reading first, Reading goals last.') &&
      md.includes('agreement W 0.78 (0 = none, 1 = identical orders)') &&
      md.includes('| Option | Mean place | First places | Places given |') &&
      md.includes('| Offline reading | 1.3 | 2 of 3 | 2, 1, 0, 0 |'));
    const [dl] = await Promise.all([rf.waitForEvent('download', {timeout: 8000}), rf.locator('#dlpng2').click()]);
    const png = await (await import('node:fs/promises')).readFile(await dl.path());
    check('rank PNG export: a real PNG, at least 900px wide',
      png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) >= 900 && png.readUInt32BE(20) > 200);
    check('rank: no console errors (facilitator and participants)',
      errRF.length === 0 && p1.errs.length === 0 && p2.errs.length === 0 && p3.errs.length === 0);

    /* the result on a phone: no sideways scroll, Copy order is a 44px target */
    {
      const c = await browser.newContext({...devices['iPhone 13'], viewport: {width: 375, height: 812}});
      const pg = await c.newPage();
      await pg.goto(rJoin, {waitUntil: 'networkidle'});
      await pg.locator('#pview').click();
      await pg.waitForSelector('#presult svg');
      const rb = await pg.locator('.rc-btn').boundingBox();
      check('rank result 375: no sideways scroll and a 44px Copy order',
        await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth) && rb.height >= 44);
      await c.close();
      const c2 = await browser.newContext({...devices['iPhone 13']});
      const pg2 = await c2.newPage();
      await pg2.goto(rJoin, {waitUntil: 'networkidle'});
      await pg2.locator('#pview').click();
      await pg2.waitForSelector('#presult svg');
      await pg2.waitForTimeout(300);
      await pg2.locator('#presult').screenshot({path: OUT + '/gauge-rank-reveal-iphone13.png'});
      await c2.close();
    }
    await fctx.close();
  }

  /* ---- Ask your own: a blank start ---- */
  {
    const c = await browser.newContext({viewport: {width: 1280, height: 900}});
    const pg = await c.newPage();
    const errs = watchErrors(pg);
    await pg.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await pg.waitForSelector('#preview svg');
    const typed = () => pg.evaluate(() => { const a = document.activeElement; return a && a.tagName === 'INPUT' ? {v: a.value, s: a.selectionStart, e: a.selectionEnd} : null; });
    let actions = 0;
    await pg.locator('#askbtn').click(); actions++;                          // 1: Ask your own
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'Your question');
    const sel = await typed();
    check('blank start: the caret is in the question text with the placeholder selected', sel.s === 0 && sel.e === sel.v.length);
    check('blank start: it lands in Edit questions', await pg.locator('#viewform').getAttribute('aria-pressed') === 'true');
    await pg.keyboard.type('What should we build first?'); await pg.keyboard.press('Enter'); actions++;   // 2: the question
    await pg.locator('.author-question .qtypepill').click(); actions++;      // 3: the type control, one tap
    await pg.getByRole('menuitem', {name: 'Rank'}).click(); actions++;       // 4: Rank
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'Option A');
    const sel2 = await typed();
    check('blank start: choosing Rank puts the caret in the first option, selected', sel2.s === 0 && sel2.e === 8);
    for(const o of ['Offline reading', 'Book clubs', 'Reading goals']){
      await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && /^Option [A-H]$/.test(document.activeElement.value));
      await pg.keyboard.type(o); await pg.keyboard.press('Enter'); actions++;   // 5-7: one field each, Enter moves on
    }
    /* Enter on the last option offered a fourth, left untouched: Start session takes it back out */
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'Option D');
    await pg.locator('#startbtn').click(); actions++;                        // 8: Start session
    await pg.waitForSelector('#console:not([hidden])', {timeout: 10000});
    await pg.waitForFunction(() => document.getElementById('joinlink').value.includes('#'), null, {timeout: 10000});
    check('blank start: fresh load to a started three-option rank session in ' + actions + ' actions (limit 8), join link shown',
      actions <= 8 && (await pg.locator('#joinlink').inputValue()).startsWith(BASE + '/gauge/#') && await pg.locator('#joinlink').isVisible());
    {
      const raw = new URL(await pg.locator('#joinlink').inputValue()).hash.slice(1);
      const t = JSON.parse(inflateRawSync(Buffer.from(raw.slice(2), 'base64url')).toString('utf8')).t;
      check('blank start: the session holds exactly the three options typed, no leftover placeholder',
        /:: rank Offline reading \| Book clubs \| Reading goals$/m.test(t));
    }
    check('blank start: the untitled session is named after its question',
      (await pg.locator('#ctitle').innerText()) === 'What should we build first?');
    await c.close();

    /* Undo brings the example back; File > New goes to the same blank */
    const c3 = await browser.newContext({viewport: {width: 1280, height: 900}});
    const u = await c3.newPage();
    await u.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await u.waitForSelector('#preview svg');
    const before = await u.locator('#preview svg').getAttribute('aria-label');
    await u.locator('#askbtn').click();
    await u.waitForSelector('.author-question');
    await u.keyboard.press('Escape');
    check('blank start: the document is one blank question, no title line',
      await u.locator('.author-question').count() === 1 && /Your question/.test(await u.locator('.author-question .qtitle').innerText()));
    await u.locator('.touch-undo').click();
    await u.locator('#viewreveal').click();
    await u.waitForSelector('#preview svg');
    check('blank start: Undo brings the example back', (await u.locator('#preview svg').getAttribute('aria-label')) === before);
    await openFileMenu(u);
    await u.locator('[data-shell-file] [data-act=new]').click();
    await u.waitForSelector('.author-question');
    check('File > New leads to the same blank',
      await u.locator('.author-question').count() === 1 && /Your question/.test(await u.locator('.author-question .qtitle').innerText()));
    check('blank start: no console errors', errs.length === 0);
    await c3.close();

    /* phone: the button is on the first screen, and the card is screenshotted */
    for(const vp of [{...devices['iPhone 13']}, {...devices['iPhone 13'], viewport: {width: 375, height: 667}}]){
      const mc = await browser.newContext(vp);
      const mp = await mc.newPage();
      await mp.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
      await mp.waitForSelector('#preview svg');
      const ab = await mp.locator('#askbtn').boundingBox(), sb = await mp.locator('#startbtn').boundingBox();
      const h = vp.viewport.height;
      check('blank start ' + vp.viewport.width + '×' + h + ': Ask your own and Start session are on the first screen, ≥44px, side by side',
        ab.y + ab.height <= h && sb.y + sb.height <= h && ab.height >= 44 && sb.height >= 44 && Math.abs(ab.y - sb.y) < 4);
      await mp.locator('#askbtn').click();
      await mp.waitForSelector('.author-question');
      await mp.waitForTimeout(400);
      check('blank start ' + vp.viewport.width + ': no sideways scroll',
        await mp.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      if(vp.viewport.width === 390) await mp.screenshot({path: OUT + '/gauge-blank-start-iphone13.png'});
      await mc.close();
    }
  }

  /* ---- option entry is a list: six options, typed and Entered, no extra taps ---- */
  {
    const c = await browser.newContext({...devices['iPhone 13']});
    const pg = await c.newPage();
    const errs = watchErrors(pg);
    await pg.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await pg.waitForSelector('#preview svg');
    await pg.locator('#askbtn').click();
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'Your question');
    await pg.keyboard.type('Which comes first?'); await pg.keyboard.press('Enter');
    await pg.locator('.author-question .qtypepill').click();
    await pg.getByRole('menuitem', {name: 'Rank'}).click();
    const six = ['Sync engine rewrite', 'Book clubs', 'Offline reading', 'Reading goals', 'Publisher data export', 'Home screen widget'];
    let typedEntries = 0;
    for(const o of six){
      await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && /^Option [A-H]$/.test(document.activeElement.value));
      await pg.keyboard.type(o); await pg.keyboard.press('Enter'); typedEntries++;
    }
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && /^Option [A-H]$/.test(document.activeElement.value));
    await pg.keyboard.press('Enter');   // the offered seventh is left alone: Enter ends the list
    await pg.waitForFunction(() => document.activeElement?.classList.contains('addopt'));
    check('option entry: six options go in with six typed entries and Enters, then one Enter ends the list on Add option',
      typedEntries === 6 && (await pg.locator('.author-question .chipopt').allInnerTexts()).join('|') === six.join('|'));
    await pg.locator('.addopt').click();
    await pg.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'Option G');
    const sel = await pg.evaluate(() => ({s: document.activeElement.selectionStart, e: document.activeElement.selectionEnd}));
    check('option entry: Add option puts the caret in the new option with the placeholder selected', sel.s === 0 && sel.e === 8);
    await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => document.querySelectorAll('.author-question .chipopt').length === 6);
    check('option entry: leaving the offered option untouched takes it back out', true);
    check('option entry: no console errors', errs.length === 0);
    await c.close();

    /* a chips card never drops below two options, and stops at eight */
    const c2 = await browser.newContext({viewport: {width: 1280, height: 900}});
    const q = await c2.newPage();
    await q.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await q.locator('#askbtn').click();
    await q.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
    await q.keyboard.press('Enter');
    await q.locator('.author-question .qtypepill').click();
    await q.getByRole('menuitem', {name: 'Chips'}).click();
    for(let i = 0; i < 8; i++){
      await q.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
      await q.keyboard.type('Pick ' + (i + 1)); await q.keyboard.press('Enter');
    }
    await q.waitForFunction(() => document.querySelectorAll('.author-question .chipopt').length === 8);
    check('option entry: at eight options Enter just commits, no ninth is offered',
      await q.locator('.author-question .chipopt').count() === 8 && await q.locator('.author-question .addopt').count() === 0);
    await c2.close();
  }

  /* ---- a split room: seven phones, two camps ---- */
  {
    const SPLIT_SRC = 'title: Platform or growth\nnames: off\nWhat comes first? :: rank Sync engine rewrite | Book clubs | Offline reading | Reading goals | Publisher data export | Home screen widget';
    /* authored on a desktop (source panel), then run from the same console URL on an iPhone 13 */
    const author = await (await browser.newContext()).newPage();
    await author.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await author.locator('#railtab').click();
    await author.locator('#cmhost .cm-content').click();
    await author.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await author.keyboard.insertText(SPLIT_SRC);
    await author.waitForTimeout(500);
    await author.locator('#startbtn').click();
    await author.waitForSelector('#console:not([hidden])', {timeout: 10000});
    await author.waitForFunction(() => document.getElementById('joinlink').value.includes('#'), null, {timeout: 10000});
    const join = await author.locator('#joinlink').inputValue();
    const consoleUrl = author.url();
    await author.context().close();
    const fctx = await browser.newContext({...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write']});
    const rf = await fctx.newPage();
    await rf.goto(consoleUrl, {waitUntil: 'networkidle'});
    const names = ['Sync engine rewrite', 'Book clubs', 'Offline reading', 'Reading goals', 'Publisher data export', 'Home screen widget'];
    const orders = ['SOPCGH', 'SPOGCH', 'SOCPHG', 'OSPCGH', 'CGHOSP', 'CHGOPS', 'GCHSOP'];
    const key = {S: names[0], C: names[1], O: names[2], G: names[3], P: names[4], H: names[5]};
    for(const [n, order] of orders.entries()){
      const ctx = await browser.newContext(devices['iPhone 13']);
      const page = await ctx.newPage();
      await page.goto(join, {waitUntil: 'networkidle'});
      await page.waitForSelector('.rankopt');
      for(const ch of order.slice(0, 5)) await page.locator('.rankopt', {hasText: key[ch]}).click();
      if(n === 0) await page.screenshot({path: OUT + '/gauge-rank-form-six-complete-iphone13.png', fullPage: true});
      await page.locator('#psubmit').click();
      await page.waitForFunction(() => document.getElementById('pstatus').textContent.includes('Submitted'));
      await ctx.close();
    }
    await rf.waitForFunction(() => /7 people/.test(document.getElementById('ccount').textContent), null, {timeout: 20000});
    await rf.locator('#creveal').click();
    await rf.locator('#creveal').click();
    await rf.waitForSelector('#coverlay svg', {timeout: 10000});
    check('console: an all-rank session counts responses, not estimates', /7 responses in/i.test(await rf.locator('#cmetrics').innerText()));
    const receipt = await rf.locator('#coverlay .result-receipt').evaluate(e => e.textContent);
    const svg = await rf.locator('#coverlay svg').innerHTML();
    check('split room: the headline says the room splits 4 to 3 and who wants what',
      receipt.includes('The group splits 4 to 3. Four put Sync engine rewrite and Offline reading first. Three put Book clubs and Reading goals first.'));
    const campLines = await rf.locator('#coverlay svg text[fill]').evaluateAll(ts => ts.map(t => t.textContent));
    const joined = campLines.join(' ');
    check('split room: both camp lines are drawn',
      joined.includes('4 people: Sync engine rewrite, Offline reading, Publisher data export, Book clubs, Reading goals, Home screen widget') &&
      joined.includes('3 people: Book clubs, Reading goals, Home screen widget, Offline reading, Sync engine rewrite, Publisher data export'));
    const inside = await rf.locator('#coverlay svg').evaluate(el => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll('text')].every(t => { const r = t.getBoundingClientRect(); return r.right <= box.right + 1 && r.left >= box.left - 1; });
    });
    check('split room: every line of text stays inside the picture at 390', inside);
    check('split room: no neighbour split is printed', !/split \d/.test(svg) && !/split \d/.test(receipt));
    check('split room: three copy rows (pooled, then each camp)',
      (await rf.locator('.rc-btn').allInnerTexts()).join('|') === 'Copy pooled order|Copy the order of the 4|Copy the order of the 3');
    await rf.locator('.rc-btn', {hasText: 'Copy the order of the 3'}).click();
    await rf.waitForFunction(() => /did not agree/.test(document.querySelector('.rc-note').textContent));
    check('split room: copying says the room did not agree, and the clipboard is names only',
      (await rf.locator('.rc-note').innerText()) === 'Copied. The group did not agree on this order.' &&
      (await rf.evaluate(() => navigator.clipboard.readText())) === ['Book clubs', 'Reading goals', 'Home screen widget', 'Offline reading', 'Sync engine rewrite', 'Publisher data export'].join('\n'));
    await rf.locator('.rc-btn', {hasText: 'Copy the order of the 4'}).click();
    await rf.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith('Sync engine rewrite\n'));
    await rf.locator('#cexports').getByText('Export', {exact: true}).click();
    await rf.locator('#copymd2').click();
    await rf.waitForTimeout(300);
    const md = await rf.evaluate(() => navigator.clipboard.readText());
    check('split room: Markdown has the headline and both camps as bullets',
      md.includes('The group splits 4 to 3.') && /^- 4 people: Sync engine rewrite, Offline reading/m.test(md) && /^- 3 people: Book clubs, Reading goals/m.test(md));
    check('split room: the receipt line is singular and the queue reads "1 question needs discussion"',
      /1 question needs discussion/.test(await rf.locator('.discussion-queue').innerText()) &&
      /Text summary · 1 question$/.test(await rf.locator('.receipt-disclosure summary').innerText()));
    await rf.waitForTimeout(300);
    await rf.screenshot({path: OUT + '/gauge-rank-reveal-split-iphone13.png', fullPage: true});
    await fctx.close();
  }

  /* ---- the phone cannot open the source: lines the parser drops are listed on the authoring screen itself ---- */
  {
    const SOURCE = ['title: Q1 planning check', 'Will offline reading ship by June? :: prob', 'How many weeks for the sync rewrite? :: quantity weeks',
      'Which matters most? :: rank Offline reading | Home widget', 'Owner is Priya', 'Budget about 12 weeks :: money'].join('\n');
    const HEAD = 'The source has 3 warnings:';
    const c = await browser.newContext({...devices['iPhone 13'], serviceWorkers: 'block'});
    const pg = await c.newPage();
    const errs = watchErrors(pg);
    const docText = () => pg.evaluate(() => [...document.querySelectorAll('.cm-content .cm-line')].map(l => l.textContent).join('\n'));
    /* what a person can read now: the block, its words, its box, judged by what is on screen (never the text of a hidden node) */
    const block = () => pg.evaluate(() => {
      const el = document.querySelector('[data-warnings-mirror]');
      if(!el) return {present: false, source: [...document.querySelectorAll('#warns li')].map(li => li.textContent), items: [], overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, cs: {}};
      const r = el.getBoundingClientRect(), shown = n => n.checkVisibility() && getComputedStyle(n).visibility !== 'hidden';
      const items = [...el.querySelectorAll('li')];
      const box = n => { const b = n.getBoundingClientRect(); return {top: b.top + scrollY, bottom: b.bottom + scrollY, left: b.left, right: b.right}; };
      const hint = document.getElementById('viewhint'), below = document.querySelector('.author-question') || document.getElementById('preview');
      return {present: true, visible: shown(el) && r.width > 0 && r.height > 0, inside: r.left >= 0 && r.right <= document.documentElement.clientWidth + 0.5,
        head: el.querySelector('p') && shown(el.querySelector('p')) ? el.querySelector('p').innerText : null,
        items: items.filter(shown).map(li => li.innerText), allInside: items.every(li => { const b = li.getBoundingClientRect(); return b.left >= 0 && b.right <= document.documentElement.clientWidth + 0.5; }),
        hintBottom: box(hint).bottom, top: box(el).top, bottom: box(el).bottom, belowTop: box(below).top,
        source: [...document.querySelectorAll('#warns li')].map(li => li.textContent),   // the reference list: read from the source, not for what is shown
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        cs: {size: getComputedStyle(items[0] || el).fontSize, colour: getComputedStyle(items[0] || el).color, ws: getComputedStyle(document.querySelector('#warns li') || el).fontSize, wc: getComputedStyle(document.querySelector('#warns li') || el).color}};
    });
    const settled = async want => { const t0 = Date.now(); for(;;){ const b = await block(); if(want(b) || Date.now() - t0 > 3500) return b; await pg.waitForTimeout(50); } };
    await pg.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
    await pg.locator('[data-tool-header][data-shell-ready]').waitFor({state: 'attached'});
    await pg.waitForSelector('#preview svg');
    const before = await docText();
    check('phone warnings: with nothing dropped there is no block and no gap', (await block()).present === false || !(await block()).visible);
    check('phone warnings: the source editor is out of reach here (no visible tab)', await pg.locator('#railtab').isVisible() === false);
    await installClipboard(pg, {text: SOURCE});
    await fileMenuItem(pg, 'Paste source', true);
    await pg.waitForFunction(() => /^Source replaced/.test(document.querySelector('.tool-status').textContent));
    await settled(b => b.present && b.visible);
    await pg.waitForTimeout(600);   // KEPT SETTLE: the status waits a quiet 250ms after the list stops changing
    const b1 = await block();
    check('phone warnings: after Paste source the block is on screen with its heading "' + HEAD + '"', b1.present && b1.visible && b1.head === HEAD);
    check('phone warnings: it lists the three warnings, the same words in the same order as the source list',
      b1.source.length === 3 && b1.items.length === 3 && b1.items.join('|') === b1.source.join('|') && /^line 3: unknown question type "quantity weeks"/.test(b1.items[0]) && /^line 5: not a question/.test(b1.items[1]) && /^line 6: unknown question type "money"/.test(b1.items[2]));
    check('phone warnings: the block and every warning sit inside the viewport and the page does not scroll sideways', b1.inside && b1.allInside && !b1.overflow);
    check('phone warnings: the warnings take the size and colour #warns li uses', b1.cs.size === b1.cs.ws && b1.cs.colour === b1.cs.wc);
    check('phone warnings: the status says what happened ("' + await toolStatus(pg) + '")', await toolStatus(pg) === 'Source replaced (6 lines). Undo restores the earlier source. 3 warnings.');
    check('phone warnings: the block sits below the hint and above the content, overlapping neither',
      b1.top >= b1.hintBottom - 0.5 && b1.bottom <= b1.belowTop + 0.5);
    await pg.evaluate(() => scrollTo(0, 0));
    await pg.screenshot({path: OUT + '/gauge-phone-warnings-after-paste-top.png'});
    await pg.locator('#viewform').tap();
    const b2 = await settled(b => b.present && b.visible && b.belowTop > b.bottom - 1);
    check('phone warnings: in Edit questions the block is between the hint and the first question card, overlapping neither',
      b2.visible && b2.head === HEAD && b2.top >= b2.hintBottom - 0.5 && b2.bottom <= b2.belowTop + 0.5);   // the title and counts strip sits between them, so no tighter bound
    await pg.locator('[data-warnings-mirror]').scrollIntoViewIfNeeded();
    await pg.screenshot({path: OUT + '/gauge-phone-warnings-block.png'});
    /* Undo gives the previous document back and takes the block away with the warnings */
    await pg.locator('.touch-undo').tap();
    await settled(b => !b.present || !b.visible);
    const b3 = await block();
    check('phone warnings: Undo restores the previous document and the block is gone with no gap', await docText() === before && (!b3.present || !b3.visible) && await pg.locator('#warns li').count() === 0 && !b3.overflow);
    /* a link whose hash carries that source */
    await pg.locator('.touch-undo').tap().catch(() => {});
    /* the hash still holds the document from before this paste, so the wait below would pass at once on the wrong link:
       let the debounced URL write (~400ms) finish, then clear it */
    await pg.waitForTimeout(600);
    await pg.evaluate(() => history.replaceState(null, '', location.pathname));
    await installClipboard(pg, {text: SOURCE});
    await fileMenuItem(pg, 'Paste source', true);
    await pg.waitForFunction(() => /^Source replaced/.test(document.querySelector('.tool-status').textContent));
    await pg.waitForFunction(() => location.hash.length > 20, null, {timeout: 4000});
    const link = pg.url();
    const p2 = await c.newPage();
    await p2.goto(link, {waitUntil: 'networkidle'});
    await p2.waitForSelector('#preview svg, #preview .formpreview, #preview .placeholder');
    await p2.waitForFunction(() => document.querySelectorAll('#warns li').length === 3);
    const viaLink = await p2.evaluate(() => { const el = document.querySelector('[data-warnings-mirror]'); return !!el && el.checkVisibility() && el.querySelectorAll('li').length === 3 && el.querySelector('p').innerText === 'The source has 3 warnings:'; });
    check('phone warnings: a link whose hash carries the source shows the same block', viaLink);
    check('phone warnings: no console or page errors', errs.length === 0);
    await c.close();
  }

  /* ---- Move up: fixing one place without releasing the rest ---- */
  {
    const c = await browser.newContext({...devices['iPhone 13']});
    const pg = await c.newPage();
    const join = await (async () => {
      const f = await (await browser.newContext()).newPage();
      await f.goto(BASE + '/gauge/', {waitUntil: 'networkidle'});
      await f.locator('#railtab').click();
      await f.locator('#cmhost .cm-content').click();
      await f.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
      await f.keyboard.insertText('Order :: rank Sync engine rewrite | Book clubs | Offline reading | Reading goals | Publisher data export | Home screen widget');
      await f.waitForTimeout(500);
      await f.locator('#startbtn').click();
      await f.waitForSelector('#console:not([hidden])');
      await f.waitForFunction(() => document.getElementById('joinlink').value.includes('#'));
      return f.locator('#joinlink').inputValue();
    })();
    await pg.goto(join, {waitUntil: 'networkidle'});
    await pg.waitForSelector('.rankopt');
    const places = () => pg.locator('input[data-part=rank]').evaluateAll(els => els.map(e => +e.value || 0));
    check('move up: nothing is offered before an option is placed', await pg.locator('.rankup:visible').count() === 0);
    for(const n of ['Sync engine rewrite', 'Book clubs', 'Offline reading']) await pg.locator('.rankopt', {hasText: n}).click();
    check('move up: placed rows after the first offer it, the first does not, with a spoken label',
      await pg.locator('.rankup:visible').count() === 2 &&
      (await pg.locator('.rankrow').nth(2).locator('.rankup').getAttribute('aria-label')) === 'Move Offline reading up to 2nd' &&
      await pg.locator('.rankrow').nth(0).locator('.rankup').isHidden());
    await pg.screenshot({path: OUT + '/gauge-rank-form-six-midway-iphone13.png', fullPage: true});
    const up = await pg.locator('.rankrow').nth(2).locator('.rankup').boundingBox();
    await pg.locator('.rankrow').nth(2).locator('.rankup').click();
    check('move up: swaps with the row above (3rd becomes 2nd), announced, and focus stays on a control of that row',
      (await places()).join() === '1,3,2,0,0,0' &&
      /Order so far: 1st Sync engine rewrite, 2nd Offline reading, 3rd Book clubs\. 3 left\./.test(await pg.locator('.rankstate').innerText()) &&
      await pg.evaluate(() => document.activeElement.closest('.rankrow')?.querySelector('.ranklab').textContent === 'Offline reading'));
    check('move up: a 44px target, and a button never sits inside a button',
      up.width >= 44 && up.height >= 44 && await pg.locator('button button').count() === 0);
    await pg.locator('.rankrow').nth(1).locator('.rankup').click();
    check('move up: to first leaves Move up hidden on the new first row', (await places()).join() === '2,3,1,0,0,0' &&
      await pg.locator('.rankrow').nth(0).locator('.rankup').isHidden());
    await pg.locator('.rankopt', {hasText: 'Reading goals'}).click();
    await pg.locator('.rankopt', {hasText: 'Publisher data export'}).click();
    check('move up: tap-to-release still works beside it', (await places()).join() === '2,3,1,4,5,6');
    await pg.screenshot({path: OUT + '/gauge-rank-form-six-complete2-iphone13.png', fullPage: true});
    await pg.locator('.rankopt', {hasText: 'Sync engine rewrite'}).click();
    check('move up: releasing the 2nd closes the later ones up', (await places()).join() === '0,2,1,3,4,5');
    check('move up: no sideways scroll at 390', await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await c.close();
  }
}catch(error){
  check('unexpected suite error: ' + (error?.message || String(error)), false);
}finally{
  if(browser){
    try{ await browser.close(); }
    catch(error){ check('browser cleanup: ' + (error?.message || String(error)), false); }
  }
  server?.stop();
}
console.log(results.join('\n'));
report('gauge', {...tally(results), min: 106});   // ~90% of 118 measured 2026-12-06 (rank, blank start, option entry, move up)
