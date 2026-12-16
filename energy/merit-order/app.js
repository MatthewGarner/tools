import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader, exportDate} from '../../assets/energy-header.js';
import {wireModelLink, mountTargetPicker} from '../../assets/energy-interaction.js';
// energy/merit-order/app.js
/* DOM shell: sliders/chips/drag/edit → buildStack → dispatch() → SVG stack +
   verdict + exports. Engine/stack/scenarios/render are pure; the DOM lives here.
   State is {condition, params, adv}: params drive buildStack; adv is per-block
   hand-edits ({name:[cap,cost]}); condition names the active Conditions preset. */
import {dispatch} from './engine.js';
import {renderStack, toMarkdown, buildVerdict, buildVerdictParts, verdictSentences, outcomeLine, importLine, receiptLines as makeReceiptLines, calloutMath, isPriced, priceDomain, fmtMoney, MERIT_PALETTE} from './render.js';
import {buildStack, applyAdv, editAdv, importsOffer} from './stack.js';
import {DEFAULT_PARAMS, CONDITIONS, paramsFor, conditionNote, WORLDS} from './scenarios.js';
import {encodeStateV2, decodeStateV2} from './state.js';
import {readHashState, writeHashState} from '../../assets/series.js';
import {stateChangedFromBoot, noteUnreadableLink} from '../../assets/hash-boot.js';
import {measure, themeColors, onThemeChange, isDark} from '../../assets/app-common.js';
import {wireExports} from '../../assets/exports.js';
import {narrowWidth, watchNarrowBucket} from '../../assets/narrow-width.js';
import {mountMotion, motionStill} from '../../assets/motion.js';
import {REVEAL} from './motion-spec.js';
import {rafBatched} from '../../assets/schedule.js';
import {trapPopoverFocus} from '../../assets/popover-focus.js';
import {paintMetrics, paintVerdict, wireCopyVerdict} from '../../assets/verdict.js';
import {createPointerDrag, calloutPosition} from './interactions.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import './face-house.js';
import {useHouseLive, GENERIC} from './face.js';

