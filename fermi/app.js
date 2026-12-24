import {visualPaint as sharedThemeColors} from '../assets/visual-paint.js';
import {visualType} from '../assets/tool-visual-type.js';
import {setFaces} from './face.js';
/* Formula parsing + Monte Carlo + sensitivity live in ./engine.js (pure, tested);
   this script owns the DOM. */
import {parseNum, tokenize, parse, collectVars, evalNode,
  distMedian, effDist, logLaw, Z90, summariseEstimate, divisorCrossings, compareEstimates, computeSensitivity, traceDraws, ratioStr, fmt} from './engine.js';
import {readHashState, writeHashState, encodeHash} from '../assets/series.js';
import {renderDriverTree} from './render-driver.js';
import {SANS, MONO_FONT, useHouseLive} from './face.js';
import './face-house.js';
import {loadHouseFont, houseFontReady, embedHouseFont} from '../assets/house-font.js';
import {histLayout} from './histlayout.js';
import {mountPour, pourVerdict} from './pour.js';
import {confess, asciiNum, CAP} from './solve.js';
import {SEEDS, N, POUR_GRAINS, CF_SEED, CF_N} from './seeds.js';
import {stretchLabel, shapeLabel, leverHint, leverLine, verdictSentence, divisorCaution, cautionLines, p50Name, probText, evenOdds, invalidNote,
  unmeasuredNote, underflowNote, arithmeticSentence, waitingMessage, suffixWarnings, distOverrideNotes,
  estimateMethod, rangeAria, nothingPlausible, cashflowMethod, linkLine, pctProb, comparePct, compareSentence, COMPARE_NOTE} from './words.js';
import {simulateCashflow, linkReading, linkOf} from './cashflow.js';
import {renderCashflow, cashflowMarkdown} from './render-cashflow.js';
import {measure, download, onThemeChange} from '../assets/app-common.js';
import {wireExports, flashButton} from '../assets/exports.js';
import {wirePrintArtefact} from '../assets/print-artefact.js';
import {renderResultCard, placeLabels, RESULT_CW} from './result-card.js';
import {estimateMarkdown} from './md.js';
import {offer as provide} from '../assets/recent-ui.js';
import {autoloadExample, shouldPersist} from '../assets/mobile.js';
import {rafBatched, debounced} from '../assets/schedule.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {effectiveHorizon, cashflowHashState, cashflowTailNote, parseCashflowInputs, periodsFromLink} from './interactions.js';
import {packScen as packEstimateScenario, unpackScen as unpackEstimateScenario,
  normalizeReceipt, receiptLabel, formulaReplaced} from './state.js';
import {mountModelLink} from '../assets/model-link.js';
import {targetHashState, validHandoffMeta} from '../assets/handoff.js';

/* the same gate assets/motion.js uses (reduced motion, or a hidden tab); that module is 14k and Fermi needs only the gate */
const motionStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;

/* ---------- examples ---------- */
const EXAMPLES = [
  {name:'Piano tuners in Chicago', q:'How many piano tuners does Chicago need?', u:'tuners',
   f:'households * share_with_piano * tunings_per_year / (tunings_per_day * working_days)',
   v:{households:['3M','4M'], share_with_piano:['0.02','0.08'], tunings_per_year:['0.5','2'],
      tunings_per_day:['2','5'], working_days:['220','260']}},
  {name:'Weekly meeting, annual cost', q:'What does this weekly meeting cost per year?', u:'£ per year',
   f:'attendees * hourly_cost * meeting_hours * weeks_per_year',
   v:{attendees:['6','10'], hourly_cost:['60','120'], meeting_hours:['0.75','1.5'], weeks_per_year:['44','48']}},
  {name:'New feature revenue', q:'What annual revenue could one month’s new customers bring?', u:'£ per year',
   f:'monthly_visitors * signup_rate * paid_conversion * annual_price',
   v:{monthly_visitors:['80k','200k'], signup_rate:['0.02','0.06'], paid_conversion:['0.05','0.15'], annual_price:['90','140']}},
  {name:'Availability chain', q:'What fraction of time is the whole service available?', u:'fraction of time (0–1)',
   f:'app_up * db_up * network_up * api_up',
   v:{app_up:['0.97','0.999'], db_up:['0.98','0.9995'], network_up:['0.99','0.9999'], api_up:['0.95','0.999']}},
  {name:'Cadence economics', q:'What does decision-making cost per quarter?', u:'£ per quarter',
   f:'decisions_per_quarter * hours_per_decision * people_in_room * hourly_cost',
   v:{decisions_per_quarter:['12','30'], hours_per_decision:['1','4'], people_in_room:['4','9'], hourly_cost:['60','120']}},
];

/* ---------- state ---------- */
const varState = new Map();           // name -> {lo:'', hi:''}
let last = null;                      // latest run: {varNames, valid, sorted, p10, p50, p90, sens, invalid}
let threshStr = '';                   // threshold input, as typed
let threshHandle = null;              // {x,y} of the draggable threshold grab tab (set in drawHist), for hit-testing
let curLayout = null;                 // the live histLayout (px/inv) so a drag can map clientX -> value
let draggingHandle = false;           // suppresses click-to-set + hover tooltip during a threshold drag
let confessSnapshot = null;           // pre-Adopt varState snapshot for the one-shot Undo
const $ = id => document.getElementById(id);
const estimateExampleButtons = [], cashflowExampleButtons = [];
let inboundHandoff = null;
let pageMode = 'est';
let authorOpen = false;
let reviewSelection = null;

function cfTitle(){ return 'Discounted cashflow over ' + cf.horizon + ' ' + (cf.grain === 'year' ? 'years' : 'months'); }   // the cashflow model's title: the page's own model line, also the export's
function updateModelTrace(){
  const estimate = pageMode === 'est';
  const formula = ($('formula').value || '').trim();
  $('modeltrace').textContent = estimate
    ? (formula || 'Formula not yet set')
    : cfTitle();
  $('modelmeta').textContent = estimate
    ? (last ? last.varNames.length + ' ranged input' + (last.varNames.length === 1 ? '' : 's') +
        ' · ' + compactReceiptSummary(last.varNames) : 'Each range is a 90% interval.')
    : 'Each period has a 90% range for its net cashflow.';
  $('editmodel').textContent = estimate ? 'Edit formula & ranges' : 'Edit cashflows & assumptions';
  $('returntoreview').textContent = estimate ? 'Back to estimate' : 'Back to cashflow';
}

function setAuthorOpen(open, {focus = false} = {}){
  if(open) clearReviewSelection();
  authorOpen = open;
  $('modelsource').hidden = !open;
  $('fermisheet').classList.toggle('is-authoring', open);
  if(!open){
    if(focus) $('editmodel').focus();
    return;
  }
  if(focus) requestAnimationFrame(() => {
    const target = pageMode === 'est' ? $('formula') : document.querySelector('#cfrows input');
    target?.focus();
  });
}

function reviewDetail(){
  const title = $('resultreviewtitle'), body = $('resultreviewbody'), facts = $('resultreviewfacts');
  if($('results').classList.contains('is-stale')){
    /* the facts stay while the estimate catches up: the panel keeps its height */
    title.textContent = timer ? 'Updating estimate' : 'Estimate needs attention';   // the body and facts stay: the panel keeps its height, and the status line says the rest
    return;
  }
  facts.replaceChildren();
  if(!last){
    title.textContent = 'Model basis';
    body.textContent = 'Choose P10, P50 or P90 to see one point of the distribution. The answer is the whole shape, not one value.';
    return;
  }
  const selected = reviewSelection;
  const values = {p10:last.p10, p50:last.p50, p90:last.p90};
  const names = {p10:'P10: low case', p50:'P50: ' + p50Name(!!last.caution.sentence), p90:'P90: high case'};
  const explanations = {
    p10:'9 in 10 runs give a value above this point.',
    p50:'Half of the runs give a value above this point and half give a value below it.',
    p90:'9 in 10 runs give a value below this point.',
  };
  title.textContent = selected ? names[selected] : 'Model basis';
  body.textContent = selected ? explanations[selected] :
    'Choose P10, P50 or P90 to see one point of the distribution. The answer is the whole shape, not one value.';
  const resultUnit = $('estimateunit').value.trim();
  const rows = selected ? [['Selected result', fmt(values[selected]) + (resultUnit ? ' ' + resultUnit : '')],
    ['P10 to P90', fmt(last.p10) + ' to ' + fmt(last.p90)], ['Input receipts', receiptSummary(last.varNames)]] :
    [['Spread', shown ? shown.spread.replace(/^Spread: /, '') : '—'], ['Input receipts', receiptSummary(last.varNames)], ['Runs', N.toLocaleString('en-GB') + ' runs, fixed seed']];
  for(const [label, value] of rows){
    const row = document.createElement('div'), term = document.createElement('dt'), description = document.createElement('dd');
    term.textContent = label; description.textContent = value; row.append(term, description); facts.appendChild(row);
  }
}

function clearReviewSelection({focus = false} = {}){
  const prior = reviewSelection;
  reviewSelection = null;
  for(const key of ['p10', 'p50', 'p90']) $('review' + key).setAttribute('aria-pressed', 'false');
  reviewDetail();
  if(focus && prior) $('review' + prior).focus();
}

