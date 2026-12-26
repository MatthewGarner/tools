import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, view toggle, refresh loop, saved trees, exports, boot. */
import {parse} from './parse.js';
import {project, whyVerdict} from './project.js';
import {paintVerdict, wireCopyVerdict, resolveVerdict} from '../assets/verdict.js';
import {renderCausalField} from './render-causal-field.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {whyComparisonSafety, whyDiff, whyDiffView} from './diff.js';
import {renderDeliveryLens} from './render-delivery-lens.js';
import {createEditor} from './editor.js';
import {insertAndSelect} from '../assets/editor-common.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {keepView, lastView} from '../assets/last-view.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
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
import {mountChange} from "../assets/change.js";
import {filed, refileParts} from "./refile.js";
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {validators as eipValidators, applies as eipApplies, SOLUTION_STATUSES, ASSUMPTION_CYCLE, subtreeRange, childLineFor} from './edit-targets.js';
import {solutionMenu} from './app-menu.js';
import {STARTER} from './starter.js';

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview")), refiling = mountChange($("preview"));
let leaving = null;   // where each item stood in the view being left
wireCopyVerdict($('verdict'));


const EXAMPLES = [
  {name: 'Reading retention', src:
`title: Q3 — 90-day retention
outcome: Improve 90-day retention

  Readers lose their place between sessions
    Readers don't open the app on a commute
      Reading reminders [testing]
        ? readers want a nudge mid-commute [testing]
        ? reading time is detectable [holds]
    Resume where you left off [delivering]
      ? abandoned books drive churn [holds]

  Choosing the next book is work
    Curated shelves [shipped]
    Book clubs [candidate]
      ? readers will invite friends

  Progress feels invisible
`},
  {name: 'Two outcomes', src:
`title: H2 product bets
outcome: Improve 90-day retention
  Readers lose their place between sessions
    Reading reminders [testing]
      ? users want interruptions
outcome: Grow referral revenue
  Sharing feels braggy
    Private progress cards [delivering]
      ? cards get shared [testing]
  No reason to invite others
`},
];

/* ---------- refresh loop ---------- */
let model = null, projection = null, view = 'ost';
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened
let lastSvg = '', hashTimer = null;
let inspected = null;
function findNode(line, nodes = model ? model.outcomes : [], trail = []){
  for(const node of nodes){ const next=[...trail,node]; if(node.srcLine===line) return {node,trail:next}; const hit=findNode(line,node.children||[],next); if(hit) return hit; }
  return null;
}
function clearInspection({restore=false} = {}){ const origin=inspected&&inspected.origin; inspected=null; $('margin').hidden=true; $('margin').replaceChildren(); $('margin').parentElement.classList.remove('has-margin'); for(const el of $('preview').querySelectorAll('.is-inspected')) el.classList.remove('is-inspected'); if(restore&&origin&&origin.isConnected) origin.focus(); }
function inspectNode(line, origin){
  const hit=findNode(line); if(!hit) return; clearInspection(); inspected={line,origin};
  for(const el of $('preview').querySelectorAll('[data-line="'+line+'"]')) el.classList.add('is-inspected');
  const {node,trail}=hit, m=$('margin'),k=document.createElement('p'),h=document.createElement('h2'),dl=document.createElement('dl');k.className='margin-kicker';k.textContent='ITEM';h.id='margin-title';m.setAttribute('aria-labelledby',h.id);h.tabIndex=-1;h.textContent=node.label;
  const route=trail.map(n=>n.label).join(' → '), children=(node.children||[]).reduce((a,n)=>(a[n.kind]=(a[n.kind]||0)+1,a),{}), support=node.kind==='solution'?(node.children||[]).filter(n=>n.kind==='assumption').map(n=>n.status).join(', ')||'No assumptions recorded':Object.entries(children).map(([k,n])=>n+' '+k+(n===1?'':'s')).join(' · ')||'No child claims';
  for(const [a,b] of [['Source','Line '+(line+1)],['Chain',route],['Kind',node.kind],['Status',node.status||'—'],[node.kind==='solution'?'Assumptions':'Connected items',support],['Lens',view==='ost'?'Branches':'Derived readiness. It is not a delivery plan.']]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=a;dd.textContent=b;dl.append(dt,dd);}
  const actions=document.createElement('div'),edit=document.createElement('button'),close=document.createElement('button');actions.className='margin-actions';edit.className=close.className='btn';edit.textContent='Edit in source';close.textContent='Close';edit.addEventListener('click',()=>{clearInspection();ws.setCollapsed(false);const l=editor.view.state.doc.line(line+1);editor.view.dispatch({selection:{anchor:l.from},scrollIntoView:true});editor.view.focus();});close.addEventListener('click',()=>clearInspection({restore:true}));actions.append(edit,close);m.replaceChildren(k,h,dl,actions);m.hidden=false;m.parentElement.classList.add('has-margin');h.focus();
}
const previewEl = $('preview');
function renderWidth(){ return narrowWidth(previewEl); }
function renderWarnings(){
  const warnings = model ? [...model.warnings] : [];
  const cur = snaps && snaps.current();
  if(cur && model){
    const safety = whyComparisonSafety(cur.model, model);
    if(!safety.safe) warnings.push((safety.line == null ? '' : 'line ' + (safety.line + 1) + ': ') + safety.warning);
  }
  renderWarningList($('warns'), warnings);
}
let snaps = null;   // wired below, after the editor exists
function currentDiff(){
  const cur = snaps && snaps.current();
  if(!cur || !model || !model.outcomes.length) return null;
  if(!whyComparisonSafety(cur.model, model).safe) return null;
  return whyDiffView(whyDiff(cur.model, model), cur.label);
}
/* Both projections receive the same live width. Exports omit it so their
   physical reading artefact remains wide. */
