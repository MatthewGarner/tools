import {rankResultRows, pctStr} from './render.js';
import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountRecentSave} from '../assets/recent-work.js';
/* Simulation + verdict copy live in ./engine.js (pure, tested); this script owns the DOM. */
import {simulate, verdictCopy, flipAnalysis, flipCopy, orderDiff, orderDiffCopy, perRowKnife, sliderScale,
  readWeight, readWobbleWeights, readWobbleScores, readLinkItems, linkShape, parsePaste, pasteMessage, weightWobbleText, wobbleFactorText, NSIM_TEXT} from './engine.js';
import {readHashState, writeHashState, encodeHash, fmt} from '../assets/series.js';
import {note, unreadableLink} from '../assets/link-note.js';
import {captureFlip, applyFlip, motionStill} from '../assets/motion.js';
import {EXAMPLES, DEFAULT_CRITERIA, DEFAULT_EFFORT} from './examples.js';
import {STARTER} from './starter.js';
import {rankMarkdown} from './md.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';

/* the run count on the page is the engine's constant */
for(const el of document.querySelectorAll('[data-runs]')) el.textContent = NSIM_TEXT;

/* ---------- state ---------- */
const $ = id => document.getElementById(id);
let journey, intro, via;
const state = {
  criteria: DEFAULT_CRITERIA.map(c => ({...c})),   // clone — weights are mutated on drag
  effort: {...DEFAULT_EFFORT},
  items: [],           // {name, s:[b1,b2,b3], e}
  k: 3,
  ww: 50,              // weight wobble: ±% as a 90% interval
  sw: 1,               // score wobble: ± points
};
let lastResult = null;
/* the mode: 'scores' (this file) or 'units' (pounds and weeks, ./units-app.js, loaded the first time it is opened).
   Each keeps its own rows; a saved link that carries units rows but opens on scores keeps them untouched in `pendingU`. */
let mode = 'scores', U = null, pendingU = null, wantUnits = false;
/* the verdict as PLAIN prose — the doc export quotes it, and must never inherit
   the display block's kicker or its marked-up figure */
let verdictText = '';
// True while a weight SLIDER is being dragged (pointer down). The live path (liveReweight,
// deterministic FLIP) runs on every input; the full MC resim — which rewrites the verdict
// lines that now sit ABOVE the phone strip — is deferred to release so the control and rows
// don't reflow under the thumb on a drag-and-hold. Typed/keyboard edits keep the safety commit.
let sliderDown = false;
/* the slider just released: the full re-simulation rewrites the lines above the phone strip, and the strip must not move under the finger */
let anchorEl = null;
const clampScore = value => Math.max(1, Math.min(10, value));
// toPrecision scrubs binary float tails (0.6000000000000001) off slider arithmetic
const clampWeight = value => Math.max(0, Number(value.toPrecision(12)));

/* examples + default weights live in ./examples.js (pure, invariant-tested) */

/* the two sentences about the grid follow its actual criteria: their count and their names */
const andList = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
function paintHints(){
  const names = [...state.criteria.map(c => c.name.trim() || 'Criterion'), state.effort.name.trim() || 'Effort'];
  if(state.ratings) names.pop();
  $('phint').textContent = 'Paste one row per '+(state.ratings?'option':'initiative')+' with a name, then ' + names.length + ' numbers (' + names.join(', ') + '). Separate the cells with tabs, commas or pipes. A header row can name the columns in any order. The import replaces the table.';
  $('pastearea').placeholder = (state.ratings?'Design studio':'Onboarding revamp') + names.map((_, i) => '\t' + [8, 7, 5, 6, 4, 3][i % 6]).join('');
  $('snote').textContent = state.ratings?'Rename any criterion. A higher rating always means a better fit.':'Scores are 1–10. Score = weighted benefits ÷ effort. You can rename the criteria.';
}

