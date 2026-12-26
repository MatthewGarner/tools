import {copyMarkdown} from '../assets/markdown-copy.js';
import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, refresh loop, drag-to-evolve, edit-in-place, snapshots, exports, boot. */
import {parse, STAGES} from './parse.js';
import {layoutMap, stageText} from './layout.js';
import {comparisonSafety, renderMap, toMarkdown, GEOM, NARROW} from './render.js';
import {createEditor} from './editor.js';
import {kinds, renameComponent, renameAnchor, cycleStage, dragRewrite,
  addComponent, addedComponentTarget, removeComponent, addEdge, removeEdge, CONFIG_LINE} from './edit-targets.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {chartColors} from '../assets/accent.js';
import {wireAppearance} from '../assets/palette-wiring.js';
import {applyLineOps} from '../assets/editor-common.js';
import {measure, isDark, themeColors, onThemeChange, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {wireExports, announceExport} from '../assets/exports.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion} from "../assets/motion.js";
import {mountSettle} from "./settle.js";
import {REVEAL} from "./motion-spec.js";
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {mapReadout} from './render.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {makeDragClickGuard} from './drag-click-guard.js';
import {STARTER} from './starter.js';

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));
const settle = mountSettle($("preview"));
let movedFrom = null;   // where everything stood when a part was moved by hand or menu; the next paint settles from there
const todayISO = () => new Date().toISOString().slice(0, 10);
/* a palette, paper, ink or accent repaints the whole map; with none, the map keeps the page's own colours */
const colorsFor = (m, dark, base = themeColors()) => chartColors(m, {dark, colors: base});
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened

const EXAMPLES = [
  {name: 'Lantern platform', src:
`title: Lantern platform
anchor: Reading

Library @ product
Recommendations @ custom
Book clubs @ genesis
Notification service @ product
Catalogue DB @ commodity
Push gateway @ commodity
Analytics pipeline    // no position yet

Reading -> Library -> Recommendations -> Catalogue DB
Library -> Notification service -> Push gateway
Reading -> Book clubs -> Notification service
Book clubs -> Analytics pipeline
Book clubs -> Recommendations`},
  {name: 'Online tea shop', src:
`title: Online tea shop
anchor: Thirsty customer

Storefront @ product
House blends @ custom
Tea supply @ commodity
Payments @ commodity
Hosting @ commodity

Thirsty customer -> Storefront -> Payments
Storefront -> House blends -> Tea supply
Storefront -> Hosting`},
];

