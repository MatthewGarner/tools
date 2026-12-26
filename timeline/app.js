import {copyMarkdown} from '../assets/markdown-copy.js';
import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, refresh loop, snapshot slip-compare, edit-in-place, exports, boot. */
import {parse, STATUSES} from './parse.js';
import {mountForecast} from './forecast/controller.js';
import {icon} from './forecast/ui.js';
import {download} from '../assets/app-common.js';
import {EXAMPLES,gallery} from './examples.js';
import {ROW} from './menu-labels.js';
import {render, toMarkdown, timelineVerdict, timelineReadout, timelineDeadlines} from './render.js';
import {deadlineSummary} from './deadline.js';
import {timelineDiff, timelineDiffView} from './diff.js';
import {premortemHandoff} from './handoff.js';
import {toLink as premortemLink} from '../premortem/links.js';
// Defer the source editor on the read-only forecast. Its first document is
// the history baseline, including when the first action is Apply scenario.
import {validators, editLabel, editDates, setStatus, setLane, editNote,
  addItemLine, addedItemTarget, removeItemLine, editStarted, setConfig, editTakes, setAfter, setBefore, beforeGapOk, renameMilestone} from './edit-targets.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {keepView, lastView} from '../assets/last-view.js';
import {handoffReturnHref} from '../assets/handoff.js';
import {setVerdictText, verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {measure, isDark, themeColors, onThemeChange, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {observatoryPages, observatoryColors} from './observatory.js';
import {faces} from '../assets/typography.js';
import {wireAppearance} from '../assets/palette-wiring.js';
import {wirePrintArtefact} from '../assets/print-artefact.js';
import {loadChapterFonts, chapterFontsReady, embedChapterFonts} from '../assets/chapter-font-loader.js';
import {wireSlideDelivery} from '../assets/slide-delivery.js';
import {inspectorHTML} from './inspector.js';
import {mountActionIcons} from '../assets/action-icons.js';
import {wireExports, flashButton, announceExport} from '../assets/exports.js';
import {mountMotion} from '../assets/motion.js';
import {REVEAL} from './motion-spec.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {starterFor} from './starter.js';
import {localDay, localISO} from './clock.js';

const $ = id => document.getElementById(id);
/* the viewer's own calendar day (not the UTC day), and ONE effective today for every consumer:
   the document's `today:` when it has one, else that clock */
const todayDay = () => localDay();
const todayISO = () => localISO();
const effToday = () => model && model.today != null ? model.today : todayDay();


let model = null, lastSvg = '', hashTimer = null, syncAppearance = () => {};
let snaps = null;
let selectedKey = null, selectedLine = null, inspectorEditing = false, selectionOrigin = null;
let deckCache = null;
let lastWidth = 0, pendingFocus = null;   // lastWidth: the width the artefact was last drawn at; pendingFocus: what to focus once the next render lands

function currentDiff(doc = model){
  const cur = snaps && snaps.current();
  if(!cur || !doc || !doc.items.length) return null;
  return timelineDiffView(timelineDiff(cur.model, doc), cur.label);
}
function ctx(intent){
  return {colors: themeColors(), measure, intent, dark: isDark(), today: todayDay(), selectedKey};
}
function activeRender(intent, edit = false, width, dark){
  return render(model, {...ctx(intent),...(width?{width}:{}),...(dark!==undefined?{dark}:{})}, currentDiff(), {edit,intent});
}
/* focus asked for by a handler that cannot know when the render lands: applied right after it, once */
function restorePending(){
  if(!pendingFocus) return;
  const want = pendingFocus; pendingFocus = null;
  const el = want();
  if(el) el.focus({preventScroll: true});
}
function renderWarnings(){
  renderWarningList($('warns'), model ? model.warnings : []);
}
let authored=null,documentReady=false;
function refreshFacts(){
  $('readout').textContent = timelineReadout(model, effToday());
  const due = timelineDeadlines(model, effToday());
  $('deadlines').hidden = !due.length;
  document.querySelector('.forecast-analysis summary').textContent = deadlineSummary(model, effToday());
  $('deadlinelist').replaceChildren(...due.map(t=>Object.assign(document.createElement('li'),{textContent:t})));
  $('topremortem').hidden = !(model.items.length && premortemHandoff(model, effToday()));
}
function doRefresh(){
  // Restoring an open rail can synchronously repaint. A linked document
  // must already be protected by adoptExample before any save can run.
  if(!documentReady)return;
  const text = editor.getText();
  authored = model = parse(text);
  const pv = $('field');
  /* Empty is a first-class Field: it carries the keyboard add route and the
     same native/presentation export boundary as a populated forecast. */
  if(!chapterFontsReady()) return;
  const exploring=forecast.active();
  if(!exploring&&!live){loadEditor().then(refreshNow,showEditorError);return;}
  $('forecast').hidden=$('fcHeader').hidden=$('fcInfo').hidden=!exploring;
  $('field').hidden=$('zoomctl').hidden=exploring;
  if(!exploring)$('fcMessage').hidden=true;
  forecast.sync(text,observatoryColors(authored,{dark:isDark()}));
  model=forecast.model(authored);
  if(exploring){
    if(pv.querySelector('svg')){paint.reset();pv.replaceChildren();}
  }else{
  const measured=Math.round(pv.getBoundingClientRect().width),width=Math.max(280, measured),intent=width<600?'live-narrow':'live-wide';
  lastWidth=measured;   // drawn at this width: the resize observer below must not draw it again
  const svg = activeRender(intent,!forecast.dirty(),width);
  /* no FLIP: only the P50 circles and the today line carried a data-mskey, so edits and view switches moved a few marks
     while the rest cut. A view switch cross-fades; everything else repaints in place. */
  paint(svg, REVEAL, {scale: ws.scale, onSwap: ws.applyZoom, mode: motionOverride});
  lastSvg = svg;
  }
  document.querySelector('main').removeAttribute('data-boot');
  motionOverride = undefined;
  renderWarnings();
  deckCache = null;
  syncSettings();
  syncInspector();
  restorePending();
  refreshFacts();
  setActionsEnabled(exploring || !!lastSvg);
  $('present').disabled=$('exportdeck').disabled = !model.items.length;
  rememberSource('timeline-src', text);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, 400);
}
const refresh = rafBatched(doRefresh);
const typed = debounced(refresh, 120);
/* a discrete edit (a commit, a menu pick, a view) paints at once; the debounce is for typing in the source only */
function refreshNow(){ typed.cancel(); refresh(); }
let live,loading,initialText='';
const pending=[];
const editor={
  get view(){return live?.view;},
  getText:()=>live?live.getText():pending.at(-1)?.text??initialText,
  setText(text,event){
    if(live)return live.setText(text,event);
    pending.push({text,event});
    loadEditor().catch(showEditorError);
  },
  undo(){
    if(live)return live.undo();
    if(!pending.length)return false;
    pending.pop();refreshNow();return true;
  },
  getLine:n=>live.getLine(n),
  replaceLine:(...args)=>live.replaceLine(...args),
  insertLinesAfter:(...args)=>live.insertLinesAfter(...args),
  removeLine:n=>live.removeLine(n),
};
function showEditorError(){
  document.querySelector('.tool-status').textContent='Could not load the editor. Choose Edit source to retry.';
}
function loadEditor(){
  if(!loading)loading=import('./editor.js').then(({createEditor})=>{
    live=createEditor({parent:$('cmhost'),doc:initialText,onChange:typed});
    for(const {text,event} of pending.splice(0))live.setText(text,event);
    return live;
  },e=>{loading=null;throw e;});
  return loading;
}
function focusSource(){
  loadEditor().then(({view})=>{if(!ws.collapsed())view.focus();},showEditorError);
}
mountTouchUndo(document.querySelector('.stage .actions'), editor);   // phones have no ⌘Z (Rule 2)
const forecast=mountForecast({
  editor,refresh:refreshNow,announce:announceExport,
  showSource(){ws.setCollapsed(false);focusSource();$('cmhost').scrollIntoView({block:'nearest'});},
  onPreview(){
    if(!authored)return;
    const next=forecast.model(authored);
    const changed=next!==model;
    model=next;
    deckCache=null;
    if(changed)refreshFacts();
    clearTimeout(hashTimer);hashTimer=setTimeout(writeHash,400);
  },
});
function modelLinkState({preview=true}={}){
  const text=editor.getText();
  const state = {t:preview?forecast.source(text):text,...forecast.link()};
  Object.assign(state, ws.railHash());
  return state;
}
function writeHash(){ if(shouldPersist()) writeHashState(modelLinkState({preview:false})); }
snaps = wireSnapshots({
  store: snapStore('timeline-snaps'),
  parse,
  getSrc: () => forecast.source(editor.getText()),
  makeLabel: () => todayISO() + (model && model.title ? ' — ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => model && model.items.length,
  onChange(){ lastSvg = ''; refresh(); },
});
// Initial collapse invokes its callback before initWorkspace returns.
let ws;
ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('field'), zoomHost: $('zoomctl'),
  initialCollapsed: true,
  focusEditor: focusSource,
  onCollapseChange(){ if(!ws)return; if(!ws.collapsed())loadEditor().catch(showEditorError); $('editsource').setAttribute('aria-expanded', String(!ws.collapsed())); doRefresh(); clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); },
});
const paint = mountMotion($('field'));   // reveal on load, zoom-scaled FLIP on edit
let motionOverride;                         // 'none' for theme/relayout re-renders