/* ---------- table rendering ---------- */
function renderHead(){
  const tr = $('headrow');
  tr.textContent = '';
  const th0 = document.createElement('th');
  th0.innerHTML = state.ratings?'<span class="lbl">Option</span>':'<span class="lbl">Initiative</span>';
  tr.appendChild(th0);
  const headScale = sliderScale(state.criteria.map(x => x.w));   // 0 → 2× the largest weight (M3), nice step
  const wstrip = $('wstrip'); wstrip.textContent = '';   // phone weight surface (header is display:none on phones)
  state.criteria.forEach((c, ci) => {
    const th = document.createElement('th');
    const nm = document.createElement('input');
    nm.className = 'cname'; nm.value = c.name;
    nm.setAttribute('aria-label', 'Criterion ' + (ci+1) + ' name');
    const wrow = document.createElement('div');
    wrow.className = 'wrow';
    const wl = document.createElement('span'); wl.textContent = 'w';
    const w = document.createElement('input');
    w.className = 'weight'; w.type = 'number'; w.min = '0'; w.step = '0.5'; w.value = c.w;
    w.setAttribute('aria-label', c.name + ' weight');
    const mkSlider = label => { const s = document.createElement('input');
      s.className = 'wslider'; s.type = 'range'; s.min = '0'; s.max = String(headScale.max); s.step = String(headScale.step);
      s.value = c.w; s.setAttribute('aria-label', label); return s; };
    const sl = mkSlider(c.name + ' weight slider');
    // phone strip control (the header is display:none on phones)
    const srow = document.createElement('div'); srow.className = 'wsrow';
    const sname = document.createElement('input'); sname.className = 'wsname'; sname.value = c.name;
    sname.setAttribute('aria-label', 'Rename criterion ' + (ci+1));
    const swn = document.createElement('input'); swn.className = 'wsnum'; swn.type = 'number'; swn.min = '0'; swn.step = '0.5'; swn.value = c.w;
    swn.setAttribute('aria-label', (c.name || 'Criterion') + ' weight, typed'); swn.inputMode = 'decimal';
    const ssl = mkSlider((c.name || 'Criterion') + ' weight');
    srow.append(sname, swn, ssl); wstrip.appendChild(srow);
    // name edit updates BOTH fields; no resim (names don't affect the numeric result — batch 7)
    const setName = (v, src) => { c.name = v; if(src !== nm) nm.value = v; if(src !== sname) sname.value = v;
      w.setAttribute('aria-label', v + ' weight'); swn.setAttribute('aria-label', (v || 'Criterion') + ' weight, typed'); ssl.setAttribute('aria-label', (v || 'Criterion') + ' weight');
      paintHints(); renderRows(); if(state.ratings) schedule(120); scheduleHashOnly(400); };
    nm.addEventListener('input', () => setName(nm.value, nm));
    sname.addEventListener('input', () => setName(sname.value, sname));
    // drag/type ANY control = live deterministic re-rank (FLIP); MC re-runs on commit (change).
    // NEVER write back to the control the user is typing in (C1: Chrome returns '' for '1.', so a
    // write-back stomps the keystroke). A debounced safety commit (I2) covers drag-back-to-start /
    // typed edits, where `change` may never fire.
    // Never recalibrate max/step here: mid-gesture the ceiling moves under the thumb
    // and (max = 2× largest) compounds exponentially — weights hit 1e13+ in the wild.
    // commit() recalibrates, so a full drag tops out at 2× per gesture by design.
    const setW = (val, src) => {
      if(!isFinite(val)) return;
      c.w = clampWeight(val);
      if(src !== w) w.value = c.w;
      if(src !== sl) sl.value = c.w;
      if(src !== ssl) ssl.value = c.w;
      if(src !== swn) swn.value = c.w;
      liveReweight();
      if(!sliderDown) schedule(600);   // pointer-drag defers the MC resim to release (no reflow under the thumb); typed/keyboard edits keep the safety
    };
    w.addEventListener('input', () => { if(w.value !== '') setW(parseFloat(w.value), w); });
    swn.addEventListener('input', () => { if(swn.value !== '') setW(parseFloat(swn.value), swn); });
    sl.addEventListener('input', () => setW(parseFloat(sl.value), sl));
    ssl.addEventListener('input', () => setW(parseFloat(ssl.value), ssl));
    // a slider drag: hold off the resim while the pointer is down, then commit on release —
    // pointerup is guaranteed even when the value ends where it began (drag-back-to-start),
    // where `change` never fires, so this also subsumes the I2 stuck-fade safety.
    // Recalibration eases the max over ~150ms so the thumb GLIDES to its place on the
    // new scale (an edge-push lands mid-track: the ceiling doubled, the value didn't)
    // instead of teleporting. Value is re-asserted every frame — an intermediate max
    // below a freshly typed value would otherwise clamp it. A new grab snaps to the
    // target first: dragging against a moving ceiling is the runaway bug in miniature.
    let tweenRaf = 0, tweenTarget = 0;
    const setMax = max => [sl, ssl].forEach(ctl => { ctl.max = String(max); ctl.value = c.w; });
    const settleScale = () => { if(tweenRaf){ cancelAnimationFrame(tweenRaf); tweenRaf = 0; setMax(tweenTarget); } };
    const retune = () => {
      const scale = sliderScale(state.criteria.map(x => x.w));
      [sl, ssl].forEach(ctl => { ctl.step = String(scale.step); });
      const from = parseFloat(sl.max);
      settleScale();
      tweenTarget = scale.max;
      if(matchMedia('(prefers-reduced-motion: reduce)').matches || !isFinite(from) || from === scale.max){
        setMax(scale.max); return;
      }
      const t0 = performance.now();
      const frame = now => {
        const k = Math.min(1, (now - t0) / 150), e = 1 - (1 - k) * (1 - k);   // ease-out
        setMax(from + (scale.max - from) * e);
        tweenRaf = k < 1 ? requestAnimationFrame(frame) : 0;
      };
      tweenRaf = requestAnimationFrame(frame);
    };
    [sl, ssl].forEach(el => {
      el.addEventListener('pointerdown', () => { settleScale(); sliderDown = true; });
      const release = () => { if(sliderDown){ sliderDown = false; anchorEl = el; schedule(0); } };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    });
    const commit = () => {
      sliderDown = false;
      const typed = src => src.value === '' ? 0 : clampWeight(parseFloat(src.value));
      c.w = commitSrc === swn ? typed(swn) : typed(w);
      w.value = c.w; swn.value = c.w;
      retune();   // eased recalibration of BOTH sliders (max + step); re-asserts slider values
      schedule(0);
    };
    let commitSrc = w;
    [w, sl, ssl, swn].forEach(el => el.addEventListener('change', () => { commitSrc = el; commit(); }));
    wrow.append(wl, w, sl);
    th.append(nm, wrow);
    tr.appendChild(th);
  });
  const the = document.createElement('th');
  the.className = 'effcol';
  const enm = document.createElement('input');
  enm.className = 'cname'; enm.value = state.effort.name;
  enm.setAttribute('aria-label', 'Effort criterion name');
  enm.addEventListener('input', () => { state.effort.name = enm.value; paintHints(); renderRows(); scheduleHashOnly(400); });   // name-only: no resim (see above)
  const ed = document.createElement('div');
  ed.className = 'wrow'; ed.innerHTML = '<span>÷ divisor</span>';
  the.append(enm, ed);
  if(!state.ratings) tr.appendChild(the);
  tr.appendChild(document.createElement('th'));
}
const itemIds = new WeakMap();
let nextItemId = 0;
const idOf = it => itemIds.get(it) ?? (itemIds.set(it, ++nextItemId), nextItemId);
/* a removal or an undo changes the table's length: the rows below glide, the page's scroll position and everything above stay */
function glide(fn){
  const y = scrollY, old = captureFlip($('rows'), 'data-k');
  fn();
  if(scrollY !== y) scrollTo(scrollX, y);
  applyFlip($('rows'), 'data-k', old);
}
function renderRows(){
  const tb = $('rows');
  tb.textContent = '';
  const slot = removedItems.at(-1);
  const undoRow = () => {
    const tr = document.createElement('tr'), td = document.createElement('td');
    tr.className = 'undorow'; td.colSpan = state.criteria.length + 3;
    tr.dataset.k = 'undo';
    const what = document.createElement('span'); what.className = 'undowhat'; what.textContent = 'Removed ' + (slot.item.name.trim() || 'an initiative');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'Undo removal';
    b.addEventListener('click', undoLast);
    td.append(what, b); tr.appendChild(td);
    return tr;
  };
  state.items.forEach((it, i) => {
    if(slot && slot.index === i) tb.appendChild(undoRow());
    const tr = document.createElement('tr');
    tr.dataset.k = idOf(it);
    const tdn = document.createElement('td');
    tdn.dataset.label = state.ratings?'Option':'Initiative';
    const nm = document.createElement('input');
    nm.className = 'iname'; nm.value = it.name; nm.placeholder = tdn.dataset.label+' name';
    nm.title = it.name;
    nm.setAttribute('aria-label', tdn.dataset.label+' ' + (i+1) + ' name');
    // A preference result names the leader. Ordinary Rank can patch
    // the row label alone without rerunning its simulation.
    nm.addEventListener('input', () => {
      it.name = nm.value; nm.title = nm.value;
      patchInitiativeName(i, nm.value);
      if(state.ratings) schedule(120);
      scheduleHashOnly(400);
    });
    tdn.appendChild(nm);
    tr.appendChild(tdn);
    state.criteria.forEach((c, ci) => {
      const td = document.createElement('td');
      td.dataset.label = c.name;
      const s = document.createElement('input');
      s.className = 'score'; s.type = 'number'; s.min = '1'; s.max = '10'; s.step = '1';
      s.value = it.s[ci];
      s.setAttribute('aria-label', it.name + ' ' + c.name + ' score');
      s.addEventListener('input', () => { if(s.value !== ''){ it.s[ci] = clampScore(parseFloat(s.value)); schedule(120); } });
      s.addEventListener('change', () => {
        it.s[ci] = s.value === '' ? it.s[ci] : clampScore(parseFloat(s.value));
        s.value = it.s[ci];
        if(timer) schedule(0);   // a pending edit commits now; leaving a field that did not change re-renders nothing
      });
      td.appendChild(s);
      tr.appendChild(td);
    });
    const tde = document.createElement('td');
    tde.className = 'effcol';
    tde.dataset.label = state.effort.name;
    const e = document.createElement('input');
    e.className = 'score'; e.type = 'number'; e.min = '1'; e.max = '10'; e.step = '1';
    e.value = it.e;
    e.setAttribute('aria-label', it.name + ' effort score');
    e.addEventListener('input', () => { if(e.value !== ''){ it.e = clampScore(parseFloat(e.value)); schedule(120); } });
    e.addEventListener('change', () => {
      it.e = e.value === '' ? it.e : clampScore(parseFloat(e.value));
      e.value = it.e;
      if(timer) schedule(0);
    });
    tde.appendChild(e);
    if(!state.ratings) tr.appendChild(tde);
    const tdd = document.createElement('td');
    const del = document.createElement('button');
    del.className = 'del'; del.textContent = '×';
    del.setAttribute('aria-label', 'Remove ' + (it.name || 'initiative'));
    del.addEventListener('click', () => {
      removedItems.push({item:it, index:i, capacity:state.k});
      glide(() => { state.items.splice(i, 1); syncCapacity(); renderRows(); });
      schedule(50);
      $('rows').querySelector('.undorow button')?.focus({preventScroll:true});   // the Undo stands where the row was
    });
    tdd.appendChild(del);
    tr.appendChild(tdd);
    tb.appendChild(tr);
  });
  if(slot && slot.index >= state.items.length) tb.appendChild(undoRow());
}