function selectReviewResult(key, {focus = true} = {}){
  if(!last || $('results').classList.contains('is-stale')) return;
  reviewSelection = key;
  for(const candidate of ['p10', 'p50', 'p90']) $('review' + candidate).setAttribute('aria-pressed', String(candidate === key));
  reviewDetail();
  if(focus){
    $('resultreviewtitle').tabIndex = -1;
    $('resultreviewtitle').focus();
  }
}
function syncExampleButtons(buttons, selected = null){
  for(const b of buttons){
    const on = b.dataset.example === selected;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}

/* ---------- scenarios (A/B compare) ---------- */
let active = 'A';
let compareOn = false;
const scenStore = {A:null, B:null};   // snapshots of both scenarios
const lastBy = {A:null, B:null};      // computed results per scenario
function snapshot(){
  return {
    f: $('formula').value,
    question: $('estimatequestion').value, unit: $('estimateunit').value,
    vars: new Map([...varState].map(([k, s]) => [k, {...s}])),
    thresh: threshStr,
  };
}
/* a question/unit that arrived with the formula (example, template, link) goes when that formula is replaced; typed ones stay */
let arrival = null;
const formulaNames = src => { try{ return collectVars(parse(tokenize(src.trim())), []); }catch(e){ return null; } };
const markArrival = () => { arrival = {names: formulaNames($('formula').value) || [], q: 0, u: 0, t: 0}; };
function dropArrivedContext(){
  const names = arrival && formulaNames($('formula').value);
  if(!names || !formulaReplaced(arrival.names, names)) return;
  if(!arrival.q) $('estimatequestion').value = '';
  if(!arrival.u) $('estimateunit').value = '';
  if(!arrival.t){ threshStr = ''; $('tin').value = ''; }
  arrival = null;
}
function loadSnap(s){
  arrival = null;
  $('formula').value = s ? s.f : '';
  $('estimatequestion').value = s?.question || '';
  $('estimateunit').value = s?.unit || '';
  varState.clear();
  if(s) for(const [k, v] of s.vars) varState.set(k, {...v});
  threshStr = s ? s.thresh : '';
  $('tin').value = threshStr;
  varRowsSig = '';
}
function renderTabs(focusKey){
  const holder = $('scentabs');
  holder.textContent = '';
  const mk = (cls, text, key, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.dataset.key = key;
    if(text) b.textContent = text;
    b.addEventListener('click', fn);
    holder.appendChild(b);
    return b;
  };
  if(!compareOn){
    const b = mk('tab', '⇄ Compare variants', 'compare', enableCompare);
    b.setAttribute('aria-pressed', 'false');
  }else{
    for(const s of ['A', 'B']){
      const b = mk('tab' + (s === active ? ' on' : ''), '', s, () => switchTo(s));
      b.dataset.s = s;
      const dot = document.createElement('span'); dot.className = 'dot';
      b.append(dot, document.createTextNode(s));
      b.setAttribute('aria-label', 'Edit model variant ' + s);
      b.setAttribute('aria-pressed', String(s === active));
    }
    mk('tab', 'Stop comparing', 'stop', disableCompare);
  }
  /* a rebuilt tab is a new element: the control just used gets focus back (or its successor when it went away) */
  if(focusKey) holder.querySelector('[data-key="' + focusKey + '"]')?.focus({preventScroll: true});
}
function switchTo(s){
  if(s === active) return;
  scenStore[active] = snapshot();
  active = s;
  loadSnap(scenStore[s]);
  renderTabs(s);
  lint();
}
function enableCompare(){
  compareOn = true;
  scenStore[active] = snapshot();
  if(!scenStore.B) scenStore.B = snapshot();   // B starts as a copy of A: change one assumption
  if(active === 'A'){ active = 'B'; loadSnap(scenStore.B); }
  renderTabs(active);
  lint();
}
function disableCompare(){
  compareOn = false;
  scenStore.B = null;
  lastBy.B = null;
  if(active === 'B'){ active = 'A'; loadSnap(scenStore.A); }
  renderTabs('compare');
  lint();
}
/* full pipeline for the scenario not being edited (no DOM side effects) */
function computeScenario(snap, scen){
  if(!snap || !snap.f || !snap.f.trim()) return null;
  try{
    const ast = parse(tokenize(snap.f.trim()));
    const names = collectVars(ast, []);
    if(!names.length) return null;
    if(names.some(name => {
      const st = snap.vars.get(name);
      return st?.base?.kind === 'gauge' &&
        (st.base.status === 'needs-restatement' || st.base.status === 'not-used');
    })) return null;
    const ranges = Object.create(null), dists = Object.create(null);
    for(const n of names){
      const st = snap.vars.get(n);
      if(!st) return null;
      const lo = parseNum(st.lo), hi = parseNum(st.hi);
      if(!isFinite(lo) || !isFinite(hi)) return null;
      ranges[n] = [lo, hi]; dists[n] = st.dist;
    }
    const sum = summariseEstimate({ast, varNames: names, ranges, dists}, {seed: SEEDS[scen], n: N});
    if(sum.raw.length < N * 0.5) return null;
    sum.model = {ast, varNames: names, ranges, dists};
    sum.caution = divisorCaution(divisorCrossings(sum.model, {seed: SEEDS[scen]}));
    return sum;
  }catch(e){ return null; }
}
/* worked out once per pair of summaries: the page, the copy and the picture all read it */
let compared = {};
function comparison(){
  const {A, B} = lastBy;
  if(!compareOn || !A || !B) return null;
  if(compared.A !== A || compared.B !== B) compared = {A, B, result: compareEstimates(A.model, B.model, {seeds: SEEDS, n: N})};
  return compared.result;
}
function renderCompare(){
  const el = $('cmp');
  const c = comparison();
  if(!c){ el.style.display = 'none'; return; }
  el.style.display = 'flex';
  el.textContent = '';
  const mk = (cls, label, p50) => {
    const span = document.createElement('span');
    const sw = document.createElement('span'); sw.className = 'sw ' + cls;
    span.append(sw, document.createTextNode(label + ' P50 '));
    const b = document.createElement('b'); b.textContent = fmt(p50);
    span.appendChild(b);
    return span;
  };
  el.appendChild(mk('swA', 'A', lastBy.A.p50));
  el.appendChild(mk('swB', 'B', lastBy.B.p50));
  const pb = document.createElement('span');
  const pct = comparePct(c);
  if(pct){
    const b = document.createElement('b'); b.textContent = pct;
    pb.append('B exceeds A in ', b, ' of runs');
  }else pb.textContent = compareSentence(c);
  el.appendChild(pb);
  const note = document.createElement('span');
  note.className = 'note';
  note.textContent = COMPARE_NOTE + ' Chart ' + active +
    ' is filled and chart ' + (active === 'A' ? 'B' : 'A') + ' is outlined.';
  el.appendChild(note);
}
function threshValue(){
  if(!threshStr.trim()) return null;
  const t = parseNum(threshStr);
  return isFinite(t) ? t : null;
}
// pulled out of renderThresh() so renderResults()'s output-unchanged
// signature can read the same text without a second DOM write (batch 7)
function threshPctText(){
  const t = threshValue();
  if(!last || t === null) return '—';
  return probText(last, t);
}
function renderThresh(){ $('tout').textContent = threshPctText(); }

async function readHash(){
  try{
    const s = await readHashState();
    if(!s) return null;
    if(s.a && s.b && typeof s.a.f === 'string' && typeof s.b.f === 'string') return s;
    if(s.m === 'cf' && Array.isArray(s.p)) return s;
    if(typeof s.f !== 'string' || typeof s.v !== 'object') return null;
    return s;
  }catch(e){ return null; }
}
let currentVarNames = [];
function packScen(snap){
  return packEstimateScenario(snap);
}
function writeHash(){
  if(!shouldPersist()) return;   // an auto-loaded example must not rewrite the blank URL until first interaction
  scenStore[active] = snapshot();
  const state = compareOn
    ? {a: packScen(scenStore.A), b: packScen(scenStore.B), on: active}
    : packScen(scenStore.A);
  return writeHashState(targetHashState(state, inboundHandoff));
}
function flushEstimateHash(){ clearTimeout(hashTimer); return writeHash(); }

/* ---------- variable rows ---------- */
let varRowsSig = '';
const sparks = [];   // {canvas, name}
const receiptFingerprint = receipt => {
  const r = normalizeReceipt(receipt);
  return r ? JSON.stringify(r) : '';
};
function pendingGaugeNames(varNames = []){
  const used = new Set(varNames);
  return [...varState].filter(([name, st]) => st.base?.kind === 'gauge' &&
    (st.base.status === 'needs-restatement' || (st.base.status === 'not-used' && used.has(name)))).map(([name]) => name);
}
function setBase(name, base){
  const st = varState.get(name);
  if(!st) return;
  st.base = normalizeReceipt(base);
  varRowsSig = '';
}
function renderVarRows(varNames){
  $('vars').style.display = varNames.length ? 'block' : 'none';
  const sigNow = varNames.map(name => name + ':' + receiptFingerprint(varState.get(name)?.base)).join('|');
  if(sigNow === varRowsSig){ drawSparks(); return; }   // don't rebuild while typing
  varRowsSig = sigNow;
  sparks.length = 0;
  const holder = $('vrows');
  holder.textContent = '';
  for(const name of varNames){
    if(!varState.has(name)) varState.set(name, {lo:'', hi:'', dist:'auto', base:null});
    const st = varState.get(name);
    if(!st.dist) st.dist = 'auto';
    const row = document.createElement('div');
    row.className = 'vrow';
    const nm = document.createElement('div');
    nm.className = 'vname mono';
    nm.textContent = name;
    nm.title = name;
    const lo = document.createElement('input');
    lo.className = 'vlo';
    lo.value = st.lo; lo.placeholder = 'low';
    lo.setAttribute('aria-label', rangeAria(name, 'low', st.dist));
    const dash = document.createElement('div');
    dash.className = 'dash vdash'; dash.textContent = '–';
    const hi = document.createElement('input');
    hi.className = 'vhi';
    hi.value = st.hi; hi.placeholder = 'high';
    hi.setAttribute('aria-label', rangeAria(name, 'high', st.dist));
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', name + ' distribution');
    for(const [v, l] of [['auto','auto'],['logn','log-normal'],['norm','normal'],['uni','uniform']]){
      const o = document.createElement('option');
      o.value = v; o.textContent = l;
      sel.appendChild(o);
    }
    sel.value = st.dist;
    const base = normalizeReceipt(st.base);
    let source = null;
    if(base?.kind !== 'gauge'){
      source = document.createElement('select');
      source.className = 'vsource';
      source.setAttribute('aria-label', name + ' provenance receipt');
      const sourceOptions = [['', 'Stated here'], ['snapshot', 'Data snapshot'], ['person', "One person's estimate"]];
      for(const [value, label] of sourceOptions){
        const o = document.createElement('option'); o.value = value; o.textContent = label; source.appendChild(o);
      }
      source.value = base?.kind || '';
    }
    let receipt = null;
    if(base){
      receipt = document.createElement('div');
      receipt.className = 'vreceipt';
      receipt.textContent = receiptLabel(base);
    }
    let adopt = null, omit = null;
    if(base?.kind === 'gauge' && base.status === 'needs-restatement'){
      adopt = document.createElement('button'); adopt.className = 'adopt vadopt vadopt-adopt'; adopt.type = 'button';
      adopt.textContent = 'Use as my 90% range';
      adopt.setAttribute('aria-label', 'Adopt ' + name + ' as my 90% range');
      adopt.addEventListener('click', () => {
        setBase(name, {...base, status:'adopted'});
        lint();
      });
      omit = document.createElement('button'); omit.className = 'adopt vadopt vadopt-omit secondary'; omit.type = 'button';
      omit.textContent = 'Not using this input';
      omit.setAttribute('aria-label', 'Mark ' + name + ' as not used in this formula');
      omit.addEventListener('click', () => {
        setBase(name, {...base, status:'not-used'});
        lint();
      });
    }
    const spark = document.createElement('canvas');
    spark.className = 'spark';
    spark.setAttribute('aria-hidden', 'true');
    const restate = () => {
      if(st.base?.kind === 'gauge') setBase(name, null);
    };
    lo.addEventListener('input', () => { st.lo = lo.value; restate(); schedule(100); });
    hi.addEventListener('input', () => { st.hi = hi.value; restate(); schedule(100); });
    sel.addEventListener('change', () => {
      st.dist = sel.value;
      lo.setAttribute('aria-label', rangeAria(name, 'low', st.dist));
      hi.setAttribute('aria-label', rangeAria(name, 'high', st.dist));
      schedule(50);
    });
    if(source) source.addEventListener('change', () => {
      setBase(name, source.value ? {kind:source.value, label:source.value === 'snapshot' ? 'Author-declared data snapshot' : 'Author-declared estimate'} : null);
      lint();
    });
    row.append(nm, lo, dash, hi, sel, spark);
    if(source) row.appendChild(source);
    if(receipt) row.appendChild(receipt);
    if(adopt) row.appendChild(adopt);
    if(omit) row.appendChild(omit);
    holder.appendChild(row);
    sparks.push({canvas: spark, name});
  }
  drawSparks();
}

/* fitted-distribution sparklines */
function drawSparks(){
  const C = themeColors();
  for(const {canvas, name} of sparks){
    const st = varState.get(name);
    const w = 56, h = 26;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if(!st) continue;
    const a = parseNum(st.lo), b = parseNum(st.hi);
    if(!isFinite(a) || !isFinite(b)) continue;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const fill = (active === 'A') ? C.accent : C.accent2;
    if(lo === hi){
      ctx.strokeStyle = fill; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w/2, 4); ctx.lineTo(w/2, h-2); ctx.stroke();
      continue;
    }
    const d = effDist(st.dist, lo, hi);
    let x0, x1, pdf;
    if(d === 'uni'){
      const pad = (hi - lo) * .18;
      x0 = lo - pad; x1 = hi + pad;
      pdf = x => (x >= lo && x <= hi) ? 1 : 0;
    } else if(d === 'logn'){
      ({x0, x1, pdf} = logCurve(lo, hi));
    } else {
      const mu = (lo + hi) / 2, sg = (hi - lo) / (2 * Z90);
      x0 = mu - 3.2 * sg; x1 = mu + 3.2 * sg;
      pdf = x => Math.exp(-((x - mu) ** 2) / (2 * sg * sg));
    }
    const nP = 48, ys = [];
    let max = 0;
    for(let i = 0; i < nP; i++){
      const y = pdf(x0 + (x1 - x0) * i / (nP - 1));
      ys.push(y); if(y > max) max = y;
    }
    ctx.fillStyle = fill;
    ctx.globalAlpha = .5;
    ctx.beginPath();
    ctx.moveTo(0, h - 1);
    for(let i = 0; i < nP; i++) ctx.lineTo(i / (nP - 1) * w, h - 1 - (max ? ys[i] / max : 0) * (h - 6));
    ctx.lineTo(w, h - 1);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/* ---------- lint / compute ---------- */
let timer = null;
function schedule(ms){
  syncExampleButtons(estimateExampleButtons);
  clearTimeout(timer);
  setEstimateStatus('Updating estimate. The results on the page are out of date.');
  clearReviewSelection();
  timer = setTimeout(() => { timer = null; lint(); }, ms);
}
function ensureFreshEstimate(){
  if(!timer) return;
  clearTimeout(timer); timer = null;
  lint();
}

function setEstimateStatus(message = ''){
  const stale = !!message;
  $('estimate-status').textContent = message;
  $('estimate-status').hidden = !stale;
  $('results').classList.toggle('is-stale', stale);
  $('results').inert = stale;
  for(const control of $('results').querySelectorAll('#copy, #copydoc, #png, #distcopypng, #distsvg, #treepng, #treesvg, .vcopy')) control.disabled = stale;
  syncLive();
}
function showPlaceholder(msg){
  $('ph').textContent = msg;
  $('ph').style.display = 'block';
  $('results').style.display = 'none';
  $('results').classList.remove('is-stale');
  updateModelTrace();
}
function showError(msg){
  $('err').textContent = msg;
  $('err').style.display = 'block';
  // keep the last result on screen but ghost it — the error is the only current truth
  setEstimateStatus(msg + ' Edit the formula and ranges to correct the model.');
  reviewDetail();
  updateModelTrace();
}

function lint(){
  $('err').style.display = 'none';
  setEstimateStatus();
  const src = $('formula').value.trim();
  last = null;
  clearReviewSelection();
  // a recompute (any edit / scenario switch) invalidates a running pour + its verdict
  pour.stop(); pourVerdictText = ''; $('pourverdict').textContent = ''; $('replay').disabled = true;
  clearConfession();   // any recompute (edit / scenario switch) invalidates a shown confession
  lastBy[active] = null;
  if(!src){
    const incoming = pendingGaugeNames();
    renderVarRows(incoming);
    showPlaceholder(incoming.length
      ? 'These ranges came from the group, so they aren’t your own 90% ranges yet. Restate or adopt each one, then write the formula.'
      : 'Type a formula. Every name in it becomes an input, and each input needs a range. Make it a 90% interval: you think there’s a 90% chance that the true value is inside.');
    return;
  }
  let ast, toks;
  try{
    toks = tokenize(src);
    ast = parse(toks);
  }catch(e){
    showError('The formula cannot be read: ' + (e.msg || 'syntax error') + '.');
    return;
  }
  const varNames = collectVars(ast, []);
  currentVarNames = varNames;
  /* “Not using” is only a decision about the prior formula. Bringing that
     input back reopens its review; it can never authorise a later model. */
  for(const name of varNames){
    const st = varState.get(name);
    if(st?.base?.kind === 'gauge' && st.base.status === 'not-used'){
      st.base = {...st.base, status:'needs-restatement'};
      varRowsSig = '';
    }
  }
  renderVarRows([...new Set([...varNames, ...pendingGaugeNames()])]);
  if(!varNames.length){
    showPlaceholder(arithmeticSentence(evalNode(ast, {})));
    return;
  }
  const pending = pendingGaugeNames(varNames);
  if(pending.length){
    showPlaceholder('Review needed before the runs: ' + pending.join(', ') +
      '. A room range is a source. It is not your own 90% range. Use it as your 90% range or change the bounds.');
    writeHashSafe();
    return;
  }
  const missing = [], ranges = Object.create(null);     // no prototype: a variable may be called __proto__
  for(const name of varNames){
    const st = varState.get(name);
    const lo = parseNum(st.lo), hi = parseNum(st.hi);
    if(!isFinite(lo) || !isFinite(hi)) missing.push({name, lo: st.lo, hi: st.hi});
    else ranges[name] = [lo, hi];
  }
  if(missing.length){
    showPlaceholder(waitingMessage(missing));
    writeHashSafe();
    return;
  }

  /* Monte Carlo — reseed so identical models always give identical numbers */
  const dists = Object.create(null);
  for(const name of varNames) dists[name] = varState.get(name).dist;
  const main = summariseEstimate({ast, varNames, ranges, dists}, {seed: SEEDS[active], n: N});
  const sorted = main.sorted;
  if(sorted.length < N * 0.5){
    showPlaceholder('More than half of the runs gave invalid results (division by zero, or 0 to a negative power). Check the ranges that cross zero.');
    return;
  }
  const {p10, p50, p90, exact} = main;

  /* sensitivity as value of information — pure, in ./engine.js (pinned runs at 8k) */
  const {sens, fullRatio, unmeasured} = computeSensitivity({ast, varNames, ranges, dists},
    {seed: SEEDS[active], p10, p90, exact});

  const bases = Object.fromEntries(varNames.map(name => [name, normalizeReceipt(varState.get(name)?.base)]).filter(([, base]) => base));
  const rangeTexts = varNames.map(name => ({name, lo: varState.get(name).lo, hi: varState.get(name).hi}));
  const extraNotes = [...suffixWarnings({toks, ranges: rangeTexts, varNames}), ...distOverrideNotes(varNames, ranges, dists)];
  /* a divisor that takes both signs: the verdict gives way to a caution, or a note follows it (words.divisorCaution) */
  const caution = divisorCaution(divisorCrossings({ast, varNames, ranges, dists}, {seed: SEEDS[active]}));
  last = {ast, ranges, dists, bases, varNames, valid: sorted, sorted, exact, p10, p50, p90, sens, fullRatio, unmeasured,
    invalid: N - sorted.length, extraNotes, caution};
  // pour needs at least one ranged driver AND a finite all-medians point estimate to pour FROM
  // (e.g. a / b with b crossing 0 pins to a 0 divisor → no spout); disable with a reason, never a dead button.
  const meds = Object.create(null); for(const n of varNames){ const [lo, hi] = ranges[n]; meds[n] = lo === hi ? lo : distMedian(lo, hi, dists[n]); }
  const baseFinite = isFinite(evalNode(ast, meds));
  $('replay').disabled = !sens.length || !baseFinite;
  $('replay').title = (sens.length && !baseFinite) ? 'This model has no finite point estimate to start from.' : '';
  main.model = {ast, varNames, ranges, dists};
  lastBy[active] = main;
  if(compareOn){
    const other = active === 'A' ? 'B' : 'A';
    scenStore[active] = snapshot();
    lastBy[other] = computeScenario(scenStore[other], other);
  }
  renderResults();
  writeHashSafe();
}
let hashTimer = null;
function writeHashSafe(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 400); }

/* ---------- the phone readout ---------- */
const liveEl = $('liveread'), liveBtn = liveEl.querySelector('button');
const livePhone = matchMedia('(pointer: coarse) and (max-width: 700px)');
let liveFocus = false, liveSeen = true;
/* written once per settled result, and only when it differs, so a screen reader hears it once per settle */
function paintLive(){
  const r = last;
  if(!r) return;
  const unit = $('estimateunit').value.trim();
  const text = 'P10 ' + fmt(r.p10) + ' · P50 ' + fmt(r.p50) + ' · P90 ' + fmt(r.p90) + (unit ? ' ' + unit : '');
  if(liveBtn.textContent !== text) liveBtn.textContent = text;
  syncLive();
}
function syncLive(){
  const on = livePhone.matches && liveFocus && !liveSeen && pageMode === 'est' && !!last && !!liveBtn.textContent;
  liveEl.classList.toggle('on', on);
  liveEl.classList.toggle('stale', $('results').classList.contains('is-stale'));
}
const liveField = el => el === liveBtn || (!!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !!el.closest('.fermi-sheet'));
document.addEventListener('focusin', e => { liveFocus = liveField(e.target); syncLive(); });
document.addEventListener('focusout', () => setTimeout(() => { liveFocus = liveField(document.activeElement); syncLive(); }, 0));
new IntersectionObserver(entries => { liveSeen = entries[entries.length - 1].isIntersecting; syncLive(); }).observe($('results'));
livePhone.addEventListener?.('change', syncLive);
liveBtn.addEventListener('click', () => {
  document.activeElement?.blur?.();
  $('results').scrollIntoView({behavior: motionStill() ? 'auto' : 'smooth', block: 'start'});
});

/* ---------- render results ---------- */
let shown = null;      // the sentences the page printed for the current result (the exports quote them)
let resultsSig = '';   // output-unchanged gate: skip the DOM rebuild when nothing shown would differ (batch 7)
// The formula identifies the estimate; its result belongs in the answer.
function formulaLabel(){
  const f = ($('formula').value || '').trim();
  return f || 'Untitled estimate';
}

function renderResults(){
  const r = last;
  paintLive();
  const question = $('estimatequestion').value.trim(), unit = $('estimateunit').value.trim();
  $('resultcontext').hidden = !question && (!unit || !last.caution.sentence);
  $('resultquestion').textContent = question;
  $('resultquestion').hidden = !question;
  $('resultunit').textContent = unit ? 'Results in ' + unit : '';
  $('resultunit').hidden = !unit || !last.caution.sentence;   // the sentence names the unit itself, unless it is a caution
  $('ph').style.display = 'none';
  $('results').style.display = 'grid';
  setEstimateStatus();

  const p10Text = fmt(r.p10), p50Text = fmt(r.p50), p90Text = fmt(r.p90);
  /* outside the resultsSig gate: the formula label can change without moving a
     percentile (a rename, a whitespace edit), and the row must not go stale */
  updateModelTrace();
  const otherLetter = active === 'A' ? 'B' : 'A', named = compareOn ? 'Variant ' + active + ': ' : '';
  const sayText = r.caution.sentence ? named + r.caution.sentence : verdictSentence(p10Text, p50Text, p90Text, unit);
  const ratio = (r.p10 > 0) ? r.p90 / r.p10 : NaN;
  const spreadText = isFinite(ratio)
    ? 'Spread: ×' + ratioStr(ratio) + ' (P90 / P10)' + (ratio > 10 ? ', so the answer is an order-of-magnitude estimate.' : '')
    : 'Spread: ' + fmt(r.p90 - r.p10) + ' (P90 − P10)';
  const notes = [];
  if(r.invalid > 0) notes.push(invalidNote(r.invalid, N));
  notes.push(...r.caution.notes.map(t => named + t));
  if(compareOn) notes.push(...cautionLines(lastBy[otherLetter]?.caution, otherLetter));
  if(r.unmeasured.length) notes.push(unmeasuredNote(r.unmeasured));
  const tiny = underflowNote(r.sorted, r.ranges, r.ast);
  if(tiny) notes.push(tiny);
  notes.push(...r.extraNotes);
  const inverted = r.varNames.filter(n => r.ranges[n][0] > r.ranges[n][1]);
  if(inverted.length){
    notes.push('Low and high are reversed for ' + inverted.map(n => n.replace(/_/g, ' ')).join(', ') + '. The range is read in either order.');
  }
  const warnText = notes.join(' ');
  shown = {verdict: sayText, spread: spreadText, method: estimateMethod(r.varNames, r.ranges, r.dists, N, !!r.exact)};
  reviewDetail();

  const sens = r.sens;
  const sensSig = sens.map(s => s.name + ':' + s.share.toFixed(4) + ':' + s.label).join(',');
  const cmp = comparison();
  const cmpSig = !cmp ? 'off' : compareSentence(cmp) + '|' + fmt(lastBy.A.p50) + '|' + fmt(lastBy.B.p50) + '|' + active;
  const threshPct = threshPctText();

  // signature over everything the panel shows: percentiles, sensitivity
  // rows, compare-mode P(B>A), threshold % — mirrors merit-order's
  // svg!==lastSvg / fermi's own varRowsSig gate, just for this DOM instead
  // of an SVG string.
  const sigNow = [p10Text, p50Text, p90Text, sayText, spreadText, warnText,
    receiptSummary(r.varNames), estimateMethod(r.varNames, r.ranges, r.dists, N, !!r.exact), cmpSig, sensSig, threshPct].join('¦');
  if(sigNow === resultsSig){
    $('tout').textContent = threshPct;
    drawHist();
    renderDriverView();
    return;
  }
  resultsSig = sigNow;

  renderCompare();
  $('p10').textContent = p10Text;
  $('p50').textContent = p50Text;
  $('p90').textContent = p90Text;
  paintVerdict($('verdict'), sayText, r.caution.sentence ? '' : p50Text);
  $('reviewp50').title = p50Name(!!r.caution.sentence);
  $('provenance').textContent = 'A receipt shows how a range entered the model. It does not show how certain the range is.';
  $('estmethod').textContent = estimateMethod(r.varNames, r.ranges, r.dists, N, !!r.exact);
  const w = $('warn');
  w.textContent = warnText;
  w.style.display = notes.length ? 'block' : 'none';

  /* sensitivity rows */
  const holder = $('srows');
  holder.textContent = '';
  $('sens').style.display = sens.length > 1 ? 'block' : 'none';
  if(sens.length > 1){
    const fullLabel = isFinite(r.fullRatio) ? '×' + ratioStr(r.fullRatio) : fmt(r.p10) + ' – ' + fmt(r.p90);
    $('senshint').textContent = leverHint(sens, fullLabel);
    const head = document.createElement('div');
    head.className = 'srow shead';
    for(const text of ['Input', 'Its share of the spread', 'Spread if known']){ const cell = document.createElement('span'); cell.textContent = text; head.appendChild(cell); }
    holder.appendChild(head);
    for(const s of sens){
      const row = document.createElement('div');
      row.className = 'srow';
      const nm = document.createElement('div');
      nm.className = 'sn mono'; nm.textContent = nmOf(s.name); nm.title = s.name;
      const track = document.createElement('div'); track.className = 'track';
      const bar = document.createElement('div'); bar.className = 'bar';
      bar.style.setProperty('--share', (Math.max(2, Math.round(s.share * 100)) / 100).toString());
      track.appendChild(bar);
      const pct = document.createElement('div');
      pct.className = 'sp';
      pct.textContent = s.label;
      pct.title = 'Spread if ' + s.name + ' were known exactly';
      row.append(nm, track, pct);
      holder.appendChild(row);
    }
  }
  $('tout').textContent = threshPct;
  drawHist();
  renderDriverView();
}

/* ---------- driver-tree view (#73) ---------- */
let view = 'dist', lastTreeSvg = '';
function renderDriverView(){
  if(view !== 'tree' || !last) return;
  const svg = renderDriverTree({...last, scenLabel: compareOn ? active : null},
    {colors: themeColors(), measure});
  if(svg !== lastTreeSvg){ $('driverwrap').innerHTML = svg; lastTreeSvg = svg; }
}

function receiptSummary(names = currentVarNames){
  const labels = new Map();
  for(const name of names){
    const label = receiptLabel(varState.get(name)?.base);
    labels.set(label, (labels.get(label) || 0) + 1);
  }
  return [...labels].map(([label, count]) => label + (count > 1 ? ' (' + count + ')' : '')).join(' · ');
}
function compactReceiptSummary(names = currentVarNames){
  const groups = new Map();
  for(const name of names){
    const base = normalizeReceipt(varState.get(name)?.base);
    const label = !base ? 'Stated here'
      : base.kind === 'gauge' ? (base.status === 'adopted' ? 'Group estimates adopted' : 'Group estimates review needed')
      : base.kind === 'snapshot' ? 'Data snapshot' : "One person's estimate";
    groups.set(label, (groups.get(label) || 0) + 1);
  }
  return [...groups].map(([label, count]) => label + (count > 1 ? ' (' + count + ')' : '')).join(' · ');
}
/* The tab state is pressed first; the content swaps two frames later, with the shared ghost dissolving the old view
   (assets/motion.css .mo-ghost) over the new one. */
function viewGhost(){
  if(motionStill()) return null;
  const old = view === 'tree' ? document.querySelector('.histwrap') : $('driverwrap');   // the view being left (view is already the new one)
  const src = old.hidden ? null : (old.querySelector('svg') || old.querySelector('#hist'));
  if(!src) return null;
  const r = src.getBoundingClientRect();
  if(r.width < 1 || r.height < 1) return null;
  for(const g of document.querySelectorAll('.mo-ghost')) g.remove();
  let ghost;
  if(src.tagName === 'CANVAS'){
    ghost = document.createElement('canvas'); ghost.width = src.width; ghost.height = src.height;
    ghost.getContext('2d').drawImage(src, 0, 0);
  }else{
    ghost = src.cloneNode(true);
    for(const n of [ghost, ...ghost.querySelectorAll('*')]){ n.removeAttribute('id'); n.removeAttribute('style'); }
  }
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.add('mo-ghost');
  Object.assign(ghost.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', animationDuration: '140ms'});
  return ghost;
}
function applyViewTabs(){
  const tree = view === 'tree';
  $('viewdist').classList.toggle('on', !tree);
  $('viewtree').classList.toggle('on', tree);
  $('viewdist').setAttribute('aria-selected', String(!tree));
  $('viewtree').setAttribute('aria-selected', String(tree));
}
function applyViewContent(){
  const tree = view === 'tree';
  $('driverwrap').hidden = !tree;
  document.querySelector('.histwrap').hidden = tree;
  $('replay').hidden = tree;                    // the pour is dist-view only
  $('pourverdict').hidden = tree;
  if(tree){ pour.stop(); clearConfession(); }   // the confession is dist-view only too
  $('threshrow').hidden = tree;
  $('png').hidden = tree; $('distcopypng').hidden = tree; $('distsvg').hidden = tree;
  $('treesvg').hidden = !tree;
  $('treepng').hidden = !tree;
  renderDriverView();
}
function applyView(){ applyViewTabs(); applyViewContent(); }
let viewSwap = 0;
function setView(next, btn){
  btn.focus({preventScroll: true});   // WebKit does not focus a button on click
  if(view === next) return;
  view = next;
  applyViewTabs();
  const token = ++viewSwap;
  const run = () => {
    if(token !== viewSwap) return;
    const ghost = (() => { const g = viewGhost(); return g; })();
    applyViewContent();
    if(ghost){
      const done = () => ghost.remove();
      ghost.addEventListener('animationend', done, {once: true});
      setTimeout(done, 340);
      document.body.appendChild(ghost);
    }
  };
  if(motionStill()) run(); else requestAnimationFrame(() => requestAnimationFrame(run));
}
$('viewdist').addEventListener('click', () => setView('dist', $('viewdist')));
$('viewtree').addEventListener('click', () => setView('tree', $('viewtree')));
const treeSlug = () => 'drivers-' + ($('formula').value.trim().split(/[^A-Za-z0-9_]/)[0] || 'model');
/* ---------- exports: the house face, embedded ---------- */
const exportLine = $('exportstatus');
/* The house faces load once the page is idle, or at the first sign of an export (a hover, a
   touch, the export row scrolling into view): a Copy PNG press has to build its picture in the click itself. */
let fontsLoading = null;
visualType({setFaces, redraw: () => { warmFonts(); redrawAll(); }});
function warmFonts(){
  return fontsLoading ||= loadHouseFont().then(() => { useHouseLive(); redrawAll(); },   // the page's own charts take the house face once it is there
    () => { fontsLoading = null; exportLine.textContent = 'Fonts for exports could not load, so Copy PNG, PNG and SVG are unavailable. Reload to try again.'; exportLine.hidden = false; });
}
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(warmFonts, {timeout: 4000});
for(const ev of ['pointerenter', 'touchstart', 'focusin']) document.querySelector('#results .actions').addEventListener(ev, warmFonts, {once: true, passive: true});
const fontsReadyFor = fn => () => { if(!houseFontReady()){ warmFonts(); exportLine.textContent = 'Fonts for exports are loading. Try again in a moment.'; exportLine.hidden = false; return null; } exportLine.hidden = true; return fn(); };
const lightly = fn => {   // a print sheet is light whatever the page is
  const root = document.documentElement, was = root.dataset.theme;
  root.dataset.theme = 'light';
  try{ return fn(); }finally{ if(was === undefined) delete root.dataset.theme; else root.dataset.theme = was; }
};
const treeExport = (embed = true) => { ensureFreshEstimate(); if(!last) return null;
  return (embed ? embedHouseFont : svg => svg)(renderDriverTree({...last, scenLabel: compareOn ? active : null, title: $('estimatequestion').value.trim() || formulaLabel()},
    {colors: themeColors(), measure, intent: 'native'})); };
wireExports({buttons: {dlsvg: $('treesvg'), dlpng: $('treepng')}, getSvg: fontsReadyFor(treeExport), slug: treeSlug});

/* ---------- histogram ---------- */
let bins = [], histGeom = null;
function themeColors(){
  return {...sharedThemeColors(), accent2: getComputedStyle(document.documentElement).getPropertyValue('--accent2').trim()};
}
/* the three figures sit over their own lines; with no spread there are no lines, and they stand in a row */
function placeTiles(L, r){
  const buttons = ['p10', 'p50', 'p90'].map(key => $('review' + key)), box = buttons[0].parentElement;
  box.classList.toggle('flat', !L.ok);
  if(!L.ok || !box.clientWidth) return;
  const left = placeLabels([r.p10, r.p50, r.p90].map(v => Math.max(0, Math.min(box.clientWidth, L.px(v)))), buttons.map(b => b.offsetWidth), {max: box.clientWidth, gap: 4});
  buttons.forEach((b, i) => b.style.setProperty('--at', left[i].toFixed(1) + 'px'));
}
function drawHist(hoverIdx, output = null){
  const r = last;
  if(!r) return;
  const canvas = output?.canvas || $('hist');
  const cw = output?.width || canvas.clientWidth, ch = 220;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const C = themeColors();

  const tv = threshValue();
  const L = histLayout(r.sorted, {width: cw, threshold: tv});   // the shared geometry seam
  if(!output) curLayout = L.ok ? L : null;                                   // the drag maps clientX -> value through this
  if(!output) placeTiles(L, r);
  if(!L.ok) return;
  const {lo, hi, useLog, tx, inv, tlo, thi, NB, px, cmax} = L;
  const histBins = L.bins;
  if(!output) bins = histBins;
  const padT = tv === null ? 4 : 24, padB = 20;         // drawing constants — stay local to drawHist
  const plotH = ch - padT - padB;
  const bw = cw / NB;

  for(let b = 0; b < NB; b++){
    const bin = histBins[b];
    const h = bin.count / cmax * plotH;
    if(h < 0.5) continue;
    ctx.fillStyle = (active === 'A') ? C.accent : C.accent2;
    const mid = (bin.v0 + bin.v1) / 2;
    const base = tv === null ? (mid < r.p10 || mid > r.p90 ? 0.38 : 0.85) : (mid > tv ? 0.95 : 0.4);   // the 4 runs in 5 the sentence names stand out from the tails
    ctx.globalAlpha = (hoverIdx === b) ? 1 : base;
    const bx = b * bw + 1, bwv = Math.max(1, bw - 2), by = padT + plotH - h;
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(bx, by, bwv, h, [1, 1, 0, 0]);
    else ctx.rect(bx, by, bwv, h);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  /* baseline */
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, padT + plotH + 0.5);
  ctx.lineTo(cw, padT + plotH + 0.5);
  ctx.stroke();

  /* percentile markers */
  for(const [v, name] of [[r.p10, 'P10'], [r.p50, 'P50'], [r.p90, 'P90']]){
    const x = px(v);
    if(x < 0 || x > cw) continue;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = name === 'P50' ? 1.5 : 1;
    ctx.setLineDash(name === 'P50' ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  /* inactive scenario as a step outline, own-max normalised */
  if(compareOn){
    const other = lastBy[active === 'A' ? 'B' : 'A'];
    if(other && other.raw && other.raw.length){
      const oc = (active === 'A') ? C.accent2 : C.accent;
      const counts2 = new Array(NB).fill(0);
      for(const v of other.raw){
        if(v < lo || v > hi || (useLog && v <= 0)) continue;
        let b2 = Math.floor((tx(v) - tlo) / (thi - tlo) * NB);
        if(b2 === NB) b2 = NB - 1;
        if(b2 >= 0 && b2 < NB) counts2[b2]++;
      }
      const cmax2 = Math.max(...counts2);
      if(cmax2 > 0){
        ctx.strokeStyle = oc;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for(let b2 = 0; b2 < NB; b2++){
          const y = padT + plotH - counts2[b2] / cmax2 * plotH;
          const x0 = b2 * bw, x1 = (b2 + 1) * bw;
          if(b2 === 0) ctx.moveTo(x0, y); else ctx.lineTo(x0, y);
          ctx.lineTo(x1, y);
        }
        ctx.stroke();
      }
    }
  }
  /* threshold line + draggable grab handle */
  if(!output) threshHandle = null;
  if(tv !== null && tv >= lo && tv <= hi){
    const x = px(tv);
    ctx.strokeStyle = C.err;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, padT - 4);
    ctx.lineTo(x + 0.5, padT + plotH);
    ctx.stroke();
    // the grab handle: a small rounded tab at the top of the line — the ONLY place the drag starts
    const hw2 = 9, hh = 15, hy = padT - 4 - hh;
    ctx.fillStyle = C.err;
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(x - hw2, hy, hw2 * 2, hh, 4); else ctx.rect(x - hw2, hy, hw2 * 2, hh);
    ctx.fill();
    ctx.strokeStyle = C.card; ctx.lineWidth = 1.5; ctx.stroke();
    // grip lines
    ctx.strokeStyle = C.card; ctx.lineWidth = 1;
    for(const dx of [-3.5, 0, 3.5]){ ctx.beginPath(); ctx.moveTo(x + dx, hy + 3.5); ctx.lineTo(x + dx, hy + hh - 3.5); ctx.stroke(); }
    if(!output) threshHandle = {x, y: hy + hh / 2};
  }
  /* axis end labels */
  ctx.fillStyle = C.muted;
  ctx.font = '12px ' + String(MONO_FONT);
  ctx.textAlign = 'left';
  ctx.fillText(fmt(lo), 2, ch - 5);
  ctx.textAlign = 'right';
  ctx.fillText(fmt(hi), cw - 2, ch - 5);
  histGeom = {cw};
}

/* histogram hover */
(function(){
  const canvas = $('hist'), tip = $('tip');
  let lastHover = -1, downOnHandle = false;
  const HITPAD = 22;   // half of a 44px coarse-pointer hit box around the grab handle
  const valAt = clientX => {
    const L = curLayout; if(!L) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    return Math.max(L.lo, Math.min(L.hi, L.inv(L.tlo + (x / rect.width) * (L.thi - L.tlo))));   // clamp to axis
  };
  canvas.addEventListener('pointermove', e => {
    if(draggingHandle){                                   // M2: no hover tooltip during a drag; move the line live
      const v = valAt(e.clientX); if(v === null) return;
      if(arrival) arrival.t = 1;
      threshStr = threshFmt(v); $('tin').value = threshStr; renderThresh(); drawHist();
      e.preventDefault(); return;
    }
    if(!bins.length) return;
    const rect = canvas.getBoundingClientRect();
    canvas.classList.toggle('grab', !!threshHandle && Math.abs(e.clientX - rect.left - threshHandle.x) <= HITPAD && Math.abs(e.clientY - rect.top - threshHandle.y) <= HITPAD);
    const x = e.clientX - rect.left;
    const idx = Math.max(0, Math.min(bins.length - 1, Math.floor(x / (rect.width / bins.length))));
    const b = bins[idx];
    tip.style.display = 'block';
    tip.style.left = (b.x + b.w / 2) + 'px';
    tip.style.top = '74px';
    tip.textContent = fmt(b.v0) + ' – ' + fmt(b.v1) + ' · ' + (b.shareAll * 100).toFixed(1) + '% of runs';
    if(idx !== lastHover){ lastHover = idx; drawHist(idx); }
  });
  canvas.addEventListener('pointerleave', () => {
    tip.style.display = 'none';
    canvas.classList.remove('grab');
    lastHover = -1;
    drawHist();
  });
  canvas.addEventListener('pointerdown', e => {                     // drag starts ONLY on the handle
    if(!threshHandle) return;
    const rect = canvas.getBoundingClientRect();
    if(Math.abs(e.clientX - rect.left - threshHandle.x) > HITPAD ||
       Math.abs(e.clientY - rect.top - threshHandle.y) > HITPAD) return;
    downOnHandle = true; draggingHandle = true; canvas.classList.add('grabbing');
    try{ canvas.setPointerCapture(e.pointerId); }catch(_){}
    tip.style.display = 'none';
    e.preventDefault();
  });
  const endDrag = e => {
    if(!draggingHandle) return;
    draggingHandle = false; canvas.classList.remove('grabbing');
    try{ canvas.releasePointerCapture(e.pointerId); }catch(_){}
    writeHashSafe();
    runConfession();                                               // the solver runs on release
    requestAnimationFrame(() => { downOnHandle = false; });        // keep the flag through the click that follows (M3)
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('click', e => {
    if(!bins.length || downOnHandle) return;                       // M3: a tap on the handle must not jump T
    const rect = canvas.getBoundingClientRect();
    const idx = Math.max(0, Math.min(bins.length - 1, Math.floor((e.clientX - rect.left) / (rect.width / bins.length))));
    const b = bins[idx];
    if(arrival) arrival.t = 1;
    threshStr = threshFmt((b.v0 + b.v1) / 2);
    $('tin').value = threshStr;
    renderThresh();
    drawHist();
    writeHashSafe();
    runConfession();
  });
  // Escape dissolves the confession only from its own threshold interaction;
  // a selected percentile owns Escape while its textual review has focus.
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape' && lastConfess && $('threshrow').contains(document.activeElement)){
      e.preventDefault(); clearConfession();
    }
  });
})();
const confessDebounced = debounced(runConfession, 500);   // I3: the typed path must not solve per keystroke
$('tin').addEventListener('input', () => {
  if(arrival) arrival.t = 1;
  threshStr = $('tin').value;
  renderThresh();          // cheap P(>T), per keystroke
  drawHist();
  writeHashSafe();
  confessDebounced();      // the solver, debounced
});

/* ---------- "Replay the maths" — the pour ---------- */
const REPLAY_LABEL = $('replay').textContent, REPLAY_TITLE = $('replay').title;
/* while a pour plays the control reads Skip (Escape does the same): it jumps to the end state, the histogram and the verdict */
const pour = mountPour($('hist'), document.querySelector('.histwrap'), {onState: on => {
  $('replay').textContent = on ? 'Skip' : REPLAY_LABEL;
  $('replay').title = on ? 'Skip to the end state' : REPLAY_TITLE;
}});
document.addEventListener('keydown', e => { if(e.key === 'Escape' && pour.active){ e.preventDefault(); pour.skip(); } });
let pourVerdictText = '';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function replay(){
  if(!last || !last.sens || !last.sens.length || view !== 'dist' || pageMode !== 'est') return;
  const model = {ast: last.ast, varNames: last.varNames, ranges: last.ranges, dists: last.dists};
  const order = last.sens.map(s => s.name);
  const trace = traceDraws(model, {seed: SEEDS[active], g: POUR_GRAINS, order});
  if(!trace.ok) return;
  const cw = $('hist').clientWidth;
  let layout = histLayout(last.sorted, {width: cw, threshold: threshValue()});
  if(!layout.ok) return;
  // >5% grains ≤0-under-log or off-axis → re-layout linear for the pour (spec I1)
  const bad = (layout.useLog ? trace.draws.filter(d => d.steps.some(x => x <= 0)).length : 0) +
    trace.draws.filter(d => d.y < layout.lo || d.y > layout.hi).length + trace.dropped;
  if(bad / POUR_GRAINS > 0.05) layout = histLayout(last.sorted, {width: cw, forceLinear: true});
  const C = themeColors();
  const colors = {card: C.card, line: C.border, ink: C.ink, muted: C.muted, faint: C.muted,
    accent: (active === 'A') ? C.accent : C.accent2};
  const shareByName = Object.fromEntries(last.sens.map(s => [s.name, s.share]));
  const rows = trace.order.map(n => ({name: n, share: shareByName[n] || 0}));
  const v = pourVerdict(trace, layout, {names: Object.fromEntries(last.varNames.map(n => [n, n])), sens: last.sens});
  pourVerdictText = v.text;
  $('pourverdict').textContent = v.text;
  pour.play(trace, layout, rows, colors, {reduced: reducedMotion(), dom: v.topName});
}
$('replay').addEventListener('click', () => {
  $('replay').focus({preventScroll: true});   // WebKit does not focus a button on click
  if(pour.active){ pour.skip(); return; }
  ensureFreshEstimate(); replay();
});

/* ---------- "What must be true" — the confession ---------- */
let lastConfess = null;   // {c, T} cache so a theme flip repaints without re-solving
const threshFmt = v => fmt(v).replace(/−/g, '-');   // I-1: ASCII minus so a negative threshold parses back
const nmOf = n => n.replace(/_/g, ' ');
function clearConfession(){
  document.querySelectorAll('.cghost').forEach(el => el.remove());
  const v = $('confessverdict'); v.textContent = ''; v.className = 'confessverdict'; v.hidden = true;
  lastConfess = null;
}
/* a log-normal's outline, mirrored for a range below zero */
function logCurve(lo, hi){
  const {side, mu, sg} = logLaw(lo, hi), at = z => side * Math.exp(mu + sg * z);
  return {x0: at(-3.2), x1: at(3.2), pdf: x => x * side > 0 ? Math.exp(-((Math.log(x * side) - mu) ** 2) / (2 * sg * sg)) / (x * side) : 0};
}
function drawGhostSpark(canvas, lo, hi, d, color){
  const w = 56, h = 26, dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const a = Math.min(lo, hi), b = Math.max(lo, hi); let x0, x1, pdf;
  if(d === 'uni'){ const pad = (b - a) * .18; x0 = a - pad; x1 = b + pad; pdf = x => (x >= a && x <= b) ? 1 : 0; }
  else if(d === 'logn' && a * b > 0) ({x0, x1, pdf} = logCurve(a, b));
  else { const mu = (a + b) / 2, sg = (b - a) / (2 * Z90); x0 = mu - 3.2 * sg; x1 = mu + 3.2 * sg;
    pdf = x => Math.exp(-((x - mu) ** 2) / (2 * sg * sg)); }
  const N = 40, ys = []; let pmax = 0;
  for(let i = 0; i <= N; i++){ const p = pdf(x0 + (x1 - x0) * i / N); ys.push(p); if(p > pmax) pmax = p; }
  ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([3, 2]); ctx.beginPath();
  for(let i = 0; i <= N; i++){ const x = i / N * w, y = h - 2 - ys[i] / (pmax || 1) * (h - 6); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke(); ctx.setLineDash([]);
}
function ghostRow(r, primary, named){
  const C = themeColors(), over = r.normCost > 1;
  const g = document.createElement('div'); g.className = 'cghost' + (over ? ' over' : '');
  const spark = document.createElement('canvas'); spark.className = 'cspark'; spark.setAttribute('aria-hidden', 'true');
  const txt = document.createElement('span'); txt.className = 'ctxt';
  if(named){ const n = document.createElement('span'); n.className = 'cn'; n.textContent = nmOf(r.varName) + ' '; txt.appendChild(n); }
  txt.append(document.createTextNode('→ ' + fmt(r.range[0]) + ' – ' + fmt(r.range[1]) + ' (' + stretchLabel(r) + ')'));
  g.append(spark, txt);
  if(primary){
    const adopt = document.createElement('button'); adopt.className = 'adopt'; adopt.type = 'button'; adopt.textContent = 'Adopt';
    adopt.setAttribute('aria-label', 'Adopt ' + nmOf(r.varName) + ' ' + fmt(r.range[0]) + ' to ' + fmt(r.range[1]));
    adopt.addEventListener('click', () => keepScroll(() => adoptConfession(r)));
    g.appendChild(adopt);
  }
  return {g, spark, color: over ? C.err : (active === 'A' ? C.accent : C.accent2)};
}
/* the proposed ranges show beside the sentence in the result panel, and again beside their inputs in the authoring panel */
function renderGhost(r, primary, inResults = true){
  const idx = currentVarNames.indexOf(r.varName);
  const rows = $('vrows').querySelectorAll('.vrow');   // static, class-scoped ⇒ ignores inserted .cghost
  const placed = [];
  if(inResults){ const card = ghostRow(r, primary, true); $('confesscards').appendChild(card.g); placed.push(card); }
  if(idx >= 0 && idx < rows.length){
    const row = ghostRow(r, primary, false);
    rows[idx].after(row.g); placed.push(row);
  }
  for(const p of placed) drawGhostSpark(p.spark, r.range[0], r.range[1], r.dist, p.color);
}
function paintConfession(){
  document.querySelectorAll('.cghost').forEach(el => el.remove());
  if(!lastConfess) return;
  const {c, T} = lastConfess, v = $('confessverdict'); v.hidden = false; v.className = 'confessverdict';
  if(c === 'even'){ v.textContent = 'The chance of exceeding ' + fmt(T) + ' is already close to 50%.'; return; }
  if(c.best){
    renderGhost(c.best, true);
    for(const alt of c.alternates.slice(0, 3)) renderGhost(alt, false, false);
    const lead = c.dir < 0 ? 'To keep this under ' + fmt(T) + ', you must believe '
                           : 'For a 50% chance at ' + fmt(T) + ', you must believe ';
    const tail = c.alternates.length
      ? '. This is the cheapest single change. Other options: ' + c.alternates.slice(0, 2).map(a => nmOf(a.varName) + ' ' + stretchLabel(a)).join(', ') + '.'
      : '. This is the cheapest single change.';
    v.textContent = '';
    v.append(document.createTextNode(lead));
    const b = document.createElement('b');
    b.textContent = nmOf(c.best.varName) + ' ≈ ' + fmt(c.best.range[0]) + '–' + fmt(c.best.range[1]);
    if(c.best.normCost > 1) b.className = 'over';
    v.append(b, document.createTextNode(' (' + stretchLabel(c.best) + ')' + tail));
  } else if(c.pair && c.pair.feasible){
    renderGhost(c.pair.a, false); renderGhost(c.pair.b, false);
    const goal = (c.dir < 0 ? 'keeps the answer under ' : 'gets the answer to ') + fmt(T);
    v.textContent = 'No single assumption ' + goal + '. The cheapest pair, moved together: '
      + nmOf(c.pair.a.varName) + ' ' + stretchLabel(c.pair.a) + ' and ' + nmOf(c.pair.b.varName) + ' ' + stretchLabel(c.pair.b) + '.';
  } else {
    v.textContent = nothingPlausible(c.dir, fmt(T), CAP);
  }
}
function runConfession(){
  clearConfession();
  if(!last || threshValue() === null || view !== 'dist' || pageMode !== 'est') return;
  const T = threshValue();
  if(evenOdds(last, T)){ lastConfess = {c: 'even', T}; paintConfession(); return; }   // within 2 points of 50%, whatever the spread
  const model = {ast: last.ast, varNames: last.varNames, ranges: last.ranges, dists: last.dists};
  lastConfess = {c: confess(model, {seed: SEEDS[active], target: T}), T};
  paintConfession();
}
function adoptConfession(r){
  const snap = new Map([...varState].map(([k, s]) => [k, {...s}]));   // pre-adopt snapshot for Undo (closure-local)
  const st = varState.get(r.varName);
  st.lo = asciiNum(r.range[0]); st.hi = asciiNum(r.range[1]);
  varRowsSig = '';   // I4: force renderVarRows to repaint the input values
  lint();            // clears the confession UI, recomputes, repaints inputs; threshold stays put
  const v = $('confessverdict'); v.hidden = false; v.className = 'confessverdict';
  // keep the price visible: an adopted >1× wish still names how far it stretched what you believed
  const tag = r.normCost > 1 ? ' (a ' + stretchLabel(r) + ' of what you believed)' : '';
  v.textContent = 'Adopted: ' + nmOf(r.varName) + ' is now ' + fmt(r.range[0]) + '–' + fmt(r.range[1]) + tag + '. ';
  const undo = document.createElement('button'); undo.className = 'adopt'; undo.type = 'button'; undo.textContent = 'Undo';
  undo.addEventListener('click', () => keepScroll(() => {
    varState.clear(); for(const [k, s] of snap) varState.set(k, s);
    varRowsSig = ''; lint();
    runConfession();   // back to the state before the Adopt: the confession is offered again
    $('tin').focus({preventScroll: true});   // the Undo is gone: focus goes to the goal line
  }));
  v.appendChild(undo);
  $('tin').focus({preventScroll: true});     // the Adopt button is gone: focus goes to the goal line
}

/* redraw on resize + theme change */
function redrawAll(){ drawHist(); drawSparks(); lastTreeSvg = ''; renderDriverView(); cfSvg = ''; cfPaint(); }
// a ResizeObserver can fire multiple ticks per resize drag; coalesce to one redraw/frame
if(window.ResizeObserver) new ResizeObserver(rafBatched(() => { pour.stop(); drawHist(); })).observe($('hist'));
let cfSeenW = 0;
if(window.ResizeObserver) new ResizeObserver(rafBatched(() => { const w = $('cfwrap').clientWidth; if(w !== cfSeenW){ cfSeenW = w; cfPaint(); } })).observe($('cfwrap'));
onThemeChange(() => { pour.stop(); redrawAll(); if(lastConfess) paintConfession(); });

/* ---------- chips / copy / boot ---------- */
/* an edit that rebuilds the rows must not move the page under the finger */
function keepScroll(fn){
  const y = scrollY, x = scrollX;
  fn();
  if(scrollY !== y) scrollTo(x, y);
}
function loadExample(ex){
  if(pageMode !== 'est') setMode('est');
  syncExampleButtons(estimateExampleButtons, ex.name);
  $('formula').value = ex.f;
  $('estimatequestion').value = ex.q || '';
  $('estimateunit').value = ex.u || '';
  for(const [k, [lo, hi]] of Object.entries(ex.v)) varState.set(k, {lo, hi, dist:'auto'});
  varRowsSig = '';
  markArrival();
  lint();
}
function startBlank(){
  if(pageMode !== 'est') setMode('est');
  if(compareOn){ compareOn = false; scenStore.B = null; lastBy.B = null; active = 'A'; renderTabs(); }
  $('formula').value = ''; $('estimatequestion').value = ''; $('estimateunit').value = '';
  arrival = null;
  varState.clear(); threshStr = ''; $('tin').value = ''; varRowsSig = '';
  syncExampleButtons(estimateExampleButtons);
  lint();
  writeHashSafe();
  setAuthorOpen(true, {focus: true});
}
for(const ex of EXAMPLES){
  const b = document.createElement('button');
  b.className = 'chip';
  b.textContent = ex.name;
  b.dataset.example = ex.name;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => keepScroll(() => loadExample(ex)));
  estimateExampleButtons.push(b);
  $('chips').appendChild(b);
}
/* what a copied summary says about divisors that cross zero, as plain sentences */
const cautionsForCopy = () => compareOn ? ['A', 'B'].flatMap(k => cautionLines(k === active ? last.caution : lastBy[k]?.caution, k)) : cautionLines(last.caution);
$('copy').addEventListener('click', async () => {
  ensureFreshEstimate();
  if(!last) return;
  await flushEstimateHash();
  const txt = ($('estimatequestion').value.trim() ? $('estimatequestion').value.trim() + '. ' : '') + ($('estimateunit').value.trim() ? 'Results in ' + $('estimateunit').value.trim() + '. ' : '') + 'P10 ' + fmt(last.p10) + ' · P50 ' + fmt(last.p50) + ' · P90 ' + fmt(last.p90) +
    (last.p10 > 0 ? ' (spread ×' + ratioStr(last.p90 / last.p10) + ')' : '') +
    '. ' + $('formula').value + '. Input receipts: ' + receiptSummary(last.varNames) + cautionsForCopy().map(t => '. ' + t).join('') + '. ' + location.href;
  try{
    await navigator.clipboard.writeText(txt);
    $('copy').textContent = 'Copied';
    setTimeout(() => { $('copy').textContent = 'Copy summary'; }, 1500);
  }catch(e){
    prompt('Copy this text:', txt);
  }
});
$('copydoc').addEventListener('click', async () => {
  ensureFreshEstimate();
  if(!last) return;
  await flushEstimateHash();
  const t = threshValue(), cmp = comparison();
  const txt = estimateMarkdown({
    question: $('estimatequestion').value.trim(), unit: $('estimateunit').value.trim(), formula: $('formula').value.trim(),
    p10: fmt(last.p10), p50: fmt(last.p50), p90: fmt(last.p90), ratio: last.p10 > 0 ? ratioStr(last.p90 / last.p10) : '',
    threshold: t !== null ? {text: fmt(t), pct: $('tout').textContent} : null,
    vars: currentVarNames.map(name => varState.get(name)).map((st, i) => st && ({name: currentVarNames[i], lo: st.lo, hi: st.hi, uniform: st.dist === 'uni', receipt: receiptLabel(st.base)})).filter(Boolean),
    lever: last.sens.length > 1 ? leverLine(last.sens, isFinite(last.fullRatio) ? '×' + ratioStr(last.fullRatio) : fmt(last.p10) + ' – ' + fmt(last.p90)) : '',
    pour: pourVerdictText, caution: cautionsForCopy().join(' '),
    confession: lastConfess ? $('confessverdict').textContent.replace(/\s*(Adopt|Undo)$/, '').trim() : '',
    compare: cmp ? {a: fmt(lastBy.A.p50), b: fmt(lastBy.B.p50), sentence: compareSentence(cmp), note: COMPARE_NOTE} : null,
    method: estimateMethod(last.varNames, last.ranges, last.dists, N, !!last.exact), link: location.href});
  try{
    await navigator.clipboard.writeText(txt);
    flashButton($('copydoc'), 'Copied');
  }catch(e){
    exportLine.textContent = 'This browser blocked the copy. The Markdown is in the prompt. Copy it from the prompt.'; exportLine.hidden = false;
    prompt('Copy this text:', txt);
  }
});

/* the distribution picture: the result card as the page shows it. The PNG is this SVG at 2x, the same for Copy PNG and Download PNG. */
function outlineOf(other, L){
  const counts = new Array(L.NB).fill(0);
  for(const v of other.raw){
    if(v < L.lo || v > L.hi || (L.useLog && v <= 0)) continue;
    let b = Math.floor((L.tx(v) - L.tlo) / (L.thi - L.tlo) * L.NB);
    if(b === L.NB) b = L.NB - 1;
    if(b >= 0 && b < L.NB) counts[b]++;
  }
  const max = Math.max(...counts);
  return max > 0 ? counts.map(n => n / max) : null;
}
function distExport(embed = true){
  ensureFreshEstimate();
  const r = last;
  if(!r || !shown) return null;
  const C = themeColors(), tv = threshValue(), L = histLayout(r.sorted, {width: RESULT_CW, threshold: tv});
  const own = active === 'A' ? C.accent : C.accent2, otherLetter = active === 'A' ? 'B' : 'A', other = compareOn ? lastBy[otherLetter] : null;
  const variantOf = (name, res, snap) => ({name, formula: (snap?.f || '').trim(), p10: fmt(res.p10), p50: fmt(res.p50), p90: fmt(res.p90)});
  const cmp = comparison();
  return (embed ? embedHouseFont : svg => svg)(renderResultCard({
    question: $('estimatequestion').value.trim(), unit: $('estimateunit').value.trim(), formula: $('formula').value.trim(),
    p10: r.p10, p50: r.p50, p90: r.p90, p10Text: fmt(r.p10), p50Text: fmt(r.p50), p90Text: fmt(r.p90),
    verdict: shown.verdict, split: !!r.caution?.sentence, spread: shown.spread, method: shown.method,
    layout: L, fill: own, threshold: tv, loText: L.ok ? fmt(L.lo) : '', hiText: L.ok ? fmt(L.hi) : '',
    threshText: tv !== null ? 'Chance the answer exceeds ' + fmt(tv) + ' = ' + threshPctText() : '',
    outline: other && L.ok ? outlineOf(other, L) : null, outlineColor: otherLetter === 'A' ? C.accent : C.accent2,
    compare: compareOn ? {active, other: other ? otherLetter : ''} : null,
    variants: compareOn && other ? [variantOf('A', lastBy.A, active === 'A' ? snapshot() : scenStore.A), variantOf('B', lastBy.B, active === 'B' ? snapshot() : scenStore.B)] : null,
    cautions: other ? cautionLines(other.caution, otherLetter) : [],
    compareText: cmp ? compareSentence(cmp) + ' ' + COMPARE_NOTE + ' This is sensitivity, not a chance state.' : '',
  }, {colors: C, measure, intent: 'native'}));
}
wireExports({buttons: {dlsvg: $('distsvg'), dlpng: $('png'), copypng: $('distcopypng')}, getSvg: fontsReadyFor(distExport),
  slug: () => 'estimate-' + (($('formula').value.trim().split(/[^A-Za-z0-9_]/)[0] || 'model'))});
/* print is the current view's artefact alone, light, as a picture */
wirePrintArtefact({getSvg: () => lightly(() => pageMode === 'cf' ? cfExport(false) : view === 'tree' ? treeExport(false) : distExport(false))});

$('formula').addEventListener('input', () => { dropArrivedContext(); schedule(120); });
$('estimatequestion').addEventListener('input', () => { if(arrival) arrival.q = 1; schedule(120); });
$('estimateunit').addEventListener('input', () => { if(arrival) arrival.u = 1; schedule(120); });
$('editmodel').addEventListener('click', () => setAuthorOpen(true, {focus:true}));
$('returntoreview').addEventListener('click', () => setAuthorOpen(false, {focus:true}));
for(const key of ['p10', 'p50', 'p90']){
  $('review' + key).addEventListener('click', () => selectReviewResult(key));
}
document.addEventListener('keydown', event => {
  const focus = document.activeElement;
  const inReview = $('resultreview').contains(focus) || ['reviewp10', 'reviewp50', 'reviewp90'].includes(focus?.id);
  if(event.key === 'Escape' && reviewSelection && inReview){
    event.preventDefault();
    clearReviewSelection({focus:true});
  }
});

const boot = await readHash();
inboundHandoff = validHandoffMeta(boot?.x, {from:'gauge', kind:'range-estimate'});
if(inboundHandoff?.returnTo){
  $('handofftitle').textContent = 'Draft from ' + (inboundHandoff.label || 'Group estimates');
  $('returnsource').href = inboundHandoff.returnTo;
  $('handoffstrip').hidden = false;
}
if(boot && boot.a && boot.b){
  compareOn = true;
  scenStore.A = unpackEstimateScenario(boot.a);
  scenStore.B = unpackEstimateScenario(boot.b);
  active = boot.on === 'B' ? 'B' : 'A';
  loadSnap(scenStore[active]);
}else if(boot){
  loadSnap(unpackEstimateScenario(boot));
  markArrival();
}else{
  // open alive: seed the first example so fermi greets you rendered, not blank.
  // hash-safe — writeHash() no-ops until the first real interaction (shouldPersist).
  autoloadExample(() => {
    const ex = EXAMPLES[0];
    syncExampleButtons(estimateExampleButtons, ex.name);
    $('formula').value = ex.f;
    $('estimatequestion').value = ex.q || '';
    $('estimateunit').value = ex.u || '';
    for(const [k, [lo, hi]] of Object.entries(ex.v)) varState.set(k, {lo, hi, dist: 'auto'});
    varRowsSig = '';
    markArrival();
  }, () => { const now = snapshot(); return JSON.stringify([now.f, now.question, now.unit, [...now.vars], now.thresh]); });   // so a tap that changes nothing does not write the URL
}
renderTabs();
lint();
document.querySelector('.analysis-stage').removeAttribute('data-boot');

/* ---------- cashflow mode (#13, absorbs #57) ---------- */
const cf = {grain: 'year', horizon: 5, rlo: '8', rhi: '12', link: 'none',
  debtOn: false, dscr: '1.30', rd: '6.5', tenor: '', sizingCase: 'central',
  periods: [{lo: '-250k', hi: '-180k'}, {lo: '-40k', hi: '20k'}, {lo: '30k', hi: '90k'}, {lo: '60k', hi: '140k'}]};
const CF_EXAMPLES = [
  {name: 'New feature investment', grain: 'year', horizon: 5, rlo: '8', rhi: '12',
   periods: [{lo: '-250k', hi: '-180k'}, {lo: '-40k', hi: '20k'}, {lo: '30k', hi: '90k'}, {lo: '60k', hi: '140k'}]},
  {name: 'Runway', grain: 'month', horizon: 24, rlo: '0', rhi: '0',
   periods: [{lo: '400k', hi: '400k'}, {lo: '-45k', hi: '-25k'}]},
  {name: 'Geared build (levered IRR)', grain: 'year', horizon: 15, rlo: '9', rhi: '11',
   debtOn: true, dscr: '1.45', rd: '6.5', tenor: '9', sizingCase: 'central',
   periods: [{lo: '-7.2M', hi: '-6.8M'}, ...Array(15).fill({lo: '880k', hi: '1.35M'})]},
];
let cfScrollHold = null, cfResult = null, cfSpec = null, cfLinks = null, cfLinkTimer = null, cfSig = '', cfSvg = '', cfTimer = null, cfHashTimer = null;

function setMode(m){
  pageMode = m;
  clearReviewSelection();
  const est = m === 'est';
  $('modeest').classList.toggle('on', est);
  $('modecf').classList.toggle('on', !est);
  $('modeest').setAttribute('aria-selected', String(est));
  $('modecf').setAttribute('aria-selected', String(!est));
  $('estinputs').hidden = !est;
  $('scentabs').hidden = !est;
  $('cfinputs').hidden = est;
  $('cfresults').hidden = est;
  $('cardlabel').textContent = est ? 'Formula' : 'Cashflow';
  if(est){
    lint();
  } else {
    $('ph').style.display = 'none';
    $('results').style.display = 'none';
    renderCfRows();
    cfPaint();
  }
  updateModelTrace();
}
$('modeest').addEventListener('click', () => { $('modeest').focus({preventScroll: true}); if(pageMode !== 'est'){ setMode('est'); writeHashSafe(); } });
$('modecf').addEventListener('click', () => { $('modecf').focus({preventScroll: true}); if(pageMode !== 'cf'){ setMode('cf'); cfWriteHashSafe(); } });

function renderCfRows(){
  cf.horizon = effectiveHorizon(cf.horizon, cf.periods.length);
  const holder = $('cfrows');
  holder.textContent = '';
  cf.periods.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'cfrow';
    const t = document.createElement('div');
    t.className = 'cft';
    t.textContent = 't' + i;
    const lo = document.createElement('input');
    lo.value = p.lo; lo.placeholder = 'low';
    lo.setAttribute('aria-label', 'Period ' + i + ' low');
    const dash = document.createElement('div'); dash.textContent = '–';
    const hi = document.createElement('input');
    hi.value = p.hi; hi.placeholder = 'high';
    hi.setAttribute('aria-label', 'Period ' + i + ' high');
    lo.addEventListener('input', () => { p.lo = lo.value; cfSchedule(); });
    hi.addEventListener('input', () => { p.hi = hi.value; cfSchedule(); });
    row.append(t, lo, dash, hi);
    if(i > 0 && i === cf.periods.length - 1 && cf.periods.length > 2){
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×';
      del.setAttribute('aria-label', 'Remove period ' + i);
      del.addEventListener('click', () => {
        cf.periods.pop(); renderCfRows(); cfSchedule();
        /* the row went with its button: focus goes to the previous period (its remove control while it has one), else the add control */
        const rows = [...$('cfrows').querySelectorAll('.cfrow')], prev = rows[rows.length - 1];
        (prev?.querySelector('.del') || prev?.querySelectorAll('input')[1] || $('cfadd')).focus({preventScroll: true});
      });
      row.appendChild(del);
    } else row.appendChild(document.createElement('div'));
    holder.appendChild(row);
  });
  $('cftailnote').textContent = cashflowTailNote(cf.horizon, cf.periods.length);
  $('cfgrain').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === cf.grain));
  $('cflink').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === cf.link)));
  $('cfrlo').value = cf.rlo; $('cfrhi').value = cf.rhi; $('cfhorizon').value = cf.horizon;
  $('cfdebton').checked = cf.debtOn;
  $('cfdebtfields').hidden = !cf.debtOn;
  $('cfdscr').value = cf.dscr; $('cfrd').value = cf.rd; $('cften').value = cf.tenor; $('cfcase').value = cf.sizingCase;
}
$('cfadd').addEventListener('click', () => {
  const last = cf.periods[cf.periods.length - 1];
  cf.periods.push({lo: last.lo, hi: last.hi});
  if(cf.horizon < cf.periods.length - 1) cf.horizon = cf.periods.length - 1;
  renderCfRows();
  cfSchedule();
});
$('cfgrain').addEventListener('click', e => {
  const b = e.target.closest('button');
  if(!b) return;
  cf.grain = b.dataset.g;
  renderCfRows();
  cfSchedule();
});
$('cflink').addEventListener('click', e => {
  const b = e.target.closest('button');
  if(!b) return;
  cf.link = b.dataset.k;
  renderCfRows();
  cfSchedule();
});
for(const id of ['cfrlo', 'cfrhi']) $(id).addEventListener('input', () => {
  cf.rlo = $('cfrlo').value; cf.rhi = $('cfrhi').value; cfSchedule();
});
$('cfhorizon').addEventListener('input', () => {
  const typed = Number.parseInt($('cfhorizon').value, 10);
  if(Number.isFinite(typed)) cf.horizon = typed;
  $('cftailnote').textContent = cashflowTailNote(
    effectiveHorizon(cf.horizon, cf.periods.length), cf.periods.length);
  cfSchedule();
});
$('cfhorizon').addEventListener('change', () => {
  cf.horizon = effectiveHorizon($('cfhorizon').value, cf.periods.length);
  $('cfhorizon').value = cf.horizon;
  $('cftailnote').textContent = cashflowTailNote(cf.horizon, cf.periods.length);
});
$('cfdebton').addEventListener('change', () => {
  cf.debtOn = $('cfdebton').checked;
  keepScroll(() => { $('cfdebtfields').hidden = !cf.debtOn; });
  cfScrollHold = scrollY;   // the repaint that follows (a moment later) may not move the page either
  cfSchedule();
});
for(const [id, key] of [['cfdscr', 'dscr'], ['cfrd', 'rd'], ['cften', 'tenor']])
  $(id).addEventListener('input', () => { cf[key] = $(id).value; cfSchedule(); });
