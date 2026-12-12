import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* URL-local Proxy Hunt shell: source -> parse -> project -> render. */
import {parse} from './parse.js';
import {project} from './project.js';
import {fullHuntProjection} from './export-projection.js';
import {renderHunt, renderHuntNarrow, renderHuntReceipt} from './render-hunt.js';
import {createEditor} from './editor.js';
import {EXAMPLES} from './example.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {download, isDark, measure, pngRasterPlan, slugify, svgToCanvas, themeColors,
  onThemeChange} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {wireExports} from '../assets/exports.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {wireSyntaxTry} from '../assets/syntax-try.js';
import {STARTER} from './starter.js';

const $ = id => document.getElementById(id);
wireCopyVerdict($('verdict'));

let model = null, hunt = null, selectedTheoryId = null, lastSvg = '', hashTimer = null, up;
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened
const preview = $('preview');
const CAUSAL_LIMIT = 'The mechanism is a hypothesis. It does not prove a causal effect.';
const CONFIG_RE = /^(title|date|outcome|proxy|action|mode|optimisation-pressure|trade-off|decision-rule|verdict|palette|accent|paper|ink)\s*:/i;

function liveSvg(){
  if(!hunt) return '';
  const ctx = {colors:themeColors(), dark:isDark(), measure, interactive:true};
  const width = narrowWidth(preview);
  return width ? renderHuntNarrow(hunt, {...ctx, width}) : renderHunt(hunt, ctx);
}
function fullSvg(){
  if(!model || !hunt || !houseFontReady()) return null;
  /* Static full exports are invariant to the transient live selection. */
  return embedHouseFont(renderHunt(fullHuntProjection(model),
    {colors:themeColors(), dark:isDark(), measure, interactive:false, intent:'native'}));
}
/* Print is the full hunt on the light theme, whatever the page is showing: the colours are read from the
   light tokens in the same turn (no frame is painted between), then the page's own theme is put back. */
function printSvg(){
  if(!model || !hunt || !houseFontReady()) return '';
  const root = document.documentElement, was = root.dataset.theme;
  root.dataset.theme = 'light';
  const colors = themeColors();
  if(was === undefined) delete root.dataset.theme; else root.dataset.theme = was;
  // The live drawing owns the title and description ids; a second copy must not repeat them.
  return printBlocks(renderHunt(fullHuntProjection(model), {colors, dark:false, measure, interactive:false, intent:'native'})
    .replace(/ id="proxy-hunt-[a-z-]+"/g, '').replace(/ aria-labelledby="[^"]*"/, ''));
}
/* A drawing cannot be told where not to break, so it is printed in blocks (the top, each failure theory, the reported pattern),
   each the same drawing cropped by its viewBox and kept whole on a page. */
function printBlocks(svg){
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const [, , width, total] = root.getAttribute('viewBox').split(' ').map(Number), cuts = [0];
  let end = 0;
  for(const card of root.querySelectorAll('[data-kind="failure-theory"]')){
    const box = card.querySelector('rect');
    cuts.push(+box.getAttribute('y') - (cuts.length > 1 ? 5 : 28));   // the first card keeps its heading end = +box.getAttribute('y') + +box.getAttribute('height') + 5;
  }
  if(end) cuts.push(end);
  root.removeAttribute('width'); root.removeAttribute('height');
  return cuts.map((top, i) => [top, cuts[i + 1] ?? total]).filter(([a, b]) => b - a > 1)
    .map(([a, b]) => { root.setAttribute('viewBox', `0 ${a} ${width} ${b - a}`);
      return '<div class="print-block">' + new XMLSerializer().serializeToString(root) + '</div>'; }).join('');
}
function receiptSvg(){
  if(!hunt?.selectedReceipt || !houseFontReady()) return null;
  return embedHouseFont(renderHuntReceipt(hunt, {colors:themeColors(), dark:isDark(), measure, intent:'native'}));
}
function modelLinkState(){
  const state = {t:editor.getText()};
  if(selectedTheoryId) state.s = selectedTheoryId;
  Object.assign(state, ws.railHash());
  return state;
}
function writeHash(){ if(up && shouldPersist()) writeHashState(modelLinkState()); }
function scheduleHash(delay = 400){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, delay); }

