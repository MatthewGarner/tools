import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
import {parse} from './parse.js';
import {unreadLines} from './unread.js';
import {resolve, zoneFor} from './zones.js';
import {readout, toMarkdown} from './readout.js';
import {render} from './render.js';
import {createEditor} from './editor.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {handoffHref, handoffMeta, handoffReturnHref} from '../assets/handoff.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {measure, isDark, themeColors, onThemeChange, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {wireExports} from '../assets/exports.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion} from "../assets/motion.js";
import {REVEAL} from "./motion-spec.js";
import {mountChange} from '../assets/change.js';
import {glideParts} from './glide.js';
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {validators, setPosition, editLabel, editField, renameZone, setAxisLabel, addItemLine, removeItemLine} from './edit-targets.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {mapDiff, mapDiffView, comparisonSafety} from './diff.js';
import {gaugeHandoff} from './handoff.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {cardMenuRows, createPostDragClickGuard} from './interactions.js';
import {STARTER} from './starter.js';

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));
const change = mountChange($("preview"));
let drawn = null, dropped = null;   // what the drawing on screen was made from, and the source line of an item just dropped by hand

import {EXAMPLES} from './examples.js';

let model = null, resolved = null, ro = null;
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened
let lastSvg = '', hashTimer = null;
let inspected = null;
function clearInspection({restore=false} = {}){
  const origin=inspected && inspected.origin;
  inspected = null; $('margin').hidden = true; $('margin').replaceChildren();
  $('margin').parentElement.classList.remove('has-margin');
  for(const el of $('preview').querySelectorAll('.is-inspected')) el.classList.remove('is-inspected');
  if(restore && origin && origin.isConnected) origin.focus();
}
function inspectItem(line, origin){
  const item = model && model.items.find(i => i.srcLine === line); if(!item || placing) return;
  clearInspection(); inspected = {line,origin};
  for(const el of $('preview').querySelectorAll('[data-line="' + line + '"]')) el.classList.add('is-inspected');
  const zone = item.x == null ? null : zoneFor(resolved, item.x, item.y);
  const entry = zone && ro.zones.find(x => x.zone.id === zone.id);
  const margin=$('margin'), k=document.createElement('p'), h=document.createElement('h2'), dl=document.createElement('dl');
  k.className='margin-kicker';k.textContent='ITEM';h.id='margin-title';margin.setAttribute('aria-labelledby',h.id);h.tabIndex=-1;h.textContent=item.label;
  const facts=[['Source','Line '+(line+1)],['Position',item.x==null?'Unplaced':item.x+', '+item.y],['Zone',zone?zone.name:'—'],...(entry&&entry.advice?[['Next action',entry.advice]]:[]),...item.fields.map(f=>[f.key,f.val])];
  for(const [key,value] of facts){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;dl.append(dt,dd);}
  const a=document.createElement('div'), edit=document.createElement('button'), close=document.createElement('button');a.className='margin-actions';edit.className=close.className='btn';edit.textContent='Edit in source';close.textContent='Close';
  edit.addEventListener('click',()=>{clearInspection();ws.setCollapsed(false);const l=editor.view.state.doc.line(line+1);editor.view.dispatch({selection:{anchor:l.from},scrollIntoView:true});editor.view.focus();});close.addEventListener('click',()=>clearInspection({restore:true}));a.append(edit,close);margin.replaceChildren(k,h,dl,a);margin.hidden=false;margin.parentElement.classList.add('has-margin');h.focus();
}