$('cfcase').addEventListener('change', () => { cf.sizingCase = $('cfcase').value; cfSchedule(); });
function cfSchedule(){
  syncExampleButtons(cashflowExampleButtons);
  clearTimeout(cfTimer);
  cfTimer = setTimeout(() => { cfTimer = null; cfPaint(); }, 120);
}
function ensureFreshCashflow(){
  if(!cfTimer) return;
  clearTimeout(cfTimer); cfTimer = null;
  cfPaint();
}

function cfParse(){
  return parseCashflowInputs({
    periods: cf.periods, horizon: cf.horizon, grain: cf.grain, link: cf.link,
    rateLower: cf.rlo, rateUpper: cf.rhi, debtEnabled: cf.debtOn,
    dscr: cf.dscr, costOfDebt: cf.rd, tenor: cf.tenor, sizingCase: cf.sizingCase,
  });
}
function cfPaint(){
  if(pageMode !== 'cf') return;
  updateModelTrace();
  const parsed = cfParse();
  const spec = parsed.spec;
  if(!spec){
    const detail = parsed.baseErrors.join(' ') || 'Every period needs two numbers (k and M suffixes are allowed). The discount rate needs two percentages.';
    $('cfwrap').innerHTML = '<p class="placeholder">Waiting for ranges: ' + detail + '</p>';
    cfResult = null; cfSig = ''; cfSvg = '';
    clearTimeout(cfLinkTimer); $('cflinkline').hidden = true;
    $('cftout').textContent = '—';
    $('cfwarn').textContent = '';
    $('cfdebtbox').hidden = true;
    clearTimeout(cfHashTimer);
    cfHashTimer = setTimeout(cfWriteHash, 400);
    return;
  }
  const sig = JSON.stringify(spec);
  if(sig !== cfSig){
    cfResult = simulateCashflow(spec, {seed: CF_SEED, n: CF_N});
    cfSpec = spec;
    cfSig = sig;
    cfSvg = '';
  }
  $('cfmethod').textContent = cashflowMethod(cfSpec, cfResult.horizon, CF_N, cfResult.bandN);
  const cfW = $('cfwrap').clientWidth, svg = renderCashflow(cfResult, cfSpec, {colors: themeColors(), measure, width: cfW});   // a phone gets a drawing laid out for it
  if(svg !== cfSvg){ $('cfwrap').innerHTML = svg; cfSvg = svg; }
  $('cfwarn').textContent = parsed.debtErrors.length ? 'Debt sizing is paused: ' + parsed.debtErrors.join(' ') : '';
  // debt sizing only makes sense for an investment (money out then in)
  $('cfdebtbox').hidden = cfResult.framing !== 'invest';
  $('cfdebtfields').hidden = !cf.debtOn;
  clearTimeout(cfLinkTimer); cfLinkTimer = setTimeout(cfPaintLinks);
  cfRenderThresh();
  clearTimeout(cfHashTimer);
  cfHashTimer = setTimeout(cfWriteHash, 400);
  if(cfScrollHold !== null){ const y = cfScrollHold; cfScrollHold = null; if(scrollY !== y) scrollTo(scrollX, y); }
}
/* What each link choice would show. It runs the cashflow twice more, so it follows the main result, and it is
   kept while only the choice or the debt changes: neither moves it. */
