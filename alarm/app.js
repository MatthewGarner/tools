import {visualPaint as themeColors} from '../assets/visual-paint.js';
import {visualType} from '../assets/tool-visual-type.js';
import {setFaces} from './face.js';
import {mountRecentSave} from '../assets/recent-work.js';
/* DOM shell: sliders + threshold drag → deal the expected outcome to 1,000 dots → the
   distribution SVG, the gate canvas, the natural-frequency verdict. Engine, layout
   and renderers are pure; this file owns the DOM, pointer drag, presets, hash. */
import {LIMITS, population, classify, derived, verdicts, fromClaim, markdown} from './engine.js';
import {renderDistributions, renderBins, renderBox, renderArtefact, tFromSvgX} from './render.js';
import {layoutFlow, makeDriver} from './gate-canvas.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {onThemeChange} from '../assets/app-common.js';
import {wireExports} from '../assets/exports.js';
import {mountMotion} from '../assets/motion.js';
import {REVEAL} from './motion-spec.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {trapPopoverFocus} from '../assets/popover-focus.js';
import {adjustThreshold, dragEndsForPointer} from './interaction.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';

const $ = id => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lastDistW = 900;                // live measured distribution width (drag reads this)
const POP = population();                              // built once; classify re-derives
const driver = makeDriver($('gate'));
const distPaint = mountMotion($('distwrap'));          // reveal: the curves draw on first load

/* preset params. claim: [sens, spec] → fromClaim sets d′ and t. */
const PRESETS = {
  'alert-fatigue': {b: 0.02,  d: 2.0, t: 1.2},
  'vendor-claim':  {b: 0.01,  claim: [0.99, 0.99]},
  'screening':     {b: 0.008, claim: [0.90, 0.91]},
  'capacity-test': {b: 0.15,  d: 1.6, t: 0.8},
};

let claimed = null;                                    // {sens, spec} while a claim is pinned
let lastDistSvg = '', lastBoxHtml = '', lastBinsHtml = '', lastLayout = null, lastParams = null, lastCounts = null;
let hashTimer = null, booted = false;

function readParams(){
  return {baseRate: Math.pow(10, +$('baseRate').value), dprime: +$('dprime').value, t: +$('threshold').value};
}

function syncOutputs(p){
  const pctv = p.baseRate * 100;
  const pctText = (pctv >= 1 ? Math.round(pctv * 10) / 10 : Number(pctv.toPrecision(2))) + '%';
  const oneIn = Math.round(1 / p.baseRate);
  $('baseRateOut').textContent = pctText + ' · 1 in ' + oneIn.toLocaleString('en-GB');
  const auc = derived(p).auc;
  $('dprimeOut').textContent = p.dprime.toFixed(2) + ' · AUC ' + Math.round(auc * 100) + '%';
  $('thresholdOut').textContent = p.t.toFixed(2);
  for(const el of document.querySelectorAll('input[type=range]'))
    el.style.setProperty('--fill', (el.value - el.min) / (el.max - el.min) * 100 + '%');
}

function doRefresh(){
  if(!booted) return;   // nothing is drawn or saved before the start-up state is in place
  const restoreThresholdFocus = document.activeElement?.closest?.('[data-drag="threshold"]') != null;
  const p = readParams();
  lastParams = p;
  syncOutputs(p);
  const C = themeColors();
  const {dots, counts} = classify(POP, p);
  lastCounts = counts;

  lastDistW = Math.max(distwrap.clientWidth || 900, 280);   // drawn at the container width, so authored px are displayed px on a phone too
  const distSvg = renderDistributions(p, C, {w: lastDistW, h: lastDistW < 520 ? 210 : 270});
  distPaint(distSvg, REVEAL); lastDistSvg = distSvg;   // curves draw on first load; later renders just swap
  if(restoreThresholdFocus) distwrap.querySelector('[data-drag="threshold"]')?.focus({preventScroll: true});

  const v = verdicts(p);
  const boxHtml = renderBox(v.rates);
  if(boxHtml !== lastBoxHtml){ $('boxwrap').innerHTML = boxHtml; lastBoxHtml = boxHtml; }
  paintVerdict($('verdictAlarm'), v.alarm, v.alarmFig);
  $('verdictMiss').textContent = v.miss;

  // build layout + draw the settled frame immediately (numbers never wait on animation)
  const g = $('gate'), dpr = devicePixelRatio || 1, w = $('gatewrap').clientWidth || 640, pitch = w < 480 ? 10 : 15;
  lastLayout = layoutFlow(dots, [{split: d => d.alarm}], {w, pitch});
  lastLayout.dotR = pitch < 15 ? 3 : 4.25;
  const pxW = Math.round(w * dpr), pxH = Math.round(lastLayout.h * dpr);
  if(g.width !== pxW || g.height !== pxH){ g.width = pxW; g.height = pxH; g.style.height = lastLayout.h + 'px'; }
  const binsHtml = renderBins(counts);
  if(binsHtml !== lastBinsHtml){ $('bins').innerHTML = binsHtml; lastBinsHtml = binsHtml; }
  [...$('bins').children].forEach((el, k) => { el.style.top = lastLayout.bins[k].y + 'px'; });
  driver.draw(lastLayout, dotColors(C), 1);

  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => { if(claimed) return writeState({c: [claimed.sens, claimed.spec]}); writeState({}); }, 400);
}
let animateAfterRefresh = false;
const refresh = rafBatched(() => {
  doRefresh();
  if(animateAfterRefresh){ animateAfterRefresh = false; animateGate(); }
});
function refreshThenAnimate(){ animateAfterRefresh = true; refresh(); }

