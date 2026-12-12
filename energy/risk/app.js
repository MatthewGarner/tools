import {offer as provide} from '../../assets/recent-ui.js';
import {mountAssistantItems} from '../../assets/assistant-items.js';
import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {wireModelLink, mountTargetPicker} from '../../assets/energy-interaction.js';
/* State, refresh loop, focus, edit-in-place, exports, boot. DOM lives here only. */
import {parse} from './parse.js';
import {simulate, fmtUnit} from './engine.js';
import {render, toMarkdown, riskVerdict, riskVerdictParts, focusedIndex} from './render.js';
import {createEditor} from './editor.js';
import {validators, editField, editLabel, removeParam, addLegLine, removeLegLine,
  addedLegTarget} from './edit-targets.js';
import {readHashState, writeHashState} from '../../assets/series.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../../assets/mobile.js';
import {measure, isDark, themeColors, onThemeChange, renderWarningList, slugify} from '../../assets/app-common.js';
import {wireExports, flashButton} from '../../assets/exports.js';
import {narrowWidth, watchNarrowBucket} from '../../assets/narrow-width.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../../assets/workspace.js';
import {mountMotion} from "../../assets/motion.js";
import {REVEAL} from "./motion-spec.js";
import {attachEditInPlace} from '../../assets/edit-in-place.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../../assets/verdict-edit.js';
import {paintMetrics, paintVerdict} from '../../assets/verdict.js';
import {STARTER} from './starter.js';
import {pageTitle} from '../../assets/energy-title-fit.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import './face-house.js';
import {useHouseLive, GENERIC} from './face.js';

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));

const EXAMPLES = [
  {name: 'Route to market', src:
`title: Route to market — Wexcombe 100MW/2h
merchant: 60..180            // £k/MW/yr, 90% range

floor: 70 share 60% fee 5    // optimiser floor
toll: 95                     // fixed, all risk transferred
insure: premium 6 attach 65 limit 30`},
  {name: 'Optimiser fees', src:
`title: Optimiser selection — same maths, different labels
merchant: 60..180

floor: 0 share 88% "Pure share 88/12"
floor: 70 share 65% "Floor 70 + 65/35"
toll: 96.7 "Fixed-fee equivalent"`},
  {name: 'Wind PPA floor', src:
`title: Wind PPA — floor or merchant
unit: £/MWh
merchant: 28..74             // capture price, 90% range

floor: 41 share 55% "PPA floor + share"
toll: 47 "Fixed-price PPA"`},
];

let model = null, sim = null, lastSvg = '', focusIdx = null;
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened
let rafId = 0, debTimer = null, hashTimer = null, booted = false;

const stageEl = $('preview');
function renderWidth(){ return narrowWidth(stageEl); }
function ctx(slide, forExport = false, intent){
  return {colors: themeColors(), measure, slide, dark: isDark(), width: forExport ? undefined : renderWidth(),
    readerFloor: forExport ? null : .75, intent};
}
function activeRender(slide, edit = false, forExport = false, intent){
  return render(model, sim, ctx(slide, forExport, intent), {edit, focus: focusIdx});
}
function renderWarnings(){
  renderWarningList($('warns'), model ? model.warnings : []);
}
function doRefresh(){
  if(!booted) return;   // nothing is drawn or saved before the start-up text is in the editor
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  sim = simulate(model);
  const pv = $('preview');
  if(!sim){
    lastSvg = ''; paint.reset();
    pv.innerHTML = '<p class="placeholder">' + (text.trim()
      ? (model.merchantLine !== null
        ? 'The tool cannot read the merchant line. The warning gives the reason. The line needs a range, for example “merchant: 60..180”.'
        : 'Add a merchant line, for example “merchant: 60..180”. The tool compares each route with it.')
      : 'Type in the editor or load an example.') + '</p>';
    paintVerdict($('verdict'), '', '');
    paintMetrics($('metrics'), '', []);
  } else {
    if(focusIdx !== null && focusIdx >= sim.rows.length) focusIdx = null;
    const svg = activeRender(false, true);
    paint(svg, REVEAL); lastSvg = svg;
    const v = riskVerdictParts(sim, model, focusIdx);
    paintVerdict($('verdict'), v.line, v.fig);
    $('verdict').parentElement.dataset.raw = model.verdict == null ? '' : String(model.verdict);
    /* metrics row: the model title only. The routes and the merchant range sit in the chart; the grid is in the Method text. */
    paintMetrics($('metrics'), pageTitle(model.title), []);
  }
  renderWarnings();
  setActionsEnabled(!!sim && houseFontReady());
  rememberSource('risk-src', text);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, 400);
}
function refresh(){
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(doRefresh);
}
const editor = createEditor({
  parent: $('cmhost'),
  doc: '',
  onChange(){ clearTimeout(debTimer); debTimer = setTimeout(refresh, 120); },
});
mountTouchUndo(document.querySelector('.stage .actions'), editor);   // phones have no ⌘Z (Rule 2)
function writeHash(){
  const state = {t: editor.getText()};
  Object.assign(state, ws.railHash());
  if(focusIdx !== null) state.f = focusIdx;
  if(booted && shouldPersist()) writeHashState(state);
}
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'),
  initialReading: 'when-guarded',
  focusEditor: () => editor.view.focus(),
  onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); },
});