let model = null, layout = null, lastSvg = '', hashTimer = null;
let snaps = null;
let inspected = null;
function clearInspection({restore=false} = {}){
  const origin=inspected && inspected.origin;
  inspected=null; $('margin').hidden=true; $('margin').replaceChildren();
  $('margin').parentElement.classList.remove('has-margin');
  for(const el of $('preview').querySelectorAll('.is-inspected')) el.classList.remove('is-inspected');
  if(restore && origin && origin.isConnected) origin.focus();
}
function inspectComponent(line, origin){
  const node=layout && layout.nodes.find(n=>n.srcLine===line); if(!node) return;
  clearInspection(); inspected={line,origin};
  for(const el of $('preview').querySelectorAll('[data-line="'+line+'"]')) el.classList.add('is-inspected');
  const key=node.name.toLowerCase(), needs=model.edges.filter(e=>e.from===key).map(e=>e.to).join(', ')||'—', neededBy=model.edges.filter(e=>e.to===key).map(e=>e.from).join(', ')||'—';
  const m=$('margin'),k=document.createElement('p'),h=document.createElement('h2'),dl=document.createElement('dl');k.className='margin-kicker';k.textContent='COMPONENT';h.id='margin-title';m.setAttribute('aria-labelledby',h.id);h.tabIndex=-1;h.textContent=node.name;
  for(const [a,b] of [['Source','Line '+(line+1)],['Evolution',node.stage || (node.x == null ? 'Unplaced' : Math.round(node.x*100)+'%')],['Needs',needs],['Needed by',neededBy]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=a;dd.textContent=b;dl.append(dt,dd);}
  const actions=document.createElement('div'),edit=document.createElement('button'),close=document.createElement('button');actions.className='margin-actions';edit.className=close.className='btn';edit.textContent='Edit in source';close.textContent='Close';edit.addEventListener('click',()=>{clearInspection();ws.setCollapsed(false);const l=editor.view.state.doc.line(line+1);editor.view.dispatch({selection:{anchor:l.from},scrollIntoView:true});editor.view.focus();});close.addEventListener('click',()=>clearInspection({restore:true}));actions.append(edit,close);m.replaceChildren(k,h,dl,actions);m.hidden=false;m.parentElement.classList.add('has-margin');h.focus();
}

function ctx(){
  const dark = isDark();
  /* The accent survives every projection as the ONE inspection/diff ink.
     It never becomes a four-stage categorical ramp: evolution is ruler
     geometry plus exact text, leaving red exclusively for diagnostics. */
  return {colors: colorsFor(model, dark), measure, dark, today: todayISO()};
}
function currentCompare(){
  const cur = snaps && snaps.current();
  if(!cur || !model) return null;
  if(!comparisonSafety(cur.model, model).safe) return null;
  return {prev: cur.model, label: cur.label};
}
/* width-aware: the preview re-lays-out below NARROW; exports stay pinned wide */
let sizeBucket = 'wide';
function activeRender(renderIntent){
  const intent = renderIntent || (sizeBucket === 'narrow' ? 'live-narrow' : 'live-wide');
  const compare = currentCompare();
  const c = ctx();
  c.intent = intent;
  if(intent === 'live-narrow') c.width = $('preview').clientWidth;
  const opts = {intent};
  if(compare) opts.compare = compare;
  if(intent.startsWith('live-')) opts.edit = true;
  const renderLayout = layoutMap(model, {measure, intent, geom: GEOM});
  return renderMap(model, renderLayout, c, opts);
}
function renderWarnings(){
  const warnings = model ? [...model.warnings] : [];
  const cur = snaps && snaps.current();
  if(cur && model){
    const safety = comparisonSafety(cur.model, model);
    if(!safety.safe) warnings.push((safety.line == null ? '' : 'line ' + (safety.line + 1) + ': ') + safety.warning);
  }
  renderWarningList($('warns'), warnings);
}
function doRefresh(){
  if(!booted) return;   // nothing is drawn or saved before the start-up text is in the editor
  clearInspection();
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  const pv = $('preview');
  /* An empty or anchor-only source is still a coherent strategic field: it is
     where an editor starts, and SVG export must never silently disappear. */
  layout = layoutMap(model, {measure, intent: 'native', geom: GEOM});
  const svg = activeRender();
  paint(svg, REVEAL); if(svg !== lastSvg) settle.play(movedFrom);
  lastSvg = svg; movedFrom = null;
  /* the verdict itself is drawn INSIDE the artefact — one verdict per page,
     travelling with native SVG. */
  renderWarnings();
  setActionsEnabled(!!lastSvg);
  rememberSource('wardley-src', text);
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
mountTouchUndo(document.querySelector('.stage .actions'), editor);   // phones have no ⌘Z (Rule 2)
function writeHash(){
  if(!shouldPersist()) return;
  const state = {t: editor.getText()};
  Object.assign(state, ws.railHash());
  writeHashState(state);
}
snaps = wireSnapshots({
  store: snapStore('wardley-snaps'),
  parse,
  getSrc: () => editor.getText(),
  makeLabel: () => todayISO() + (model && model.title ? ' — ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => model && model.components.size,
  onChange(){ lastSvg = ''; paint.reset(); refresh(); },
});
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'),
  onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); }, initialCollapsed:true,
  collapsedLabel:'Edit source', collapsedAriaLabel:'Edit source', expandedLabel:'Hide source',
});

