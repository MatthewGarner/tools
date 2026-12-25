import {copyMarkdown} from '../assets/markdown-copy.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {offer as provide} from '../assets/recent-ui.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, refresh loop, saved portfolios, exports, boot, snapshot compare
   (2026-07-12 — the deferred Task 5b): an editor -> board -> exports loop
   with edit-in-place + the coarse-pointer card menu. */
import {parse} from './parse.js';
import {unreadLines} from './unread.js';
import {markdown} from './engine.js';
import {PAGE_CONDITIONS} from './layout.js';
import {renderBoard, boardWidth} from './render.js';
import {renderQuadrant} from './render-quadrant.js';
import {renderBetsPresentation} from './render-presentation.js';
import {betsDiff, betsDiffView, comparisonSafety} from './diff.js';
import {createEditor} from './editor.js';
import {kinds, rewriteStake, rewriteOdds, rewritePayoff, rewriteKill,
  renameBet, removeBet, addBetLine, addGroupLine,
  addedBetTarget, addedGroupTarget, addedKillTarget} from './edit-targets.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {keepView, lastView} from '../assets/last-view.js';
import {measure, isDark, themeColors, onThemeChange, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {wireExports} from '../assets/exports.js';
import {wirePrintArtefact, lightTheme} from '../assets/print-artefact.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {createSimMemo, carrySim, runSimulations, isSmall} from './sim-memo.js';
import {createSimSequencer} from '../assets/sim-sequencer.js';
import {createSimPending, holdWhilePending, keepFocus, afterFieldCloses} from '../assets/sim-pending.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion} from "../assets/motion.js";
import {REVEAL} from "./motion-spec.js";
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {applyLineOps} from '../assets/editor-common.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {paintMetrics, paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {STARTER} from './starter.js';
import {NSIM_TEXT, lossText, outcomeText, averageText, warningText} from './format.js';
for(const el of document.querySelectorAll('[data-runs]')) el.textContent = NSIM_TEXT;   // the count on the page is the engine's constant

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));
/* the page's own signal for "the figures are final" (#preview[data-sim]), and the polite announcement that goes with it */
const simLive = document.createElement('p');
simLive.className = 'sr-only'; simLive.setAttribute('role', 'status'); simLive.setAttribute('aria-live', 'polite');
$('preview').after(simLive);
const pending = createSimPending({host: $('preview'), live: simLive});

/* ---------- examples ---------- */
const EXAMPLES = [
  {name: 'Lantern portfolio', src:
`title: Lantern — Q3 bet portfolio
unit: £k

Growth bets
  Referral flow v2: stake 80, odds 40-60%, payoff 300-500
    kill: Signups per referral stay under 0.3 by 2026-09-15
  Paid acquisition push: stake 220, odds 15-25%, payoff 150-300
    kill: CAC exceeds £40 for two consecutive months

Platform bets
  Sync engine rewrite: stake 150, odds 90-98%, payoff 180-260
  Publisher storefront pilot: stake 60, odds 15-25%, payoff 250-450
    kill: Fewer than 20 publishers onboarded by 2026-10-01
  E-reader sync: stake 60, odds 30-40%, payoff 150-280
    kill: No retail partner signed by 2026-11-01`},
  {name: 'Quick gut check', src:
`title: Quick gut check
unit: £k

Bets
  Ship the redesign: stake 60, odds 55-70%, payoff 150-260
    kill: Conversion drops for two weeks straight
  Delay to Q4: stake 15, odds 80-95%, payoff 20-40`},
];

/* ---------- refresh loop ---------- */
let model = null, sim = null, lastSvg = '', hashTimer = null, syncAppearance = () => {};
let snaps = null;   // wired below, after the editor exists
let view = 'board';   // 'board' | 'quadrant'; persisted with the source URL state
let flipMode;         // 'none' to suppress the quadrant FLIP on a resize/view-flip re-render
const hasBets = m => !!m && m.groups.some(g => g.bets.length);
const nBets = m => m.groups.reduce((t, g) => t + g.bets.length, 0);
const isCoarsePointer = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
/* The simulation is kept, keyed on what it reads (bets/sim-memo.js): a view switch, theme, zoom or snapshot pick never runs it again.
   The snapshot's own model goes through the same memo, so the current model and the snapshot alternate without re-simulating. */