function activeRender(intent = 'native', edit = false){
  const ctx = {colors: themeColors(), measure, slide: false, intent, dark: isDark(), edit,
    today: new Date().toISOString().slice(0, 10), width: edit ? renderWidth() : undefined};
  return view === 'ost' ? renderCausalField(model, projection, ctx, currentDiff()) : renderDeliveryLens(model, projection, ctx, currentDiff());
}
function doRefresh(){
  if(!booted) return;   // nothing is drawn or saved before the start-up text is in the editor
  clearInspection();
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  const pv = $('preview');
  if(!model.outcomes.length){
    projection = null;
    lastSvg = ''; paint.reset();
    pv.innerHTML = '<p class="placeholder">' + (text.trim()
      ? 'No tree yet. Start with an outcome: line.'
      : 'Enter text or load an example.') + '</p>';
  } else {
    projection = project(model);
    const svg = activeRender('live', true);
    paint(svg, REVEAL); lastSvg = svg;
    refiling.play(leaving ? refileParts($('preview'), leaving) : []); leaving = null;
  }
  renderWarnings();
  /* the header/verdict anatomy rides this same loop — both painters bail out
     when their strings are unchanged, so a keystroke that doesn't move a count
     costs nothing. The verdict is a projection of the SAME audits the Causal Tree
     draws, so the two views can't disagree either. */
  const vd = resolveVerdict(model.verdict, whyVerdict(model, projection) || {line: '', fig: ''});
  paintVerdict($('verdict'), vd.line, vd.fig);
  setActionsEnabled(!!lastSvg);
  rememberSource('why-src', text);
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
function modelLinkState(){
  const state = {t: editor.getText(), v: view};
  Object.assign(state, ws.railHash());
  return state;
}
function writeHash(){ if(shouldPersist()) writeHashState(modelLinkState()); }
snaps = wireSnapshots({
  store: snapStore('why-snaps'),
  parse,
  getSrc: () => editor.getText(),
  makeLabel: () => new Date().toISOString().slice(0, 10) +
    (model && model.title ? ' — ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => model && model.outcomes.length,
  onChange(){ lastSvg = ''; paint.reset(); refresh(); },
});
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'),
  onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); }, initialCollapsed:true,
  collapsedLabel:'Edit source', collapsedAriaLabel:'Edit source', expandedLabel:'Hide source',
});