function dotColors(C){ return {real: C.accent, falseAlarm: C.ink, benign: C.muted}; }

/* the flight: dots animate start → bins once, then settle. Reduced motion = the
   settled frame only. Debounced off slider input so a drag doesn't re-fly each tick. */
let animRaf = 0;
function animateGate(){
  cancelAnimationFrame(animRaf);
  if(!lastLayout) return;
  const C = dotColors(themeColors());
  const note = $('animnote');
  if(reducedMotion.matches){ note.textContent = 'Motion is off. The final layout is shown.'; driver.draw(lastLayout, C, 1); return; }
  note.textContent = '';
  const t0 = performance.now(), dur = 850;
  const loop = now => {
    const progress = Math.min(1, (now - t0) / dur);
    driver.draw(lastLayout, C, progress);
    if(progress < 1) animRaf = requestAnimationFrame(loop);
  };
  animRaf = requestAnimationFrame(loop);
}
const scheduleAnim = debounced(animateGate, 250);

function writeState(extra){
  const p = lastParams || readParams();
  writeHashState({b: +$('baseRate').value, d: p.dprime, t: p.t, ...extra});
}

/* ---------- controls ---------- */
for(const id of ['baseRate', 'dprime', 'threshold'])
  $(id).addEventListener('input', () => {
    if(id !== 'baseRate') clearClaim();
    setPresetSelection(null); refresh(); scheduleAnim();
  });

$('presets').addEventListener('click', e => {
  const b = e.target.closest('.chip[data-preset]');
  if(!b) return;
  applyPreset(PRESETS[b.dataset.preset]);
  setPresetSelection(b);
  refreshThenAnimate();
});

function setPresetSelection(selected){
  for(const chip of $('presets').querySelectorAll('.chip[data-preset]')){
    const on = chip === selected;
    chip.classList.toggle('on', on);
    chip.setAttribute('aria-pressed', String(on));
  }
}

function applyPreset(p){
  $('baseRate').value = Math.log10(p.b);
  if(p.claim){ const {dprime, t} = fromClaim(p.claim[0], p.claim[1]); setDT(dprime, t); setClaim(p.claim[0], p.claim[1]); }
  else { setDT(p.d, p.t); clearClaim(); }
}
function setDT(d, t){ $('dprime').value = Math.max(0, Math.min(LIMITS.dprime, d)); $('threshold').value = Math.max(-3, Math.min(6, t)); }

/* ---------- claim pin ---------- */
function setClaim(sens, spec){
  claimed = {sens, spec};
  const chip = $('claimChip');
  chip.hidden = false;
  chip.textContent = 'Claim ' + Math.round(sens * 100) + '% / ' + Math.round(spec * 100) + '%';
}
function clearClaim(){ claimed = null; $('claimChip').hidden = true; }

$('claimBtn').addEventListener('click', openClaim);
$('claimCancel').addEventListener('click', () => closeClaim());
$('claimApply').addEventListener('click', () => {
  const sens = clampPct(+$('claimSens').value), spec = clampPct(+$('claimSpec').value);
  const {dprime, t} = fromClaim(sens, spec);
  setDT(dprime, t); setClaim(sens, spec);
  setPresetSelection(null);
  closeClaim(); refreshThenAnimate();
});
function clampPct(v){ return Math.max(0.01, Math.min(0.999, (isFinite(v) ? v : 99) / 100)); }
let claimReturnFocus = null, claimTrapWired = false;
function openClaim(){
  claimReturnFocus = document.activeElement;
  $('claimPop').hidden = false;
  $('claimBtn').setAttribute('aria-expanded', 'true');
  /* claimPop is a static, always-present element (toggled via hidden, never
     recreated) unlike edit-in-place's ad-hoc popovers — so the trap wires
     once, not on every open (each call would stack another keydown listener).
     trapPopoverFocus's own auto-focus lands on the first BUTTON (Cancel); the
     explicit .focus() below always runs after and wins, on every open. */
  if(!claimTrapWired){ trapPopoverFocus($('claimPop'), () => closeClaim()); claimTrapWired = true; }
  $('claimSens').focus();
}
function closeClaim({restoreFocus = true} = {}){
  if($('claimPop').hidden) return;
  $('claimPop').hidden = true;
  $('claimBtn').setAttribute('aria-expanded', 'false');
  const target = claimReturnFocus?.isConnected ? claimReturnFocus : $('claimBtn');
  claimReturnFocus = null;
  if(restoreFocus) target.focus({preventScroll: true});
}
document.addEventListener('pointerdown', e => {
  if(!$('claimPop').hidden && !$('claimPop').contains(e.target) && e.target !== $('claimBtn'))
    closeClaim({restoreFocus: false});
}, true);