function cfLinkText(){
  const key = JSON.stringify({...cfSpec, link: 0, debt: 0, debtError: 0});
  if(cfLinks?.key !== key) cfLinks = {key, text: linkLine(linkReading(cfSpec, cfResult, {seed: CF_SEED, n: CF_N}), cfResult)};
  return cfLinks.text;
}
function cfPaintLinks(){
  if(pageMode !== 'cf' || !cfResult) return;
  const text = cfLinkText();
  $('cflinkline').textContent = text; $('cflinkline').hidden = !text;
}
function cfRenderThresh(){
  const el = $('cftout');
  const t = $('cftin').value.trim() ? parseNum($('cftin').value) : 0;
  if(!cfResult || !isFinite(t)){ el.textContent = '—'; return; }
  const s = cfResult.npvSorted;
  let lo = 0, hi = s.length;
  while(lo < hi){ const m = (lo + hi) >> 1; if(s[m] <= t) lo = m + 1; else hi = m; }
  const p = (s.length - lo) / s.length;
  el.textContent = pctProb(p, 'whole');
}
$('cftin').addEventListener('input', () => { cfRenderThresh(); cfWriteHashSafe(); });

for(const ex of CF_EXAMPLES){
  const b = document.createElement('button');
  b.className = 'chip';
  b.textContent = ex.name;
  b.dataset.example = ex.name;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    syncExampleButtons(cashflowExampleButtons, ex.name);
    cf.link = 'none';
    cf.grain = ex.grain; cf.horizon = ex.horizon; cf.rlo = ex.rlo; cf.rhi = ex.rhi;
    cf.periods = ex.periods.map(p => ({...p}));
    cf.debtOn = !!ex.debtOn;
    cf.dscr = ex.dscr || '1.30'; cf.rd = ex.rd || '6.5';
    cf.tenor = ex.tenor || ''; cf.sizingCase = ex.sizingCase || 'central';
    renderCfRows();
    cfPaint();
  });
  cashflowExampleButtons.push(b);
  $('cfchips').appendChild(b);
}

