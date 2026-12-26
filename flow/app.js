import {visualPaint as themeColors} from '../assets/visual-paint.js';
import {visualType} from '../assets/tool-visual-type.js';
import {setFaces} from './face.js';
import {mountRecentSave} from '../assets/recent-work.js';
/* DOM shell: sliders → sim → readout + canvas strip. Engine and readout are pure. */
import {simulate, WEEK} from './engine.js';
import {createAnalysis} from './analysis.js';
import {batchEconomics} from './economics.js';
import {expediteSensitivity} from './expedite.js';
import {diceGame} from './dice.js';
import {renderReadout, renderBatch, renderTriage, renderExpedite, renderDice, markdownSummary, readoutVerdictParts} from './render.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {keepView, lastView} from '../assets/last-view.js';
import {measure, onThemeChange} from '../assets/app-common.js';
import {wireExports, announceExport, flashButton} from '../assets/exports.js';
import {copyMarkdown} from '../assets/markdown-copy.js';
import {mountMotion} from '../assets/motion.js';
import {REVEAL} from './motion-spec.js';
import {rafBatched} from '../assets/schedule.js';
import {wireCopyTap} from '../assets/verdict.js';
import {queueMotionAllowed, queueTime, flowHashState} from './motion-runtime.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {SANS, MONO_FONT, useHouseLive} from './face.js';

const $ = id => document.getElementById(id);
const NO_LIMIT = 40;                       // the slider's top position (21) means "no limit"
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const readoutPaint = mountMotion($('verdictwrap'));   // reveal: the wait-time curve draws on first load
wireCopyTap($('verdictwrap'), () => lastResult ? readoutVerdictParts(lastResult).line : '');
const lensTabs = [...document.querySelectorAll('[data-flow-lens]')];
const lensPanels = new Map(lensTabs.map(tab => [tab.dataset.flowLens, $(tab.getAttribute('aria-controls'))]));
let activeLens = 'triage';