function renderWarnings(){
  const warnings = [...(model ? model.warnings : []), ...(resolved ? resolved.warnings : [])];
  const selectedSnapshot = snaps && snaps.current();
  if(selectedSnapshot && model){
    const safety = comparisonSafety(selectedSnapshot.model, model);
    if(!safety.safe) warnings.push('line ' + (safety.line + 1) + ': ' + safety.warning);
  }
  renderWarningList($('warns'), warnings);
}
function hasContent(){
  return model && (model.items.length || model.preset || model.grid || model.ruleZones.length);
}
let snaps = null;   // wired below, after the editor exists
function currentDiff(){
  const cur = snaps && snaps.current();
  if(!cur || !model || !ro) return null;
  if(!comparisonSafety(cur.model, model).safe) return null;
  return mapDiffView(mapDiff(cur.model, model), cur.label);
}
function activeRender(intent = 'live'){
  const ctx = {colors: themeColors(), measure, slide: false, dark: isDark(), edit: intent === 'live', intent};
  if(intent === 'live') ctx.width = narrowWidth($('preview'));
  return render(model, resolved, ro, ctx, intent === 'live' ? currentDiff() : null);
}
function doRefresh(){
  if(!booted) return;   // nothing is drawn or saved before the start-up text is in the editor
  clearInspection();
  /* Re-parse invalidates the armed source line before it can go stale. */
  disarmPlace();
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  resolved = resolve(model);
  const pv = $('preview');
  if(!hasContent()){
    ro = null; drawn = null;
    lastSvg = ''; paint.reset();
    pv.innerHTML = '<p class="placeholder">' + (text.trim()
      ? 'No map yet. Add an item or a preset: line.'
      : 'Enter text or load an example.') + '</p>';
  } else {
    ro = readout(model, resolved);
    const svg = activeRender('live');
    /* only an edit moves things: a theme change or a new width draws them where they are */
    const before = drawn && drawn.text !== text ? pv.querySelector('svg') : null;
    paint(svg, REVEAL); lastSvg = svg;
    const after = pv.querySelector('svg');
    if(before && before !== after) change.play(glideParts(before, drawn.items, after, model.items, dropped));
    drawn = {text, items: model.items}; dropped = null;
  }
  renderWarnings();
  updateUnread(text, model);
  setActionsEnabled(!!lastSvg);
  $('todecision').hidden = model.preset !== 'assumptions' || !model.items.length;
  $('togauge').hidden = !gaugeHandoff(model, ro);
  rememberSource('map-src', text);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, 400);
}
let booted = false;
const refresh = rafBatched(doRefresh);
const editor = createEditor({
  parent: $('cmhost'),
  doc: '',
  onChange: debounced(refresh, 120),
});
$('todecision').onclick=async()=>{
  try{(await import('../assets/figure-entry-dialog.js')).openDecision(()=>editor.getText(),parse);}
  catch{const line=$('exportstatus');line.hidden=false;line.textContent='Could not open Decisions. Try again.';}
};
mountTouchUndo(document.querySelector('.stage .actions'), editor);   // phones have no ⌘Z (Rule 2)
function modelLinkState(){
  const state = {t: editor.getText()};
  Object.assign(state, ws.railHash());
  return state;
}
function writeHash(){ if(shouldPersist()) writeHashState(modelLinkState()); }
snaps = wireSnapshots({
  store: snapStore('map-snaps'),
  parse,
  getSrc: () => editor.getText(),
  makeLabel: () => new Date().toISOString().slice(0, 10) +
    (model && model.title ? ' — ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => model && model.items.length,
  onChange(){ lastSvg = ''; paint.reset(); refresh(); },
});
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'),
  onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); }, initialCollapsed: true,
  collapsedLabel: 'Edit source', collapsedAriaLabel: 'Edit source', expandedLabel: 'Hide source',
});
watchNarrowBucket($('preview'), () => { lastSvg = ''; paint.reset(); refresh(); });

attachEditInPlace($('preview'), {
  kinds: {
    label: {validate: validators.label},
    field: {validate: validators.field},
    zonename: {validate: validators.zonename},
    axis: {validate: validators.axis},
    additem: {validate: validators.label},
    removeitem: {cycle: ['×']},
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput, placeholder: () => ro ? ro.verdict : ''},
    cardmenu: {menu: el => {
      const it = model && model.items.find(i => i.srcLine === +el.dataset.line);
      return cardMenuRows(it, !!it?.fields.length);
    }},
  },
  onCommit(kind, lineNo, oldRaw, newValue, el){
    if(handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(), setText: t => editor.setText(t),
      configRe: /^(preset|title|palette|accent|paper|ink|x|y|zones|verdict)\s*:|^zone\s+[^:]+:/i,
      getLine: () => ro ? ro.verdict : '',
    })) return;
    if(newValue === '✖Inspect…'){ inspectItem(lineNo, el); return; }
    if(newValue === '✖Move…' || newValue === '✖Place on map…'){
      armPlace(lineNo);
      return;
    }
    if(newValue === '✖Remove'){
      if(removeItemLine(editor.getText(), lineNo)) editor.removeLine(lineNo);
      return;
    }
    if(kind === 'label'){
      const line = editor.getLine(lineNo);
      const newLine = editLabel(line, oldRaw, newValue);
      if(newLine !== line) editor.replaceLine(lineNo, newLine);
    } else if(kind === 'field'){
      const line = editor.getLine(lineNo);
      const newLine = editField(line, el.dataset.key, oldRaw, newValue);
      if(newLine !== line) editor.replaceLine(lineNo, newLine);
    } else if(kind === 'zonename'){
      const z = el.dataset.zone;
      const ref = z.startsWith('c:')
        ? {kind: 'cell', col: +z.slice(2).split(',')[0], row: +z.slice(2).split(',')[1],
           srcLine: lineNo >= 0 ? lineNo : null}
        : {kind: 'rule', srcLine: lineNo >= 0 ? lineNo : null};
      const t = renameZone(editor.getText(), ref, newValue);
      if(t != null && t !== editor.getText()) editor.setText(t);
    } else if(kind === 'axis'){
      const t = setAxisLabel(editor.getText(), el.dataset.axis, newValue);
      if(t !== editor.getText()) editor.setText(t);
    } else if(kind === 'additem'){
      const {afterLine} = addItemLine(editor.getText());
      editor.insertLinesAfter(afterLine, [newValue]);
    } else if(kind === 'removeitem'){
      if(removeItemLine(editor.getText(), lineNo)) editor.removeLine(lineNo);
    }
  },
});