/* the phone card menu ("the card is the control"): Rename/Dates open the inline
   field target; Status/Lane are marked-picker submenus that commit directly (a
   coarse tap never blind-steps); Note opens the free-text anchor; Remove is a
   danger action. Resolved fresh from the current model each open (roadmap's
   itemMenu idiom), keyed on the tapped row's own srcLine. */
function milestoneMenu(m, srcLine){
  const it = m && m.items.find(i => i.srcLine === srcLine);
  /* a milestone that could not be placed is not in the model's items: rename it, note it, or remove it */
  if(!it) return [{label: ROW.rename, opens: 'label'}, {label: ROW.addNote, opens: 'note'}, {label: ROW.remove, danger: true}];
  const cur = (it && it.status) || '';
  const statusRow = {label: ROW.status, submenu: ['', ...STATUSES].map(st => ({
    label: st || 'none', on: cur === st,
    commit: {kind: 'status', line: srcLine, oldRaw: cur, value: st},
  }))};
  /* existing lanes are quick-picks; "New lane…" opens the setlane anchor's input
     so any name (existing or brand-new) can be typed — a lane exists once one
     item carries it. */
  const laneRow = {label: ROW.lane, submenu: [
    ...m.lanes.filter(Boolean).map(l => ({
      label: l, on: !!(it && it.lane === l),
      commit: {kind: 'setlane', line: srcLine, oldRaw: (it && it.lane) || '', value: l},
    })),
    {label: 'New lane…', opens: 'setlane'},
  ]};
  /* the checklist stays open while you tick: each tick is one edit, applied through here */
  const applyAfter = refs => {
    const cur = editor.getLine(srcLine), next = setAfter(cur, refs);
    if(next !== cur){ editor.replaceLine(srcLine, next); refreshNow(); }
  };
  /* the deadline panel: one choice and a gap, each change one edit; false tells the panel the gap is not a duration */
  const applyBefore = (title, gap) => {
    if(!beforeGapOk(gap)) return false;
    const cur = editor.getLine(srcLine), next = setBefore(cur, title, gap);
    if(next !== cur){ editor.replaceLine(srcLine, next); refreshNow(); }
    return true;
  };
  return [
    {label: ROW.rename, opens: 'label'},
    it?.derived ? {label: ROW.duration, opens: 'takes'} : {label: ROW.dates, opens: 'dates'},
    {label: ROW.after, panel: () => import('./after-menu.js').then(mod => mod.afterPanel(m, it, applyAfter))},
    ...(it?.status === 'fixed' || it?.status === 'done' ? [] : [{label: ROW.due, panel: () => import('./before-menu.js').then(mod => mod.beforePanel(m, it, applyBefore))}]),
    ...(it?.status === 'fixed' ? [] : [{label: it?.started != null ? ROW.editStart : ROW.addStart, opens: 'started'}]),
    statusRow,
    laneRow,
    {label: (it && it.note) ? ROW.editNote : ROW.addNote, opens: 'note'},
    {label: ROW.remove, danger: true},
  ];
}