function cfExport(embed = true){
  ensureFreshCashflow();
  return cfResult ? (embed ? embedHouseFont : svg => svg)(renderCashflow(cfResult, cfSpec, {colors: themeColors(), measure, intent: 'native', title: cfTitle()})) : null;
}
wireExports({buttons: {dlsvg: $('cfsvg'), dlpng: $('cfpng'), copypng: $('cfcopypng')},
  getSvg: fontsReadyFor(cfExport),
  slug: () => cfResult && cfResult.framing === 'runway' ? 'runway' : 'cashflow-npv'});
$('cfcopydoc').addEventListener('click', async () => {
  ensureFreshCashflow();
  if(!cfResult) return;
  clearTimeout(cfHashTimer);
  await cfWriteHash();
  const md = cashflowMarkdown(cfResult, cfSpec, location.href, {periods: cf.periods, rate: {lo: cf.rlo, hi: cf.rhi}}, cfLinkText());
  try{
    await navigator.clipboard.writeText(md);
    $('cfcopydoc').textContent = 'Copied';
    setTimeout(() => { $('cfcopydoc').textContent = 'Copy as Markdown'; }, 1500);
  }catch(e){ prompt('Copy this text:', md); }
});

function cfWriteHash(){
  return writeHashState(cashflowHashState(cf, $('cftin').value));
}
function cfWriteHashSafe(){ clearTimeout(cfHashTimer); cfHashTimer = setTimeout(cfWriteHash, 100); }