// Restore removed rows without overwriting intervening edits to other rows. The Undo sits where the removed row was.
const removedItems = [];
function undoLast(){
  const removed=removedItems.pop();if(!removed)return;
  const restoreCapacity=state.k === Math.min(removed.capacity,Math.max(1,state.items.length));
  state.items.splice(Math.min(removed.index,state.items.length),0,removed.item);
  glide(() => { syncCapacity(restoreCapacity ? removed.capacity : state.k);renderRows(); });schedule(0);
  $('rows').querySelectorAll('tr:not(.undorow)')[Math.min(removed.index,state.items.length-1)]?.querySelector('.iname')?.focus({preventScroll:true});
}
function clearRemovalHistory(){removedItems.length=0;}

/* ---------- simulation (pure, in ./engine.js) ---------- */
function compute(){ lastResult = simulate(state); }

/* Live drag path: re-rank by the DETERMINISTIC score (cheap — no MC), FLIP the existing rows
   into the new order, update positions + knife pills, fade the MC-derived readouts as pending.
   The full simulate() re-runs on commit (change) via schedule(0), which clears the fade. */
function liveReweight(){
  const holder = $('rrows');
  if(!lastResult || !holder.children.length) return;
  // mirrors engine.js's simulate(): finite-only membership (no >0 requirement), clamped
  // weight/score in the score itself — so live drag order can never disagree with the commit.
  const valid = it => it.s.every(v => isFinite(v)) && isFinite(it.e);
  const score = it => state.criteria.reduce((a, c, ci) => a + clampWeight(c.w || 0) * clampScore(it.s[ci]), 0) / clampScore(it.e);
  // stable sort over index-ascending, NO name tie-break — matches simulate()'s baseOrder exactly
  // (which has none), so genuinely-tied rows don't fake a flip on-screen then snap back on commit (I1)
  const order = state.items.map((_, i) => i).filter(i => valid(state.items[i]))
    .sort((a, b) => score(state.items[b]) - score(state.items[a]));
  if(state.ratings) intro.result('ratings',{baseOrder:order,baseScore:state.items.map(score)},state);
  const old = captureFlip(holder, 'data-item-idx');
  order.forEach((idx, pos) => {
    const row = holder.querySelector('.rrow[data-item-idx="' + idx + '"]');
    if(!row) return;
    holder.appendChild(row);                       // reorder DOM to the new rank
    row.querySelector('.pos').textContent = pos + 1;
  });
  applyFlip(holder, 'data-item-idx', old);
  const knife = perRowKnife(state);
  holder.querySelectorAll('.rrow').forEach(row => row.classList.toggle('knife', !!knife[+row.dataset.itemIdx]));
  $('results').classList.add('pending');           // MC bars/ptop/verdict stale mid-drag → certainty-fade
}