const eip = attachEditInPlace($('field'), {
  kinds: {
    label: {validate: validators.label, hint: 'enter a name without a date or tag.'},
    dates: {validate: validators.dates, hint: 'use a date like 2026-10-21, or a P50 .. P90 range.'},
    takes: {validate: validators.takes, hint: 'use a duration like 6w..8w or 3w (days or weeks).'},
    /* the real state list (not the ['cycle'] sentinel): a FINE click still steps
       '' → done → risk → '' instantly (edit-in-place hands us the next value), a
       COARSE tap opens the marked picker — no silent status commit on any coarse
       pointer, wide or narrow (the Stage-0 [IMPORTANT] fix). */
    status: {cycle: ['', ...STATUSES]},
    setlane: {validate: validators.lane},
    note: {validate: validators.note},
    started: {validate: validators.started},
    additem: {validate: validators.label},
    removeitem: {cycle: ['×']},
    cardmenu: {menu: (el) => milestoneMenu(model, +el.dataset.line)},
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput,
      placeholder: () => model ? timelineVerdict(model, effToday()).line : ''},
  },
  onCommit(kind, lineNo, oldRaw, newValue, el){
    commitEdit(kind, lineNo, oldRaw, newValue, el);
    refreshNow();
  },
});
function commitEdit(kind, lineNo, oldRaw, newValue, el){
    if(handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(), setText: t => editor.setText(t),
      configRe: /^(title|palette|accent|paper|ink|today|verdict|style|font)\s*:/i,
      getLine: () => model ? timelineVerdict(model, effToday()).line : '',
    })) return;
    if(kind === 'additem'){
      const r = addItemLine(editor.getText(), todayISO(), el.dataset.lane || undefined);
      const label = newValue.replace(/^✖/, '').trim();
      const line = r.newLine.replace('New milestone', label || 'New milestone');
      /* The add input already collected the name in the artefact. One source
         insertion is the whole commit; once the normal render catches up,
         focus the exact fresh label without reopening an input or touching CM. */
      editor.insertLinesAfter(r.afterLine, [line]);
      eip.focusAt(addedItemTarget(r, label), {origin: el});
      return;
    }
    if(kind === 'removeitem' || newValue === '✖Remove milestone'){
      if(removeItemLine(editor.getText(), lineNo)) editor.removeLine(lineNo);
      return;
    }
    if(kind === 'label'){
      /* a rename carries every [after: …] that pointed at the old name, in the same edit: one undo restores all of it */
      const cur = editor.getText(), next = renameMilestone(cur, lineNo, oldRaw, newValue);
      if(next !== cur) editor.setText(next);
      return;
    }
    const line = editor.getLine(lineNo);
    const newLine = kind === 'status' ? setStatus(line, newValue)
      : kind === 'setlane' ? setLane(line, newValue)
      : kind === 'started' ? editStarted(line, newValue)
      : kind === 'note' ? editNote(line, oldRaw, newValue)
      : kind === 'dates' ? editDates(line, oldRaw, newValue)
      : kind === 'takes' ? editTakes(line, oldRaw, newValue)
      : editLabel(line, oldRaw, newValue);
    if(newLine !== line) editor.replaceLine(lineNo, newLine);
}