/* focus: click a row card to move the verdict onto that structure */
$('preview').addEventListener('click', e => {
  const row = e.target.closest('[data-focus]');
  if(!row) return;
  const i = +row.dataset.focus;
  focusIdx = (focusIdx === i) ? null : i;
  lastSvg = ''; paint.reset();
  doRefresh();
});
/* keyboard equivalent: every [data-focus] row carries tabindex="0" (render.js) */
$('preview').addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  const row = e.target.closest('[data-focus]');
  if(!row) return;
  e.preventDefault();
  const i = +row.dataset.focus;
  focusIdx = (focusIdx === i) ? null : i;
  lastSvg = ''; paint.reset();
  doRefresh();
});

/* The phone card menu ("the card is the control"): each structure's ⋯ opens the
   edits it owns — Rename, insure limit add/remove, Remove — while the num pills
   stay directly editable. Merchant is the baseline: no menu. Resolved fresh from
   the model each open, keyed on the tapped row's kind + srcLine. */
function limitDefault(){
  return model.merchant ? String(Math.round(0.25 * (model.merchant.hi - model.merchant.lo))) : '30';
}
function structureMenu(m, kind, srcLine){
  const st = m.structures.find(s => s.srcLine === srcLine);
  const rows = [{label: 'Rename…', opens: 'label'}];
  if(kind === 'insure'){
    const hasLimit = st && st.params.limit !== Infinity;
    rows.push(hasLimit
      ? {label: 'Remove limit', commit: {kind: 'removelimit', line: srcLine, oldRaw: '', value: ''}}
      : {label: '＋ Add limit', commit: {kind: 'addlimit', line: srcLine, oldRaw: '', value: limitDefault()}});
  }
  rows.push({label: 'Remove structure', danger: true, commit: {kind: 'removeleg', line: srcLine, oldRaw: '', value: ''}});
  return rows;
}

/* edit-in-place: numeric field pills, per-structure ⋯ card menu, title Rename,
   and a ＋ Add structure picker. Structure edits route through the pure
   add/removeLegLine + editLabel + editField/removeParam rewrites → one undoable
   CodeMirror dispatch each. */
function riskVerdictLine(){
  return sim ? riskVerdictParts(sim, model, focusIdx).line : '';
}
attachEditInPlace($('verdict').parentElement, {
  kinds: {
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput, placeholder: riskVerdictLine},
  },
  onCommit(kind, lineNo, oldRaw, newValue){
    handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(), setText: t => editor.setText(t),
      configRe: /^(title|palette|accent|paper|ink|unit|verdict)\s*:/i,
      getLine: riskVerdictLine,
    });
  },
});