/* ---------- the phone readout ---------- */
const liveEl = $('liveread'), liveBtn = liveEl.querySelector('button');
const livePhone = matchMedia('(pointer: coarse) and (max-width: 700px)');
let liveFocus = false;
const seen = new Map();   // result holder id -> on screen, for whichever mode is showing
/* written once per settled ranking, and only when it differs, so a screen reader hears it once per settle */
function paintLive(){
  const R = lastResult;
  if(!R) return;
  const names = R.baseOrder.slice(0, R.k).map(idx => R.stats.find(x => x.i === idx).name.trim() || 'Unnamed');
  const text = 'Top ' + R.k + ': ' + names.join(' · ');
  if(liveBtn.textContent !== text) liveBtn.textContent = text;
  syncLive();
}
function syncLive(){
  const units = mode === 'units';
  if(units){ const t = U.liveText(document.activeElement) || (liveFocus ? liveBtn.textContent : ''); if(t !== liveBtn.textContent) liveBtn.textContent = t; }
  liveEl.classList.toggle('on', livePhone.matches && liveFocus && !(seen.get(units ? 'urrows' : 'rrows') ?? true) && !!liveBtn.textContent);
  liveEl.classList.toggle('stale', units ? U.pending() : $('results').classList.contains('pending') || !!timer);
}
const liveField = el => el === liveBtn || (!!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !!el.closest('main'));
document.addEventListener('focusin', e => { liveFocus = liveField(e.target); syncLive(); });
document.addEventListener('focusout', () => setTimeout(() => { liveFocus = liveField(document.activeElement); syncLive(); }, 0));
const liveWatch = new IntersectionObserver(entries => { for(const e of entries) seen.set(e.target.id, e.isIntersecting); syncLive(); });
liveWatch.observe($('rrows'));
livePhone.addEventListener?.('change', syncLive);
liveBtn.addEventListener('click', () => {
  document.activeElement?.blur?.();
  (mode === 'units' ? $('uresultcard') : $('results')).scrollIntoView({behavior: motionStill() ? 'auto' : 'smooth', block: 'start'});
});