const simMemo = createSimMemo();
function currentCompare(){
  const cur = snaps && snaps.current();
  if(!cur || !hasBets(model)) return null;
  if(!comparisonSafety(cur.model, model).safe) return null;
  const diffView = betsDiffView(betsDiff(cur.model, model), cur.label);
  const prevSim = simMemo.peek(cur.model);   // the snapshot's own result: never drawn until it is final
  if(!prevSim) return null;
  return {...diffView, prevSim, previousUnit: cur.model.unit};
}
function findBet(m, srcLine){
  if(!m) return null;
  for(const g of m.groups) for(const b of g.bets) if(b.srcLine === srcLine) return b;
  return null;
}
/* Comparison is a live Board lens only; exported SVGs stay current-only. */
let drawnFor = 0;   // the pane width the live picture was laid out for
function activeRender(intent = 'live'){
  const c = {colors: themeColors(), measure, conditionNames: PAGE_CONDITIONS, intent, dark: isDark()};
  if(intent === 'live'){
    c.width = narrowWidth($('preview')); c.edit = true;
    c.room = drawnFor = $('preview').clientWidth;
    c.coarse = isCoarsePointer();
  }
  if(intent === 'live' && view === 'board'){
    const compare = currentCompare();
    if(compare) c.compare = compare;
  }
  return view === 'quadrant' ? renderQuadrant(model, sim, c) : renderBoard(model, sim, c);
}
/* ---------- the simulation, off the main thread (bets/sim-worker.js) ----------
   An edit paints at once from what is already known (the structure and every figure that is not simulated are the new document's;
   the simulated figures are the last result, carried onto the bets that were there), the worker runs the engine's own function, and
   the page repaints with the final figures. The memo is the single place a result is looked up: a document it already holds is
   drawn final in the same task. */
let lastGood = null;      // {model, sim}: the last picture drawn from final figures
let asked = null;         // the models the run in flight was asked for, in order
let simError = '';        // the engine's message when it could not simulate this document; '' otherwise
let lastText = '';
let fromResult = false;   // this repaint is the final figures arriving over a pending one: the reveal already playing is not played again
let inlineNow = false;   // the first picture of a small portfolio is drawn from the simulation in the boot task
const seqr = createSimSequencer({
  spawn({message, failure}){
    try{
      const w = new Worker(new URL('./sim-worker.js', import.meta.url), {type: 'module'});
      w.onmessage = ({data}) => message(data);
      w.onerror = failure; w.onmessageerror = failure;
      return w;
    }catch(e){ return null; }
  },
  runSync: runSimulations,
  onResult(key, results){
    const models = asked; asked = null;
    if(!models) return;
    models.forEach((m, i) => simMemo.put(m, results[i]));
    drawFinal();
  },
  onError(key, message){ asked = null; modelError(message); },
});
/* the figures have arrived: draw them over the pending picture (not under an open edit field: see afterFieldCloses) */
function drawFinal(){
  if(afterFieldCloses(drawFinal)) return;
  fromResult = true;
  try{ paintModel(); }finally{ fromResult = false; }
}
globalThis.__betsWorkerAlive = () => seqr.workerAlive();   // test hook: a model error must not retire the worker
/* what the page needs a result for: this portfolio, and the selected snapshot's when its comparison would be drawn */
function neededModels(){
  const models = [model];
  const cur = snaps && snaps.current();
  if(cur && hasBets(cur.model) && comparisonSafety(cur.model, model).safe) models.push(cur.model);
  return models;
}
/* what a screen reader hears when the final figures arrive: the portfolio's own two lines, worded as the board words them */
const announcement = () => (sim && sim.portfolio)
  ? lossText(sim.portfolio) + ' chance of losing money; ' + (outcomeText(sim.portfolio) + ' · ' + averageText(sim.portfolio)).toLowerCase() : '';
/* the engine could not solve this document: the structure is the document's, the figures are the last that worked, and nothing is
   exported from them */