function selectLens(next, focus = false){
  activeLens = next;
  keepView(next);
  refresh();
  for(const tab of lensTabs){
    const selected = tab.dataset.flowLens === next;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    lensPanels.get(tab.dataset.flowLens).hidden = !selected;
    if(selected && focus) tab.focus({preventScroll: true});
  }
}
lensTabs.forEach(tab => tab.addEventListener('click', () => selectLens(tab.dataset.flowLens)));
$('lens-chooser').addEventListener('keydown', e => {
  if(!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const from = lensTabs.findIndex(tab => tab.dataset.flowLens === activeLens);
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? lensTabs.length - 1
    : (from + (e.key === 'ArrowRight' ? 1 : -1) + lensTabs.length) % lensTabs.length;
  selectLens(lensTabs[to].dataset.flowLens, true);
});


const PRESETS = {
  overloaded: {demand: 6, size: 4, team: 4, wip: 12, v: 'high'},
  nolimit:    {demand: 4, size: 4, team: 4, wip: 21, v: 'med'},
  healthy:    {demand: 3, size: 4, team: 4, wip: 4,  v: 'med'},
};

let variability = 'high';
let booted = false, hashTimer = null, diceSeed = 0xD1CE;
let lastResult = null, lastSweep = null;
const refresh = rafBatched(doRefresh);
const analysis = createAnalysis({
  refresh,
  spawn({message, failure}){
    const worker = new Worker(new URL('./sim-worker.js', import.meta.url), {type: 'module'});
    worker.onmessage = ({data}) => message(data);
    worker.onerror = worker.onmessageerror = failure;
    return worker;
  },
});

// One entry per calculation. Resizing, changing palette or adjusting a
// different lens must not replay the queue or run an unchanged simulation.
function memo(fn){
  let key, value;
  return (...inputs) => {
    const next = JSON.stringify(inputs);
    if(key !== next){ value = fn(...inputs); key = next; }
    return value;
  };
}
const queue = memo(simulate), batch = memo(batchEconomics);
const priority = memo(expediteSensitivity), dice = memo(diceGame);

function params(){
  const wipPos = +$('wip').value;
  return {
    demandPerWeek: +$('demand').value,
    itemDays: +$('size').value,
    team: +$('team').value,
    wipLimit: wipPos >= 21 ? NO_LIMIT : wipPos,
    cov: variability,
  };
}

function econParams(){
  return {
    demandPerWeek: +$('demand').value,
    transactionCost: +$('tcost').value,
    holdCostPerItemWeek: +$('hcost').value,
    currentBatch: +$('batch').value,
    maxBatch: 30,
  };
}

function coreTransfer(result, p, knee){
  if(!result.stable && p.demandPerWeek * p.itemDays < p.team * WEEK)
    return 'Next experiment: raise the WIP limit to ' + knee + '. The team can keep up with demand, but a limit of ' + p.wipLimit + ' stops it.';
  if(!result.stable)
    return 'Next experiment: lower intake below about ' + result.throughputPerWeek.toFixed(1) +
      ' items/week. Do this before you change the WIP limit. The queue grows faster than the team finishes items.';
  if(p.wipLimit === knee)
    return 'Next experiment: hold WIP at ' + knee + ' and make one item smaller. Compare the waiting time before you add people.';
  return 'Next experiment: keep demand steady and move WIP toward ' + knee +
    '. Compare the waiting time with this run before you change the team size.';
}

function syncOutputs(){
  const p = params();
  $('demandout').textContent = p.demandPerWeek + '/week';
  $('sizeout').textContent = p.itemDays + (p.itemDays === 1 ? ' day' : ' days');
  $('teamout').textContent = p.team + (p.team === 1 ? ' person' : ' people');
  $('wipout').textContent = p.wipLimit >= NO_LIMIT ? 'no limit' : String(p.wipLimit);
  $('varout').textContent = {low: 'low', med: 'medium', high: 'high'}[variability];
  $('tcostout').textContent = '£' + (+$('tcost').value).toLocaleString('en-GB') + '/release';
  $('hcostout').textContent = '£' + (+$('hcost').value).toLocaleString('en-GB') + '/item·week';
  $('batchout').textContent = $('batch').value + ($('batch').value === '1' ? ' item' : ' items');
  $('backlogout').textContent = $('backlog').value === '0' ? 'none' : $('backlog').value + ' items';
  $('expediteout').textContent = (+$('expedite').value).toFixed(2).replace(/\.00$/, '') + '/week';
  $('diceDaysout').textContent = $('diceDays').value + ' days';
  for(const el of document.querySelectorAll('input[type=range]')){
    const f = (el.value - el.min) / (el.max - el.min) * 100;
    el.style.setProperty('--fill', f + '%');
  }
}

function snapshot(lens, inline = false){
  const p = params();
  const data = {p, result: queue(p, {trace: !reducedMotion.matches})};
  const all = lens === 'all';
  if(all || !inline || lens === 'core' || lens === 'triage'){
    data.initialBacklog = all || lens === 'triage' ? +$('backlog').value : null;
    Object.assign(data, analysis(p, data.initialBacklog, inline));
  }
  if(all || lens === 'batch'){
    data.costs = econParams();
    data.econ = batch(data.costs);
  }
  if(all || lens === 'expedite') data.expedite = priority(p, {expeditePerWeek: +$('expedite').value});
  if(all || lens === 'dice') data.dice = dice({days: +$('diceDays').value, seed: diceSeed});
  return data;
}

function available(id, value, failed){
  const wrap = $(id + 'wrap'), status = $(id + '-status');
  wrap.inert = !value;  // reserve the chart's height, hide old figures and stop stale copies
  wrap.setAttribute('aria-busy', String(!value && !failed));
  const text = value ? '' : failed ? 'Calculation failed. Change an input to try again.' : 'Calculating…';
  if(status.textContent !== text) status.textContent = text;
  return !!value;
}

const charts = new Map();
function paintLens(svg){
  if(charts.get(activeLens) === svg) return;
  $(activeLens + 'wrap').innerHTML = svg;
  charts.set(activeLens, svg);
}

function doRefresh(){
  if(!booted) return;
  const {p, result, sweep, knee: lastKnee, triage, initialBacklog, failed, costs, econ, expedite, dice} = snapshot(activeLens);
  if(result !== lastResult){
    lastResult = result;
    const {fig, line} = readoutVerdictParts(result);
    const figure = document.createElement('strong');
    figure.textContent = fig;
    const at = line.indexOf(fig);
    // "4 days" stays on one line
    const whole = text => text.split(/(\d[\d.,]* [a-z]+)/).map((part, n) =>
      n % 2 ? Object.assign(document.createElement('span'), {textContent: part}) : part);
    $('quick-result').replaceChildren(...whole(line.slice(0, at)), figure, ...whole(line.slice(at + fig.length)));
    restartAnim(result);
  }
  const ctx = {colors: themeColors(), measure};
  const width = Math.min(1040, $('verdictwrap').clientWidth || 860), lensCtx = {...ctx, width: Math.min(1040, $(activeLens + 'wrap')?.clientWidth || width)};
  /* The figures and the distribution are ready at once, so they follow the slider. Only the slower comparison of
     limits waits, and nothing can be copied until it matches. */
  const ready = available('verdict', sweep, failed);
  if(ready) lastSweep = {sweep, knee: lastKnee};
  $('verdictwrap').classList.toggle('settling', !ready && !failed && !!lastSweep);
  if(ready || !failed && lastSweep){
    const svg = renderReadout(result, lastSweep.sweep, lastSweep.knee, p, {...ctx, settling: !ready, copyTap: true, saidAbove: getComputedStyle($('quick-result')).display !== 'none', width});
    if(readoutPaint(svg, REVEAL) && ready) $('core-transfer').textContent = coreTransfer(result, p, lastKnee);
  }
  if(ready || failed) document.querySelector('main').removeAttribute('data-boot');
  if(activeLens === 'triage' && available('triage', triage, failed))
    paintLens(renderTriage(triage, p, initialBacklog, lensCtx));
  if(econ) paintLens(renderBatch(econ, costs, lensCtx));
  if(expedite) paintLens(renderExpedite(expedite, lensCtx));
  if(dice) paintLens(renderDice(dice, lensCtx));
}
function liveFlowState(){
  return flowHashState(params(), {wip: $('wip').value, transactionCost: $('tcost').value,
    holdCost: $('hcost').value, batch: $('batch').value, backlog: $('backlog').value,
    expedite: $('expedite').value, diceDays: $('diceDays').value, diceSeed});
}
function schedule(){
  syncOutputs();
  refresh();
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => writeHashState(liveFlowState()), 400);
}