/* ---------- render results ---------- */
function renderResults(){
  const R = lastResult;
  if(mode==='scores') intro?.result(state.ratings?'ratings':null,R,state);
  if(!R){
    $('ph').style.display = 'block';
    $('results').style.display = 'none';
    verdictText = '';
    paintVerdict($('verdict'), '', '');
    return;
  }
  $('ph').style.display = 'none';
  $('results').style.display = 'block';
  $('results').classList.remove('pending');   // fresh MC — the readouts are current again
  const {stats, baseOrder, n, k} = R;

  const {headline, body, contested=[], fig=''} = state.ratings ? journey.offerSummary(state,R) : verdictCopy(stats, k, {setShare: R.setShare});
  verdictText = headline + body;
  paintVerdict($('verdict'), headline, fig);
  /* the display line is the headline alone; the reasoning and the tie list are
     supporting text, muted, below the block */
  $('subverdict').textContent = body.trim() + (contested.length
    ? ' Not settled: ' + contested.map(s => s.name + ' (' + pctStr(s.ptop) + ')').join(' · ')
    : '');

  const fc = flipCopy(flipAnalysis(state), state.ww);
  const fl = $('flipline');
  fl.className = 'flipline' + (fc.tone === 'fragile' ? ' fragile' : '');
  // The relative variation probe cannot turn a zero weight back on.
  fl.textContent = state.ratings && state.criteria.some(c=>!c.w)
    ? 'The trials leave zero weights at zero. Try a positive weight in “What could change this?” to bring that criterion back.'
    : fc.text;

  const holder = $('rrows');
  const old = captureFlip(holder, 'data-item-idx');   // however the order changed (a typed score, a weight, an import), the rows glide
  const knife = perRowKnife(state);   // per-row ±10% fragility (I10 — labelled below)
  holder.innerHTML = rankResultRows(R, knife);
  applyFlip(holder, 'data-item-idx', old);
  paintLive();
}