function modelError(message){
  simError = message;
  drawPicture();
  pending.fail();
}
function paintModel(){
  if(!hasBets(model)){
    seqr.cancel(); asked = null; sim = null; simError = '';
    drawPicture();
    pending.end();
    return;
  }
  const missing = [], seen = new Set();
  for(const m of neededModels()){
    const key = simMemo.key(m);
    if(!seen.has(key) && !simMemo.peek(m)){ missing.push(m); seen.add(key); }
  }
  if(missing.length && (inlineNow || !seqr.workerAlive())) for(const m of missing) simMemo.get(m);   // no worker: the same function, here, drawn once
  const final = missing.length ? missing.every(m => simMemo.peek(m)) : true;
  if(final) simError = '';
  sim = simMemo.peek(model) || carrySim(lastGood, model);
  drawPicture();
  if(final){
    lastGood = {model, sim};
    seqr.cancel(); asked = null;
    pending.end(announcement());
    return;
  }
  pending.begin();
  asked = missing;
  seqr.request(missing.map(m => simMemo.key(m)).join('|'), {models: missing});
}
function doRefresh({initial = false} = {}){
  lastText = editor.getText();
  model = parse(lastText);
  syncAppearance(model);
  simError = '';
  inlineNow = initial && isSmall(model);
  try{ paintModel(); }finally{ inlineNow = false; }
  updateUnread(lastText, model);
  rememberSource('bets-src', lastText);
  clearTimeout(hashTimer);
  // Suppressed autoload never gets a deferred URL write.
  if(shouldPersist()) hashTimer = setTimeout(writeHash, 400);
}
/* draw `model` with `sim`, whatever state the figures are in */
function drawPicture(){
  const pv = $('preview');
  if(!hasBets(model)){
    lastSvg = ''; paint.reset();
    pv.innerHTML = '<p class="placeholder">' + (lastText.trim()
      ? 'No bets yet. Add one under a group heading, e.g. “Search revamp: stake 120, odds 30-50%, payoff 400-900”.'
      : 'Start typing, or load an example.') + '</p>';
    paintVerdict($('verdict'), '', '');
    paintMetrics($('metrics'), '', []);
  } else {
    const svg = activeRender('live');
    // quadrant dots glide to new positions as you tune a bet (data-key=bet name);
    // board view has no data-key marks so FLIP is a no-op there.
    keepFocus(document.getElementById('preview'), () => paint(svg, fromResult ? {} : REVEAL, {flipAttr: 'data-key', scale: ws.scale, onSwap: ws.applyZoom, mode: flipMode}));
    lastSvg = svg; flipMode = undefined;
    paintVerdict($('verdict'), '', '');
    // The board owns the portfolio reading; avoid a second summary above it.
    paintMetrics($('metrics'), '', []);
  }
  const warnings = model.warnings.slice();
  const selectedSnapshot = snaps && snaps.current();
  if(selectedSnapshot){
    const safety = comparisonSafety(selectedSnapshot.model, model);
    if(!safety.safe) warnings.push({line: safety.line, msg: safety.warning});
  }
  if(simError) warnings.push('The runs could not solve these numbers (' + simError + '). The figures show the last solution that worked');
  renderWarningList($('warns'), warnings.map(warningText));
  setActionsEnabled(!!lastSvg);
  $('funding').disabled=!hasBets(model);
}
const refresh = rafBatched(doRefresh);
const typed = debounced(refresh, 120);
/* a discrete edit (a commit, a menu pick, Undo, a view or a snapshot) paints at once; the debounce is for typing in the source only */
function refreshNow(){ typed.cancel(); refresh(); }
const editor = createEditor({
  parent: $('cmhost'),
  doc: '',
  onChange: typed,
});
mountTouchUndo(document.querySelector('.stage .actions'), editor, {onUndo: refreshNow});   // phones have no ⌘Z (Rule 2)
function modelLinkState(){
  const state = {t: editor.getText()};
  if(view !== 'board') state.v = view;
  Object.assign(state, ws.railHash());
  return state;
}
function writeHash(){ if(shouldPersist()) writeHashState(modelLinkState()); }
snaps = wireSnapshots({
  store: snapStore('bets-snaps'),
  parse,
  getSrc: () => editor.getText(),
  makeLabel: () => new Date().toISOString().slice(0, 10) +
    (model && model.title ? ' — ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => hasBets(model),
  onChange(){ flipMode = 'none'; lastSvg = ''; paint.reset(); refreshNow(); },
});
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'),
  initialReading: 'when-guarded',   // a Board too wide for the stage beside the editor lands in the reading view, decided at the first render
  /* Reader is a temporary presentation state. Returning to source is an editing
     action, so place the caret back in the actual CodeMirror surface. */
  focusEditor: () => editor.view.focus(),
  onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); },
});