/* ---------- examples and the blank start: File menu ---------- */
const startFrom = ex => {
  forecast.forget();
  forecast.select(ex.src===gallery?'forecast':null);
  editor.setText(ex.src);refreshNow();
};
provide({blank: () => startFrom({src: starterFor(todayDay())}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});

/* ---------- exports ---------- */
function svgString(intent, dark, sheets){
  if(!model||!chapterFontsReady())return null;
  const svg=activeRender(intent,false,undefined,dark);
  const cover=forecast.cover(measure,observatoryColors(model,{dark:dark??isDark()}));
  if(!cover)return embedChapterFonts(svg);
  // Keep the exhaustive layout at native size below the decision summary.
  const root=svg.slice(0,svg.indexOf('>'));
  const width=Number(root.match(/\bwidth="([\d.]+)"/)?.[1]),height=Number(root.match(/\bheight="([\d.]+)"/)?.[1]);
  if(!width||!height)return embedChapterFonts(svg);
  const colors=observatoryColors(model,{dark:dark??isDark()}),more=forecast.scopePage(measure,colors);
  if(more===undefined)return null;
  const pages=[cover,more].filter(Boolean);
  if(sheets)return [...pages,svg];   // on paper the summary has its own sheet and the detail is cut between its rows
  const page=width*9/16,top=page*pages.length;
  const summary=pages.map((p,k)=>`<g transform="translate(0 ${k*page})">${p.replace('width="1920" height="1080"',`width="${width}" height="${page}"`)}</g>`).join('');
  return embedChapterFonts(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height+top}" viewBox="0 0 ${width} ${height+top}">${summary}<g transform="translate(0 ${top})">${svg}</g></svg>`);
}
wirePrintArtefact({getSvg: () => model?.items.length ? svgString('native', false, true) : null});   // R1: print is the light artefact alone
function slug(){ return slugify(model.title, 'timeline'); }
function deckSet(){
  if(!model || !chapterFontsReady()) return null;
  if(deckCache) return deckCache;
  const set = observatoryPages(model,{...ctx('presentation'), selectedKey:null},currentDiff());
  if(!set?.complete || !set.pages?.length) return null;
  const pages=set.pages.map(page => embedChapterFonts(typeof page === 'string' ? page : page.svg));
  const summary=forecast.cover(measure),more=forecast.scopePage(measure);
  if(more===undefined)return null;
  if(more)pages.unshift(embedChapterFonts(more));
  if(summary)pages.unshift(embedChapterFonts(summary));
  deckCache={...set,pages};
  return deckCache;
}
wireExports({
  editable: {button:$('exportmd'), tool:'timeline', read:()=>editor.getText(), parse, view:forecast.link},
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  getSvg: () => svgString('native'),
  slug,
});
$('present').insertAdjacentHTML('afterbegin',icon('play'));
const slides = wireSlideDelivery();
$('present').addEventListener('click',()=>{
  $('slidepreviewdialog').classList.add('presenting');
  slides.open({pages:deckSet()?.pages,slug:slug()});
});
$('slidepreviewdialog').addEventListener('close',()=>$('slidepreviewdialog').classList.remove('presenting'));
$('slidepreviewdialog').addEventListener('keydown',event=>{
  if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
    event.preventDefault();$(event.key==='ArrowRight'?'slidenext':'slideprev').click();
  }
});
$('exportdeck').addEventListener('click', () => slides.open({pages: deckSet()?.pages, slug: slug()}));