/* ---------- controls ---------- */
for(const id of ['demand', 'size', 'team', 'wip', 'tcost', 'hcost', 'batch', 'backlog', 'expedite', 'diceDays'])
  $(id).addEventListener('input', () => { clearPresetSelection(); schedule(); });
/* the radiogroup's buttons carry real radio state — class alone is invisible
   to a screen reader (merit-order's pattern) */
const varButtons = [...$('variability').children];
const presetButtons = [...$('presets').querySelectorAll('.chip')];
varButtons.forEach(b => b.setAttribute('role', 'radio'));
function clearPresetSelection(){
  for(const b of presetButtons){ b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }
}
for(const b of presetButtons) b.setAttribute('aria-pressed', String(b.classList.contains('on')));
function syncVariability(){
  for(const b of varButtons){
    const active = b.dataset.v === variability;
    b.classList.toggle('on', active);
    b.setAttribute('aria-checked', String(active));
  }
}
syncVariability();
$('variability').addEventListener('click', e => {
  const b = e.target.closest('button');
  if(!b) return;
  clearPresetSelection();
  variability = b.dataset.v;
  syncVariability();
  schedule();
});
$('presets').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if(!b) return;
  const p = PRESETS[b.dataset.preset];
  $('demand').value = p.demand; $('size').value = p.size; $('team').value = p.team; $('wip').value = p.wip;
  variability = p.v;
  syncVariability();
  for(const x of presetButtons){
    const selected = x === b;
    x.classList.toggle('on', selected);
    x.setAttribute('aria-pressed', String(selected));
  }
  schedule();
});

/* ---------- canvas strip ---------- */
/* Replays the trace's final window on a 12s loop. Items: backlog column →
   in-progress dots sliding left→right by work progress → done counter. */
const strip = $('strip');
let animState = null, animRaf = 0, animStart = 0;
let stripVisible = false;

function buildTimeline(events){
  const items = new Map();
  for(const e of events){
    const it = items.get(e.id) || {};
    if(e.kind === 'arrive') it.arrive = e.t;
    if(e.kind === 'start') it.start = e.t;
    if(e.kind === 'done') it.done = e.t;
    items.set(e.id, it);
  }
  return items;
}