/* cashflow boot: the hash decides the mode */
if(boot && boot.m === 'cf'){
  if(['year', 'month'].includes(boot.g)) cf.grain = boot.g;
  if(isFinite(+boot.h)) cf.horizon = Math.max(1, Math.min(60, +boot.h));
  cf.link = linkOf(boot.k) ?? 'none';
  if(typeof boot.rl === 'string') cf.rlo = boot.rl;
  if(typeof boot.rh === 'string') cf.rhi = boot.rh;
  const linked = periodsFromLink(boot.p);          // an entry that is not a pair is skipped, never a crash
  if(linked.length) cf.periods = linked;
  cf.horizon = effectiveHorizon(cf.horizon, cf.periods.length);
  if(typeof boot.ct === 'string') $('cftin').value = boot.ct;
  if(boot.d1){
    cf.debtOn = true;
    if(typeof boot.dscr === 'string') cf.dscr = boot.dscr;
    if(typeof boot.rd === 'string') cf.rd = boot.rd;
    if(boot.ten != null) cf.tenor = String(boot.ten);
    if(boot.dcase === 'downside' || boot.dcase === 'central') cf.sizingCase = boot.dcase;
  }
  setMode('cf');
}

provide({blank: startBlank, examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => loadExample(ex)}))});
wireCopyVerdict($('verdict'), {canCopy: () => !!last && !$('results').classList.contains('is-stale')});

mountModelLink({getState: () => {
  if(pageMode === 'cf'){ensureFreshCashflow();return cashflowHashState(cf, $('cftin').value);}
  ensureFreshEstimate();scenStore[active]=snapshot();
  return targetHashState(compareOn ? {a:packScen(scenStore.A), b:packScen(scenStore.B), on:active} : packScen(scenStore.A), inboundHandoff);
}});