$('fcSource').addEventListener('click',()=>download(slug()+'.txt',new Blob([forecast.source(editor.getText())],{type:'text/plain;charset=utf-8'})));
$('topremortem').addEventListener('click', async () => {
  const returnTo = await handoffReturnHref('/timeline/',
    modelLinkState());
  if(!returnTo){
    $('handoffstatus').textContent = 'This plan is too large to send with a safe return link. Shorten it, then try again.';
    return;
  }
  const doc = premortemHandoff(model, effToday(), returnTo);
  if(!doc) return;
  $('handoffstatus').textContent = '';
  const link = await premortemLink(doc);   // ignore re-clicks while encoding: same doc, same link
  if(link) location.href = '/premortem/' + link;
  else $('handoffstatus').textContent = 'This plan is too large to open in Premortem. Shorten the title, then try again.';
});
$('copymd').addEventListener('click', () => {
  const state = modelLinkState(), doc = parse(state.t), diff = currentDiff(doc), today = doc.today ?? todayDay();
  const summary=forecast.notes();
  copyMarkdown({state, render: href => summary+toMarkdown(doc, diff, href, today),
    say: announceExport, copied: () => flashButton($('copymd'), 'Copied', 1500)});
});
/* fingers open at 100% zoom — pan so the first upcoming milestone lands ~30% in
   (TODAY stays in view when it's close), not the empty left board. Falls back to
   the today line if there's no [data-next] marker (empty doc). */