/* ---------- copy for a doc ---------- */
const brief = $('rankbrief');
brief.onclick = async () => {
  const at = mode;
  brief.disabled = true;
  const message = $(at === 'units' ? 'uexportstatus' : 'exportstatus');
  message.hidden = true;
  try{
    const [{reviewBrief}, {priorityBrief}, {handoffHref,handoffMeta}] = await Promise.all([
      import('../assets/workshop-review.js'), import('./brief.js'), import('../assets/handoff.js')
    ]);
    if(mode !== at) return;
    const plan = at === 'units';
    const result = plan ? await U.finalPlan() : timer || sliderDown ? simulate(state) : lastResult;
    if(mode !== at) return;
    if(!result || plan && !result.readable){
      message.textContent = 'Wait for a current result before making a brief.';
      message.hidden = false;
      return;
    }
    reviewBrief(priorityBrief(result,plan ? null : state),
      t => handoffHref('/case/',{t,e:0},handoffMeta('rank','priority-model','','/rank/')));
  }catch{
    message.textContent = 'Could not open the brief. Try again or copy the full table as Markdown.';
    message.hidden = false;
  }finally{ brief.disabled = false; }
};
let copyTimer = 0;
$('copydoc').addEventListener('click', async () => {
  clearTimeout(timer); timer = null;
  compute(); renderResults();
  if(!lastResult) return;
  const exportState = hashState();
  const {stats, baseOrder, k} = lastResult;
  const knife = perRowKnife(state);
  const link = new URL(location.pathname, location.origin);
  // Capture the snapshot and the table before the asynchronous URL encoding.
  const figure = state.ratings ? journey.ratingsFigure(state.criteria,state.items) : '';
  const info = {
    ratings: state.ratings,
    criteria: state.criteria.map(c=>({...c})), effort: {...state.effort}, items: state.items.map(r=>({...r,s:[...r.s]})), k,
    rows: baseOrder.map((idx, pos) => { const s = stats.find(x => x.i === idx);
      return {pos: pos + 1, name: s.name, med: s.med + 1, p10: s.p10 + 1, p90: s.p90 + 1, ptop: pctStr(s.ptop), knife: !!knife[idx]}; }),
    verdict: verdictText, flip: $('flipline').textContent,
    wobble: 'Variation: ' + weightWobbleText(exportState.w) + ', scores ±' + exportState.s + ' points',
    runs: NSIM_TEXT + ' runs'};
  link.hash = await encodeHash(exportState);
  const txt = rankMarkdown({...info,link:link.href}) + figure;
  const say = t => { $('exportstatus').textContent = t; $('exportstatus').hidden = !t; };
  say('');
  try{
    await navigator.clipboard.writeText(txt);
    if(info.ratings) say(figure?'Copied the table and a Volvelle snapshot of the current scores.':'Copied the table. These inputs cannot be shown exactly as a Volvelle matrix.');
    $('copydoc').textContent = 'Copied';
    clearTimeout(copyTimer); copyTimer = setTimeout(() => { $('copydoc').textContent = 'Copy as Markdown'; }, 2000);
  }catch(e){ say('This browser blocked the copy. Copy the Markdown from the dialog.'); prompt('Copy the Markdown:', txt); }
});

/* ---------- URL state ---------- */
function hashState(){
  const s = {
    c: state.criteria.map(c => [c.name, c.w]),
    e: [state.effort.name, state.effort.w],
    i: state.items.map(it => [it.name, ...it.s, it.e]),
    k: state.k, w: state.ww, s: state.sw,
  };
  if(via) s.via=via;
  if($('oda').value.trim() || $('odb').value.trim()) s.o = [$('oda').value, $('odb').value];
  if(U) s.u = U.link(); else if(pendingU) s.u = pendingU;   // alongside the scores fields, never instead of them
  if(mode === 'units') s.m = 'u';
  return s;
}
function writeHash(){ return writeHashState(hashState()); }
async function readHash(){
  try{
    const key=location.hash.slice(1);
    const known=v=>v==='offers'||v==='capacity';
    const initial=known(key);
    let s=initial?null:await readHashState();
    if(initial||known(s?.via)){
      journey=await import('./decision-start.js');
      if(initial) s=journey.start(key,{...hashState(), i:EXAMPLES[0].items, k:EXAMPLES[0].k});
    }
    const shape = linkShape(s);
    if(!shape) return false;
    if(journey){
      via=s.via;
      state.ratings=via==='offers';
      intro=journey.mount(via,$,initial,hashState,()=>U.finalPlan());
    }
    if(shape.left) note('This link has ' + (shape.rows.length + shape.left) + ' initiatives. Rank keeps the first ' + shape.rows.length + '.');
    state.criteria = s.c.map(p => ({name:String(p[0]), w:readWeight(p[1])}));
    if(Array.isArray(s.e)) state.effort = {name:String(s.e[0]), w:+s.e[1] || 1};
    /* the same bounds as the controls: scores 1-10, weight wobble 0-200, score wobble 0-5; an
       unreadable cell keeps its row (as the new-row score 5) so no other row changes place */
    state.items = readLinkItems(shape.rows, state.criteria.length);
    if(state.ratings) for(const item of state.items)item.e=1;
    if(isFinite(+s.k)) state.k = +s.k;
    const ww = readWobbleWeights(s.w), sw = readWobbleScores(s.s);
    if(ww !== null) state.ww = ww;
    if(sw !== null) state.sw = sw;
    if(s.u && typeof s.u === 'object' && Array.isArray(s.u.i)){ pendingU = s.u; wantUnits = s.m === 'u'; }
    if(Array.isArray(s.o)){
      $('oda').value = String(s.o[0] || '');
      $('odb').value = String(s.o[1] || '');
    }
    return true;
  }catch(e){ return false; }
}