/* narrow-bucket resize: re-render only when the bucket flips (cycles' pattern) */
const ro = new ResizeObserver(() => {
  const w = $('preview').clientWidth;
  const bucket = (w && w < NARROW) ? 'narrow' : 'wide';
  if(bucket === sizeBucket) return;
  sizeBucket = bucket;
  lastSvg = ''; paint.reset();
  refresh();
});
ro.observe($('preview'), {box: 'content-box'});

/* ---------- edit-in-place ---------- */
function applyEdits(edits){
  applyLineOps(editor, edits);
}
/* The ⋯ menu for a component (phone edges, mobile-input stage): Needs… lists
   every OTHER component as a marked toggle row — on = "this -> that" exists —
   and Remove stays the danger action. Resolved fresh from the current model at
   each open (timeline's milestoneMenu idiom). A row commits the self-contained
   kind "needs" ("needs" is a commit payload, not a data-edit target, so it
   lives outside `kinds`); the app toggles via addEdge/removeEdge. Edges also
   touching this component the OTHER way (that -> this) are that component's
   own Needs… rows — each direction is its own edge. */
function componentMenuRows(el){
  const from = el.dataset.raw || '', fk = from.toLowerCase();
  const line = +el.dataset.line;
  const rows = [];
  const targets = model
    ? [...model.components.values()].filter(c => c.name.toLowerCase() !== fk) : [];
  rows.push({label: 'Evolution…', submenu: STAGES.map(stage => ({
    label: stage.name[0].toUpperCase() + stage.name.slice(1),
    on: model.components.get(fk)?.stage === stage.name,
    commit: {kind: 'stage', line, oldRaw: from, value: stage.name},
  }))});
  if(targets.length) rows.push({label: 'Needs…', submenu: targets.map(c => ({
    label: c.name,
    on: model.edges.some(e => e.from === fk && e.to === c.name.toLowerCase()),
    commit: {kind: 'needs', line, oldRaw: from, value: c.name},
    keepOpen: true,   // each row toggles one edge: set several in one visit, leave with Done
  }))});
  rows.push({label: 'Inspect…', action: true}, {label: 'Remove component', action: true, danger: true});
  return rows;
}
const eip = attachEditInPlace($('preview'), {
  kinds: {...kinds,
    additem: {validate: kinds.name.validate},
    componentmenu: {menu: componentMenuRows},
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput,
      placeholder: () => (model && layout) ? mapReadout(model, layout).verdict : ''}},
  onCommit(kind, lineNo, oldRaw, newValue, el){
    if(handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(), setText: t => editor.setText(t),
      configRe: CONFIG_LINE,
      getLine: () => (model && layout) ? mapReadout(model, layout).verdict : '',
    })) return;
    if(kind === 'additem'){
      const r = addComponent(editor.getText(), newValue, el.dataset.stage || null);
      editor.insertLinesAfter(r.afterLine, [r.newLine]);
      eip.focusAt(addedComponentTarget(r, newValue), {origin: el});
      return;
    }
    if(kind === 'componentmenu'){
      if(newValue === '✖Inspect…'){ inspectComponent(lineNo, el); return; }
      if(newValue === '✖Remove component')
        applyLineOps(editor, removeComponent(editor.getText(), lineNo, el.dataset.raw));
      return;
    }
    if(kind === 'needs'){
      /* toggle: removeEdge doubles as the existence check (ops iff the pair is
         in the text right now), so a stale menu can never write a duplicate.
         Neither branch focuses the editor — no soft-keyboard jump on coarse. */
      const text = editor.getText();
      const ops = removeEdge(text, oldRaw, newValue);
      if(ops.length){ applyEdits(ops); return; }
      const r = addEdge(text, oldRaw, newValue);
      if(r) editor.insertLinesAfter(r.afterLine, [r.newLine]);
      return;
    }
    const text = editor.getText();
    const edits = kind === 'stage' ? cycleStage(text, lineNo, newValue)
      : kind === 'anchor' ? renameAnchor(text, lineNo, oldRaw, newValue)
      : renameComponent(text, lineNo, oldRaw, newValue);
    if(kind === 'stage' && edits.length) movedFrom = settle.capture();
    applyEdits(edits);
  },
});