/* ---------- view toggle ---------- */
function setView(v){
  clearInspection();
  leaving = v === view ? null : filed($('preview'));
  view = v;
  keepView(v);
  syncViewToggle();
  lastSvg = ''; paint.reset();
  refresh();
}
function syncViewToggle(){
  $('viewost').classList.toggle('on', view === 'ost');
  $('viewmap').classList.toggle('on', view === 'map');
  $('viewost').setAttribute('aria-selected', String(view === 'ost'));
  $('viewmap').setAttribute('aria-selected', String(view === 'map'));
  $('viewnote').textContent = view === 'ost'
    ? 'Trace each solution to an opportunity and its assumptions.'
    : 'Readiness comes from status. Check capacity separately.';
}
$('viewost').addEventListener('click', () => setView('ost'));
$('viewmap').addEventListener('click', () => setView('map'));
document.querySelector('.viewtoggle').addEventListener('keydown', e => {
  const keys=['ArrowLeft','ArrowRight','Home','End']; if(!keys.includes(e.key)) return;
  e.preventDefault(); const next=e.key==='ArrowLeft'||e.key==='Home' ? $('viewost') : $('viewmap'); next.focus(); next.click();
});
window.addEventListener('keydown', e => { if(e.key==='Escape' && !e.defaultPrevented && !document.activeElement.closest('.cm-editor')) clearInspection({restore:true}); });

const whyEip = attachEditInPlace($('preview'), {
  kinds: {
    status: {options: SOLUTION_STATUSES},
    astatus: {cycle: ASSUMPTION_CYCLE},
    label: {validate: eipValidators.label},
    title: {validate: eipValidators.label},   // map-view card titles are labels
    /* Outcomes and opportunities have no status field. Keep their menus honest:
       a menu row must either open a real target or make a real source change. */
    'cardmenu-outcome': {menu: [
      {label: 'Inspect…', action: true},
      {label: 'Rename…', opens: 'label'}, {label: '＋ Add opportunity', action: true},
      {label: 'Remove branch', action: true, danger: true},
    ]},
    'cardmenu-opportunity': {menu: [
      {label: 'Inspect…', action: true},
      {label: 'Rename…', opens: 'label'}, {label: '＋ Add solution', action: true},
      {label: 'Remove branch', action: true, danger: true},
    ]},
    /* dynamic: base Rename/Status/＋ Add rows plus one submenu row per
       assumption (status picker + danger remove), resolved fresh from the
       current model each time the menu opens — app-menu.js's solutionMenu. */
    'cardmenu-solution': {menu: (el) => solutionMenu(model, +el.dataset.line)},
    'cardmenu-assumption': {menu: [
      {label: 'Inspect…', action: true},
      {label: 'Rename…', opens: 'label'},
      {label: 'Assumption status…', opens: 'astatus'},
      {label: 'Remove branch', action: true, danger: true},
    ]},
    removeassump: {cycle: ['×']},
  },
  onCommit(kind, lineNo, oldRaw, newValue, el){
    if(kind.startsWith('cardmenu')){
      if(newValue === '✖Inspect…'){ inspectNode(lineNo, el); return; }
      if(newValue.startsWith('✖＋ Add')){
        const r = childLineFor(editor.getText(), lineNo);
        if(!r) return;
        const inserted = insertAndSelect(editor, r.afterLine, r.newLine, r.select);
        const addedText = editor.getText();   // onCancel only rolls back if nothing else changed since
        whyEip.openAt({kind: 'label', line: inserted.srcLine}, {
          origin: el,
          // undo() (not a forward removeLine) pops the insert's own isolated group —
          // Escape leaves no extra "remove" entry for a stray Ctrl+Z to resurrect.
          onCancel(){ if(editor.getText() === addedText) editor.undo(); },
        });
      } else if(newValue === '✖Remove branch'){
        const rr = subtreeRange(editor.getText(), lineNo);
        if(rr) editor.removeLines(rr.from, rr.to);
      }
      return;
    }
    if(kind === 'removeassump'){
      if(!editor.getLine(lineNo).trim().startsWith('?')) return;
      const rr = subtreeRange(editor.getText(), lineNo);
      if(rr) editor.removeLines(rr.from, rr.to);
      return;
    }
    const apply = kind === 'status' || kind === 'astatus' ? eipApplies.status : eipApplies.label;
    const line = editor.getLine(lineNo);
    const newLine = apply(line, oldRaw, newValue);
    if(newLine !== line) editor.replaceLine(lineNo, newLine);
  },
});