function renderChrome(){
  if(!hunt){
    paintVerdict($('verdict'), '', '');
    paintAuthorVerdict();
    $('causalnote').textContent = '';
    $('viewreceipt').disabled = true;
    return;
  }
  paintVerdict($('verdict'), hunt.verdict?.line || '', '');
  labelVerdict($('verdict'), 'Review state · tool-derived');
  paintAuthorVerdict();
  $('causalnote').textContent = `Causal limit: ${hunt.selectedReceipt?.causalLimitation || hunt.verdict?.limit || CAUSAL_LIMIT}`;
  $('selectionnote').textContent = hunt.selectedReceipt
    ? `Selected theory: ${hunt.selectedReceipt.id}`
    : 'Select a failure theory to see its receipt.';
  $('viewreceipt').disabled = !hunt.selectedReceipt;
}

/* The page shows two verdict blocks, so each one keeps a visible label that says where its line comes from.
   paintVerdict clears the block on a change, so the label is added again when it is missing. */
function labelVerdict(el, text){
  if(el.hidden || el.querySelector('.vsource')) return;
  const label = document.createElement('div');
  label.className = 'vsource';
  label.textContent = text;
  el.prepend(label);
}

/* This is deliberately a second surface: an authored note can travel with a
   shared hunt, but cannot repaint or suppress the computed review state. */
function paintAuthorVerdict(){
  const raw = model?.verdict;
  const authored = hunt?.authoredVerdict || null;
  const statement = $('authorverdict');
  const add = $('authorverdictadd');
  const boundary = $('authorverdictboundary');
  for(const target of [statement, add]){
    target.dataset.raw = raw == null ? '' : String(raw);
    target.dataset.verdicteditRaw = raw == null ? '' : String(raw);
  }
  if(authored){
    paintVerdict(statement, authored.line, authored.fig);
    labelVerdict(statement, 'Author-stated verdict · whole hunt');
    statement.hidden = false;
    add.hidden = true;
    boundary.hidden = false;
    return;
  }
  paintVerdict(statement, '', '');   // clears the old document's text as well as hiding the slot
  statement.hidden = true;
  boundary.hidden = true;
  add.hidden = false;
  add.textContent = raw != null && (!String(raw).trim() || String(raw).trim().toLowerCase() === 'off')
    ? 'Author-stated verdict: off'
    : 'Add author-stated verdict';
}

function doRefresh(){
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  const projected = project(model, selectedTheoryId);
  const renderable = !!(model.outcome || model.proxy || model.action || model.failureTheories.length);
  if(!renderable){
    hunt = null; selectedTheoryId = null; lastSvg = '';
    preview.innerHTML = `<p class="placeholder">${text.trim()
      ? 'No hunt yet. Name an outcome, a proxy and an action.'
      : 'Type a hunt or load an example.'}</p>`;
  } else {
    hunt = projected;
    selectedTheoryId = projected.selectedTheoryId;
    lastSvg = liveSvg();
    preview.innerHTML = lastSvg;
    ws.applyZoom();
  }
  $('printview').innerHTML = printSvg();
  renderChrome();
  renderWarningList($('warns'), model.warnings || []);
  const ready = houseFontReady();
  setActionsEnabled(!!lastSvg && ready);
  $('receiptpng').disabled = $('receiptsvg').disabled = !hunt?.selectedReceipt || !ready;
  rememberSource('proxy-src', text);
  scheduleHash();
}
const refresh = rafBatched(doRefresh);
const editor = createEditor({parent:$('cmhost'), doc:'', onChange:debounced(refresh, 120)});
mountTouchUndo(document.querySelector('.stage .actions'), editor);
const ws = initWorkspace({
  workspace:$('workspace'), tab:$('railtab'), preview, zoomHost:$('zoomctl'),
  initialReading:'when-guarded',
  focusEditor:() => editor.view.focus(),
  onCollapseChange(){ scheduleHash(100); },
});

attachEditInPlace(document.querySelector('.stage'), {
  kinds: {
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput,
      placeholder: () => hunt?.verdict?.line || ''},
  },
  onCommit(kind, _line, _raw, newValue){
    handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(),
      setText: text => editor.setText(text),
      configRe: CONFIG_RE,
      getLine: () => hunt?.authoredVerdict?.line || hunt?.verdict?.line || '',
    });
  },
});