/* ---------- threshold drag on the plot ---------- */
const distwrap = $('distwrap');
let dragPointerId = null;
function tAtClientX(clientX){
  const svg = distwrap.querySelector('svg');
  if(!svg) return null;
  const r = svg.getBoundingClientRect();
  return tFromSvgX((clientX - r.left) / r.width * lastDistW, lastDistW);
}
distwrap.addEventListener('pointerdown', e => {
  if(!e.target.closest('[data-drag]') || dragPointerId != null) return;
  dragPointerId = e.pointerId; distwrap.setPointerCapture(e.pointerId);
  moveThreshold(e.clientX);
});
distwrap.addEventListener('pointermove', e => {
  if(e.pointerId === dragPointerId) moveThreshold(e.clientX);
});
distwrap.addEventListener('pointerup', e => finishThresholdDrag(e.pointerId));
distwrap.addEventListener('pointercancel', e => finishThresholdDrag(e.pointerId));
distwrap.addEventListener('lostpointercapture', e => finishThresholdDrag(e.pointerId, false));
function finishThresholdDrag(pointerId, release = true){
  if(!dragEndsForPointer(dragPointerId, pointerId)) return;
  dragPointerId = null;
  if(release && distwrap.hasPointerCapture(pointerId)) distwrap.releasePointerCapture(pointerId);
  refreshThenAnimate();
}
function moveThreshold(clientX){
  const t = tAtClientX(clientX);
  if(t == null) return;
  $('threshold').value = t; clearClaim(); setPresetSelection(null); refresh();
}
/* keyboard on the handle (delegated — the handle re-renders each refresh) */
distwrap.addEventListener('keydown', e => {
  if(!e.target.closest('[data-drag]')) return;
  const next = adjustThreshold(+$('threshold').value, e.key, e.shiftKey);
  if(next == null) return;
  e.preventDefault();
  $('threshold').value = next;
  clearClaim(); setPresetSelection(null); refresh(); scheduleAnim();
});

/* ---------- exports ---------- */
const modelHref = () => location.origin + location.pathname + '#' + btoa(JSON.stringify({b: +$('baseRate').value, d: lastParams.dprime, t: lastParams.t, ...(claimed ? {c: [claimed.sens, claimed.spec]} : {})}));
const slug = () => 'alarm-b' + (lastParams ? Math.round(lastParams.baseRate * 1000) : 'x');
wireExports({buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  print: true,
  getSvg: () => lastParams && houseFontReady() ? embedHouseFont(renderArtefact(lastParams, lastCounts, verdicts(lastParams), themeColors(), modelHref(), 'native')) : null, slug});
visualType({setFaces, redraw: () => { lastDistSvg = lastBoxHtml = lastBinsHtml = ''; if(booted) doRefresh(); }});
loadHouseFont().then(() => { useHouseLive(); lastDistSvg = ''; lastBoxHtml = ''; if(booted) doRefresh(); }, () => {
  const line = $('exportstatus');
  line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
});
$('copydoc').addEventListener('click', async () => {
  if(!lastCounts) return;
  const md = markdown(lastParams, lastCounts, verdicts(lastParams), modelHref());
  try{ await navigator.clipboard.writeText(md); flash('copydoc', 'Copied'); }
  catch(e){ prompt('Copy this text:', md); }
});
$('replay').addEventListener('click', animateGate);
function flash(id, msg){ const b = $(id), was = b.textContent; b.textContent = msg; setTimeout(() => { b.textContent = was; }, 1500); }

/* ---------- boot ---------- */
(async function boot(){
wireCopyVerdict($('verdict'));
wireCopyVerdict($('verdictAlarm'));
  const h = await readHashState();
  if(h && isFinite(+h.b)){
    $('baseRate').value = Math.max(-3, Math.min(-0.30103, +h.b));
    if(isFinite(+h.d)) $('dprime').value = Math.max(0, Math.min(LIMITS.dprime, +h.d));
    if(isFinite(+h.t)) $('threshold').value = Math.max(-3, Math.min(6, +h.t));
    if(Array.isArray(h.c) && h.c.length === 2) setClaim(+h.c[0], +h.c[1]);
  }
  setPresetSelection(null);
  await houseFontOrTimeout(300);
  booted = true;
  onThemeChange(() => { lastDistSvg = ''; lastBoxHtml = ''; refreshThenAnimate(); });
  reducedMotion.addEventListener('change', animateGate);
  addEventListener('resize', rafBatched(() => refresh()));
  doRefresh();
  document.querySelector('main').removeAttribute('data-boot');
  animateGate();
})();

mountRecentSave({getState:()=>{const p=readParams();return {b:+$('baseRate').value,d:p.dprime,t:p.t,...(claimed?{c:[claimed.sens,claimed.spec]}:{})};}});