/* ---------- ranking diff (#87) ---------- */
function renderOrderDiff(){
  const aTxt = $('oda').value, bTxt = $('odb').value;
  const v = $('odverdict'), rows = $('odrows');
  rows.textContent = '';
  if(!aTxt.trim() || !bTxt.trim()){ v.hidden = true; return; }
  const d = orderDiff(aTxt.split('\n'), bTxt.split('\n'));
  v.hidden = false;
  v.textContent = orderDiffCopy(d);
  for(const m of d.movers.slice(0, 8)){
    const row = document.createElement('div');
    row.className = 'odrow';
    const nm = document.createElement('span');
    nm.className = 'nm'; nm.textContent = m.title; nm.title = m.title;
    const mv = document.createElement('span');
    mv.className = 'mv'; mv.textContent = '#' + m.a + ' → #' + m.b;
    const dl = document.createElement('span');
    dl.className = 'dl' + (m.delta < 0 ? ' up' : '');
    dl.textContent = (m.delta < 0 ? '▲' : '▼') + Math.abs(m.delta);
    row.append(nm, mv, dl);
    rows.appendChild(row);
  }
  if(d.movers.length > 8){
    const more = document.createElement('div');
    more.className = 'odrow';
    more.innerHTML = '<span class="nm" style="color:var(--muted)">+ ' + (d.movers.length - 8) + ' more</span>';
    rows.appendChild(more);
  }
}
let odTimer = null;
for(const id of ['oda', 'odb']) $(id).addEventListener('input', () => {
  clearTimeout(odTimer);
  odTimer = setTimeout(() => {
    renderOrderDiff();
    clearTimeout(hashTimer);
    hashTimer = setTimeout(writeHash, 400);
  }, 120);
});

/* ---------- wiring ---------- */
let timer = null, hashTimer = null;
function schedule(ms){
  intro?.invalidate();
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const anchor = anchorEl; anchorEl = null;
    const top = anchor ? anchor.getBoundingClientRect().top : 0;
    compute();
    renderResults();
    if(anchor){ const d = anchor.getBoundingClientRect().top - top; if(Math.abs(d) > 0.5) scrollBy(0, d); }   // the lines above rewrote: the page moves, the slider does not
    clearTimeout(hashTimer);
    hashTimer = setTimeout(writeHash, 400);
  }, ms);
}
/* name-only edits (criterion/effort/initiative) skip the full resim
   entirely — they route here instead of schedule() (batch 7). */
function scheduleHashOnly(ms){
  intro?.invalidate();
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, ms);
}
/* live-patch an initiative's row label in the results panel without a
   resim: the row carries data-item-idx (== stats[].i, the original
   state.items index) and the bar carries its med/p10/p90 so the
   aria-label can be rebuilt with the new name alone. No-op if the results
   panel isn't showing this item yet (e.g. before the first compute()). */
function patchInitiativeName(i, name){
  const row = $('rrows').querySelector('.rrow[data-item-idx="' + i + '"]');
  if(!row) return;
  const nm = row.querySelector('.nmtext');
  nm.textContent = name; nm.title = name;
  const bar = row.querySelector('.rankbar');
  bar.setAttribute('aria-label', name + ': median rank ' + bar.dataset.med +
    ', 90% range ' + bar.dataset.p10 + ' to ' + bar.dataset.p90);
}
$('addrow').addEventListener('click', () => {
  state.items.push({name:'', s: state.criteria.map(() => 5), e: state.ratings?1:5});
  syncCapacity();
  renderRows();
  const added = [...$('rows').querySelectorAll('tr:not(.undorow)')].at(-1);
  added.classList.add('row-in');
  added.querySelector('.iname').focus();
  schedule(50);
});
function syncCapacity(raw = state.k){
  const max = Math.max(1, state.items.length);
  state.k = Math.max(1, Math.min(max, parseInt(raw, 10) || 1));
  $('kin').max = String(max);
  $('kin').value = state.k;
}
$('kin').addEventListener('input', () => {
  syncCapacity($('kin').value);
  schedule(120);
});
const paintWobble = () => { $('wwx').textContent = wobbleFactorText(state.ww); };
$('ww').addEventListener('input', () => {
  state.ww = readWobbleWeights(parseFloat($('ww').value)) ?? 0;
  paintWobble();
  schedule(120);
});
$('sw').addEventListener('input', () => {
  state.sw = readWobbleScores(parseFloat($('sw').value)) ?? 0;
  schedule(120);
});
for(const id of ['ww', 'sw']) $(id).addEventListener('change', () => { $(id).value = state[id]; paintWobble(); });

