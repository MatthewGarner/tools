import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {wireModelLink, mountTargetPicker} from '../../assets/energy-interaction.js';
// energy/intraday/app.js
/* DOM shell: sliders/presets → runDay() → stack SVG (merit-order's renderStack
   at the scrubbed hour) + price-shape SVG + verdict + exports + hash state.
   All engine/render work is pure and lives in day.js / render-day.js.

   Adaptations from the task-7 brief (verified against the real consumers/contracts):
   - wireExports takes {buttons, getSvg, getMarkdown, slug} (assets/exports.js),
     not {svg, name, buttons} — the brief's shape doesn't exist.
   - renderStack (and renderDay) call ctx.measure unconditionally while sizing the
     export-verdict wrap band, even on-screen — passing app-common's `measure` is
     required, not optional; omitting it throws "ctx.measure is not a function".
   - Route B (2026-07-17): renderWidth() now returns the panel's TRUE clientWidth
     (900 only as pre-layout/export fallback) instead of the old 520px bucket-flip
     pinned-900 pattern, so the band fills its real width; a debounced ResizeObserver
     re-renders on any >8px change, not just the <520 flip. */
import {runDay, hourStack, DAY_DEFAULTS, PRESETS, dayLabel, presetNote} from './day.js';
import {renderDay, buildDayVerdictParts, outcomeLine, assumptionLines, DAY_LIMITATION} from './render-day.js';
import {toMarkdown} from './markdown.js';
import {renderDayStackExport} from './render-export.js';
import {renderStack, MERIT_PALETTE, useStackHouseLive} from '../merit-order/diagram.js';
import {GB_TODAY} from '../merit-order/model.js';
import {encodeDayState, decodeDayState, setParam} from './state.js';
import {readHashState, writeHashState} from '../../assets/series.js';
import {stateChangedFromBoot, noteUnreadableLink} from '../../assets/hash-boot.js';
import {measure, themeColors, onThemeChange, isDark} from '../../assets/app-common.js';
import {wireExports} from '../../assets/exports.js';
import {debounced} from '../../assets/schedule.js';
import {trapPopoverFocus} from '../../assets/popover-focus.js';
import {mountMotion} from '../../assets/motion.js';
import {paintMetrics, paintVerdict, wireCopyVerdict} from '../../assets/verdict.js';
import {REVEAL} from './motion-spec.js';
import {calloutOwnsFocus, findPlantTarget, calloutPosition} from './interaction.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import './face-house.js';
import {useHouseLive, GENERIC} from './face.js';