function restartAnim(result){
  cancelAnimationFrame(animRaf);
  animRaf = 0;
  const note = $('animnote');
  if(reducedMotion.matches || !result.events){
    animState = null;
    note.textContent = 'Motion is off. Steady-state averages are shown.';
    $('cbacklog').textContent = !result.stable
      ? '+' + result.backlogSlopePerWeek.toFixed(1) + '/wk'
      : (result.utilisation > 0.95 ? '↑' : '~0');
    $('cwip').textContent = result.impliedWip.toFixed(1);
    $('cdone').textContent = result.throughputPerWeek.toFixed(1) + '/wk';
    drawFrame(null, 0);
    return;
  }
  const tEnd = result.events.length ? result.events[result.events.length - 1].t : 0;
  const windowDays = 18 * WEEK;
  animState = {items: buildTimeline(result.events), t0: Math.max(0, tEnd - windowDays), t1: tEnd};
  note.textContent = 'Last ' + Math.round(windowDays / WEEK) + ' simulated weeks. The replay pauses when off screen.';
  startAnim();
}

function canRunAnim(){
  return queueMotionAllowed({reduced: reducedMotion.matches, hidden: document.hidden,
    visible: stripVisible, hasEvents: !!animState});
}
function stopAnim(){
  if(animRaf) cancelAnimationFrame(animRaf);
  animRaf = 0;
}
function startAnim(){
  stopAnim();
  if(!animState) return;
  if(!canRunAnim()){
    // Keep a useful settled frame painted without paying for an unseen loop.
    if(!document.hidden) drawFrame(animState, animState.t1);
    return;
  }
  animStart = performance.now();
  const loop = now => {
    if(!canRunAnim()){ animRaf = 0; return; }
    drawFrame(animState, queueTime(now, animStart, animState));
    animRaf = requestAnimationFrame(loop);
  };
  animRaf = requestAnimationFrame(loop);
}

if(typeof IntersectionObserver !== 'undefined'){
  new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    const visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
    if(visible === stripVisible) return;
    stripVisible = visible;
    visible ? startAnim() : stopAnim();
  }, {threshold: [0, 0.15]}).observe(strip);
} else stripVisible = true;
document.addEventListener('visibilitychange', () => document.hidden ? stopAnim() : startAnim());

function drawFrame(state, tau){
  const C = themeColors();
  const dpr = devicePixelRatio || 1;
  const w = strip.clientWidth, h = 112;
  if(strip.width !== w * dpr){ strip.width = w * dpr; strip.height = h * dpr; }
  const g = strip.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const laneX = {backlog: 0,
    wip0: Math.max(84, w * 0.22), wip1: Math.min(w * 0.78, w - 58), done: w - 34};
  g.font = '400 12px ' + SANS;
  g.fillStyle = C.muted;
  g.fillText('Backlog', laneX.backlog, 12);
  if(state?.backlogNow > 24){
    const gap = g.measureText('Backlog ').width;
    g.font = '600 12px ' + MONO_FONT;
    g.fillText(String(state.backlogNow), laneX.backlog + gap, 12);
    g.font = '600 12px ' + SANS;
  }
  g.fillText('In progress →', laneX.wip0, 12);
  g.fillText('Done', laneX.done, 12);
  g.strokeStyle = C.border;
  for(const x of [laneX.wip0 - 8, laneX.wip1 + 8]){ g.beginPath(); g.moveTo(x + .5, 20); g.lineTo(x + .5, h - 12); g.stroke(); }
  if(!state){                       // reduced-motion static frame
    return;
  }
  let backlog = 0, done = 0;
  const active = [];
  for(const it of state.items.values()){
    if(it.arrive === undefined || it.arrive > tau) continue;
    if(it.done !== undefined && it.done <= tau){ if(it.done >= state.t0) done++; continue; }
    if(it.start === undefined || it.start > tau){ backlog++; continue; }
    const end = it.done !== undefined ? it.done : state.t1 + 1;
    active.push(Math.min(0.98, (tau - it.start) / Math.max(0.1, end - it.start)));
  }
  /* backlog: stacked dots (cap the drawing, show the number) */
  g.fillStyle = C.muted;
  const bShow = Math.min(backlog, 24);
  for(let i = 0; i < bShow; i++){
    const col = Math.floor(i / 12), row = i % 12;
    g.beginPath();
    g.arc(laneX.backlog + 5 + col * 16, 30 + row * 10, 4, 0, 7);
    g.fill();
  }
  state.backlogNow = backlog;   // next frame's header shows the count
  /* in progress: dots slide by progress, with progress ring */
  active.forEach((prog, i) => {
    const x = laneX.wip0 + prog * (laneX.wip1 - laneX.wip0);
    const y = 34 + (i % 9) * 12;
    g.fillStyle = C.accent;
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    g.strokeStyle = C.card; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke();
  });
  /* done: counter */
  g.fillStyle = C.ink;
  g.font = '700 22px ' + MONO_FONT;
  g.fillText(String(done), laneX.done, h / 2 + 6);
  $('cbacklog').textContent = backlog;
  $('cwip').textContent = active.length;
  $('cdone').textContent = done;
}