let panned = false;
function panToToday(){
  if(panned || !matchMedia('(pointer: coarse)').matches) return;
  const pv = $('field');
  const next = pv.querySelector('[data-next]');
  if(next){
    /* Field P50 points are circles; fixed events remain vertical facts. Accept
       either physical representation so next-up panning stays semantic. */
    const x = parseFloat(next.getAttribute('cx') || next.getAttribute('x1'));
    const m = /M([\d.]+)/.exec(next.getAttribute('d'));
    const nextX = isFinite(x) ? x : m ? parseFloat(m[1]) : NaN;
    if(isFinite(nextX)){ pv.scrollLeft = Math.max(0, nextX - pv.clientWidth * 0.30); panned = true; return; }
  }
  const line = pv.querySelector('[data-today]');
  if(!line) return;
  const x = parseFloat(line.getAttribute('x1'));
  if(isFinite(x)){
    pv.scrollLeft = Math.max(0, x - pv.clientWidth * 0.25);
    panned = true;
  }
}
new MutationObserver(panToToday).observe($('field'), {childList: true});

/* ---------- theme and available-width reflow ---------- */
function rerender(){ motionOverride = 'none'; paint.reset(); lastSvg = ''; deckCache=null; refresh(); }
onThemeChange(rerender);
/* A change of width that the page itself caused (rail, inspector) is drawn by that change's own render and recorded in
   lastWidth, so this only answers a width nothing has drawn yet: a window resize, coalesced to its final width. */
new ResizeObserver(()=>{
  const width=Math.round($('field').getBoundingClientRect().width);
  if(!width) return;
  if(!lastWidth){lastWidth=width;return;}
  if(Math.abs(width-lastWidth)>2) rerender();
}).observe($('field'));

/* ---------- boot ---------- */
(async function(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';

  await prepareTypography();
  if(!text){
    try{ text = localStorage.getItem('timeline-src') || ''; }catch(e){}
  }
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  forecast.start(hash,!text);
  if(lastView(['authored']))forecast.select(null);
  initialText=text||gallery;
  if(text){ adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else autoloadExample(()=>{},()=>editor.getText(),EXAMPLES.map(ex=>ex.src));
  documentReady=true;
  if(hash?.e===1)ws.restoreRail(1);
  refreshNow();
})();

/* try-it specimens: the syntax reference inserts into the editor (2026-08-02) */
import {wireSyntaxTry} from '../assets/syntax-try.js';
wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'palette', 'accent', 'paper', 'ink', 'today', 'verdict', 'style', 'font']);

/* Presentation controls write the same source the renderer and URL consume. The palette menu (assets/appearance-menu.js)
   loads when Appearance first opens. */
syncAppearance = wireAppearance({editor, refresh, configRe: /^(title|palette|accent|paper|ink|today|verdict|style|font)\s*:/i, getModel: () => model,
  colors: (m, dark) => observatoryColors(m, {dark})});
function syncSettings(){
  $('forecastTab').setAttribute('aria-pressed',String(forecast.active()));
  for(const button of $('stylepicker').querySelectorAll('[data-style]')) button.setAttribute('aria-pressed',String(!forecast.active()&&button.dataset.style===model.style));
  syncAppearance(model);
  const colors=observatoryColors(model,{dark:isDark()});
  // Authored palette and typography style the Field, never the shared page shell.
  for(const surface of [$('workspace'),$('slidepreviewdialog')]){
    for(const name of ['bg','card','ink','muted','border','accent','err','tint']) surface.style.setProperty('--'+name,colors[name]);
    surface.style.setProperty('--accent-ink',colors.accent);
    const type=faces(model.type,model);
    surface.style.setProperty('--observatory-display',type.serif);
    surface.style.setProperty('--observatory-body',type.sans);
    surface.style.setProperty('--observatory-number',type.number);
  }
  $('field').dataset.capability=`views.${model.style || 'field'}`;
  /* Review with nothing to compare says so beside the view tabs and offers the action; the chart itself does not move */
  $('reviewhint').hidden=forecast.active()||!(model.style==='review' && !currentDiff());
  $('reviewsnap').disabled=!model.items.length;
}
for(const [id,symbol] of Object.entries({forecastTab:'wave',scenarioList:'branch'}))$(id).insertAdjacentHTML('afterbegin',icon(symbol));
for(const b of $('stylepicker').querySelectorAll('[data-style]'))b.insertAdjacentHTML('afterbegin',icon(({field:'field',review:'history',decisions:'flag',register:'list'})[b.dataset.style]));
$('stylepicker').addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button||!model)return;
  if(!($('inspector').hidden))closeInspector();
  const exploring=button===$('forecastTab');
  forecast.select(exploring?'forecast':button.dataset.style);
  keepView(exploring?'forecast':'authored');
  if(exploring||forecast.dirty()||model.style===button.dataset.style){refreshNow();return;}
  button.focus({preventScroll:true});   // Safari does not focus a button on click
  for(const b of $('stylepicker').querySelectorAll('[data-style]')) b.setAttribute('aria-pressed',String(b===button));   // pressed with the press, not a frame behind the view
  motionOverride='fade';
  editor.setText(setConfig(editor.getText(),'style',button.dataset.style));refreshNow();
});
$('editsource').addEventListener('click',()=>{ws.setCollapsed(!ws.collapsed());if(!ws.collapsed())focusSource();});   // the rail is visible from the first frame of the open, so focus lands
/* closing the rail from its own tab would leave focus on nothing (document.body): hand it to Edit source, but only when the
   reader closed the rail from the tab, never on a plain page load or when the tab opened the rail */