/* ---------- drag-to-evolve (horizontal only; release writes "@ x") ----------
   Two modes: wide pills drag by DELTA (grab anywhere on the pill); narrow
   strips map the pointer ABSOLUTELY across the card's track (thumb-natural). */
const dragClick = makeDragClickGuard();
const drag = {armed: null, active: false, el: null};
const dragKey = d => d.line + '\0' + d.name;
function dragEnd(commit = false){
  if(drag.el){
    drag.el.classList.remove('dragging');
    drag.el.removeAttribute('transform');
    if(!commit && drag.armed && drag.armed.dot) drag.armed.dot.setAttribute('cx', drag.armed.dot0);
    if(!commit) drag.armed?.follow?.(0);
  }
  drag.armed = null;
  drag.active = false;
  drag.el = null;
  document.body.style.cursor = '';
}
/* What a dragged part takes with it: the ends of its dependencies, and the stage it would land on. */
function followers(g, name){
  const id = g.dataset.strategicNode, component = model.components.get(name.toLowerCase()), stage = [...g.querySelectorAll('text')].at(-1), said = stage?.textContent;
  const ends = [...$('preview').querySelectorAll('path.edge')].flatMap(path => ['from', 'to'].filter(end => path.dataset[end] === id)
    .map(end => ({path, end, at: path.getAttribute('d').match(/-?[\d.]+/g).map(Number)})));
  return dx => {
    for(const {path, end, at: [x1, y1, x2, y2]} of ends)
      path.setAttribute('d', 'M ' + (end === 'from' ? x1 + dx : x1) + ' ' + y1 + ' L ' + (end === 'to' ? x2 + dx : x2) + ' ' + y2);
    if(stage) stage.textContent = dx ? stageText(Math.round(Math.min(1, Math.max(0, (component?.x ?? 0) + dx / (GEOM.w - 2 * GEOM.pad))) * 100) / 100) : said;
  };
}
function evoScale(){
  const svg = $('preview').querySelector('svg');
  if(!svg) return null;
  const r = svg.getBoundingClientRect();
  return {perPx: (GEOM.w / r.width) / (GEOM.w - 2 * GEOM.pad), userPerPx: GEOM.w / r.width};
}
$('preview').addEventListener('pointerdown', e => {
  /* A later physical gesture is definitive proof that the compatibility-click
     turn has passed, even if a background tab delayed the expiry timer. */
  dragClick.clear();
  const g = e.target.closest && e.target.closest('#preview svg g[data-drag="evo"]');
  if(!g || e.button !== 0 || !model) return;
  /* A phone ledger row is a reading surface containing independent Rename and
     ⋯ controls. Only its ruler's transparent track or dot may begin a direct
     evolution gesture; wrapping the whole row for drag identity must never
     turn an ordinary control tap into a source rewrite. */
  if(g.hasAttribute('data-strip') && !e.target.closest('[data-track], [data-dot]')) return;
  clearInspection();
  settle.finish();
  e.preventDefault();
  const track = g.hasAttribute('data-strip') ? g.querySelector('[data-track]') : null;
  const dot = track ? g.querySelector('[data-dot]') : null;
  drag.armed = {pointerId: e.pointerId, line: +g.dataset.line, name: g.dataset.name, x: e.clientX, y: e.clientY,
    track, dot, follow: track ? null : followers(g, g.dataset.name), dot0: dot ? +dot.getAttribute('cx') : 0, ratio: null};
  drag.el = g;
  /* capture ONLY strip drags: with capture active, the compatibility click
     retargets to the capturing g, which would blind edit-in-place's
     [data-edit] lookup on the wide pills */
  if(track) try{ g.setPointerCapture(e.pointerId); }catch(err){}
});
window.addEventListener('pointermove', e => {
  if(!drag.armed || e.pointerId !== drag.armed.pointerId) return;
  if(!drag.active){
    if(Math.abs(e.clientX - drag.armed.x) < 4) return;
    drag.active = true;
    drag.el.classList.add('dragging');
    document.body.style.cursor = 'grabbing';
    /* wide-pill (non-track) drags deliberately don't capture at pointerdown —
       mirroring the strip path immediately would retarget the compatibility
       click and blind edit-in-place's [data-edit] lookup on a plain TAP (see
       the pointerdown comment). Once this 4px threshold confirms a REAL drag
       is underway, it's safe: capturing now closes the same release-outside-
       the-window gap the strip path already covers via its early capture,
       without touching plain-click routing (a click never reaches here). */
    if(!drag.armed.track) try{ drag.el.setPointerCapture(drag.armed.pointerId); }catch(err){}
  }
  if(drag.armed.track){
    const r = drag.armed.track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    drag.armed.ratio = ratio;
    drag.armed.dot.setAttribute('cx',
      +drag.armed.track.dataset.x0 + ratio * +drag.armed.track.dataset.w);
    return;
  }
  const s = evoScale();
  if(!s) return;
  const dxUser = (e.clientX - drag.armed.x) * s.userPerPx;
  drag.el.setAttribute('transform', 'translate(' + dxUser + ' 0)');
  drag.armed.follow(dxUser);
});
/* the drop is drawn at once: waiting for the typing pause would show the part back where it started */
function settleFrom(stood){ movedFrom = stood; doRefresh(); }
window.addEventListener('pointerup', e => {
  if(!drag.armed || e.pointerId !== drag.armed.pointerId) return;
  const pointerId = drag.armed.pointerId;
  const componentKey = dragKey(drag.armed);
  const releaseTarget = document.elementFromPoint(e.clientX, e.clientY);
  const releasedInside = !!(releaseTarget && $('preview').contains(releaseTarget));
  const wasActive = drag.active, line = drag.armed.line, startX = drag.armed.x;
  const key = drag.armed.name.toLowerCase();
  const ratio = drag.armed.ratio;
  const track = drag.armed.track;
  const stood = settle.capture();   // before the drag lets go: the part settles from where it was dropped
  dragEnd(wasActive);
  if(!model) return;
  /* a plain TAP on a strip places the dot under the thumb — placement should
     not demand a drag on a phone */
  if(track && !wasActive){
    const r = track.getBoundingClientRect();
    if(releasedInside) dragClick.arm(pointerId, componentKey);
    else dragClick.clear(pointerId);
    applyEdits(dragRewrite(editor.getText(), line,
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))));
    settleFrom(stood);
    if(matchMedia('(pointer: fine)').matches) editor.view.focus();
    return;
  }
  if(!wasActive) return;
  if(releasedInside) dragClick.arm(pointerId, componentKey);
  else dragClick.clear(pointerId);
  if(track){
    if(ratio !== null) applyEdits(dragRewrite(editor.getText(), line, ratio));
  } else {
    const s = evoScale();
    const comp = model.components.get(key);
    if(!s || !comp) return;
    const origEvo = comp.x === null ? 0 : comp.x;
    applyEdits(dragRewrite(editor.getText(), line, origEvo + (e.clientX - startX) * s.perPx));
  }
  settleFrom(stood);
  /* keep ⌘Z live after a drag; never on coarse pointers (focus pops the keyboard) */
  if(matchMedia('(pointer: fine)').matches) editor.view.focus();
});
window.addEventListener('pointercancel', e => {
  dragClick.clear(e.pointerId);
  if(drag.armed && e.pointerId === drag.armed.pointerId) dragEnd();
});
$('preview').addEventListener('lostpointercapture', e => {
  /* Automatic release after pointerup is no longer an armed gesture.  A loss
     while armed is cancellation, and must clear both drag and click state. */
  if(drag.armed && e.pointerId === drag.armed.pointerId){
    dragClick.clear(e.pointerId);
    dragEnd();
  }
});
window.addEventListener('keydown', e => {
  if(e.key !== 'Escape' || e.defaultPrevented) return;
  if(drag.armed){ dragClick.clear(drag.armed.pointerId); dragEnd(); }
  else clearInspection({restore:true});
});
$('preview').addEventListener('click', e => {
  const g = e.target.closest && e.target.closest('#preview svg g[data-drag="evo"]');
  const pointerId = typeof e.pointerId === 'number' ? e.pointerId : null;
  const componentKey = g ? g.dataset.line + '\0' + g.dataset.name : '';
  if(dragClick.consume(pointerId, componentKey)) e.stopPropagation();
}, true);