if (typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const chartwrap = $('chartwrap');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = mountMotion(chartwrap);   // owns the memoized swap + reveal/FLIP
  const fmtGW = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const catalogue = () => WORLDS[state.world].catalogue;
  const installedOf = name => { const t = catalogue().find(x => x.label === name); return t ? t.installed : null; };
  const demandMax = () => WORLDS[state.world].params.demandMax;

  /* ---- state ---- */
  let state = {world: 'gbToday', condition: null, params: {...WORLDS.gbToday.params}, adv: {}};
  let hashTimer = null, booted = false;
  const urlDirty = stateChangedFromBoot();
  let wasNegative = false, lastMarginalName;
  let note = '';   // one-sentence explanation after a Conditions chip that changed nothing; cleared by the next edit

  const currentStack = () => applyAdv(buildStack(state.params, catalogue()), state.adv);
  const currentState = () => ({generators: currentStack(), demand: state.params.demand, wind: state.params.wind});
  const palette = () => MERIT_PALETTE[isDark() ? 'dark' : 'light'];

  /* ---- narrow-render width: measure #chartwrap, mirroring cycles/risk-transfer ---- */
  const NARROW = 520;   // also used below for the drag-hit x0/x1 geometry
  /* the stack is drawn at the pane's own width, so its 12px text is 12px on screen; a narrow pane gets the narrow layout */
  function renderWidth(){ return Math.round(chartwrap.clientWidth) || narrowWidth(chartwrap); }
  const plotHeight = w => w && w < NARROW ? 340 : Math.round(Math.max(320, Math.min(460, (w || 1200) * 0.42)));

  /* ---- chart geometry the drag math needs (demand ceiling is world-dependent) ---- */
  function chartDomainMax(){
    const totalOffered = currentStack().reduce((s, g) => s + g.capacity, 0);
    return Math.max(totalOffered, state.params.demand, 1) * 1.04;
  }

  /* ---- demand-drag hit-rect: one persistent node, re-parented after each swap ---- */
  const hitRect = document.createElement('div');
  hitRect.className = 'demand-hit';
  hitRect.setAttribute('aria-hidden', 'true');

  function positionHitRect(){
    const line = chartwrap.querySelector('.demand-line');
    if(!line) return;
    const tag = chartwrap.querySelector('.demand-tag');
    const wrapRect = chartwrap.getBoundingClientRect();
    const lineRect = line.getBoundingClientRect(), tagRect = tag ? tag.getBoundingClientRect() : lineRect;
    const top = Math.min(lineRect.top, tagRect.top), bottom = Math.max(lineRect.bottom, tagRect.bottom);
    const cx = lineRect.left + lineRect.width / 2 - wrapRect.left + chartwrap.scrollLeft;
    const HIT_W = Math.max(44, tag ? tagRect.width : 0);
    hitRect.style.left = (cx - HIT_W / 2) + 'px';
    hitRect.style.top = (top - wrapRect.top + chartwrap.scrollTop) + 'px';
    hitRect.style.width = HIT_W + 'px';
    hitRect.style.height = (bottom - top) + 'px';
  }

  function clientXToGW(clientX){
    const svgEl = chartwrap.querySelector('svg');
    if(!svgEl || !svgEl.createSVGPoint) return state.params.demand;
    const ctm = svgEl.getScreenCTM();
    if(!ctm) return state.params.demand;
    const pt = svgEl.createSVGPoint();
    pt.x = clientX; pt.y = 0;
    const p = pt.matrixTransform(ctm.inverse());
    // width-aware bounds: must match render.js's x0/x1 (isNarrow ? 44 : 116, W - 14 or 32)
    const w = svgEl.viewBox.baseVal.width || 1200;
    const x0 = w < NARROW ? 44 : 116, x1 = w - (w < NARROW ? 14 : 32);
    const gw = ((p.x - x0) / (x1 - x0)) * chartDomainMax();
    return clamp(gw, 0, demandMax());
  }

  /* snap to the exact cumulative-capacity boundary (marginal-flip point) within 0.5 GW */
  function snapDemand(gw){
    const result = dispatch(currentStack(), state.params.demand);
    let running = 0; const bounds = [0];
    for(const g of result.sorted){ running += g.capacity; bounds.push(running); }
    let snapped = null, best = 0.5;
    for(const b of bounds){ const d = Math.abs(gw - b); if(d <= best){ snapped = b; best = d; } }
    return snapped !== null ? snapped : Math.round(gw * 10) / 10;
  }

  const dragMove = rafBatched((clientX, pointerId) => {
    if(demandDrag.activePointerId !== pointerId) return;   // pointer may have ended before this frame
    state.params.demand = Math.min(demandMax(), snapDemand(clientXToGW(clientX)));
    markCustom();
    render(false);
  });
  const demandDrag = createPointerDrag({
    capture(pointerId){ chartwrap.setPointerCapture(pointerId); },
    release(pointerId){ if(chartwrap.hasPointerCapture(pointerId)) chartwrap.releasePointerCapture(pointerId); },
    onMove: dragMove,
    onSettle(){ render(true); },
  });
  hitRect.addEventListener('pointerdown', e => {
    if(demandDrag.start(e.pointerId) && e.pointerType === 'mouse') e.preventDefault();
  });
  chartwrap.addEventListener('pointermove', e => demandDrag.move(e.pointerId, e.clientX));
  chartwrap.addEventListener('pointerup', e => demandDrag.finish(e.pointerId));
  chartwrap.addEventListener('pointercancel', e => demandDrag.cancel(e.pointerId));
  chartwrap.addEventListener('lostpointercapture', e => demandDrag.lost(e.pointerId));

  /* ---- hot-path DOM queries: both chip groups are static markup (fixed
     World/Conditions buttons, see index.html) — cache once like mustrunButtons
     below, instead of re-querying on every click/render (batch 7). ---- */
  const worldChips = [...document.querySelectorAll('#worlds .chip[data-world]')];
  const presetChips = [...document.querySelectorAll('#presets .chip[data-preset]')];

  /* ---- must-run segmented toggle ---- */
  const mustrunButtons = [...document.querySelectorAll('#mustrunseg button[data-mustrun]')];
  mustrunButtons.forEach(b => b.setAttribute('role', 'radio'));
  function syncMustRunSeg(on){
    for(const b of mustrunButtons){
      const active = (b.dataset.mustrun === 'on') === on;
      b.classList.toggle('on', active);
      b.setAttribute('aria-checked', String(active));
    }
  }
  mustrunButtons.forEach(b => b.addEventListener('click', () => {
    const on = b.dataset.mustrun === 'on';
    state.params.mustRunOn = on;
    syncMustRunSeg(on);
    $('depthctl').hidden = !on;
    markCustom();
    closeCallout();
    render(true);
  }));

  /* ---- sliders: input = live cut, change = settle ---- */
  const markCustom = () => { state.condition = 'custom'; note = ''; };   // any manual edit leaves the active preset
  function wireDial(id, apply){
    const el = $(id);
    el.addEventListener('input', () => { apply(+el.value); markCustom(); render(false); });
    el.addEventListener('change', () => { apply(+el.value); markCustom(); render(true); });
  }
  wireDial('demand', v => { state.params.demand = v; });
  wireDial('gas',    v => { state.params.gas = v; });
  wireDial('carbon', v => { state.params.carbon = v; });
  wireDial('wind',   v => { state.params.wind = v / 100; });
  wireDial('solar',  v => { state.params.solar = v / 100; });
  wireDial('depth',  v => { state.params.mustRunDepth = v; });

  /* ---- Worlds (full stack) + Conditions (overlay on the current world) ---- */
  function applyWorld(key){
    closeCallout();
    note = '';
    state = {world: key, condition: null, params: {...WORLDS[key].params}, adv: {}};
    syncControls();
    render(true);
  }
  function applyCondition(key){
    closeCallout();
    state = {world: state.world, condition: key || null, params: paramsFor(state.world, key || null), adv: {}};
    note = key ? conditionNote(state.world, key) : '';
    syncControls();
    render(true);
  }
  for(const btn of worldChips){
    btn.addEventListener('click', () => applyWorld(btn.dataset.world));
  }
  for(const btn of presetChips){
    btn.addEventListener('click', () => applyCondition(btn.dataset.preset));
  }

  /* ---- per-block edit callout ---- */
  let activeCallout = null;
  const plantEl = name => [...chartwrap.querySelectorAll('g[data-plant]')].find(el => el.dataset.plant === name);
  function positionCallout(pop, el){
    const pos = calloutPosition(el.getBoundingClientRect(), pop.getBoundingClientRect(),
      {width: innerWidth, height: innerHeight});
    pop.style.left = pos.left + 'px';
    pop.style.top = pos.top + 'px';
  }
  function reanchorCallout(){
    if(!activeCallout) return;
    const el = plantEl(activeCallout.name);
    if(!el){ closeCallout(); return; }
    activeCallout.el = el;
    positionCallout(activeCallout.pop, el);
  }
  function closeCallout(){
    if(!activeCallout) return;
    const {pop, away, el} = activeCallout;
    activeCallout = null;
    document.removeEventListener('pointerdown', away, true);
    pop.remove();
    /* restore focus to the plant block that opened this — it's tabindex="0"
       (render.js) so a keyboard/AT user lands back where they started.
       Deferred + guarded: this same closeCallout() runs from the capturing
       "away" pointerdown listener whenever the user clicks a DIFFERENT
       control (a world/condition chip) to dismiss the callout — calling
       .focus() synchronously (or unconditionally even deferred) steals that
       in-flight click gesture (confirmed empirically: the chip's own click
       handler never ran, so applyWorld() never fired). A macrotask runs
       after the browser finishes that click, and by then activeElement is
       <body> ONLY if nothing else claimed focus meanwhile — that's the one
       case (Escape) that actually needs restoring. */
    const returnTo = el && el.isConnected ? el : $('demand');
    if(returnTo && typeof returnTo.focus === 'function') setTimeout(() => {
      if(!activeCallout && document.activeElement === document.body) returnTo.focus();
    }, 0);
  }
  function openCallout(name, el){
    closeCallout();
    const pop = document.createElement('div');
    pop.className = 'mo-callout';
    renderCalloutView(pop, name);
    document.body.appendChild(pop);
    const away = e => { if(!pop.contains(e.target)) closeCallout(); };
    document.addEventListener('pointerdown', away, true);
    activeCallout = {pop, away, el, name};
    positionCallout(pop, el);
    trapPopoverFocus(pop, closeCallout);
  }
  function renderCalloutView(pop, name){
    pop.textContent = '';
    const gen = currentStack().find(g => g.name === name);
    if(!gen) return;
    const res = dispatch(currentStack(), state.params.demand), pp = res.perPlant[name];

    const title = document.createElement('div');
    title.className = 'mo-callout-name';
    title.textContent = name;
    pop.appendChild(title);

    const installed = installedOf(name);
    const math = document.createElement('div');
    math.className = 'mo-callout-math';
    math.textContent = calloutMath(gen, pp, installed, isPriced(res));
    pop.appendChild(math);

    if(gen.storage){
      const note = document.createElement('div');
      note.className = 'mo-callout-note';
      note.textContent = 'The offer is the charging cost: the price paid to fill ÷ round-trip efficiency. The model dispatches the plant before gas. The shaded rent is the arbitrage spread, not a fuel margin.';
      pop.appendChild(note);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button'; editBtn.className = 'btn';
    editBtn.textContent = 'Edit →';
    editBtn.addEventListener('click', () => renderCalloutEdit(pop, name));
    pop.appendChild(editBtn);
  }
  function stepperRow(label, read, unit, onStep){
    const row = document.createElement('div');
    row.className = 'mo-stepper';
    const lab = document.createElement('span');
    lab.className = 'mo-stepper-label'; lab.textContent = label;
    const minus = document.createElement('button');
    minus.type = 'button'; minus.className = 'mo-step-btn'; minus.textContent = '−';
    minus.setAttribute('aria-label', 'Decrease ' + label);
    const out = document.createElement('output');
    out.className = 'mo-stepper-out'; out.textContent = read() + unit;
    const plus = document.createElement('button');
    plus.type = 'button'; plus.className = 'mo-step-btn'; plus.textContent = '+';
    plus.setAttribute('aria-label', 'Increase ' + label);
    minus.addEventListener('click', () => { onStep(-1); out.textContent = read() + unit; });
    plus.addEventListener('click', () => { onStep(1); out.textContent = read() + unit; });
    row.append(lab, minus, out, plus);
    return row;
  }
  /* edits commit into state.adv[name] = [cap, cost] (applied after buildStack) */
  function advOf(name){
    const g = currentStack().find(x => x.name === name);
    return [g.capacity, g.cost];   // effective values: pinned fields as typed, the rest as the sliders set them
  }
  function renderCalloutEdit(pop, name){
    pop.textContent = '';
    const title = document.createElement('div');
    title.className = 'mo-callout-name';
    title.textContent = 'Edit ' + name;
    pop.appendChild(title);

    const CAP_STEP = 1, COST_STEP = 5;
    pop.appendChild(stepperRow('Capacity', () => Math.round(advOf(name)[0]), ' GW', dir => {
      const [cap] = advOf(name);
      state.adv = editAdv(state.adv, name, 'capacity', clamp(cap + dir * CAP_STEP, 0, 90));
      markCustom();
      render(true);
    }));
    pop.appendChild(stepperRow('Bid', () => Math.round(advOf(name)[1]), ' £/MWh', dir => {
      const [, cost] = advOf(name);
      state.adv = editAdv(state.adv, name, 'cost', clamp(cost + dir * COST_STEP, -200, 400));
      markCustom();
      render(true);
    }));

    const done = document.createElement('button');
    done.type = 'button'; done.className = 'btn';
    done.textContent = 'Done';
    done.addEventListener('click', closeCallout);
    pop.appendChild(done);
    /* the view swapped in place (same popover, new buttons) — trapPopoverFocus's
       Escape/Tab-wrap already covers this pop; just move focus onto the new
       content so it doesn't fall back to the page behind the "Edit →" button
       that was just removed */
    const first = pop.querySelector('button');
    if(first) first.focus();
    if(activeCallout) positionCallout(pop, activeCallout.el);
  }
  chartwrap.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('g[data-plant]');
    if(g) openCallout(g.dataset.plant, g);
  });
  /* keyboard equivalent: every g[data-plant] carries tabindex="0" (render.js) */
  chartwrap.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const g = e.target.closest && e.target.closest('g[data-plant]');
    if(g){ e.preventDefault(); openCallout(g.dataset.plant, g); }
  });
  chartwrap.addEventListener('scroll', reanchorCallout, {passive: true});
  addEventListener('resize', reanchorCallout);

  /* ---- FLIP + flash: settle-only, reduced-motion gated ---- */
  function flashEl(el){
    if(!el) return;
    el.classList.remove('flash');
    void el.getBoundingClientRect();
    el.classList.add('flash');
  }

  /* ---- outputs / control sync ---- */
  function syncOutputs(){
    const p = state.params;
    $('demandout').textContent = fmtGW(p.demand) + ' GW';
    $('gasout').textContent = Math.round(p.gas) + 'p/therm';
    $('carbonout').textContent = '£' + Math.round(p.carbon) + '/t';
    $('windout').textContent = Math.round(p.wind * 100) + '%';
    $('solarout').textContent = Math.round(p.solar * 100) + '%';
    $('mustrunout').textContent = p.mustRunOn ? 'On' : 'Off';
    if(p.mustRunOn) $('depthout').textContent = '−£' + Math.round(p.mustRunDepth) + '/MWh';
  }
  function syncChips(){   // highlight the active Conditions chip (none highlighted when 'custom'/null)
    for(const b of presetChips){
      const on = (b.dataset.preset || null) === (state.condition || null);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function syncWorldChips(){   // highlight the active World chip
    for(const b of worldChips){
      const on = b.dataset.world === state.world;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function syncControls(){   // push params → slider positions + toggles (after a preset/boot)
    const p = state.params;
    $('demand').max = demandMax();   // demand ceiling follows the world
    $('demand').value = p.demand;
    $('gas').value = p.gas;
    $('carbon').value = p.carbon;
    $('wind').value = Math.round(p.wind * 100);
    $('solar').value = Math.round(p.solar * 100);
    $('depth').value = p.mustRunDepth;
    syncMustRunSeg(p.mustRunOn);
    $('depthctl').hidden = !p.mustRunOn;
    syncOutputs();
    syncChips();
    syncWorldChips();
  }

  const shareLink = () => modelLink('merit-order', encodeStateV2(state));
  wireModelLink(shareLink);
  const outcome = document.createElement('p'); outcome.className='energy-outcome'; outcome.setAttribute('aria-live','polite');
  $('controls').prepend(outcome);   // sticky on narrow screens: the price stays in view while the controls scroll
  const updatePlants = mountTargetPicker($('actions'), {label:'Inspect plant',
    getTargets: () => currentState().generators.map(g => ({name:g.name})),
    open: ({name}, button) => openCallout(name, plantEl(name) || button),
  });
  const receiptLines = () => makeReceiptLines(currentState(), {worldLabel: (WORLDS[state.world] || WORLDS.gbToday).label, gas: state.params.gas, carbon: state.params.carbon, importsInstalled: importsOffer(state.params, catalogue())?.installed, adv: state.adv});
  /* ---- motion: blocks glide to their new size, the price level and demand line slide to their new place ----
     A local FLIP: the shared one only translates, and a block whose price changes must grow, not slide. */
  const flipKey = el => el.dataset.plant != null ? 'p:' + el.dataset.plant : 'f:' + el.dataset.flip;
  function captureBoxes(){
    const m = new Map();
    for(const el of chartwrap.querySelectorAll('[data-plant],[data-flip]')) m.set(flipKey(el), el.getBoundingClientRect());
    return m;
  }
  function glide(old){
    if(!old || motionStill()) return;
    const svg = chartwrap.querySelector('svg'), box = svg && svg.getBoundingClientRect();
    if(!box || !box.width) return;
    const k = svg.viewBox.baseVal.width / box.width, moves = [];
    for(const el of chartwrap.querySelectorAll('[data-plant],[data-flip]')){   // reads
      const prev = old.get(flipKey(el)), now = el.getBoundingClientRect();
      if(!prev || !now.width || !now.height) continue;
      const slide = el.dataset.flip === 'price' || el.dataset.flip === 'demand';
      const dx = el.dataset.flip === 'price' ? 0 : (slide ? (prev.left + prev.width / 2) - (now.left + now.width / 2) : prev.left - now.left) * k;
      const dy = (el.dataset.flip === 'demand' ? 0 : prev.top - now.top) * k;
      const sx = slide ? 1 : prev.width / now.width, sy = slide ? 1 : prev.height / now.height;
      if(Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      moves.push([el, `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`]);
    }
    for(const [el, t] of moves){                                               // writes
      el.classList.add('mo-flip');
      Object.assign(el.style, {transition: 'none', transformBox: 'fill-box', transformOrigin: '0 0', transform: t});
    }
    if(moves.length) requestAnimationFrame(() => requestAnimationFrame(() => {
      for(const [el] of moves){ el.style.transition = ''; el.style.transform = ''; }
    }));
  }
  /* the first view: the stack builds from the £0 floor, cheapest first; reduced motion shows it standing */
  let built = false;
  function build(){
    built = true;
    if(motionStill()) return;
    const stack = chartwrap.querySelector('.stack');
    const plants = [...chartwrap.querySelectorAll('.stack > g')];
    if(!stack || !plants.length) return;
    chartwrap.style.setProperty('--mo-zero', stack.dataset.zero + 'px');
    plants.forEach((g, i) => g.style.setProperty('--mo-i', i));
    chartwrap.style.setProperty('--mo-after', (plants.length * 26 + 260) + 'ms');
    chartwrap.classList.add('mo-build');
    setTimeout(() => chartwrap.classList.remove('mo-build'), plants.length * 26 + 900);
  }
  /* while a slider or the demand tag moves, the price axis may grow but never shrinks; it fits again on release */
  let heldTop;

  const notesEl = $('notes');
  function paintNotes(lines){
    notesEl.replaceChildren(...lines.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  }
  const fmtHourly = v => v >= 1000 ? `£${(v / 1000).toFixed(1)}m an hour` : v > 0 && v < 0.5 ? 'under £1k an hour' : `£${Math.round(v)}k an hour`;
  function paintTiles(result){
    const running = result.sorted.filter(g => result.perPlant[g.name].dispatchedMW > 0);
    const gw = running.reduce((t, g) => t + result.perPlant[g.name].dispatchedMW, 0);
    const offered = result.sorted.reduce((t, g) => t + g.capacity, 0);
    const avg = gw > 0 ? running.reduce((t, g) => t + g.cost * result.perPlant[g.name].dispatchedMW, 0) / gw : null;
    $('t-avg').textContent = avg == null ? '—' : `${fmtMoney(avg)}/MWh`;
    $('t-rent').textContent = !isPriced(result) ? 'No price clears' : fmtHourly(result.totalRent);
    $('t-idle').textContent = `${fmtGW(Math.max(0, offered - gw))} of ${fmtGW(offered)} GW`;
  }

  /* ---- the refresh loop ---- */
  function render(settle, motionMode){
    if(!booted) return;   // nothing is drawn or saved before the start-up state is in place
    // settle=false (mid-drag) → no motion; settle=true → reveal (first) then FLIP.
    // motionMode forces 'none' for theme/relayout re-renders.
    const mode = motionMode !== undefined ? motionMode : (settle ? undefined : 'none');
    const cs = currentState();
    const result = dispatch(cs.generators, cs.demand);
    outcome.textContent = outcomeLine(result, cs) + (note ? `. ${note}` : '') + ' · ' + importLine(cs.generators, importsOffer(state.params, catalogue())?.installed, state.adv);
    updatePlants();
    const rw = renderWidth();
    const top = priceDomain(result, settle ? undefined : heldTop).top;
    heldTop = top;
    const svg = renderStack(cs, {colors: themeColors(), measure, palette: palette(), width: rw},
      {labelCollide: 'stagger', handle: true, plotHeight: plotHeight(rw), priceTop: top});
    const before = (mode === undefined && built) ? captureBoxes() : null;   // settle after the first view: glide
    const changed = paint(svg, REVEAL, {mode: 'none'});   // owns memo + reveal; the glide is local (below)
    if(changed){   // a real swap — reparent the hit-rect + drop the pan floor when narrow
      chartwrap.classList.toggle('mo-narrow', !!rw && rw < NARROW);
      chartwrap.appendChild(hitRect);
      positionHitRect();
      if(!built) build(); else glide(before);
    }
    reanchorCallout();   // paint replaced every plant node; preserve identity, anchor and focus

    syncOutputs();
    syncChips();
    const v = buildVerdictParts(result, cs), said = verdictSentences(result, cs);
    paintVerdict($('verdict'), said[0], v.fig);   // the lead; the remaining sentences are quieter notes
    paintNotes(said.slice(1));
    paintTiles(result);
    /* no metrics strip: the chips and sliders already show the world, the demand and the prices */
    paintMetrics($('metrics'), '', []);

    if(!settle && !reducedMotion.matches && lastMarginalName !== undefined && result.marginalName !== lastMarginalName){
      chartwrap.querySelector('.price')?.classList.add('tick');   // live: the market answers a new plant
    }
    if(!settle && !reducedMotion.matches && !wasNegative && result.clearingPrice < 0){
      flashEl(chartwrap.querySelector('.negative-band'));
    }
    wasNegative = result.clearingPrice < 0;
    lastMarginalName = result.marginalName;

    clearTimeout(hashTimer);
    const saved = encodeStateV2(state);
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }

  /* ---- exports ---- */
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    /* everything that leaves the page is drawn in the house face and carries it embedded; until it has loaded there is nothing to export */
    getSvg: () => houseFontReady() ? embedHouseFont(withReceipt(withHeader(renderStack(currentState(), {colors: themeColors(), measure, palette: palette(), intent: 'native'}, {forExport: true, labelCollide: 'stagger', textEdge: 40, handle: true, plotHeight: 440}), {kicker: 'E4 · MERIT ORDER', title: 'Merit order', sub: 'Stack the fleet from cheapest to dearest. Move demand to see which plant sets the price.', date: exportDate(), colors: themeColors()}), {font: '13px ' + GENERIC, lines: receiptLines(), limitation: 'The dispatch is illustrative and uses a uniform price. The model has no network constraints, start-up costs or strategic bidding.', link: shareLink(), colors: themeColors(), measure})) : null,
    getMarkdown: () => { const cs = currentState(); return toMarkdown(cs, dispatch(cs.generators, cs.demand)) + '\n\n' + receiptLines().join('\n') + '\n\n[Open this model](' + shareLink() + ')'; },
    slug: () => 'merit-order',
  });

  /* ---- theme ---- */
  onThemeChange(() => render(false));
  loadHouseFont().then(() => { useHouseLive(); render(true, 'none'); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });

  /* ---- narrow-bucket resize: re-render (chart + hit-rect) only when the bucket flips ---- */
  watchNarrowBucket(chartwrap, () => render(true, 'none'));   // relayout: no reveal/FLIP (positions changed for viewport reasons)
  /* the stack follows the pane's width too (it is drawn at 1:1): redraw when it settles at a new width */
  let lastW = 0, widthTimer = null;
  new ResizeObserver(() => {
    const w = Math.round(chartwrap.clientWidth);
    if(!w || Math.abs(w - lastW) < 4) return;
    lastW = w; clearTimeout(widthTimer);
    widthTimer = setTimeout(() => render(true, 'none'), 120);
  }).observe(chartwrap);

  /* ---- boot: URL state (v2), else GB-today defaults ---- */
  const restored = decodeStateV2(await readHashState());
  noteUnreadableLink(restored);
  if(restored){
    const world = restored.world;   // decodeStateV2 has already checked it against WORLDS
    state = {world, condition: restored.condition,
             params: {...WORLDS[world].params, ...restored.params},
             adv: restored.adv || {}};
  }
  /* masthead: static page furniture, painted once (Swiss 6c) */
  const mh = $('mhdate');
  if(mh) mh.textContent = new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
wireCopyVerdict($('verdict'));

  await houseFontOrTimeout(300);
  booted = true;
  syncControls();
  render(true);
}