function focusReceipt(){
  const receipt = preview.querySelector('[data-kind="selected-theory-receipt"]');
  if(!receipt) return;
  receipt.focus({preventScroll:true});
  receipt.scrollIntoView({block:'nearest', inline:'nearest'});
}
function selectTheory(id, {focusReceiptAfter = false} = {}){
  if(!model || !model.failureTheories.some(theory => theory.id === id)) return;
  selectedTheoryId = id;
  hunt = project(model, id);
  lastSvg = liveSvg();
  preview.innerHTML = lastSvg;
  ws.applyZoom();
  renderChrome();
  if(focusReceiptAfter) queueMicrotask(focusReceipt);
  scheduleHash(50);
}
preview.addEventListener('click', event => {
  const target = event.target.closest?.('[data-select-theory]');
  const card = target?.closest?.('[data-theory-id]') || target;
  if(card?.dataset.theoryId) selectTheory(card.dataset.theoryId, {focusReceiptAfter:true});
});
preview.addEventListener('keydown', event => {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  const target = event.target.closest?.('[data-select-theory]');
  const card = target?.closest?.('[data-theory-id]') || target;
  if(!card?.dataset.theoryId) return;
  event.preventDefault();
  selectTheory(card.dataset.theoryId, {focusReceiptAfter:true});
});
$('viewreceipt').addEventListener('click', focusReceipt);

watchNarrowBucket(preview, () => { if(hunt){ lastSvg = liveSvg(); preview.innerHTML = lastSvg; ws.applyZoom(); } });
onThemeChange(() => { if(hunt){ lastSvg = liveSvg(); preview.innerHTML = lastSvg; ws.applyZoom(); } });

const startFrom = example => { selectedTheoryId = null; editor.setText(example.src); };
provide({blank: () => startFrom({src: STARTER}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});

loadHouseFont().then(() => {
  useHouseLive();
  if(lastSvg) doRefresh();
}, () => {
  const line = $('exportstatus');
  if(line){ line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false; }
});
wireExports({
  buttons:{copypng:$('copypng'), dlpng:$('dlpng'), dlsvg:$('dlsvg')},
  getSvg:fullSvg,
  slug:() => slugify(`${hunt?.title || 'proxy-hunt'}-full-hunt`, 'proxy-hunt'),
});

function flash(button, message, original){
  button.textContent = message;
  setTimeout(() => { button.textContent = original; }, 2000);
}
$('receiptsvg').addEventListener('click', () => {
  const svg = receiptSvg(); if(!svg) return;
  download(`${slugify(hunt.title || 'proxy-hunt', 'proxy-hunt')}-${slugify(selectedTheoryId, 'theory')}-receipt.svg`,
    new Blob([svg], {type:'image/svg+xml'}));
});
$('receiptpng').addEventListener('click', () => {
  const svg = receiptSvg(); if(!svg) return;
  const button = $('receiptpng'), original = 'Receipt PNG', plan = pngRasterPlan(svg);
  if(!plan.ok){ flash(button, 'Receipt too large. Use SVG.', original); return; }
  svgToCanvas(svg, canvas => canvas.toBlob(blob => {
    if(!blob){ flash(button, 'PNG not available. Use SVG.', original); return; }
    download(`${slugify(hunt.title || 'proxy-hunt', 'proxy-hunt')}-${slugify(selectedTheoryId, 'theory')}-receipt.png`, blob);
  }, 'image/png'), () => flash(button, 'PNG not available. Use SVG.', original));
});

wireSyntaxTry(document.querySelector('details.syntax'), editor,
  ['title', 'date', 'outcome', 'proxy', 'action', 'mode', 'optimisation-pressure', 'trade-off', 'decision-rule',
    'verdict', 'palette', 'accent', 'paper', 'ink']);

(async function boot(){
  await houseFontOrTimeout(300);
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash && typeof hash.s === 'string') selectedTheoryId = hash.s;
  if(hash) ws.restoreRail(hash.e);
  if(!text){ try{ text = localStorage.getItem('proxy-src') || ''; }catch(_){ } }
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  up = 1;
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src));
})();

mountModelLink({getState: modelLinkState});
mountAssistantItems({tool: 'proxy', editor, reset: () => { selectedTheoryId = null; }});

/* Appearance: the eight palettes and custom colours, written into the source */
import {wireAppearance} from '../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, configRe: CONFIG_RE, getModel: () => model});