$('railtab').addEventListener('click',()=>requestAnimationFrame(()=>{if(ws.collapsed())$('editsource').focus({preventScroll:true});}));
$('editsource').setAttribute('aria-expanded','false');
$('editsource').setAttribute('aria-controls','cmhost');
// #themechoice delegates to the shared appearance controller through its
// data-mg-theme-choice attribute; page preference is not Timeline source state.
mountActionIcons();
async function prepareTypography(){
  /* a normal load never shows a loading note: only a slow one does */
  const slow=setTimeout(()=>{delete $('fontstatus').dataset.failed;$('fontstatus').hidden=false;},800);
  try{await loadChapterFonts();clearTimeout(slow);$('fontstatus').hidden=true;refresh();return true;}
  catch(error){clearTimeout(slow);$('fontstatus').dataset.failed='';$('fontstatus').hidden=false;$('fontmessage').textContent='The fonts did not load. Retry to draw and export the timeline with the correct typeface.';setActionsEnabled(false);$('exportdeck').disabled=true;return false;}
}
$('retryfonts').addEventListener('click',prepareTypography);
$('reviewsnap').addEventListener('click',()=>$('snap').click());

/* A milestone's field targets are 1px anchors (they place the inline input). When one takes keyboard focus the visible ring
   goes on the row it edits, so no Tab stop is invisible. */
$('field').addEventListener('focusin',event=>{
  const t=event.target;
  if(!t.dataset?.edit || t.dataset.edit==='cardmenu' || !t.matches(':focus-visible') || t.getBoundingClientRect().width>=4) return;
  $('field').querySelector(`[data-inspect][data-line="${Number(t.dataset.line)}"]`)?.setAttribute('data-kbd-ring','');
});
$('field').addEventListener('focusout',()=>$('field').querySelector('[data-kbd-ring]')?.removeAttribute('data-kbd-ring'));

