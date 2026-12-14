import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader, exportDate} from '../../assets/energy-header.js';
import {wireModelLink} from '../../assets/energy-interaction.js';
// energy/frequency/app.js
/* DOM shell: sliders → simulate() → animated canvas trace + readouts + verdict.
   Engine and renderer are pure; the DOM lives only here. */
import {simulate, verdict, verdictFigure, fmtHz, leverDeltas, deltaText, GFM_GVAS_PER_GW, HEADROOM_PER_GVAS} from './engine.js';
import {renderTraceScene, toMarkdown, assumptionLines} from './render.js';
import {buildTraceScene} from './scene.js';
import {paintTraceScene} from './canvas.js';
import {PRESETS, paramsFromControls, decodeFreqState} from './state.js';
import {readHashState, writeHashState} from '../../assets/series.js';
import {stateChangedFromBoot, noteUnreadableLink} from '../../assets/hash-boot.js';
import {measure, themeColors, onThemeChange} from '../../assets/app-common.js';
import {wireExports} from '../../assets/exports.js';
import {paintMetrics, paintVerdict, wireCopyVerdict} from '../../assets/verdict.js';
import {traceMotionMode} from './interaction.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import './face-house.js';
import {useHouseLive, GENERIC} from './face.js';

if (typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const IDS = ['inertia', 'trip', 'dr', 'dm', 'dc', 'gfm'];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const urlDirty = stateChangedFromBoot();
  let booted = false, rafId = 0, inputRaf = 0, hashTimer = null, resizeRaf = 0;
  let lastResult = null, lastParams = null, lastScene = null, lastCopy = '';

  // hot-path DOM queries: both node lists are static (fixed markup, no
  // dynamically added/removed sliders or preset chips) — cache once at
  // boot instead of re-querying on every input/render (batch 7).
  const rangeInputs = [...document.querySelectorAll('input[type=range]')];
  const presetChips = [...document.querySelectorAll('#presets .chip')];

  const controls = () => Object.fromEntries(IDS.map(id => [id, +$(id).value]));

  const shareLink = () => { const v=controls(); return modelLink('frequency', {i:v.inertia,tr:v.trip,dr:v.dr,dm:v.dm,dc:v.dc,g:v.gfm}); };
  wireModelLink(shareLink);
  const outcome = document.createElement('p');
  outcome.className = 'energy-outcome';
  outcome.setAttribute('aria-live', 'polite');
  outcome.setAttribute('aria-atomic', 'true');
  const nadir = document.createElement('span'), rate = document.createElement('span'), shedding = document.createElement('span');
  outcome.append(nadir, ' ', rate, ' ', shedding);
  document.querySelector('.controls-card').prepend(outcome);
  function syncOutputs(v){
    $('inertiaout').textContent = v.inertia + ' GVA·s';
    $('tripout').textContent = v.trip.toFixed(1) + ' GW';
    $('drout').textContent = v.dr === 0 ? 'none' : v.dr.toFixed(1) + ' GW';
    $('dmout').textContent = v.dm === 0 ? 'none' : v.dm.toFixed(1) + ' GW';
    $('dcout').textContent = v.dc === 0 ? 'none' : v.dc.toFixed(1) + ' GW';
    const gfmCap = GFM_GVAS_PER_GW * Math.max(1, v.dr + v.dm + v.dc);
    $('gfmout').textContent = v.gfm === 0 ? 'none'
      : v.gfm > gfmCap ? gfmCap + ' GVA·s (capped)' : v.gfm + ' GVA·s';
    $('govout').textContent = (HEADROOM_PER_GVAS * v.inertia).toFixed(2) + ' GW';
    const gfmEff = Math.min(v.gfm, gfmCap);
    const eff = v.inertia + gfmEff;
    $('effinertia').textContent = `${v.inertia} synchronous + ${gfmEff} grid-forming = ${eff} GVA·s`;
    for(const el of rangeInputs){
      el.style.setProperty('--fill', (el.value - el.min) / (el.max - el.min) * 100 + '%');
    }
  }

  function refresh(animate = true){
    if(!booted) return;   // nothing is drawn or saved before the start-up state is in place
    const v = controls();
    syncOutputs(v);
    const p = paramsFromControls(v);
    const result = simulate(p);
    lastResult = result; lastParams = p; lastScene = buildTraceScene(result, p);
    // readout tiles
    $('t-rocof').textContent = fmtHz(result.rocof) + ' Hz/s';
    $('t-nadir').textContent = fmtHz(result.nadir.f) + ' Hz';
    $('t-tnadir').textContent = result.nadir.t.toFixed(1) + ' s';
    $('t-settle').textContent = fmtHz(result.settle) + ' Hz';
    $('t-shed').textContent = result.shedOccurred ? Math.round(result.shedTotal * 100) + '%' : 'none';
    const verdictCopy = verdict(result, p);
    nadir.textContent = 'Nadir ' + $('t-nadir').textContent;
    rate.textContent = 'RoCoF ' + $('t-rocof').textContent;
    shedding.textContent = result.shedOccurred ? 'Load shedding' : 'No load shedding';
    paintVerdict($('verdict'), verdictCopy, verdictFigure(result));
    /* no metrics strip: the sliders and their readouts already show the trip, the inertia and the response */
    paintMetrics($('metrics'), '', []);
    const hasBattery = p.drMw > 0 || p.dmMw > 0 || p.dcMw > 0 || p.eGfm > 0;
    $('deltas').textContent = hasBattery ? deltaText(p, leverDeltas(p)) : '';
    lastCopy = verdictCopy;
    const still = traceMotionMode({reduced: reducedMotion.matches, hidden: document.hidden, animate}) === 'still';
    drawCanvas(lastScene, still ? Infinity : 0, still);   // Infinity = draw fully at once
    clearTimeout(hashTimer);
    const saved = {i: v.inertia, tr: v.trip, dr: v.dr, dm: v.dm, dc: v.dc, g: v.gfm};
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }

  /* Animate only the primary trace. Scene construction (including the one
     counterfactual) happened in refresh; each frame merely maps that scene. */
  function drawCanvas(scene, fromTime, immediate = false){
    cancelAnimationFrame(rafId);
    const cv = $('trace'), dpr = devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if(w <= 64 || h <= 38) return;
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const start = performance.now();
    const frame = now => {
      const cursor = fromTime === Infinity ? scene.time.end : ((now - start) / 2200) * scene.time.end;
      paintTraceScene(scene, g, w, h, cursor, themeColors());
      if(cursor < scene.time.end) rafId = requestAnimationFrame(frame);
    };
    if(immediate) frame(performance.now());
    else {
      /* Establish the explanatory frame before relying on the next browser
         tick. Under a busy tab, a delayed first rAF must not skip straight
         from controls to an already-complete incident. */
      paintTraceScene(scene, g, w, h, 0, themeColors());
      rafId = requestAnimationFrame(frame);
    }
  }

  // wiring
  // sliders: rAF single-flight — a fast drag fires many `input` events per
  // frame, each triggering up to 7 full 3000-step ODE integrations (simulate
  // + leverDeltas's 5x + the ghost); coalesce N events/frame to one refresh.
  // No delay (unlike the 120ms debounce elsewhere) — a slider wants immediacy.
  const scheduleRefresh = () => {
    for(const c of presetChips){ c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); }
    if(inputRaf) return;
    inputRaf = requestAnimationFrame(() => { inputRaf = 0; refresh(false); });
  };
  const ensureFresh = () => {
    if(!inputRaf) return;
    cancelAnimationFrame(inputRaf); inputRaf = 0;
    refresh(false);
  };
  for(const id of IDS) $(id).addEventListener('input', scheduleRefresh);
  // Trip sits far from the trace on short or narrow screens: scroll the trace fully into view, least scroll
  const showTrace = () => {
    const box = $('trace').getBoundingClientRect();
    if(box.top >= 0 && box.bottom <= innerHeight) return;
    $('trace').scrollIntoView({block: 'nearest', inline: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth'});
  };
  $('tripbtn').addEventListener('click', () => { refresh(true); showTrace(); });
  for(const btn of presetChips){
    btn.addEventListener('click', () => {
      const preset = PRESETS[btn.dataset.preset];
      for(const id of IDS) $(id).value = preset[id];
      for(const c of presetChips){
        const selected = c === btn;
        c.classList.toggle('on', selected);
        c.setAttribute('aria-pressed', String(selected));
      }
      refresh(true);
    });
  }
  for(const c of presetChips) c.setAttribute('aria-pressed', String(c.classList.contains('on')));
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    /* everything that leaves the page is drawn in the house face and carries it embedded; until it has loaded there is nothing to export */
    getSvg: () => { ensureFresh(); return lastScene && houseFontReady() ? embedHouseFont(withReceipt(withHeader(renderTraceScene(lastScene, {colors: themeColors(), measure, intent: 'native'}, {ariaLabel: lastCopy, footer: lastCopy}), {kicker: 'E3 · FREQUENCY', title: 'Frequency & inertia', sub: 'Trip a generator. See the effect of inertia, RoCoF and battery response.', date: exportDate(), colors: themeColors(), trim: 40}), {font: '13px ' + GENERIC, lines: assumptionLines(lastParams), limitation: 'The response is illustrative and has one area. The model has no network constraints and makes no forecast.', link: shareLink(), colors: themeColors(), measure})) : null; },
    getMarkdown: () => { ensureFresh(); return toMarkdown(lastResult, lastParams, shareLink()); },
    slug: () => 'frequency-inertia',
  });
  onThemeChange(() => refresh(false));
  loadHouseFont().then(() => { useHouseLive(); refresh(false); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });
  // resize fires many times per frame during a drag-resize — coalesce to one
  // settled repaint per frame (cancel any pending, schedule one), same idiom
  // as the slider's inputRaf single-flight above. reducedMotion's own 'change'
  // is rarer and must win immediately over any resize still in flight: cancel
  // whatever's pending and paint the final frame synchronously right there.
  addEventListener('resize', () => {
    if(!lastResult) return;
    if(resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; drawCanvas(lastScene, Infinity, true); });
  });
  reducedMotion.addEventListener('change', () => {
    if(resizeRaf){ cancelAnimationFrame(resizeRaf); resizeRaf = 0; }
    if(lastScene) drawCanvas(lastScene, Infinity, true);
  });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden) cancelAnimationFrame(rafId);
    else { if(inputRaf){ cancelAnimationFrame(inputRaf); inputRaf = 0; } refresh(false); }
  });

  // restore state from the URL, else default (guard s.dr/s.dm for older links
  // saved before those levers existed)
  const s = decodeFreqState(await readHashState());
  noteUnreadableLink(s);
  if(s){
    $('inertia').value = s.i; $('trip').value = s.tr;
    $('dr').value = s.dr; $('dm').value = s.dm;
    $('dc').value = s.dc; $('gfm').value = s.g;
  }
  /* masthead: static page furniture, painted once (Swiss 6c) */
  const mh = $('mhdate');
  if(mh) mh.textContent = new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
wireCopyVerdict($('verdict'));

  await houseFontOrTimeout(300);
  booted = true;
  refresh();
}