/* narrow-bucket resize: re-render only when the bucket actually flips —
   activeRender() re-measures clientWidth itself, this just knows WHEN to */
watchNarrowBucket($('preview'), () => { flipMode = 'none'; lastSvg = ''; paint.reset(); refresh(); }, {skipFirst: true});   // resize → new layout, don't glide

/* the Board is laid out for a pane a little short of its full width, so it is drawn again when such a pane has settled at another width */
const refit = debounced(() => { if(lastSvg && view === 'board' && boardWidth($('preview').clientWidth) !== boardWidth(drawnFor)){ flipMode = 'none'; fromResult = true; try{ drawPicture(); }finally{ fromResult = false; } } }, 60);
new ResizeObserver(refit).observe($('preview'));

/* ---------- view toggle: Board (the ledger) <-> Quadrant (the risk-return
   scatter, read-only). A button group, aria-pressed (not a tablist) — mirrors
   premortem's viewtoggle. Switching resets the memo so a view flip always
   repaints, even though the two renderers usually already disagree. */
function syncViewToggle(){
  for(const b of $('viewtoggle').querySelectorAll('[data-view]')){
    const on = b.dataset.view === view;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}
$('viewtoggle').addEventListener('click', e => {
  const b = e.target.closest('[data-view]');
  if(!b || b.dataset.view === view) return;
  view = b.dataset.view;
  keepView(view);
  b.focus({preventScroll: true});   // Safari does not focus a button on click
  syncViewToggle();                  // pressed with the press, not a frame behind the view
  flipMode = 'fade'; lastSvg = ''; paint.reset();   // board<->quadrant: the shared cross-fade
  refreshNow();
});

/* Source-line rewrites; coarse rows resolve through their full-row menu. */
function openOrAddKill(lineNo, origin){
  const bet = findBet(model, lineNo);
  if(!bet) return;
  if(bet.kill){
    const raw = bet.kill.text + (bet.kill.by ? ' by ' + bet.kill.by : '');
    const coarse = isCoarsePointer();
    eip.openAt(coarse ? {kind: 'cardmenu', line: lineNo} : {kind: 'kill', line: bet.kill.srcLine, data: {raw}},
      {origin, ...(coarse ? {openAs: {kind: 'kill', raw}} : {})});
    return;
  }
  const idx = lineNo - 1;   // 0-based index of the bet's own line
  const lines = editor.getText().split(/\r?\n/);
  const betLine = lines[idx] || '';
  const indent = (betLine.match(/^ */) || [''])[0].length;
  const killIndent = ' '.repeat(indent + 2);
  editor.insertLinesAfter(idx, [killIndent + 'kill: reason']);
  refreshNow();   // the fresh kill line has its field at once
  const addedText = editor.getText();   // onCancel only rolls back if nothing else changed since
  const coarse = isCoarsePointer();
  const target = coarse ? {kind: 'cardmenu', line: lineNo} : addedKillTarget(lineNo);
  // undo() (not a forward removeLine) pops the insert's own isolated group —
  // Escape leaves no extra "remove" entry for a stray Ctrl+Z to resurrect.
  const cancel = () => { if(editor.getText() === addedText) editor.undo(); };
  /* Default-insert is deliberately different from bet/group pre-entry: the
     fresh kill line must exist before it has a rendered field. Escape removes
     that exact untouched default; a missed target rolls it back and returns
     focus to the still-existing bet card instead of ever falling into CM. */
  eip.openAt(target, {
    origin,
    ...(coarse ? {openAs: {kind: 'kill', raw: 'reason'}} : {}),
    onCancel: cancel,
    onMiss(){
      cancel();
      eip.focusAt({kind: 'cardmenu', line: lineNo});
    },
  });
}
/* the per-bet card menu, built fresh from the current model (same idiom as
   timeline's milestoneMenu): Rename + the three value rows route to sibling
   targets on the same data-line; kill (dynamic label) and Remove are actions. */
function betMenu(m, srcLine){
  const bet = findBet(m, srcLine);
  return [
    {label: 'Rename…', opens: 'name'},
    {label: 'Edit stake…', opens: 'stake'},
    {label: 'Edit odds…', opens: 'odds'},
    {label: 'Edit payoff…', opens: 'payoff'},
    {label: (bet && bet.kill) ? 'Edit kill criterion…' : 'Add kill criterion…', action: true},
    {label: 'Remove bet', action: true, danger: true},
  ];
}
const REWRITE = {stake: rewriteStake, odds: rewriteOdds, payoff: rewritePayoff, kill: rewriteKill, name: renameBet};
const eip = attachEditInPlace($('preview'), {
  kinds: {
    ...kinds,
    cardmenu: {menu: el => betMenu(model, +el.dataset.line)},
  },
  onCommit(kind, lineNo, oldRaw, newValue, el){
    commitEdit(kind, lineNo, oldRaw, newValue, el);
    if(kind !== 'cardmenu' || /Remove bet/.test(newValue)) refreshNow();   // a menu row that opens a field changes nothing to repaint
  },
});
function commitEdit(kind, lineNo, oldRaw, newValue, el){
    if(kind === 'cardmenu'){
      if(newValue === '✖Edit kill criterion…' || newValue === '✖Add kill criterion…') openOrAddKill(lineNo, el);
      else if(newValue === '✖Remove bet'){
        const ops = removeBet(editor.getText(), lineNo);
        if(ops) applyLineOps(editor, ops);
      }
      return;
    }
    if(kind === 'addbet' || kind === 'addgroup'){
      const r = kind === 'addbet' ? addBetLine(editor.getText(), lineNo) : addGroupLine(editor.getText());
      if(!r) return;
      const named = newValue.replace(/^✖/, '').trim();
      const placeholder = kind === 'addbet' ? 'New bet' : 'New group';
      const name = named || placeholder;
      editor.insertLinesAfter(r.afterLine, [named ? r.newLine.replace(placeholder, named) : r.newLine]);
      refreshNow();   // the new bet is drawn before its field or menu is sought
      /* Coarse Board editing is deliberately menu-first. A newly inserted
         bet therefore returns focus to its one 44px row control; a fine
         pointer still lands on the exact rename field for immediate typing. */
      const target = kind === 'addbet'
        ? (isCoarsePointer() ? {kind: 'cardmenu', line: r.afterLine + 2} : addedBetTarget(r, name))
        : addedGroupTarget(r);
      eip.focusAt(target, {origin: el});
      return;
    }
    const rewrite = REWRITE[kind];
    if(!rewrite) return;
    /* A coarse card menu carries a Bet line, while kill is authored on its
       child. Resolve that factual child only at the rewrite boundary. */
    const kill = kind === 'kill' && el?.dataset.edit === 'cardmenu' && findBet(model, lineNo)?.kill;
    if(kind === 'kill' && el?.dataset.edit === 'cardmenu' && !kill) return;
    const ops = rewrite(editor.getText(), kill ? kill.srcLine : lineNo,
      kill ? kill.text + (kill.by ? ' by ' + kill.by : '') : oldRaw, newValue);
    if(ops) applyLineOps(editor, ops);
}

/* ---------- example chips ---------- */
provide({blank: () => editor.setText(STARTER), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => editor.setText(ex.src)}))});