const announceEdit = text => { $('editstatus').textContent = text; };
let pendingLegAdd = null;
function insertLeg(add){
  const source = editor.view.state.doc.line(add.afterLine + 1);
  editor.view.dispatch({changes: {from: source.to, to: source.to, insert: '\n' + add.newLine},
    userEvent: 'input.complete'});
}
function replaceFreshLeg(line, text){
  const source = editor.view.state.doc.line(line + 1);
  editor.view.dispatch({changes: {from: source.from, to: source.to, insert: text},
    userEvent: 'input.complete'});
}
function focusRiskAdd(){
  const started = performance.now();
  const attempt = () => {
    const target = $('preview').querySelector('[data-edit="addleg"]');
    if(target?.isConnected && target.getClientRects().length){ target.focus({preventScroll: true}); return; }
    if(performance.now() - started < 1200) requestAnimationFrame(attempt);
    else $('railtab').focus({preventScroll: true});
  };
  requestAnimationFrame(attempt);
}
const riskEip = attachEditInPlace($('preview'), {
  kinds: {
    num: {validate: validators.num},
    label: {validate: validators.label},
    cardmenu: {menu: el => structureMenu(model, el.dataset.kind, +el.dataset.line)},
    /* the kind CHOICE is the commit step, so a bare capsule tap adds nothing */
    addleg: {menu: [
      {label: 'Floor', commit: {kind: 'addleg', line: -1, oldRaw: '', value: 'floor'}},
      {label: 'Toll', commit: {kind: 'addleg', line: -1, oldRaw: '', value: 'toll'}},
      {label: 'Insure', commit: {kind: 'addleg', line: -1, oldRaw: '', value: 'insure'}},
    ]},
  },
  onCommit(kind, line, raw, value, el){
    if(kind === 'addleg'){
      // a second add activation while the first's popover hasn't resolved yet
      // would silently close that first input (attachEditInPlace allows only
      // one open target) and orphan its pendingLegAdd tracking — no-op instead.
      if(pendingLegAdd){ announceEdit('The last structure is not finished. Finish or cancel it first.'); return; }
      const r = addLegLine(editor.getText(), value);
      if(!r) return;
      const freshLine = r.afterLine + 1;
      insertLeg(r);
      const addedText = editor.getText();   // onCancel only rolls back if nothing else changed since
      pendingLegAdd = {line: freshLine, newLine: r.newLine};
      void riskEip.openAt(addedLegTarget(r), {
        origin: el,
        onCancel(){
          // only safe to roll back if the doc is EXACTLY as the add left it — anything else
          // (an edit elsewhere) and we leave the document alone. Rolling back via undo()
          // (not a forward removeLine dispatch) keeps history clean too: Escape leaves no
          // extra "remove" entry for a stray Ctrl+Z to un-remove — undo() pops the add's
          // own isolated group (insertLinesAfter/'input.complete' tag it as such).
          const removed = editor.getText() === addedText;
          if(removed) editor.undo();
          pendingLegAdd = null;
          announceEdit(removed ? 'Structure cancelled.' : 'Structure kept. The document changed.');
          setTimeout(focusRiskAdd, 140);
        },
        onMiss(){ pendingLegAdd = null; announceEdit('Structure added. The editor could not open.'); focusRiskAdd(); },
        timeout: 1200,
      });
      return;
    }
    if(kind === 'removeleg'){
      if(removeLegLine(editor.getText(), line)) editor.removeLine(line);
      return;
    }
    const cur = editor.getLine(line);
    const next = kind === 'label' ? editLabel(cur, value)
      : kind === 'addlimit' ? editField(cur, 'limit', value)
      : kind === 'removelimit' ? removeParam(cur, 'limit')
      : editField(cur, el.dataset.field, value);
    if(next !== cur){
      if(kind === 'label' && pendingLegAdd?.line === line){
        replaceFreshLeg(line, next);          // a separate undo step from creating the structure
        pendingLegAdd = null;
      } else editor.replaceLine(line, next);
    }
  },
});