if(typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const SLIDERS = ['trough', 'peak', 'solarPeak', 'gas', 'carbon', 'fleetGW', 'fleetH'];
  const DECIMAL = new Set(['fleetGW', 'fleetH']);   // half-GW/half-hour steps read as one decimal
  /* the scrub starts at 00:00, where Play starts too — landing on 18:00 and then
     jumping back to midnight the moment you pressed Play read as a glitch */
  let p = {...DAY_DEFAULTS}, preset = null, hour = 0, result = null;
  const urlDirty = stateChangedFromBoot();
  let booted = false, hashTimer = null, lastPriceSvg = '', lastStackSvg = '';

  const restored = decodeDayState(await readHashState());
  noteUnreadableLink(restored);
  if(restored){
    p = restored.p;
    preset = restored.preset;   // decodeDayState has already checked it against PRESETS
  }

  const palette = () => MERIT_PALETTE[isDark() ? 'dark' : 'light'];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fmtGW = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');   // merit-order render.js's own formatter

  /* ---- narrow-render width: measure each panel. Unlike cycles/risk/merit-order,
     which bucket at 520 and fall back to a fixed width, intraday renders at the
     true measured width continuously (Route B, below — no bucket flip).
     Both renderers require an explicit width (no built-in default that matches
     this page's 900 canonical), so — unlike merit-order's `undefined ⇒ 1200` —
     this always returns a concrete number. ---- */
  const NARROW = 520;   // also used below for the "bring into view" pointer-coarse check
  const priceEl = $('pricewrap'), stackEl = $('stackwrap');
  const pricePaint = mountMotion(priceEl), stackPaint = mountMotion(stackEl);
  // Route B: render at the panel's TRUE width (not the 900 fallback narrowWidth
  // returned above 520). 900 remains only as the pre-layout fallback (clientWidth 0)
  // and the pinned export width. Below 520 this still yields the real width, so the
  // renderers' isNarrow (<520) branch is reached exactly as before.
  const renderWidth = el => el.clientWidth || 900;

  const shareLink = () => modelLink('intraday', encodeDayState(p, preset));
  wireModelLink(shareLink);
  const outcome = document.createElement('p'); outcome.className='energy-outcome'; outcome.setAttribute('aria-live','polite');
  document.querySelector('.controls').parentElement.prepend(outcome);
  const updatePlants = mountTargetPicker(stackEl.parentElement, {label:'Inspect plant',
    getTargets: () => hourStack(p, hour).map(g => ({name:g.name})),
    open: ({name}, button) => openCallout(name, findPlantTarget(stackEl, name) || button),
  });
  const presetNoteNow = () => preset ? presetNote(PRESETS[preset].label, PRESETS[preset].mutate) : '';
  function refresh(){
    if(!booted) return;
    // If a timed frame replaces the SVG while its callout owns focus, restore
    // that focus to the same named band in the fresh SVG after the swap.
    const calloutFocus = closeCallout({restore: false});
    result = runDay(p);
    outcome.textContent = outcomeLine(result, p);
    // a preset that changed nothing says so, under the buttons, until the next edit clears `preset`
    $('presetnote').textContent = presetNoteNow();
    updatePlants();
    const colors = themeColors();

    const priceW = renderWidth(priceEl);
    // draw-as-you-play (spec G1): while Play is running the curve draws itself
    // point-by-point up to the current hour; scrubbing (not playing) and the
    // forExport call below keep the full day + moving cursor as before.
    // Under reduced-motion we keep Play (the button is NOT hidden — a11y) but drop
    // the progressive reveal: the cursor steps hour-by-hour over the full curve,
    // like frequency's `still` path, so the feature stays without the animation.
    const drawUpTo = playing && !reducedMotion.matches;
    const priceSvg = renderDay(result, p,
      {width: priceW, height: 420, colors, palette: palette(), measure},
      drawUpTo ? {cursor: hour, upTo: hour} : {cursor: hour});
    priceEl.classList.toggle('narrow', priceW < NARROW);
    pricePaint(priceSvg, REVEAL); lastPriceSvg = priceSvg;

    const net = result.flat.hours[hour].demand;
    const stackW = renderWidth(stackEl);
    // the fleet nets demand through charge/discharge — when it acts this hour,
    // say so instead of quoting a raw-demand number the sliders contradict (S7)
    const fleetActs = Math.abs(result.sched.charge[hour]) > 1e-9 ||
                      Math.abs(result.sched.discharge[hour]) > 1e-9;
    const stackSvg = renderStack({generators: hourStack(p, hour), demand: net},
      {width: stackW, colors, palette: palette(), measure},
      {labelCollide: 'drop',   // opt-in: sansStorage leaves Waste/CHP·Biomass·Imports contiguous and thin — suppress colliding axis labels (wider run wins)
       legendStorageNote: false,   // no storage rows in this stack — the arbitrage-spread clause can't apply (S8)
       ...(fleetActs ? {demandLabel: `net demand ${fmtGW(net)} GW`} : {})});
    stackEl.classList.toggle('narrow', stackW < NARROW);
    stackPaint(stackSvg, REVEAL); lastStackSvg = stackSvg;
    if(calloutFocus && calloutFocus.restore){
      const fresh = findPlantTarget(stackEl, calloutFocus.name);
      if(fresh) setTimeout(() => {
        if(!activeCallout && document.activeElement === document.body) fresh.focus();
      }, 0);
    }
    /* metrics row: the day label only. The sliders and the verdict already show the fleet and the spread. */
    paintMetrics($('metrics'), preset ? PRESETS[preset].label : dayLabel(p), []);
    const v = buildDayVerdictParts(result, p);
    paintVerdict($('verdict'), v.line, v.fig);
    syncWarns();
    $('clock').textContent = String(hour).padStart(2, '0') + ':00';
    for(const id of SLIDERS){
      $(id).value = p[id];
      $(id).nextElementSibling.textContent = DECIMAL.has(id) ? p[id].toFixed(1) : String(p[id]);
    }
    syncChips();
    clearTimeout(hashTimer);
    const saved = encodeDayState(p, preset);
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }

  function syncChips(){
    for(const b of document.querySelectorAll('#presets [data-preset]')){
      const selected = b.dataset.preset === preset;
      b.classList.toggle('on', selected);
      b.setAttribute('aria-pressed', String(selected));
    }
  }

  /* ---- inverted-range flag (P4): trough > peak flips the day upside down.
     The engine handles it fine (no clamping) — but flag it the way the sibling
     controls cards do (cycles/risk's #warns list, same class + colour). ---- */
  function syncWarns(){
    const warns = $('warns');
    warns.textContent = '';
    if(p.trough > p.peak){
      const li = document.createElement('li');
      li.textContent = 'The trough is above the peak. The day is inverted.';
      warns.appendChild(li);
    }
  }

  /* ---- band-tap callout (S4): the stack's narrow hint says "tap a band to
     name it" — honour it at both widths. Mirrors merit-order's chartwrap click
     → fixed-position popover pattern (its callout is read/edit; this one is
     read-only: name, capacity offered, bid). The band <rect>s themselves are
     the tap targets (full chart height ≫ 44px). Dismissed by tapping anywhere
     else; refresh() closes it too so it can never quote a stale hour. ---- */
  let activeCallout = null;
  function closeCallout({restore = true} = {}){
    if(!activeCallout) return;
    const {pop, away, name} = activeCallout;
    const owned = calloutOwnsFocus(pop, document.activeElement);
    activeCallout = null;
    document.removeEventListener('pointerdown', away, true);
    pop.remove();
    /* restore focus to the hour-stack block that opened this — it's
       tabindex="0" (merit-order/render.js's shared renderStack). Deferred +
       guarded: see merit-order/app.js's closeCallout for why an unconditional
       .focus() here can steal a different control's in-flight click gesture
       (or, here, fight the scrub slider while the user is actively dragging
       it — refresh() calls closeCallout() on every tick). Only restore when
       nothing else claimed focus in the meantime. */
    if(restore && owned){
      const fresh = findPlantTarget(stackEl, name);
      if(fresh) setTimeout(() => {
        if(!activeCallout && document.activeElement === document.body) fresh.focus();
      }, 0);
    }
    return {name, restore: owned};
  }
  function openCallout(name, el){
    closeCallout();
    const gen = hourStack(p, hour).find(g => g.name === name);
    if(!gen) return;
    const rect = el.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.className = 'mo-callout';
    const title = document.createElement('div');
    title.className = 'mo-callout-name';
    title.textContent = name;
    const math = document.createElement('div');
    math.className = 'mo-callout-math';
    math.textContent = `${fmtGW(gen.capacity)} GW offered · bids £${Math.round(gen.cost)}/MWh`;
    pop.append(title, math);
    /* Read-only callout: focus the named container for AT, but leave Tab free
       to continue through the page because this is not a modal dialog. */
    pop.setAttribute('role', 'group');
    pop.setAttribute('aria-label', title.textContent + ': ' + math.textContent);
    document.body.appendChild(pop);
    const pos = calloutPosition(rect, pop.getBoundingClientRect(), {width: innerWidth, height: innerHeight});
    pop.style.left = pos.x + 'px';
    pop.style.top = pos.y + 'px';
    const away = e => { if(!pop.contains(e.target)) closeCallout(); };
    document.addEventListener('pointerdown', away, true);
    activeCallout = {pop, away, name};
    trapPopoverFocus(pop, closeCallout, {trap: false});
  }
  stackEl.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('g[data-plant]');
    if(g) openCallout(g.dataset.plant, g);
  });
  /* keyboard equivalent: every g[data-plant] carries tabindex="0" (merit-order/render.js) */
  stackEl.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const g = e.target.closest && e.target.closest('g[data-plant]');
    if(g){ e.preventDefault(); openCallout(g.dataset.plant, g); }
  });

  for(const id of SLIDERS) $(id).addEventListener('input', () => {
    p = setParam(p, id, Number($(id).value)); preset = null; refresh();
  });
  document.querySelectorAll('#presets [data-preset]').forEach(b => b.addEventListener('click', () => {
    preset = b.dataset.preset;
    p = {...DAY_DEFAULTS, ...PRESETS[preset].mutate};
    refresh();
  }));
  $('scrub').addEventListener('input', () => { hour = Number($('scrub').value); refresh(); });

  /* ---- play: one hour per ~450 ms via rAF; stays visible and operable under
     prefers-reduced-motion (a11y) — refresh()'s drawUpTo just skips the
     progressive-reveal render, so Play still steps hour-by-hour without it.
     tick() allocates nothing itself — only refresh()'s render calls do. lastTick
     starts null and is seeded from the first real rAF timestamp (not 0 — ts is
     time-since-navigation, so comparing against 0 made the very first frame after
     pressing Play almost always already >450ms "late" and fire an instant extra
     advance before any real animation time had passed). */
  let playing = false, lastTick = null, pausedMidRun = false, playRaf = 0;
  function setPlayLabel(){
    $('play').textContent = playing ? '⏸ Pause' : '▶ Play the day';
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play the day');
  }
  function tick(ts){
    if(!playing) return;
    if(lastTick === null) lastTick = ts;
    if(ts - lastTick >= 450){
      lastTick = ts; hour = (hour + 1) % 24; $('scrub').value = hour; refresh();
      if(hour === 23){ playing = false; pausedMidRun = false; playRaf = 0; setPlayLabel(); return; }
    }
    playRaf = requestAnimationFrame(tick);
  }
  $('play').addEventListener('click', () => {
    playing = !playing;
    setPlayLabel();
    if(playing){
      // resume a paused run from where it stopped (P1) — scrubbing while paused
      // moves the resume point with it; a completed run (hour 23 reached) or a
      // first press starts at hour 0, rendered immediately (otherwise the first
      // visible frame was 01:00 after the first 450ms tick, i.e. Play appeared
      // to do nothing)
      if(!pausedMidRun){ hour = 0; $('scrub').value = hour; }
      pausedMidRun = false;
      lastTick = null; refresh();
      // on phones the price panel sits below the fold — bring the
      // draw-as-you-play into view (P5); no-op when already visible
      if(matchMedia('(pointer: coarse)').matches || priceEl.clientWidth < NARROW){
        priceEl.scrollIntoView({behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'nearest'});
      }
      if(playRaf) cancelAnimationFrame(playRaf);
      playRaf = requestAnimationFrame(tick);
    } else {
      if(playRaf) cancelAnimationFrame(playRaf);
      playRaf = 0;
      pausedMidRun = true;   // an explicit pause — the run didn't complete
    }
  });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden){
      if(playRaf) cancelAnimationFrame(playRaf);
      playRaf = 0; lastTick = null;
    } else if(playing && !playRaf){
      playRaf = requestAnimationFrame(tick);
    }
  });

  const exportSnapshot = () => ({
    result,
    params: {...p},
    hour,
    catalogue: GB_TODAY,
    date: new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}),
    colors: {...themeColors()},
    palette: palette(),
    measure,
    intent: 'native',
  });
  const getCompositeExport = () => houseFontReady() ? embedHouseFont(withReceipt(renderDayStackExport(exportSnapshot()), {
    font: '13px ' + GENERIC, lines: assumptionLines(p), limitation: DAY_LIMITATION,
    link: shareLink(), colors: themeColors(), measure,
  })) : null;
  wireExports({
    getSvg: getCompositeExport,
    getCopy: getCompositeExport,
    slug: () => 'intraday-day-stack',
    labels: {copypng: 'Copy PNG of the day and stack'},
    descriptions: {
      copypng: 'Copy PNG of the day and stack',
      dlpng: 'Download PNG of the day and stack. It is available within the raster limit.',
      dlsvg: 'Download SVG of the day and stack. It has full detail at any supported size.',
    },
    getMarkdown: () => toMarkdown(result, p, shareLink(), presetNoteNow()),
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
  });
  onThemeChange(refresh);
  loadHouseFont().then(() => { useHouseLive(); useStackHouseLive(); refresh(); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });
  reducedMotion.addEventListener('change', refresh);

  /* ---- width-aware resize (Route B): re-render whenever the panel width moves
     more than 8px (debounced) — desktop resizes now change the rendered width,
     not only the <520 narrow flip. Renders are cheap pure strings. ---- */
  let lastW = priceEl.clientWidth;
  const onResize = debounced(() => {
    const w = priceEl.clientWidth;
    if(Math.abs(w - lastW) > 8){ lastW = w; refresh(); }
  }, 100);
  new ResizeObserver(onResize).observe(priceEl);

  /* masthead: static page furniture, painted once (Swiss 6c). */
  const mh = $('mhdate');
  if(mh) mh.textContent = new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
wireCopyVerdict($('verdict'));

  await houseFontOrTimeout(300);
  booted = true;
  refresh();
}