/* ---------- examples and the blank start: File menu ---------- */
const startFrom = ex => editor.setText(ex.src);
provide({blank: () => startFrom({src: STARTER}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});


/* ---------- exports (active view) ---------- */
/* Everything that leaves the page is drawn in the house face and carries it embedded; until the face has loaded there is nothing
   to export (the live picture does not wait: it uses the page's own font). */
function svgString(intent){
  if(!model || !model.outcomes.length || !projection || !houseFontReady()) return null;
  return embedHouseFont(activeRender(intent));
}
function slideString(){
  if(!model || !model.outcomes.length || !slide || !houseFontReady()) return null;
  const svg = slide({source: editor.getText(), view, model, compare: currentDiff() && (() => activeRender('native'))},
    {dark: isDark(), measure, today: new Date().toISOString().slice(0, 10)});
  return svg && embedHouseFont(svg);
}
function slug(){
  return slugify((model.title || 'why') + '-' + view);
}
wireExports({
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  editable: {button:$('exportmd'), tool:'why', read:() => editor.getText(), parse, view:() => view},
  print: true,
  getSvg: () => svgString('native'),
  getCopy: slideString,
  slug,
});

/* ---------- theme ---------- */
function rerender(){ lastSvg = ''; paint.reset(); refresh(); }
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
onThemeChange(rerender);

/* ---------- narrow-bucket resize: re-render only when the bucket flips ---------- */
watchNarrowBucket(previewEl, rerender);
/* a source-warning note is a button: open the source with that line selected, where the full sentence is listed */
function showSourceLine(line){
  clearInspection(); ws.setCollapsed(false);
  const l = editor.view.state.doc.line(line + 1);
  editor.view.dispatch({selection: {anchor: l.from, head: l.to}, scrollIntoView: true});
  editor.view.focus();
}
previewEl.addEventListener('click', e => { const t = e.target.closest?.('[data-warn-source]'); if(t) showSourceLine(+t.dataset.warnSource); });
previewEl.addEventListener('click', e => {
  const menu = e.target.closest?.('[data-menu-area]')?.parentElement.querySelector('[data-menu]');
  if(menu) menu.dispatchEvent(new MouseEvent('click', {bubbles: true, clientX: e.clientX, clientY: e.clientY}));
});
previewEl.addEventListener('keydown', e => { const t = e.target.closest?.('[data-warn-source]'); if(t && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); showSourceLine(+t.dataset.warnSource); } });

/* ---------- boot ---------- */
(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  if(hash && (hash.v === 'map' || hash.v === 'ost')) view = hash.v;
  view = lastView(['map', 'ost']) || view;
  if(hash && hash.e === 1) ws.restoreRail(1);
  if(!text){
    try{ text = localStorage.getItem('why-src') || ''; }catch(e){}
  }
  syncViewToggle();
  await houseFontOrTimeout(300);
  booted = true;
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
})();

/* try-it specimens: the syntax reference inserts into the editor (2026-08-02) */
import {wireSyntaxTry} from '../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'palette', 'accent', 'paper', 'ink']);

mountModelLink({getState: modelLinkState});
mountAssistantItems({tool: 'why', editor, unreadWarnings: source => parse(source).warnings,
  reset: figure => { if(figure) setView(figure.view || 'ost'); }});

/* Appearance: the eight palettes and custom colours, written into the source */
import {wireAppearance} from '../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, configRe: /^(title|palette|accent|paper|ink|verdict)\s*:/i, getModel: () => model});