/* examples and the blank start: File menu */
const startFrom = ex => { focusIdx = null; editor.setText(ex.src); };
provide({blank: () => startFrom({src: STARTER}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});
mountAssistantItems({tool: 'energy/risk', editor, reset: () => { focusIdx = null; }});

const shareLink = () => modelLink('risk', {t: editor.getText(), e: 0, ...(focusIdx !== null ? {f: focusIdx} : {})});
wireModelLink(shareLink);
const updateAssumptions = mountTargetPicker($('assumptionrow'), {
  label: 'Edit assumption',
  getTargets: () => [...$('preview').querySelectorAll('[data-edit="num"]')].map(el => ({name: el.getAttribute('aria-label') || el.textContent, el})),
  open: ({el}) => el.dispatchEvent(new MouseEvent('click', {bubbles:true})),
});
new MutationObserver(updateAssumptions).observe($('preview'), {childList:true});
/* ---------- exports ---------- */
const isoToday = () => new Date().toISOString().slice(0, 10);
function svgString(slide){
  doRefresh();
  /* everything that leaves the page is drawn in the house face and carries it embedded; until it has loaded there is nothing to export */
  return sim && houseFontReady() ? embedHouseFont(withReceipt(activeRender(slide, false, true, 'native'), {font: '13px ' + GENERIC, lines: editor.getText().split('\n').filter(line => line.trim()), limitation: 'The ranges are illustrative, not a forecast. The result depends on your ranges and the model assumptions.', link: shareLink(), colors: chartPaint(model, isDark(), true), measure})) : null;   // forExport: width undefined => canonical 1200/1280
}
function slug(){
  return slugify(model && model.title, 'risk');
}
wireExports({
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  getSvg: () => svgString(false),
  getCopy: () => svgString(true),      // Copy PNG hands over the deck-shaped render
  slug,
});
/* copymd keeps its inline handler: on clipboard failure it falls back to a
   prompt() with the markdown so it's still copyable — wireExports has no
   equivalent fallback, so migrating would lose that behaviour. */
$('copymd').addEventListener('click', async () => {
  doRefresh();
  if(!sim) return;
  const md = toMarkdown(model, sim) + '\n\n[Open this model](' + shareLink() + ')\n\n```\n' + editor.getText() + '\n```';
  try{ await navigator.clipboard.writeText(md); flashButton($('copymd'), 'Copied. Paste it into your document.'); sayExport('Markdown copied. Paste it into your document.'); }
  catch(e){
    flashButton($('copymd'), 'Copy blocked');
    sayExport('Copy blocked. The Markdown is in the box that opened. Copy it from there.');
    prompt('Copy this:', md);
  }
});
/* the page's export status line (the one wireExports writes to), so a copy that worked or was refused says so and keeps saying so */
function sayExport(text){ const line = $('exportstatus'); if(line){ line.textContent = text; line.hidden = !text; } }
/* ---------- theme ---------- */
function rerender(){ lastSvg = ''; paint.reset(); refresh(); }
onThemeChange(rerender);
loadHouseFont().then(() => { useHouseLive(); if(booted) rerender(); }, () => {
  const line = $('exportstatus');
  line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
});

/* ---------- narrow-bucket resize: re-render only when the bucket flips ---------- */
watchNarrowBucket(stageEl, rerender);

/* ---------- masthead: painted once ---------- */
(function(){
  const mh = $('mhdate');
  if(mh) mh.textContent = new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
})();

/* ---------- boot ---------- */
(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash) ws.restoreRail(hash.e);
  if(hash && typeof hash.f === 'number') focusIdx = hash.f;
  if(!text){
    try{ text = localStorage.getItem('risk-src') || ''; }catch(e){}
  }
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  await houseFontOrTimeout(300);
  booted = true;
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
})();

/* try-it specimens: the syntax reference inserts into the editor (2026-08-02) */
import {wireSyntaxTry} from '../../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'palette', 'accent', 'paper', 'ink', 'unit', 'verdict', 'merchant']);

/* Appearance: the eight palettes and custom colours, written into the source */
import {wireAppearance, chartPaint} from '../../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, plain: true, configRe: /^(title|palette|accent|paper|ink|unit|verdict)\s*:/i, getModel: () => model});