// This trial owns its own risk runs and exports. Read the current document,
// never an earlier simulation or the selected comparison snapshot.
$('funding').onclick=async()=>{
  const button=$('funding');
  if(button.hasAttribute('aria-busy'))return;
  button.setAttribute('aria-busy','true');
  try{
    const {openFunding}=await import('./funding-view.js');
    const source=editor.getText();
    openFunding(parse(source),source);
  }catch{
    announceExport('Could not open the funding comparison. Try again.');
  }finally{button.removeAttribute('aria-busy')}
};


/* ---------- exports (always the wide artefact, whatever the screen) ---------- */
/* Everything that leaves the page is drawn in the house face and carries it embedded; until the face has loaded there is nothing
   to export (the live picture does not wait: it uses the page's own font). */
/* Nothing leaves the page with pending figures: a held press (below) replays on the final figures, and a document the engine could not
   solve exports nothing. Print cannot wait for a worker, so it runs the same function here. */
const exportable = () => hasBets(model) && sim && houseFontReady() && pending.isFinal() && !simError;
function nativeSvgString(){
  if(!exportable()) return null;
  return embedHouseFont(activeRender('native'));
}
function printSvgString(){
  if(!pending.isFinal() && hasBets(model) && !simError && houseFontReady()){
    const final = simMemo.get(model);
    return embedHouseFont(view === 'quadrant' ? renderQuadrant(model, final, {colors: themeColors(), measure, conditionNames: PAGE_CONDITIONS, intent: 'native', dark: isDark()})
      : renderBoard(model, final, {colors: themeColors(), measure, conditionNames: PAGE_CONDITIONS, intent: 'native', dark: isDark()}));
  }
  return nativeSvgString();
}
function slideSvgString(){
  if(!exportable()) return null;
  const svg = renderBetsPresentation(model, sim, {colors: themeColors(), measure, conditionNames: PAGE_CONDITIONS, intent: 'presentation'});
  /* A refusal is deliberate Copy-slide unavailability, never a rasterised apology. The exhaustive native SVG remains the
     truthful handoff. */
  return /data-bets-(?:title|density)-refusal=""/.test(svg) ? null : embedHouseFont(svg);
}
function slug(){
  return slugify(model && model.title, 'bets');
}
/* Copy PNG and Download PNG are the picture of the view on the page; "Copy slide" is the 16:9 summary */
const exportButtons = {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copyslide: $('copyslide'), copymd: $('copymd')};
function announceExport(text){
  const line = $('exportstatus');
  line.textContent = text;
  line.hidden = !text;
}
holdWhilePending(Object.values(exportButtons), pending, {say: announceExport});
$('copymd').addEventListener('click', () => {
  const state = modelLinkState();
  if(state.t !== lastText || !hasBets(model) || !sim || !pending.isFinal() || simError){
    announceExport('Wait for the latest results before copying.');
    return;
  }
  const doc = model, results = sim, comparison = currentCompare();
  copyMarkdown({state, render: href => markdown(doc, results, href, {comparison, conditionNames: PAGE_CONDITIONS}), say: announceExport});
});
wireExports({
  editable: {button:$('exportmd'), tool:'bets', read:()=>editor.getText(), parse, view:()=>view},
  buttons: {...exportButtons, copymd: null},
  getSvg: nativeSvgString,
  getSlide: slideSvgString,
  slug,
});
/* Print is the current view's artefact alone, light, whatever theme the page is in; the quadrant is one picture, shrunk onto the sheet */
wirePrintArtefact({getSvg: () => lightTheme(printSvgString), fitOne: () => view === 'quadrant'});
const fontsLoaded = loadHouseFont();
fontsLoaded.then(() => {
  useHouseLive();
  if(lastSvg){ lastSvg = ''; paint.reset(); refresh(); }
  setActionsEnabled(!!lastSvg);
}, () => {
  const line = $('exportstatus');
  if(line){ line.textContent = 'The typeface did not load, so exports are unavailable. Reload the page to try again.'; line.hidden = false; }
});

