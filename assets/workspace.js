/* Collapsible rail + zoom controller for the DSL tools' workspace. */

/* Export/copy/snapshot buttons act on the rendered diagram; until one exists
   they'd be silent no-ops, so reflect that state instead. The touch Undo
   button is exempt: it acts on the EDITOR's history, which exists (and may
   hold a revertable edit) even while the preview shows a placeholder. */
export function setActionsEnabled(on){
  for(const el of document.querySelectorAll('.actions button:not(.touch-undo), .actions select'))
    el.disabled = !on;
}

/* Model history must be reachable from the artefact on every input device.
   Keep the existing class/API for callers; source fields retain native/CM undo. */
export function mountTouchUndo(actionsEl, editor, {onUndo} = {}){
  if(!actionsEl) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn touch-undo'; b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"/></svg>Undo';
  b.setAttribute('aria-label', 'Undo');
  const status = document.createElement('span');
  status.className = 'sr-only'; status.setAttribute('role', 'status');
  function undo(){
    const changed = editor.undo();
    status.textContent = changed ? 'Last model edit undone.' : 'No model edit to undo.';
    if(changed && onUndo) onUndo();   // an undo is a discrete edit: the tool paints it at once
    return changed;
  }
  b.addEventListener('click', undo);
  document.addEventListener('keydown', event => {
    if(event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
      !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
    if(event.target.closest?.('input, textarea, select, [contenteditable="true"], .cm-editor, dialog[open]')) return;
    if(undo()) event.preventDefault();
  });
  const zoom = actionsEl.querySelector('.zoomctl');
  actionsEl.insertBefore(b, zoom ? zoom.nextSibling : actionsEl.firstChild);
  b.after(status);
  return b;
}

export const FIT_READABILITY_FLOOR = 0.70;

/* Pure threshold decision: Fit is an automatic convenience, so it may not make
   data illegible. Explicit numeric zoom remains the user's choice and bypasses
   this guard. A renderer can raise (never lower) the shared floor by declaring
   data-min-readable-scale on its SVG root. */
export function fitReadabilityDecision({naturalWidth,fitWidth,declaredMinScale}){
  const natural=Number(naturalWidth),fit=Number(fitWidth),declared=Number(declaredMinScale);
  const minScale=Math.max(FIT_READABILITY_FLOOR,
    Number.isFinite(declared)&&declared>0?declared:FIT_READABILITY_FLOOR);
  const scale=natural>0&&Number.isFinite(fit)?fit/natural:1;
  return {guard:Number.isFinite(scale)&&scale<minScale,scale,minScale};
}

export function readingEligibility({pointerCoarse, workspaceWide = true, initialCollapsed, guarded, manualOverride = false}){
  return !pointerCoarse && workspaceWide && !initialCollapsed && !manualOverride && !!guarded;
}

/* Keep the transient presentation state distinct from the persisted rail state.
   This is deliberately pure: an automatic reader decision can never be
   `collapsed`, so it has no route to an app's onCollapseChange/hash writer. */
export function initialReadingState(options){
  if(options.initialCollapsed) return 'collapsed';
  return readingEligibility(options) ? 'reading' : 'expanded';
}

/* On a wide page the way to the source, and a tool's own document buttons (data-dock), stand in the title row beside File and
   Share: one place in every tool, and no strip of their own above the answer. Narrow pages keep them beside the workspace. */
const DOCK = '(min-width:901px)';
function dockControls(tab, onChange){
  const row = document.querySelector('.tool-titlerow'), before = row?.querySelector('[data-volvelle-return],.tool-file');
  if(!before) return () => false;
  const own = document.getElementById('editsource');
  const homes = [...document.querySelectorAll('[data-dock] > *'), ...(own ? [] : [tab])].map(node => {
    const mark = document.createComment('');
    node.before(mark);
    return {node, mark, rail: node.classList.contains('railtab')};
  });
  const wide = matchMedia(DOCK);
  let docked = false;
  const place = () => {
    if(docked === wide.matches) return;
    docked = wide.matches;
    const focused = document.activeElement;
    for(const {node, mark, rail} of homes){
      if(docked) before.before(node); else mark.after(node);
      node.classList.toggle('tool-docked', docked);
      if(rail) node.classList.toggle('railtab', !docked);
    }
    if(homes.some(h => h.node === focused)) focused.focus({preventScroll: true});
    onChange();
  };
  place();
  wide.addEventListener('change', place);
  return () => docked;
}

export function initWorkspace({workspace, tab, preview, zoomHost, onCollapseChange, autoFold = false,
  collapsedLabel = 'Edit source', collapsedAriaLabel = 'Edit source', expandedLabel = '‹', initialCollapsed = false,
  initialReading = false, focusEditor = null, fitToFold = true}){
  const hideName = expandedLabel === '‹' ? 'Hide source' : expandedLabel;
  let zoom = 'fit';   // 'fit' | number (1 = natural size)
  let reading = false;
  let readingResolved = initialReading !== 'when-guarded';
  let readingOverride = false;
  const dropFold = () => workspace.classList.remove('landing-fold');   // the HTML-declared landing fold: see workspace.css
  if(workspace.classList.contains('landing-fold')) setTimeout(dropFold, 3000);   // never strand a rail behind it
  let manualRail = null;   // null = reader safeguard may fold; explicit choice wins
  const MIN_ZOOM = 0.5, MAX_ZOOM = 3;
  /* The rail's fade-in is for a reader's own toggle: nothing moves while the page lands (until the first artefact paints). */
  let booted = false;
  setTimeout(() => { booted = true; }, 1500);
  function railIn(){
    if(!booted) return;
    workspace.classList.add('rail-opening');
    const rail = workspace.querySelector(':scope > .rail');
    const done = () => workspace.classList.remove('rail-opening');
    if(rail) rail.addEventListener('animationend', done, {once: true});
    setTimeout(done, 400);
  }

  function svgEl(){ return preview.querySelector('svg'); }
  // Fit may take spare space out of a large poster, but should never
  // miniaturise its labels to satisfy the landing height. This runs once
  // per new drawing and reads attributes only (no per-label layout).
  const scales = new WeakMap();
  function readableScale(svg){
    if(scales.has(svg))return scales.get(svg);
    let scale = Number(svg.getAttribute('data-min-readable-scale')) || 0;
    for(const t of svg.querySelectorAll('text[font-size]')){
      const size = parseFloat(t.getAttribute('font-size'));
      if(size > 0)scale = Math.max(scale, Math.min(1, 12 / size));
      if(scale >= 1)break;
    }
    scales.set(svg, scale);
    return scale;
  }
  function naturalWidth(svg){
    const w = svg.getAttribute('width');
    return w ? parseFloat(w) : svg.viewBox.baseVal.width;
  }
  /* On LANDING, "Fit" fits the FOLD — not just the pane width. Filling the pane's
     width makes a square-ish board (map, gauge) taller than the viewport, so you
     arrive at half a diagram; and the reveal, which waits for the whole thing to be
     in view, was left holding that half at opacity 0. So cap the width by the
     board's OWN aspect (never letterbox it), with a floor below which we'd rather
     overflow than shrink past legibility.
     Collapsing the rail is the user asking for ROOM, so it releases the cap and the
     board grows to the full pane as it always has — they can scroll, and the reveal
     now follows them. Coarse pointers open at natural size and pan (setZoom below),
     so none of this touches phones. */
  const FIT_FLOOR = 560;        // px: never chase a fold shorter than this
  const WIDE = 520;             // the narrow-relayout bucket (assets/narrow-width.js) — below it, don't cap
  function foldHeight(){
    const top = preview.getBoundingClientRect().top + scrollY;   // the pane's document offset
    return Math.max(FIT_FLOOR, innerHeight - top - 28);           // 28 = breathing room under the fold
  }
  /* The cap is a LANDING nicety, and it must never cost legibility to get it:
     - below the narrow bucket the renderer already emits a tall, pane-width
       artefact; capping THAT by its own (very tall) aspect crushes it to a
       fraction of the pane (a 120px roadmap), so leave narrow panes alone;
     - if fitting the fold would shrink the board past LEGIBLE, don't. Better a
       full-size board you scroll (the reveal now follows you) than a legible-
       ceiling breach. */
  /* border-box, NOT clientWidth: a scrollbar appearing inside the pane changes
     clientWidth, which would feed back into the cap and let it oscillate */
  const paneWidth = () => preview.getBoundingClientRect().width;
  function fitCap(svg, {pane = paneWidth(), forExpanded = false} = {}){
    if(!fitToFold || workspace.classList.contains('collapsed') || (!forExpanded && (reading || workspace.classList.contains('reading-pending')))) return 0; // collapse = "give it room"
    const vb = svg.viewBox.baseVal;
    const aspect = (vb && vb.height) ? vb.width / vb.height : 0;
    if(!aspect || pane < WIDE) return 0;
    return Math.round(aspect * foldHeight());
  }
  let fitAdvice = null;
  function editorFocused(){
    const el = document.activeElement;
    return !!(el && el.closest && el.closest('.cm-editor'));
  }
  function advisory(){
    if(fitAdvice) return fitAdvice;
    const el=document.createElement('div');
    el.className='fit-readability-advisory';
    el.hidden=true;
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
    const copy=document.createElement('span');
    copy.textContent=initialReading === 'when-guarded'
      ? 'This chart is wider than the editing view.'
      : 'Fitted to the pane, this chart is hard to read. Finish editing the source to give it more room.';
    const action=document.createElement('button');
    action.type='button';
    action.textContent='Open reading view';
    action.addEventListener('click',()=>{
      readingOverride=true;
      setReading(true);
      tab.focus({preventScroll:true});   // the button just pressed is gone: the reading view's first control takes focus
    });
    el.append(copy,action);
    preview.parentNode.insertBefore(el,preview);
    fitAdvice=el;
    return el;
  }
  function showAdvisory(show){
    if(!show&& !fitAdvice)return;
    advisory().hidden=!show;
  }
  function applyZoom(){
    const svg = svgEl();
    if(!svg){showAdvisory(false);return;}
    let w, mw, mi;
    if(zoom === 'fit'){
      const cap = fitCap(svg);
      const pane=paneWidth(),fitWidth=cap?Math.min(pane,cap):pane;
      const declared=readableScale(svg);
      const decision=fitReadabilityDecision({naturalWidth:naturalWidth(svg),fitWidth,declaredMinScale:declared});
      const guard=decision.guard;
      if(!initialReading && autoFold) dropFold();   // the landing fold was this decision, made on the first artefact
      if(!initialReading && autoFold && guard && !workspace.classList.contains('collapsed') && !reading && !editorFocused() && manualRail !== false){
        setCollapsed(true, {auto:true});
        return;
      }
      if(guard){w=Math.round(naturalWidth(svg))+'px';mw='none';mi='';}
      else {w='100%';mw=cap?cap+'px':'';mi=cap?'auto':'';}
      /* `guard` is also tripped by the landing cap alone (the fold's height, see fitCap), and the artefact is then drawn at its
         own width. That is a problem only when its own width is wider than the pane (it pans); a renderer that lays itself out
         for the pane draws it at the pane's width, which fits. The pixel is a drawing rounded up to a fractional pane. */
      showAdvisory(guard&&naturalWidth(svg)>pane+1&&!reading&&!workspace.classList.contains('collapsed'));
    } else {
      w = Math.round(naturalWidth(svg) * zoom) + 'px'; mw = 'none'; mi = '';
      showAdvisory(false);
    }
    if(svg.style.width !== w) svg.style.width = w;         // idempotent: no style write, no ResizeObserver echo
    if(svg.style.maxWidth !== mw) svg.style.maxWidth = mw;
    if(svg.style.marginInline !== mi) svg.style.marginInline = mi;
  }
  /* The rail collapse ANIMATES the pane's width, so the applyZoom() in setCollapsed
     runs against the pre-transition width. Watch the pane itself and re-apply as it
     settles; window resize is still needed for a vertical-only resize, which moves
     the fold without moving the pane.
     Both live for the page's lifetime by design: initWorkspace runs exactly once per
     page (gauge's sits inside a one-shot boot()), so there is nothing to tear down —
     and a destroy() no caller invokes would be dead API, not hygiene. */
  const reconcileLayout = () => {
    /* A fine-pointer browser can be narrowed into the stacked/mobile workspace
       without a reload. That layout hides the rail tab, so leave presentation
       mode rather than stranding the source behind it. This is not a collapse and
       therefore remains URL-neutral. */
    if(reading && !gridWorkspace()) setReading(false, {automatic:true});
    else applyZoom();
  };
  new ResizeObserver(reconcileLayout).observe(preview);
  addEventListener('resize', reconcileLayout);
  // Identity fonts can move the workspace without resizing its preview.
  // Refit after that layout settles; never recreate the editor or its history.
  document.fonts?.ready.then(reconcileLayout);
  function setZoom(z){
    if(typeof z === 'number') z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    zoom = z;
    for(const b of zoomHost.querySelectorAll('button')){
      const active = b.dataset.z === String(z);
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));   // a SR user hears which zoom is active
      if(b.dataset.z === 'minus') b.disabled = typeof zoom === 'number' && zoom <= MIN_ZOOM;
      if(b.dataset.z === 'plus') b.disabled = typeof zoom === 'number' && zoom >= MAX_ZOOM;
    }
    applyZoom();
  }

  /* zoom control */
  const mk = (label, z, title) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.z = String(z);
    b.title = title;
    b.addEventListener('click', () => {
      if(z === 'minus') setZoom((zoom === 'fit' ? 1 : zoom) / 1.25);
      else if(z === 'plus') setZoom((zoom === 'fit' ? 1 : zoom) * 1.25);
      else setZoom(z);
    });
    zoomHost.appendChild(b);
    return b;
  };
  mk('Fit', 'fit', 'Fit to the pane width');
  mk('100%', 1, 'Show at full size');
  mk('−', 'minus', 'Zoom out');
  mk('+', 'plus', 'Zoom in');
  /* fingers: Fit shrinks a board-width diagram below legibility — start at
     natural size and let the pane pan (the preview already scrolls) */
  setZoom(matchMedia('(pointer: coarse)').matches ? 1 : 'fit');

  /* re-apply zoom whenever the app re-renders the preview */
  let renderEpoch = 0;
  let readingFrame = 0;
  let pendingPane = 0;
  const gridWorkspace = () => getComputedStyle(workspace).display === 'grid';
  function resolveInitialReading(epoch, svg){
    if(readingResolved || readingOverride || !svg || !svg.isConnected || epoch !== renderEpoch) return;
    const rect = svg.getBoundingClientRect();
    if(!rect.width || !rect.height){
      readingFrame = requestAnimationFrame(() => resolveInitialReading(epoch, svg));
      return;
    }
    const railWidth = 420;
    /* The guard judges the pane as it stood at the first frame of the reader fold (`pendingPane`, read where frame timing
       cannot move it). That frame used to be one rail short of the reader width because the fold eased; it is instant now and
       reads the full width, so take the rail off again and no tool's decision moves. Reduced motion never eased. */
    const pane = pendingPane ? pendingPane - (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : railWidth) : paneWidth();
    const expandedPane = Math.max(0, pane - railWidth);
    const cap = fitCap(svg, {pane:expandedPane, forExpanded:true});
    const fitWidth = cap ? Math.min(expandedPane, cap) : expandedPane;
    const decision = fitReadabilityDecision({naturalWidth:naturalWidth(svg), fitWidth,
      declaredMinScale:readableScale(svg)});
    readingResolved = true;
    workspace.classList.remove('reading-pending');
    dropFold();
    const next = initialReadingState({pointerCoarse:matchMedia('(pointer: coarse)').matches,
      workspaceWide:gridWorkspace(), initialCollapsed:workspace.classList.contains('collapsed'),
      guarded:decision.guard, manualOverride:readingOverride});
    if(next === 'reading') setReading(true, {automatic:true});
    else applyZoom();
  }
  new MutationObserver(() => {
    if(!pendingPane && !readingResolved && workspace.classList.contains('reading-pending') && svgEl()) pendingPane = paneWidth();
    renderEpoch++;
    if(!svgEl()) dropFold();   // an empty or invalid document keeps its visible source rail
    applyZoom();
    if(!booted && svgEl()) requestAnimationFrame(() => requestAnimationFrame(() => { booted = true; }));
    if(initialReading === 'when-guarded' && !readingResolved && !readingOverride){
      const epoch = renderEpoch, svg = svgEl();
      if(!svg) return; // Empty/invalid documents retain their visible source rail.
      if(readingFrame) cancelAnimationFrame(readingFrame);
      /* Decide in this task, before the first paint of the artefact. Waiting a frame let a loaded or slow page paint the pending
         layout once and then move the whole stage when the reading view arrived (Bets, desktop: a 0.2 shift whenever the
         paint came between the two). resolveInitialReading retries a frame later only if the artefact has no size yet. */
      resolveInitialReading(epoch, svg);
    }
  }).observe(preview, {childList: true});

  function setReading(open, {automatic = false} = {}){
    if(!automatic){ readingOverride=true; readingResolved=true; dropFold(); if(!open) manualRail = false; }
    reading=!!open;
    workspace.classList.toggle('focus-artefact', reading);
    workspace.dataset.workspaceView = reading ? 'reading' : 'expanded';
    nameTab();
    applyZoom();
    if(!reading) railIn();
    if(!reading && !automatic && typeof focusEditor === 'function') requestAnimationFrame(() => focusEditor());
  }

  /* collapse */
  let isDocked = () => false;
  isDocked = dockControls(tab, () => nameTab());
  function nameTab(){
    const shut = reading || workspace.classList.contains('collapsed');
    tab.textContent = shut ? collapsedLabel : isDocked() ? 'Hide source' : expandedLabel;
    tab.title = shut ? collapsedAriaLabel : isDocked() ? 'Hide source' : hideName;
    tab.setAttribute('aria-label', tab.title);
    tab.setAttribute('aria-expanded', String(!shut));
  }
  function setCollapsed(c, {auto = false} = {}){
    if(!auto){ manualRail = c; readingOverride=true; readingResolved=true; dropFold(); }
    reading=false;
    workspace.classList.remove('reading-pending');
    workspace.classList.remove('focus-artefact');
    workspace.classList.toggle('collapsed', c);
    workspace.dataset.workspaceView = c ? 'collapsed' : 'expanded';
    nameTab();
    applyZoom();                                    // collapsing releases the fold cap (see applyZoom)
    if(!c) railIn();
    if(onCollapseChange) onCollapseChange(c, {auto});
  }
  function toggleCollapsed(){
    if(reading){
      setReading(false);
      return;
    }
    const opening = workspace.classList.contains('collapsed');
    setCollapsed(!opening);
    if(opening && typeof focusEditor === 'function') focusEditor();
    else tab.focus({preventScroll: true});   // Safari does not focus a button on click
  }
  tab.addEventListener('click', toggleCollapsed);
  tab.setAttribute('aria-controls', 'cmhost');
  window.addEventListener('keydown', e => {
    if(e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey){
      const el = document.activeElement;
      if(el && (el.closest('.cm-editor') || /INPUT|TEXTAREA|SELECT/.test(el.tagName))) return;
      toggleCollapsed();
    }
  });
  setCollapsed(initialCollapsed, {auto:true});
  if(initialReading === 'when-guarded' && !initialCollapsed && !matchMedia('(pointer: coarse)').matches && gridWorkspace()){
    workspace.classList.add('reading-pending');
    workspace.dataset.workspaceView = 'pending';
  }

  return {
    collapsed: () => workspace.classList.contains('collapsed'),
    reading: () => reading,
    readingPending: () => workspace.classList.contains('reading-pending'),
    setCollapsed,
    /* The rail a reader opened is a chosen view like the one they collapsed: `e=1` says "open", `e=0` "collapsed", and nothing
       when the page is in the state it would open in anyway. Apps spread this into their link state. */
    railHash: () => workspace.classList.contains('collapsed') ? {e:0} : (!reading && manualRail === false ? {e:1} : {}),
    /* Read it back. A link made from an open rail opens it only where the rail sits beside the artefact: on a phone the
       source is stacked below it, and a link must not push that on someone who did not ask. */
    restoreRail(e){
      if(e === 0) setCollapsed(true);
      else if(e === 1 && !matchMedia('(pointer: coarse)').matches && gridWorkspace()) setCollapsed(false);
    },
    applyZoom,                          // run synchronously post-swap so a FLIP reads final-scale rects
    scale: () => {                      // MEASURED effective scale (fit has no numeric zoom)
      const svg = svgEl(); if(!svg) return 1;
      const vbw = svg.viewBox.baseVal.width || naturalWidth(svg);
      return vbw ? svg.getBoundingClientRect().width / vbw : 1;
    },
  };
}