// Selection never changes the source or restricts exports.
function selectedItem(){return model?.items.find(item=>item.identity===selectedKey);}
function syncInspector(){
  const item=selectedItem(),panel=$('inspector');
  if(!item){panel.hidden=true;selectedKey=null;selectedLine=null;return;}
  selectedLine=item.srcLine;
  panel.hidden=false;
  panel.setAttribute('role',innerWidth<=900?'dialog':'complementary');
  if(!inspectorEditing || !panel.querySelector('#inspectform')){
    /* the same facts are the same panel: replacing its DOM would drop the focus held on its Close button */
    const html=inspectorHTML(item,effToday(),inspectorEditing);
    if(panel.dataset.html!==html){panel.innerHTML=html;panel.dataset.html=html;}
  }
}
function inspectRow(row){
  selectedKey=row.dataset.inspect;selectedLine=Number(row.dataset.line);selectionOrigin={key:selectedKey,line:selectedLine};inspectorEditing=false;
  syncInspector();
  pendingFocus=()=>$('inspectclose');
  doRefresh();   // in this task: the panel has narrowed the artefact's pane, and no frame may show the old drawing at the new width
}
function closeInspector(){
  const origin=selectionOrigin;
  selectedKey=null;selectedLine=null;inspectorEditing=false;$('inspector').hidden=true;
  pendingFocus=()=>{
    const rows=[...$('field').querySelectorAll('[data-inspect]')];
    return rows.find(el=>el.dataset.inspect===origin?.key) || rows.find(el=>Number(el.dataset.line)===origin?.line);
  };
  doRefresh();
}
$('field').addEventListener('click',event=>{
  if(event.target.closest('[data-edit]'))return;
  const row=event.target.closest('[data-inspect]');if(row)inspectRow(row);
});
$('field').addEventListener('keydown',event=>{
  if(event.key!=='Enter' && event.key!==' ')return;
  if(event.target.closest('[data-edit]'))return;
  const row=event.target.closest('[data-inspect]');if(!row)return;
  event.preventDefault();inspectRow(row);
});
$('inspector').addEventListener('click',event=>{
  if(event.target.closest('#inspectclose'))closeInspector();
  if(event.target.closest('#inspectedit')){inspectorEditing=true;syncInspector();$('inspectform').elements.label.focus();}
  if(event.target.closest('#inspectcancel')){inspectorEditing=false;syncInspector();$('inspectedit').focus();}
});
$('inspector').addEventListener('change',event=>{
  if(event.target.name==='status') $('inspectform').elements.started.disabled=event.target.value==='fixed';
});
$('inspector').addEventListener('submit',event=>{
  event.preventDefault();const form=event.target,item=selectedItem();if(!item)return;
  const values={label:form.elements.label.value,dates:form.elements.dates.value,note:form.elements.note.value,started:form.elements.started.value,status:form.elements.status.value};
  let error='';
  if(!validators.label(values.label))error='Enter a name without a date or DSL tag.';
  else if(item.derived ? !validators.takes(values.dates) : !validators.dates(values.dates))error=item.derived?'Use a duration like 6w..8w or 3w.':'Use a valid finish date or a P50 .. P90 range.';
  else if(!validators.note(values.note))error='Keep commentary on one line.';
  else if(values.status!=='fixed' && !validators.started(values.started))error='Use a full calendar date for the actual start.';
  if(error){$('inspecterror').textContent=error;$('inspecterror').hidden=false;return;}
  const renamed=renameMilestone(editor.getText(),item.srcLine,item.label,values.label).split(/\r?\n/);   // links to the old name follow it
  let line=renamed[item.srcLine];
  line=item.derived?editTakes(line,item.rawDates,values.dates):editDates(line,item.rawDates,values.dates);
  line=setStatus(line,values.status);
  line=editStarted(line,values.status==='fixed'?'':values.started);
  line=editNote(line,item.note || '',values.note);
  renamed[item.srcLine]=line;
  editor.setText(renamed.join('\n'));
  selectedKey=parse(editor.getText()).items.find(it=>it.srcLine===item.srcLine)?.identity || null;
  inspectorEditing=false;
  pendingFocus=()=>$('inspectedit');
  refresh();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !$('fcDialog').open && !$('inspector').hidden && !$('slidepreviewdialog').open){event.preventDefault();closeInspector();}
});
$('inspector').addEventListener('keydown',event=>{
  if(event.key!=='Tab' || innerWidth>900)return;
  const controls=[...$('inspector').querySelectorAll('button,input,select,textarea')].filter(el=>!el.disabled&&!el.hidden);
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
});

mountModelLink({getState: modelLinkState});
mountAssistantItems({tool: 'timeline', editor, pasteHost: $('cmhost'), loadEditor,
  reset: f => {
    if(!f)return;
    forecast.forget();
    forecast.select(null);
    if(f.view&&f.view!=='forecast')return setConfig(f.source,'style',f.view);
    forecast.start({...f,t:f.source},false);
    queueMicrotask(refreshNow);
  }});

// Keep the phone inspector above the fixed status line.
{
  const note = document.querySelector('.tool-status'), root = document.documentElement;
  const room = () => root.style.setProperty('--status-room', note.offsetHeight && getComputedStyle(note).position === 'fixed' ? note.offsetHeight + 12 + 'px' : '0px');
  new ResizeObserver(room).observe(note);
  addEventListener('resize', room);
}