/* ---------- paste import ---------- */
const pasteOpen = () => $('pastebox').classList.contains('open');
function setPaste(open, {focus = true} = {}){
  $('pastebox').classList.toggle('open', open);
  $('pastebtn').setAttribute('aria-expanded', String(open));
  if(open && focus) $('pastearea').focus();
}
$('pastebtn').setAttribute('aria-expanded', 'false');
$('pastebtn').addEventListener('click', () => setPaste(!pasteOpen()));
document.addEventListener('keydown', e => {
  if(e.key === 'Escape' && pasteOpen() && ($('pastebox').contains(document.activeElement) || document.activeElement === $('pastebtn'))){
    e.preventDefault(); setPaste(false); $('pastebtn').focus({preventScroll:true});
  }
});
$('pastego').addEventListener('click', () => {
  const names = [...state.criteria.map(c => c.name), state.effort.name];   // the page's own columns, whatever their number
  if(state.ratings) names.pop();
  const result = parsePaste($('pastearea').value, names, state.ratings);
  const message = pasteMessage(result), {items} = result;
  $('perr').textContent = message;
  if(!items.length) return;
  clearRemovalHistory();
  state.items = items;
  syncCapacity();
  renderRows();
  if(!message){
    setPaste(false, {focus: false});
    $('pastearea').value = '';
  }
  $('rows').querySelector('.iname')?.focus({preventScroll:true});   // the Import button closed: focus goes to the first imported row
  schedule(50);
});
/* ---------- the two modes ---------- */
const hashLink = async () => { const link = new URL(location.pathname, location.origin); link.hash = await encodeHash(hashState()); return link.href; };
async function ensureUnits(){
  if(U) return;
  const {mountUnits, readUnitsLink} = await import('./units-app.js');
  if(U) return;
  const units = pendingU ? readUnitsLink({m: 'u', u: pendingU}).units : null;
  U = mountUnits({$, persist: () => scheduleHashOnly(400), hashLink, initial: units, figure: journey?.planFigure, onRender: r => { if(mode==='units') intro?.result('units',r); syncLive(); }});
  liveWatch.observe($('urrows'));
  pendingU = null;
}
function offerMode(){
  provide(mode === 'units'
    ? {blank: U.blank, examples: U.examples}
    : state.ratings ? journey.offerExamples(loadItems)
    : {blank: () => loadItems(STARTER.items, STARTER.k), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => loadItems(ex.items, ex.k)}))});
}
async function setMode(next,initial=false){
  if(next === mode) return;
  if(next === 'units') await ensureUnits();
  mode = next;
  const units = mode === 'units';
  $(units ? 'ucopydoc' : 'copydoc').after(brief);
  $('pane-scores').hidden = units; $('resultcard').hidden = units; $('about-scores').hidden = units;
  const aboutUnits = document.getElementById('about-units'); if(aboutUnits) aboutUnits.hidden = !units;
  $('pane-units').hidden = !units; $('uresultcard').hidden = !units;
  $('mode-scores').setAttribute('aria-pressed', String(!units));
  $('mode-units').setAttribute('aria-pressed', String(units));
  intro?.show(units);
  offerMode();
  if(intro&&!initial) scrollTo(0,0);
  if(units){ clearTimeout(timer); timer = null; U.render(); } else { schedule(0); paintLive(); }
  syncLive();   // scores re-simulates on return, as after any edit
  if(!initial) scheduleHashOnly(50);
}
$('mode-scores').addEventListener('click', () => setMode('scores'));
$('mode-units').addEventListener('click', () => setMode('units'));

const loadItems = (items, k) => {
  clearRemovalHistory();
  state.items = items.map(r => ({name:r[0], s:r.slice(1, 4), e:r[4]}));
  syncCapacity(k);
  renderRows();
  schedule(50);
};
/* File > New and Examples; rank opens on a full example and the only other route to your own
   list was deleting five rows one at a time. */
offerMode();
mountAssistantItems({tool: 'rank', copyOnly: true});   // File > Copy syntax for an assistant, in both modes; the table goes into the page's own paste box

const linkRead = await readHash();
if(!linkRead) unreadableLink(false);
if(linkRead){ syncCapacity(); $('ww').value = state.ww; $('sw').value = state.sw; renderOrderDiff(); }
else {
  // Open on a real, contested backlog (not 3 identical rows that never re-sort) so the
  // drag-weights mechanism is live and a knife-edge shows the moment you land. Matches
  // the first chip, and never writes the hash (readHash's absence is the trigger).
  const ex = EXAMPLES[0];
  state.items = ex.items.map(r => ({name: r[0], s: r.slice(1, 4), e: r[4]}));
  syncCapacity(ex.k);
}
paintWobble();
wireCopyVerdict($('verdict'));
paintHints();
renderHead();
renderRows();
if(state.ratings)offerMode();
if(wantUnits) await setMode('units',true);
else { intro?.show(false); compute(); renderResults(); }
for(const el of document.querySelectorAll('[data-boot]')) el.removeAttribute('data-boot');

/* print is the light ranking alone: the page is light for the moment the sheet is made, then returns to the viewer's theme */
let printTheme = null;
addEventListener('beforeprint', () => { printTheme = document.documentElement.dataset.theme ?? ''; document.documentElement.dataset.theme = 'light'; });
addEventListener('afterprint', () => { if(printTheme !== null){ if(printTheme) document.documentElement.dataset.theme = printTheme; else delete document.documentElement.dataset.theme; printTheme = null; } });

mountRecentSave({getState:hashState});