/* ---------- examples and the blank start: File menu ---------- */
const startFrom = ex => editor.setText(ex.src);
provide({blank: () => startFrom({src: STARTER}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});

/* ---------- exports (always the wide artefact, whatever the screen) ---------- */
/* Everything that leaves the page is drawn in the house face and carries it embedded; until the face has loaded there is nothing
   to export (the live picture does not wait: it uses the page's own font). */
function svgString(intent){
  return model && houseFontReady() ? embedHouseFont(activeRender(intent)) : null;
}
function slideString(){
  if(!model || !slide || !houseFontReady()) return null;
  const compare = currentCompare();
  const svg = slide({source: editor.getText(), model,
    compare: compare && (m => renderMap(m, layoutMap(m, {measure, intent: 'native', geom: GEOM}), {...ctx(), intent: 'native'}, {intent: 'native', compare}))},
    {dark: isDark(), measure, today: todayISO()});
  return svg && embedHouseFont(svg);
}
function slug(){
  return slugify(model.title, 'wardley');
}
wireExports({
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  editable: {button:$('exportmd'), tool:'wardley', read:() => editor.getText(), parse},
  print: true,
  getSvg: () => svgString('native'),
  getCopy: slideString,
  slug,
});
const modelLinkState = () => ({t: editor.getText(), e: ws.collapsed() ? 0 : 1});
$('copymd').addEventListener('click', () => {
  const state = modelLinkState(), doc = parse(state.t);
  const layout = layoutMap(doc, {measure, intent: 'native', geom: GEOM});
  copyMarkdown({state, render: href => toMarkdown(doc, layout, href),
    say: announceExport, copied: () => flash('copymd', 'Copied', 1500)});
});
function flash(id, msg, ms){
  const b = $(id), was = b.textContent;
  b.textContent = msg;
  setTimeout(() => { b.textContent = was; }, ms);
}

/* ---------- theme ---------- */
onThemeChange(() => { lastSvg = ''; paint.reset(); refresh(); });
const fontsLoaded = loadHouseFont();
fontsLoaded.then(() => {
  useHouseLive();
  if(lastSvg){ lastSvg = ''; paint.reset(); refresh(); }
  setActionsEnabled(!!lastSvg);
}, () => {
  const line = $('exportstatus');
  if(line){ line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false; }
});
/* The copied slide is Volvelle's figure, fetched once the page is drawn. */
let slide = null;
fontsLoaded.then(() => import('./slide.js')).then(m => { slide = m.slide; }, () => {});

/* ---------- boot ---------- */
(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash && hash.e === 1) ws.restoreRail(1);
  if(!text){
    try{ text = localStorage.getItem('wardley-src') || ''; }catch(e){}
  }
  await houseFontOrTimeout(300);
  booted = true;
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
})();

/* try-it specimens: the syntax reference inserts into the editor (2026-08-02) */
import {wireSyntaxTry} from '../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'palette', 'accent', 'paper', 'ink', 'verdict']);

syncAppearance = wireAppearance({editor, refresh, configRe: CONFIG_LINE, getModel: () => model});

mountModelLink({getState: modelLinkState});
mountAssistantItems({tool: 'wardley', editor, unreadWarnings: source => parse(source).warnings});