const startFrom = ex => editor.setText(ex.src);
provide({blank: () => startFrom({src: STARTER}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});



/* Everything that leaves the page is drawn in the house face and carries it embedded; until the face has loaded there is nothing
   to export (the live picture does not wait: it uses the page's own font). */
function nativeSvgString(){
  if(!hasContent() || !ro || !houseFontReady()) return null;
  return embedHouseFont(activeRender('native'));
}
function slideString(){
  if(!hasContent() || !ro || !slide || !houseFontReady()) return null;
  const diff = currentDiff();
  const svg = slide({source: editor.getText(), model,
    compare: diff && (m => render(m, resolved, readout(m, resolved), {colors: themeColors(), measure, dark: isDark(), intent: 'native'}, diff))},
    {dark: isDark(), measure});
  return svg && embedHouseFont(svg);
}
function slug(){
  return slugify(model.title || model.preset, 'map');
}
wireExports({
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copymd')},
  editable: {button:$('exportmd'), tool:'map', read:() => editor.getText(), parse},
  descriptions: {copymd:'Copy the written summary, including any selected comparison.'},
  print: true,
  getSvg: nativeSvgString,
  getCopy: slideString,
  getMarkdown: () => ro ? toMarkdown(ro, model, {comparison: snaps?.current()}) : null,
  slug,
});

const postDragClick = createPostDragClickGuard();
const drag = {armed: null, active: false, ghost: null, srcEl: null, pointerId: null};
const finePointer = () => matchMedia('(pointer: fine)').matches;   // coarse pointers reposition via the source @ x,y
function planeCoords(cx, cy){
  const plane = document.querySelector('#preview svg rect[data-plane]');
  if(!plane) return null;
  const r = plane.getBoundingClientRect();
  if(cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
  return {
    x: Math.max(0, Math.min(100, Math.round((cx - r.left) / r.width * 100))),
    y: Math.max(0, Math.min(100, Math.round((1 - (cy - r.top) / r.height) * 100))),
  };
}
function endDrag(){
  if(drag.ghost) drag.ghost.remove();
  if(drag.srcEl) drag.srcEl.style.opacity = '';
  document.body.style.cursor = '';
  drag.armed = null; drag.active = false; drag.ghost = null; drag.srcEl = null; drag.pointerId = null;
}
$('preview').addEventListener('pointerdown', e => {
  change.settle();   // a press reads places as authored
  postDragClick.clear();
  if(!finePointer()) return;   // fine-only: on coarse, reposition by editing the source @ x,y (Move… cardmenu row is a follow-up)
  const g = e.target.closest && e.target.closest('#preview svg g[data-line]');
  if(!g || e.button !== 0) return;
  const item = model && model.items.find(i => i.srcLine === +g.dataset.line);
  if(!item) return;
  e.preventDefault();   // no text selection while dragging
  drag.armed = {line: +g.dataset.line, label: item.label, x: e.clientX, y: e.clientY};
  drag.pointerId = e.pointerId;
  drag.srcEl = g;
});
window.addEventListener('pointermove', e => {
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  if(!drag.armed) return;
  if(!drag.active){
    if(Math.hypot(e.clientX - drag.armed.x, e.clientY - drag.armed.y) < 4) return;
    drag.active = true;
    disarmPlace();   // a real drag while armed IS the placement gesture — never double-write
    const ghost = document.createElement('div');
    ghost.className = 'dragghost';
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    drag.srcEl.style.opacity = '0.3';
    document.body.style.cursor = 'grabbing';
  }
  const at = planeCoords(e.clientX, e.clientY);
  drag.ghost.textContent = drag.armed.label + (at ? '  @ ' + at.x + ',' + at.y : '');
  drag.ghost.style.left = (e.clientX + 12) + 'px';
  drag.ghost.style.top = (e.clientY + 14) + 'px';
});
window.addEventListener('pointerup', e => {
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  if(!drag.armed) return;
  const wasActive = drag.active, src = drag.armed.line;
  endDrag();
  postDragClick.arm(wasActive && $('preview').contains(e.target));
  if(!wasActive) return;
  const at = planeCoords(e.clientX, e.clientY);
  if(!at) return;
  const line = editor.getLine(src);
  const newLine = setPosition(line, at.x, at.y);
  if(newLine !== line){ dropped = src; editor.replaceLine(src, newLine); }   // one transaction → one undo step
});
window.addEventListener('keydown', e => {
  if(e.key === 'Escape'){
    if(e.defaultPrevented) return;
    if(drag.armed){ endDrag(); return; }
    if(placing){ disarmPlace(); return; }
    clearInspection({restore:true});
  }
});
/* Browser-owned gestures must not strand a drag ghost. */
window.addEventListener('pointercancel', e => {
  if(!drag.armed) return;
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  postDragClick.clear();
  endDrag();
});
/* Window blur is the only release signal after the pointer leaves the page. */
window.addEventListener('blur', () => {
  if(!drag.armed) return;
  postDragClick.clear();
  endDrag();
});
$('preview').addEventListener('click', e => {
  if(postDragClick.consume()){ e.preventDefault(); e.stopPropagation(); }
}, true);

/* Coarse placement arms one plane tap; cancel/off-plane never writes source. */
let placing = null;   // {line, hint}
function disarmPlace(){
  if(!placing) return;
  placing.hint.remove();
  placing = null;
  $('preview').classList.remove('placing');
}
function armPlace(line){
  const item = model && model.items.find(i => i.srcLine === line);
  if(!item) return;
  disarmPlace(); clearInspection();
  const hint = document.createElement('div');
  hint.className = 'placehint';
  hint.setAttribute('role', 'status');   // AT hears the armed state
  const msg = document.createElement('span');
  msg.textContent = 'Tap the map to place “' + item.label + '”';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'btn';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', disarmPlace);
  hint.append(msg, cancel);
  const pv = $('preview');
  pv.parentElement.insertBefore(hint, pv);
  pv.classList.add('placing');
  placing = {line, hint};
}
$('preview').addEventListener('click', e => {
  if(!placing) return;
  e.preventDefault();
  e.stopPropagation();
  const line = placing.line;
  const at = planeCoords(e.clientX, e.clientY);
  disarmPlace();
  if(!at) return;                        // off-plane tap = cancel, nothing written
  const src = editor.getLine(line);
  const newLine = setPosition(src, at.x, at.y);
  if(newLine !== src) editor.replaceLine(line, newLine);   // one transaction → one undo step
}, true);
document.addEventListener('pointerdown', e => {
  if(!placing) return;
  if($('preview').contains(e.target) || placing.hint.contains(e.target)) return;
  disarmPlace();
}, true);

/* Untested assumption claims may become independent Gauge priors. */
$('togauge').addEventListener('click', async () => {
  if(!model || !ro) return;
  const doc = gaugeHandoff(model, ro);
  if(!doc) return;
  const returnTo = await handoffReturnHref('/map/', {t:editor.getText(), ...ws.railHash()});
  if(!returnTo){
    $('handoffstatus').textContent = 'The return link is too long for this map. Remove some items and try again.';
    return;
  }
  const href = await handoffHref('/gauge/', {t: doc},
    handoffMeta('map', 'question-set', model.title || 'Assumption check', returnTo));
  if(href) location.href = href;
  else $('handoffstatus').textContent = 'This map is too large to send to Group estimates. Remove some flagged items and try again.';
});

function rerender(){ lastSvg = ''; paint.reset(); refresh(); }
onThemeChange(rerender);
const fontsLoaded = loadHouseFont();
fontsLoaded.then(() => {
  useHouseLive();
  if(lastSvg) rerender();
  setActionsEnabled(!!lastSvg);
}, () => {
  const line = $('exportstatus');
  if(line){ line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false; }
});
/* The copied slide is Volvelle's figure, fetched once the page is drawn. */
let slide = null;
fontsLoaded.then(() => import('./slide.js')).then(m => { slide = m.slide; }, () => {});

(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash && hash.e === 1) ws.restoreRail(1);
  if(!text){
    try{ text = localStorage.getItem('map-src') || ''; }catch(e){}
  }
  await houseFontOrTimeout(300);
  booted = true;
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
})();

import {wireSyntaxTry} from '../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['preset', 'title', 'palette', 'accent', 'paper', 'ink', 'x', 'y', 'zones', 'verdict']);

mountModelLink({getState: modelLinkState});
const updateUnread = mountAssistantItems({tool: 'map', editor, parse, unreadLines});

/* Appearance: the eight palettes and custom colours, written into the source */
import {wireAppearance} from '../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, configRe: /^(preset|title|palette|accent|paper|ink|x|y|zones|verdict)\s*:|^zone\s+[^:]+:/i, getModel: () => model});