/* ---------- theme ---------- */
onThemeChange(() => { lastSvg = ''; paint.reset(); refresh(); });

/* ---------- boot: hash > localStorage > example ---------- */
wireCopyVerdict($('verdict'));
(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash && (hash.v === 'board' || hash.v === 'quadrant')) view = hash.v;
  view = lastView(['board', 'quadrant']) || view;
  if(hash) ws.restoreRail(hash.e);
  if(!text){
    try{ text = localStorage.getItem('bets-src') || ''; }catch(e){}
  }
  syncViewToggle();
  await houseFontOrTimeout(300);
  /* the first artefact is drawn in this task, from the source that is already known: one render, nothing after it moves */
  const first = () => { typed.cancel(); doRefresh({initial:true}); };
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); first(); }
  else if(autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))){ first(); }
  else refresh();
})();

/* try-it specimens: the syntax reference inserts into the editor (2026-08-02) */
import {wireSyntaxTry} from '../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'unit', 'palette', 'accent', 'paper', 'ink']);
/* Appearance: the eight palettes and custom colours, written into the source; with none, the page's own colours */
import {wireAppearance} from '../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, configRe: /^(title|unit|palette|accent|paper|ink|verdict)\s*:/i, getModel: () => model});

mountModelLink({getState: modelLinkState});
const updateUnread = mountAssistantItems({tool: 'bets', editor, parse, unreadLines,
  reset: f => {
    if(!f)return;
    view=f.view||'board';
    syncViewToggle();
    lastSvg='';paint.reset();
  }});