/* ---------- exports (shared wiring; one call per card) ---------- */
// Read the controls in the export gesture, even before the next animation
// frame. Only an uncached analysis required by this particular export blocks.
function ensureFresh(lens){
  if(!booted) return null;
  try{ return snapshot(lens, true); }
  catch{ announceExport('Calculation failed. Change an input and try again.'); return null; }
}

function wireCard(lens, draw, slug){
  const suffix = lens === 'core' ? '' : lens;
  let name;
  wireExports({
    buttons: {dlsvg: $('dl' + suffix + 'svg'), dlpng: $('dl' + suffix + 'png'), copypng: $('copy' + suffix + 'png')},
    print: lens === 'core',
    getSvg(){
      if(!houseFontReady()) return null;
      const data = ensureFresh(lens);
      if(!data) return null;
      name = 'flow-' + slug(data);
      return embedHouseFont(draw(data, {colors: themeColors(), measure, intent: 'native'}));
    },
    slug: () => name,
  });
}
wireCard('core', (d, c) => renderReadout(d.result, d.sweep, d.knee, d.p, c), d => d.p.demandPerWeek + 'w' + d.p.wipLimit);
wireCard('batch', (d, c) => renderBatch(d.econ, d.costs, c), d => 'batch-' + d.econ.optimum);
wireCard('triage', (d, c) => renderTriage(d.triage, d.p, d.initialBacklog, c), d => 'triage-' + d.initialBacklog);
wireCard('expedite', (d, c) => renderExpedite(d.expedite, c), d => 'expedite-' + d.expedite.requestedPerWeek);
wireCard('dice', (d, c) => renderDice(d.dice, c), d => 'dice-' + d.dice.days);

visualType({setFaces, redraw: () => { if(booted){ refresh(); drawFrame(animState, animState?.t1 || 0); } }});
loadHouseFont().then(() => {
  useHouseLive();
  if(booted) refresh();
}, () => {
  const line = $('exportstatus');
  line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
});
$('rolldice').addEventListener('click', () => { diceSeed = (diceSeed + 0x9E3779B9) >>> 0; schedule(); });
$('copydoc').addEventListener('click', () => {
  const d = ensureFresh('all');
  if(!d) return;
  copyMarkdown({state: liveFlowState(), say: announceExport,
    copied: () => flashButton($('copydoc'), 'Copied'),
    render: href => markdownSummary(d.result, d.sweep, d.knee, d.p, d, href)});
});

/* ---------- boot ---------- */
(async function boot(){
  const h = await readHashState();
  if(h && isFinite(+h.d)){
    $('demand').value = +h.d; $('size').value = +h.s || 4; $('team').value = +h.t || 4;
    $('wip').value = +h.w || 4;
    if(['low', 'med', 'high'].includes(h.v)) variability = h.v;
    syncVariability();
    if(isFinite(+h.tc) && +h.tc) $('tcost').value = +h.tc;
    if(isFinite(+h.hc) && +h.hc) $('hcost').value = +h.hc;
    if(isFinite(+h.b) && +h.b) $('batch').value = +h.b;
    if(isFinite(+h.q)) $('backlog').value = +h.q;
    if(isFinite(+h.e)) $('expedite').value = +h.e;
    if(isFinite(+h.dd)) $('diceDays').value = +h.dd;
    if(isFinite(+h.ds)) diceSeed = +h.ds;
  }
  onThemeChange(() => { refresh(); drawFrame(animState, animState?.t1 || 0); });
  reducedMotion.addEventListener('change', refresh);
  syncOutputs();
  await houseFontOrTimeout(300);
  const lens = lastView([...lensPanels.keys()]);
  if(lens) selectLens(lens);
  booted = true;
  // a resize fires many events per drag of the browser edge; coalesce to one redraw/frame
  addEventListener('resize', rafBatched(() => { if(lastResult){ refresh(); drawFrame(animState, animState ? animState.t1 : 0); } }));
  schedule();
})();

mountRecentSave({getState:liveFlowState,note:'Saves the model settings. Animations restart when opened.'});
