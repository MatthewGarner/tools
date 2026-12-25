import {copyMarkdown} from '../assets/markdown-copy.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, refresh loop, snapshots, saved roadmaps, import, exports, drag, boot. */
import {onThemeChange, measure, isDark, themeColors, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {wireExports, flashButton, announceExport} from '../assets/exports.js';
import {renderChapter, renderChapterPages} from './chapter-paint.js';
import {chapterNativeWidth, layoutChapter} from './chapter-layout.js';
import {loadChapterFonts, chapterFontsReady, embedChapterFonts} from '../assets/chapter-font-loader.js';
import {offer as provide} from '../assets/recent-ui.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {parse, KEYS, wipBreaches, roadmapVerdict, roadmapMetrics, applyWorld} from './parse.js';
import {paintMetrics, paintVerdict, wireCopyVerdict, resolveVerdict} from '../assets/verdict.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {snapStore, wireSnapshots} from '../assets/snapshots.js';
import {wireSyntaxTry} from '../assets/syntax-try.js';
import {moveItem} from './edit.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {keepView, lastView} from '../assets/last-view.js';
import {handoffHref, handoffMeta, handoffReturnHref, targetHashState, validHandoffMeta} from '../assets/handoff.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion, motionStill} from "../assets/motion.js";
import {zoneSnapshot, drawLiveRules} from "./zone-motion.js";
import {REVEAL} from "./motion-spec.js";
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {validators as eipValidators, applies as eipApplies, STATUSES as EDIT_STATUSES, addItemLine, removeItemLine, moveHorizon, setStyle, setHeadline, setStory, setFocus, setGroup, setSpan, setSpanStart, setLane, addNote, addStatus, ensureHorizonHeader, renameKeepingNeeds, CONFIG_KEYS, setConfigKey} from './edit-targets.js';
import {resolveBet, setCondition, clearCondition} from './edit-targets.js';
import {wireAppearance} from '../assets/palette-wiring.js';
import {schemeColors} from '../assets/chapter-schemes.js';
import {parseFixedDate, keyOk, ownerOk} from './parse.js';
const validateKey = v => !v.trim() || keyOk(v.trim());
const validateOwner = v => !v.trim() || (ownerOk(v.trim()) && !/[[\]]/.test(v));
import {createPostDragClickGuard, moveCommit} from './interactions.js';
import {previewableBet, betPhrase} from './cond-parts.js';
import {roadmapConditionalityHealth} from './handoff-paths.js';
import {wirePrintArtefact} from '../assets/print-artefact.js';
import {resolveBoardWindow, boardCapacityFor} from './board-window.js';
import {inspectionFacts, inspectionIdentity} from './inspect-item.js';
import {STARTER} from './starter.js';

const initialLink = await readHashState();
const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));
wireCopyVerdict($('verdict'));

/* ---------- examples ---------- */
const EXAMPLES = [
  {name:'Reading app roadmap', src:
`title: Lantern / Product roadmap
style: focus
headline: Make reading a daily habit.
horizons: Now, Next, Later

NOW
Core: Resume where you left off [doing] -- the top-requested fix for a lost place
Core: Curated shelves [doing]
Growth: Referral flow [risk] -- waiting on app-store review
Platform: Sync engine rewrite -- conflicts are the #1 support driver

NEXT
Core: Reading reminders [bet: reminders] -- learn each reader's natural time of day
Growth: Home-screen widget gallery
Platform: Offline downloads

LATER
Core: Reminder personalisation [if reminders]
Core: Digest emails [unless reminders] -- the fallback nudge channel
Core: Book clubs -- small groups, shared shelves
Growth: Publisher storefront
Platform: E-reader sync`},
  {name:'Quarterly view', src:
`title: Platform Delivery Plan
horizons: quarterly from Q3 2026 x4
wip: 3

Q3 2026
Infra: Sync engine rewrite [doing] x2
App: Curated shelves [done]

Q4 2026
Infra: Offline downloads
App: Reading reminders

Q1 2027
App: Book clubs
Infra: E-reader sync

Q2 2027
App: Publisher storefront`},
  {name:'Simple (no lanes)', src:
`title: Team roadmap

NOW
Onboarding revamp [doing]
Billing self-serve [risk] -- waiting on finance sign-off

NEXT
Enterprise SSO
Analytics dashboard

LATER
Mobile app parity
API rate-limit tiers`},
];

/* ---------- snapshots + diff (shared core in assets/snapshots.js) ---------- */
let snaps = null;   // wired below, after the editor exists
/* The differ is fetched when a baseline is first chosen (most visits never compare); boot waits for it when a link
   opens on one, so the first paint already shows the comparison. */
let differ = null, differLoad = null;
const loadDiffer = () => (differLoad ||= import('./diff.js').then(m => { differ = m.roadmapDiff; }, e => { differLoad = null; throw e; }));
function makeDiff(model){
  const cur = snaps && snaps.current();
  if(!cur) return null;
  if(!differ){ loadDiffer().then(() => { lastSvg = ''; paint.reset(); refresh(); }, () => {}); return null; }
  return differ(cur.model, model, cur.label);
}

/* ---------- refresh loop ---------- */
let model = null, lastSvg = '', hashTimer = null, inboundHandoff = null, boardWindowStart = null, boardCapacityLast = null;
let sourceReady = false;
let previousStageWidth = 0, fitReflowing = false;
let inspectedIdentity = null, inspectOpener = null, inspectionSource = null;
let fadeNext = false;   // set on a view switch or a what-if flip: the next render cross-fades (shared motion.js 'fade')
let flipNext = false;   // set on a drop so the next render FLIP-glides cards (shared FLIP)
const previewEl = $('preview');
function renderWidth(){ return narrowWidth(previewEl); }
/* The smallest date and owner labels already use the readable minimum at 1:1.
   Reflow whenever native width exceeds the pane, with narrower columns and titles
   stepping down no further than FIT_TITLE_DROP_MAX px (22px titles stay at 16px or more, which is 0.7 of their size).
   Returns the width to lay out for, or 0 when the native width already fits. */
const FIT_TITLE_DROP_MAX = 6;
function fitReflows(nativeWidth, narrow){
  if(narrow || !(ws.collapsed() || ws.reading())) return 0;
  const pane = previewEl.clientWidth;
  return pane >= 520 && pane < nativeWidth ? pane : 0;
}
/* When even the reflowed grid cannot reach that floor, say so rather than pan under a control that reads Fit, and say what
   the reader can do: how many columns do fit here, and that 100% shows them all with a sideways scroll. */
function columnsThatFit(m, width, ctx){
  for(let k = m.horizons.length - 1; k >= 2; k--){
    const part = {...m, horizons: m.horizons.slice(0, k), items: m.items.filter(i => i.h < k), datedCount: Math.min(m.datedCount ?? k, k)};
    const layout = layoutChapter(part, {...ctx, width});
    if(!layout.wordsBreak && !(layout.titleDrop > FIT_TITLE_DROP_MAX)) return k;
  }
  return 1;
}
/* Spotlight and Register can be laid out as the phone's single column at any width. When the squeezed wide layout would cut a
   word, that is the Fit layout (titles 20px, nothing under 12px), not a pan under a control that reads Fit. Null when the
   view has no such layout or a word still would not fit. */
function singleColumnFit(m, ctx, width){
  if(m.style !== 'focus' && m.style !== 'register') return null;
  const layout = layoutChapter(m, {...ctx, width, phone:true});
  return layout.brokenTitles || layout.brokenOther ? null : renderChapter(m, {...ctx, width, layout});
}
function syncFitNote(m, cannotFit, fits){
  const note = $('fitnote');
  note.hidden = !cannotFit;
  if(cannotFit) note.textContent = 'The plan has ' + m.horizons.length + ' columns. ' + fits + ' fit at a readable size in this width. Choose 100% and scroll sideways to see all columns, or switch to Horizons, which shows some columns at a time.';
}
/* ---------- what-if preview (A4) ---------- */
/* Per-bet preview map, view-state only — never text, never hash (spec §3).
   {nameLc: 'won'|'lost'}; multiple entries compose through applyWorld's own
   cascade. Threaded into every live view + verdict/metrics/WIP so the screen
   stays self-consistent in the previewed world; EXPORTS/snapshots never see
   it (they keep reading `model`, never `projected`, below). */
let whatIf = {};
/* Drop a bet's preview the instant it stops being previewable: resolved in
   text, renamed, or gone — "survives ordinary typing otherwise" (spec).
   previewableBet() is the single source of truth for "can this bet still be
   previewed" (render.js/render-*.js use the same test for the hit rect), so
   pruning and hit-rect emission can never disagree about a bet's state. */
function pruneWhatIf(m){
  for(const k of Object.keys(whatIf)){
    const b = m.bets[k];
    /* drop the instant the TEXT world stops calling it unresolved — resolved,
       renamed/gone, made MOOT by a text edit mid-preview, or now a cascade
       CYCLE (review finding F2's third case: text edit changes reachability). */
    if(!b || b.cycle || b.effective !== 'unresolved') delete whatIf[k];
  }
}
function whatIfNames(){ return Object.keys(whatIf); }
/* Sets (or clears, value falsy) one bet's preview outcome directly — the
   shared primitive under both the capsule's cycle gesture and the What-if…
   menu rows (A5), which pick a specific outcome rather than cycling. Forces a
   repaint past the lastSvg memo (paint.reset(), same idiom wireSnapshots.
   onChange already uses) since the SOURCE TEXT hasn't changed — doRefresh's
   own `svg !== lastSvg` memo would otherwise see the identical text and skip
   the render entirely. */
/* Keyboard focus survives a cycle: the repaint drops focus to <body>, so the focused rect is recorded here (before the swap) and
   restoreWhatIfFocus() consumes it after the paint. Never for a menu-row click. */
let pendingWhatIfFocus = null, pendingWhatIfPoint = null, pendingCover = null;
function setWhatIf(nameLc, value, fromKeyboard = false){
  const ae = document.activeElement;
  /* Focus comes back only after a keyboard cycle (a click or tap leaves no ring on the picture). Several rects can name one bet
     (the bet's own tag, one label per group): remember where the focused one sat in the picture and return to the nearest. */
  if(fromKeyboard && ae && ae.dataset && ae.dataset.whatif === nameLc && ae.closest('svg')){
    const box = ae.closest('svg').getBoundingClientRect(), r = ae.getBoundingClientRect();
    pendingWhatIfFocus = nameLc;
    pendingWhatIfPoint = {x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top};
  }
  if(value) whatIf[nameLc] = value; else delete whatIf[nameLc];
  fadeNext = true;
  lastSvg = ''; paint.reset(); refresh();
}
/* cycles a bet's preview: open -> won -> lost -> open; a group label (zone '<bet>|if' or '|unless') toggles the world it names */
function cycleWhatIf(nameLc, fromKeyboard = false, zone = '', el = null){
  const svg = el && el.closest('svg');
  if(svg){ const box = svg.getBoundingClientRect(), r = el.getBoundingClientRect();
    pendingCover = {name: nameLc, zone, x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top}; }
  const cur = whatIf[nameLc], want = zone && (zone.endsWith('|if') ? 'won' : 'lost');
  setWhatIf(nameLc, want ? (cur === want ? null : want) : cur === 'won' ? 'lost' : cur === 'lost' ? null : 'won', fromKeyboard);
}
/* Consumed once per doRefresh, right after the preview repaints: re-focuses
   the what-if rect of the SAME bet nearest where the focused one was — or, if
   the rect is gone (resolved/pruned by this very cycle, or a text edit
   mid-preview), the chip's reset button when the chip is visible. */
function restoreWhatIfFocus(pv){
  if(!pendingWhatIfFocus) return;
  const name = pendingWhatIfFocus, at = pendingWhatIfPoint; pendingWhatIfFocus = null; pendingWhatIfPoint = null;
  const rects = [...pv.querySelectorAll("[data-whatif='" + name.replace(/[^a-z0-9-]/g, '') + "']")];
  const box = rects[0] && rects[0].closest('svg') ? rects[0].closest('svg').getBoundingClientRect() : null;
  const dist = r => { const b = r.getBoundingClientRect(); return Math.hypot(b.left + b.width / 2 - box.left - at.x, b.top + b.height / 2 - box.top - at.y); };
  const rect = box && at ? rects.reduce((best, r) => !best || dist(r) < dist(best) ? r : best, null) : rects[0];
  if(rect){ rect.focus({preventScroll: true}); return; }
  const chip = $('whatifchip');
  if(chip && !chip.hidden){ const btn = chip.querySelector('button'); if(btn) btn.focus(); }
}
/* The floating line must never cover what was just pressed: once it is up, scroll the page just far enough to clear the target. */
function clearChipFromTarget(pv){
  const cover = pendingCover; pendingCover = null;
  const chip = $('whatifchip');
  if(!cover || !chip || chip.hidden) return;
  const svg = pv.querySelector('svg'); if(!svg) return;
  const box = svg.getBoundingClientRect();
  const rects = [...pv.querySelectorAll("[data-whatif='" + cover.name.replace(/[^a-z0-9-]/g, '') + "']")].filter(r => !cover.zone || r.dataset.zone === cover.zone);
  const d = r => { const b = r.getBoundingClientRect(); return Math.hypot(b.left + b.width / 2 - box.left - cover.x, b.top + b.height / 2 - box.top - cover.y); };
  const t = rects.reduce((best, r) => !best || d(r) < d(best) ? r : best, null);
  if(!t) return;
  const a = t.getBoundingClientRect(), c = chip.getBoundingClientRect();
  if(a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top)
    window.scrollBy({top: a.bottom - c.top + 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}
function resetWhatIf(){
  if(!whatIfNames().length) return;
  whatIf = {};
  fadeNext = true;
  lastSvg = ''; paint.reset(); refresh();
}
/* A world flip changes condition labels and strike-through. It cross-fades like a view switch (doRefresh's 'fade'), the
   same way every time, rather than tweening each changed card's opacity. */
/* the chip: a roadmap-only element OUTSIDE #preview (the paint innerHTML-swap wipes anything inside it), in a zero-height
   sticky wrapper right after #preview. It floats at the bottom of the viewport, so starting a preview moves nothing and the
   line is seen where the person is looking. role="status" (in the markup) so a world flip is announced; hidden when no
   bet is being previewed. */
function syncWhatIfChip(m){
  const chip = $('whatifchip');
  const names = whatIfNames().filter(k => m.bets[k]);   // pruneWhatIf already ran this cycle, belt+braces
  if(!names.length){ chip.hidden = true; chip.textContent = ''; return; }
  chip.hidden = false;
  chip.textContent = '';
  const lead = document.createElement('span');
  lead.textContent = 'previewing: ';
  chip.appendChild(lead);
  names.forEach((k, i) => {
    if(i) lead.appendChild(document.createTextNode(' · '));
    const strong = document.createElement('strong');
    strong.textContent = betPhrase(m.bets[k].display) + ' ' + (whatIf[k] === 'won' ? 'pays off' : 'does not pay off');
    lead.appendChild(strong);
  });
  lead.appendChild(document.createTextNode('.'));
  const exports = document.createElement('span');
  exports.textContent = ' Exports show all paths.';
  chip.appendChild(exports);
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'reset';
  reset.addEventListener('click', resetWhatIf);
  chip.appendChild(reset);
}
/* A Roadmap can describe a local fork without carrying the question, evidence,
   owner or due date that would make it a Paths decision. Keep that boundary
   visible: the count is useful on its own, while the handoff action appears
   only when the pure builder can make a lossless, explicitly incomplete
   starter. */
let pathsStarter = null;
let pathsStarterRevision = 0;
function syncConditionalityHealth(m){
  const health = roadmapConditionalityHealth(m);
  const host = $('conditionality');
  pathsStarter = health.starter;
  pathsStarterRevision++;
  host.hidden = health.items === 0;
  $('conditionalitymsg').textContent = health.message + (health.items && !pathsStarter
    ? ' Start a conditional plan for these items. This roadmap cannot convert automatically.' : '') +
    (health.dropsTags ? ' Keys and owners stay in this roadmap. The conditional plan does not include them.' : '');
  $('pathsstarter').hidden = !pathsStarter;
}
function renderWarnings(m){
  const warns = $('warns');
  warns.textContent = '';
  const breaches = wipBreaches(m);
  /* WIP breaches are a view-layer advisory, not parser truth. Never append
     them to `m.warnings`: the strict Paths starter reads the parsed model and
     must not become unavailable merely because this rendering has run. */
  const comparison = makeDiff(model);
  const ambiguity = comparison?.ambiguous?.length
    ? ['The snapshot comparison has duplicate item titles. The comparison matches items by title, so it shows no change badges or counts for those titles.']
    : [];
  const warnings = breaches.length
    ? [...m.warnings, ...ambiguity, ...breaches, '(Change the limit with wip: N. Remove it with wip: off.)']
    : [...m.warnings, ...ambiguity];
  renderWarningList(warns, warnings);
}
function inspectionOpenerEl(){
  if(!inspectOpener) return null;
  return [...previewEl.querySelectorAll('[data-edit="cardmenu"]')]
    .find(el => +el.dataset.line === inspectOpener.srcLine) || null;
}
function syncInspectionMark(){
  for(const el of previewEl.querySelectorAll('[data-edit="cardmenu"]')){
    const selected = !!inspectedIdentity && +el.dataset.line === inspectedIdentity.srcLine;
    el.classList.toggle('is-inspected', selected);
    if(selected){
      el.setAttribute('data-inspected', 'true');
      el.setAttribute('aria-describedby', 'roadmapreceipt-selected-state');
    }else{
      el.removeAttribute('data-inspected');
      el.removeAttribute('aria-describedby');
    }
  }
}
/* Item review lives below the artefact on a phone. Reaching it glides the page there over the base duration (a jump
   under reduced motion), and closing glides back to where the reader was, with focus on the item. */
let reviewReturnY = null, glideId = 0;
function glideTo(y){
  cancelAnimationFrame(glideId);
  const from = scrollY, d = y - from;
  if(Math.abs(d) < 2) return;
  if(motionStill()){ scrollTo({top: y, behavior: 'instant'}); return; }
  const t0 = performance.now(), ms = 200;
  const step = now => {
    const k = Math.min(1, (now - t0) / ms);
    scrollTo({top: from + d * (1 - Math.pow(1 - k, 3)), behavior: 'instant'});
    if(k < 1) glideId = requestAnimationFrame(step);
  };
  glideId = requestAnimationFrame(step);
}
for(const type of ['wheel', 'touchstart', 'keydown']) addEventListener(type, () => cancelAnimationFrame(glideId), {passive: true});
function clearInspection({restoreFocus = false} = {}){
  const opener = inspectionOpenerEl();
  const wasMargin = $('workspace').classList.contains('review-margin');
  inspectedIdentity = null;
  inspectOpener = null;
  inspectionSource = null;
  const host = $('roadmapreceipt');
  $('workspace').classList.remove('review-margin');
  host.hidden = true;
  host.replaceChildren();
  syncInspectionMark();
  const glideBack = reviewReturnY;
  reviewReturnY = null;
  if(restoreFocus) requestAnimationFrame(() => {
    opener?.focus({preventScroll: wasMargin || glideBack != null});
    if(glideBack != null) glideTo(glideBack);
  });
}
function renderInspection(m, {focus = false} = {}){
  const facts = inspectionFacts(m, inspectedIdentity);
  if(!facts){
    if(inspectedIdentity) clearInspection();
    return false;
  }
  const host = $('roadmapreceipt');
  host.hidden = false;
  /* A margin receipt is valuable beside a normal three-horizon artefact. Wider
     horizon sets keep their full reading width and receive the same receipt in
     normal document flow instead of an accidental third pane. */
  $('workspace').classList.toggle('review-margin', m.horizons.length <= 3);
  host.replaceChildren();
  const head = document.createElement('div');
  head.className = 'receipt-head';
  const identity = document.createElement('div');
  const kicker = document.createElement('p');
  kicker.className = 'inspector-kicker';
  kicker.textContent = 'Item review';
  const title = document.createElement('h2');
  title.id = 'roadmapreceipt-title';
  title.tabIndex = -1;
  title.textContent = facts.title;
  identity.append(kicker, title);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn';
  close.dataset.closeRoadmapReceipt = '';
  close.textContent = 'Close';
  close.setAttribute('aria-label', 'Close item review for ' + facts.title);
  head.append(identity, close);
  const list = document.createElement('dl');
  list.className = 'receipt-ledger';
  for(const [label, value] of facts.facts){
    const row = document.createElement('div');
    const term = document.createElement('dt'); term.textContent = label;
    const description = document.createElement('dd'); description.textContent = value;
    row.append(term, description); list.appendChild(row);
  }
  host.append(head, list);
  if(facts.note){
    const note = document.createElement('p');
    note.className = 'receipt-basis';
    note.textContent = facts.note;
    host.appendChild(note);
  }
  const summary = document.createElement('p');
  summary.className = 'sr-only';
  summary.id = 'roadmapreceipt-selected-state';
  summary.setAttribute('role', 'status');
  summary.setAttribute('aria-live', 'polite');
  summary.textContent = facts.summary;
  host.appendChild(summary);
  if(focus) requestAnimationFrame(() => {
    title.focus({preventScroll: true});
    const r = host.getBoundingClientRect();
    if(r.top < 0 || r.top > innerHeight - 120){
      reviewReturnY = scrollY;
      glideTo(Math.max(0, scrollY + r.top - 72));
    }
  });
  syncInspectionMark();
  return true;
}
function inspectItem(srcLine){
  const item = model?.items.find(entry => entry.srcLine === srcLine);
  if(!item) return;
  inspectedIdentity = inspectionIdentity(item);
  inspectOpener = inspectedIdentity;
  inspectionSource = editor.getText();
  renderInspection(whatIfNames().length ? applyWorld(model, whatIf) : model, {focus:true});
}
/* The composition bar is literal: the highlighted view is what the person is
   reading and what every export uses. An unstyled document is the familiar Grid
   working surface, so it resolves to Grid here too — no hidden Board export mode. */
function selectedStyle(m){ return m.style || 'grid'; }
function selectedModel(m){ return m.style ? m : {...m, style:'grid'}; }
function syncStylePicker(m){
  const active = $('workspace').dataset.planning === 'plan' ? 'plan' : selectedStyle(m);
  $('planner').classList.toggle('on',active==='plan');
  $('planner').setAttribute('aria-pressed',String(active==='plan'));
  for(const b of $('stylepicker').querySelectorAll('[data-style]')){
    const on = b.dataset.style === active;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));   // a SR user hears which style will export
  }
  const narrowNote = $('narrowcomposition');
  if(narrowNote){
    /* Named views now have their own phone composition; the old “fallback to
       Grid” disclaimer would contradict the artefact in front of the reader. */
    narrowNote.hidden = true;
  }
}
/* The Register grouping control is offered at every width: on a phone it takes its own row under the view picker
   (see the composition bar's CSS), because grouping by owner or status is otherwise reachable only by editing the source. */
function syncGroupPicker(m){
  const el = $('grouppicker');
  const show = m.style === 'register';
  el.hidden = !show;
  if(!show) return;
  const active = m.group || 'lane';
  for(const b of el.querySelectorAll('[data-group]')){
    const on = b.dataset.group === active;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    if(b.dataset.group === 'owner') b.hidden = !on && !m.items.some(i => i.owner);   // offered once someone owns something
  }
}
/* The headline field mirrors the doc's `headline:` line. Not while the author is
   typing IN it — a round-trip through parse would fight their cursor — so it
   syncs only when it isn't focused. */
function syncHeadline(m){
  const el = $('headline');
  if(document.activeElement !== el && el.value !== m.headline) el.value = m.headline;
}
function boardCapacity(m){
  if(renderWidth() < 520) return 1;
  /* 220px is the Board’s compact but still full-card reading floor. Above it,
     the live surface earns more horizons; below it, this becomes a window. */
  /* Now/Next/Later is the default reading model, not dense scale. Reclaim the
     rail rather than hiding a third of a normal roadmap behind navigation. */
  if(m.horizons.length <= 3) return m.horizons.length;
  return boardCapacityFor(previewEl.getBoundingClientRect().width, m.horizons.length);
}
function boardWindowFor(m){
  const capacity = boardCapacity(m);
  boardCapacityLast = capacity;
  const window = resolveBoardWindow(m, boardWindowStart, capacity);
  boardWindowStart = window.start;
  return {...window, columnWidth: Math.max(220, Math.floor((Math.max(0, previewEl.getBoundingClientRect().width) - 48 - (window.indices.length - 1) * 24) / window.indices.length))};
}
function syncBoardWindow(m){
  const host = $('boardwindow');
  /* Board keeps its commitment-ledger identity on a phone: one navigable
     horizon is a Board, not a silent fall-through into the Grid stack. */
  const show = m.style === 'board' && boardCapacity(m) < m.horizons.length;
  host.hidden = !show;
  if(!show) return;
  const window = boardWindowFor(m);
  $('boardprev').disabled = !window.hasPrevious;
  $('boardnext').disabled = !window.hasNext;
  const single = window.indices.length === 1;
  $('boardrange').textContent = single ? (window.start + 1) + ' OF ' + m.horizons.length :
    m.horizons[window.start] + ' – ' + m.horizons[window.end - 1] + ' · ' + (window.start + 1) + '–' + window.end + ' OF ' + m.horizons.length;
  const jump = $('boardjump');
  jump.hidden = single;
  const active = document.activeElement === jump;
  if(!active){
    jump.textContent = '';
    m.horizons.forEach((h, i) => {
      const option = document.createElement('option');
      option.value = String(i); option.textContent = h;
      option.selected = i === window.start;
      jump.appendChild(option);
    });
  }
}
function setBoardWindowStart(start){
  if(!model) return;
  const window = resolveBoardWindow(model, start, boardCapacity(model));
  if(window.start === boardWindowStart) return;
  boardWindowStart = window.start;
  lastSvg = ''; paint.reset(); refresh();
  clearTimeout(hashTimer); writeHash();
}
function modelLinkState(){
  const state = {t: editor.getText()};
  Object.assign(state, ws.railHash());
  if(Number.isInteger(boardWindowStart)) state.b = boardWindowStart;
  return targetHashState(state, inboundHandoff);
}
// A shared planning session is independent. Ordinary links continue to carry
// just the authored document, even when private planning notes exist locally.
const chosenTab = lastView(['Proposals', 'History', 'Review']);
let planningLink = initialLink?.planning && typeof initialLink.t === 'string' ? initialLink.planning : null;
function writeHash(){
  if(planningLink && editor.getText() === initialLink.t) return;
  if(sourceReady && shouldPersist()) writeHashState(modelLinkState());
}
const todayISO = () => new Date().toISOString().slice(0, 10);
function doRefresh(){
  const text = editor.getText();
  if(!sourceReady || !chapterFontsReady()){ setActionsEnabled(false); return; }
  /* Card menus are source-line based. A textual revision can shift those lines,
     so review is deliberately transient rather than silently attaching itself
     to whichever item now occupies the old line. */
  if(inspectedIdentity && inspectionSource !== text) clearInspection();
  model = parse(text);
  planning?.syncSource(text);
  pruneWhatIf(model);   // survives ordinary typing; drops on resolve/rename/gone (spec §3)
  /* the SAME projected model feeds every live view, the verdict, the metrics
     and the WIP breach check — "no '3 dropped' cards under a verdict still
     calling the fork open" (spec §3). EXPORTS and snapshots never see this:
     they keep reading `model` (plainStyleSvg/deckSvgString/copymd/wireSnapshots
     below), never `projected`. Identity when no preview is active, so a
     bet-free or preview-free doc is byte-identical to before this slice. */
  const projected = whatIfNames().length ? applyWorld(model, whatIf) : model;
  editor.setHorizons(model.horizons);
  renderWarnings(projected);
  if(!showingPlan())syncStylePicker(model);
  syncColumn(model);
  syncGroupPicker(model);
  if(showingPlan()){
    // A visible source rail still owns the draft, even without the SVG.
    if(!$('workspace').hasAttribute('data-shared-plan'))saveSource(text);
    syncAppearance(model);
    setActionsEnabled(!!model.items.length);
    return;
  }
  const liveWidth = renderWidth();
  const narrow = !!liveWidth && liveWidth < 520;
  syncBoardWindow(model);
  syncHeadline(model);
  syncAppearance(model);
  syncWhatIfChip(model);
  syncConditionalityHealth(model);
  renderInspection(projected);
  const pv = $('preview');
  if(!model.items.length){
    lastSvg = ''; paint.reset();
    pv.innerHTML = '<p class="placeholder">' + (text.trim()
      ? 'No items yet. Add lines under a NOW, NEXT or LATER header.'
      : 'Start typing, or load an example.') + '</p>';
  } else {
    const w = liveWidth;                           // number only <520, else undefined
    /* An unstyled roadmap is Grid, both live and in every export. Other views are
       explicit source choices made through the composition bar. */
    /* textBets: the TEXT-WORLD bets map (this `model`, unprojected — never
       `projected`'s) — threaded so every renderer's previewableBet() check
       reads the text's truth, not whatever world is currently previewed
       (cond-parts.js's previewableBet doc, F2). */
    /* coarse: gates whatifHitRect's a11y attrs (review F8) — an inert tabindex/
       role/aria-label on a coarse pointer promises a cycle CSS already blocks
       (style.css's pointer-events:none default) and VoiceOver would announce
       an unreachable button; the card menu's What-if… rows stay the coarse path. */
    const liveCtx = {colors: themeColors(), measure, diff: makeDiff(model), dark: isDark(), edit: true, today: todayISO(), textBets: model.bets, textModel: model, coarse: !finePointer(), boardWindow: model.style === 'board' ? boardWindowFor(model) : null};
    const nativeWidth = model.style === 'board' ? 1440 : chapterNativeWidth(model);
    // Source authoring reflows to the available stage; exports keep native width.
    // So does Fit when the reader's pane is too narrow to show the native width at the readable scale: the time grid
    // is laid out for the pane instead of being scaled below the floor (and then panned under a control that says Fit).
    const reflowFit = fitReflows(nativeWidth, narrow);
    const authorWidth = reflowFit || (!ws.collapsed() && !ws.reading() ? Math.min(nativeWidth, previewEl.clientWidth) : nativeWidth);
    let svg, fitFits = true;
    if(reflowFit){
      const layout = layoutChapter(projected, {...liveCtx, width:authorWidth});
      fitFits = !layout.wordsBreak && !(layout.titleDrop > FIT_TITLE_DROP_MAX);
      if(fitFits) svg = renderChapter(projected, {...liveCtx, width:authorWidth, layout});
      else if(svg = singleColumnFit(projected, liveCtx, authorWidth)) fitFits = true;
      else svg = renderChapter(projected, {...liveCtx, width:nativeWidth});
    } else svg = renderChapter(projected, {...liveCtx, width:narrow ? w : authorWidth});
    /* a word that cannot fit the squeezed pane is never cut: Spotlight and Register take the phone's single column at this
       width, and any other view keeps the natural width and lets the pane pan */
    if(!narrow && authorWidth < nativeWidth && svg.includes('data-words-break')) svg = singleColumnFit(projected, liveCtx, authorWidth) || renderChapter(projected, {...liveCtx, width:nativeWidth});
    syncFitNote(projected, reflowFit && !fitFits, reflowFit && !fitFits ? columnsThatFit(projected, authorWidth, liveCtx) : 0);
    fitReflowing = !!reflowFit;
    if(svg !== lastSvg){
      // drop-reorder / date edits glide cards to their new home (shared FLIP,
      // keyed data-key=title, zoom-scale-aware). Gated to drops via flipNext.
      // A what-if world flip has no flipAttr (nothing moves) — the opacity
      // capture/apply pair around paint() cross-fades what changed state.
      const zonesBefore = zoneSnapshot(pv);
      paint(svg, REVEAL, {flipAttr: flipNext ? 'data-key' : undefined, scale: ws.scale, onSwap: ws.applyZoom, mode: fadeNext ? 'fade' : undefined, flipFrom: dropChip ? new Map([[dropChip.key, dropChip.rect]]) : undefined});
      lastSvg = svg;
      drawLiveRules(pv, zonesBefore);   // a group rule that has just turned live draws itself (Spotlight on a phone)
      flipNext = false;
      previousStageWidth = previewEl.clientWidth;   // this render IS at the current width: the resize observer must not repeat it
    }
    syncInspectionMark();
  }
  sourceLink?.painted();
  clearDropChip();   // the repaint has the dragged card in its new slot (or nothing moved): the chip's job is done
  fadeNext = false;
  restoreWhatIfFocus(pv);
  clearChipFromTarget(pv);
  restoreRerenderFocus(pv);
  /* the header/verdict anatomy rides this same loop — both painters bail out
     when their strings are unchanged, so a keystroke that doesn't move a count
     costs nothing. The authored `verdict:` key (2026-08-09) overrides the
     auto ladder — resolveVerdict owns absent/off/authored, once, for every tool. */
  paintMetrics($('metrics'), model.items.length ? (model.title || 'Untitled') : '', roadmapMetrics(projected));
  const vd = roadmapVerdict(projected);
  const vv = resolveVerdict(model.verdict, {line: vd ? vd.line : '', fig: vd ? vd.fig : ''});
  paintVerdict($('verdict'), vv.line, vv.fig);
  $('verdict').parentElement.dataset.raw = model.verdict == null ? '' : String(model.verdict);
  syncDeckActions();
  setActionsEnabled(!!lastSvg);
  saveSource(text);
}
function saveSource(text){
  rememberSource('roadmap-src', text);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, 400);
}
const refresh = rafBatched(doRefresh);

const typed = debounced(refresh, 120);
/* a discrete edit (a commit, a menu pick, a drop, a view) paints at once; the debounce is for typing in the source only */
function refreshNow(){ typed.cancel(); refresh(); }
// A folded shared document only needs the original source. On the first
// authoring action, install that document as the history baseline. Keep each
// control change made in flight as its own transaction, in input order.
const linkedText = typeof initialLink?.t === 'string' ? initialLink.t : '';
const queued = [];
let loading, live, sourceLink;
function itemAt(line){
  const item = !showingPlan() && model?.items.find(it => it.srcLine === line);
  if(!item) return;
  return {
    h:item.h, label:item.title,
    start(text){
      let body = text.trimStart();
      if(item.lane) body = body.slice(item.lane.length).replace(/^\s*:\s*/, '');
      return text.length - body.replace(/^(?:\[[^\]]+\]\s*)+/, '').length;
    },
  };
}
function showHorizon({h}){
  if(model.style !== 'board' || boardWindowFor(model).indices.includes(h)) return;
  boardWindowStart = h;
  doRefresh();
}
const editor = {
  get view(){ return live?.view; },
  getText: () => live ? live.getText() : queued.at(-1) ?? linkedText,
  setHorizons(names){ live?.setHorizons(names); },
  setText(text){
    if(live) return live.setText(text);
    queued.push(text);
    loadEditor().catch(showEditorError);
  },
  undo(){
    if(live) return live.undo();
    if(!queued.length) return false;
    queued.pop();
    refreshNow();
    return true;
  },
};
function showEditorError(){
  announceExport('The source editor could not load. Open Edit source to retry.');
}
function loadEditor(){
  if(!loading) loading = import('./editor.js').then(({createEditor,linkSource}) => {
    live = createEditor({parent: $('cmhost'), doc: linkedText, onChange: typed});
    sourceLink = linkSource({editor:live, preview:previewEl, noun:'roadmap', itemAt, reveal:showHorizon,
      open:openEditor, refresh(){ typed.cancel(); doRefresh(); }});
    if(model) live.setHorizons(model.horizons);
    if(model && !queued.length) sourceLink.painted();
    wireSyntaxTry(document.querySelector('details.syntax'), live, [...KEYS.split('|'), 'links', 'column']);
    for(const text of queued.splice(0)) live.setText(text);
    return live;
  }, error => { loading = null; throw error; });
  return loading;
}
if(!linkedText || initialLink.e === 1) await loadEditor();
// One workspace. Ordinary layouts always use the existing editor, card menus
// and renderer. Only a scenario or audience preview needs its own projection.
let planning,opening;
function displayPlan({tab,view,preview,shared,count,undo,redo}){
  const area=$('workspace'), old=area.dataset.planning;
  keepView(tab);
  const mode=tab!=='Plan' ? 'review' : view==='plan' ? 'plan' : preview ? 'preview' : '';
  if(mode)area.dataset.planning=mode;
  else delete area.dataset.planning;
  area.toggleAttribute('data-shared-plan',shared);
  for(const b of $('roadnav').querySelectorAll('nav button'))
    b.setAttribute('aria-pressed',String(b.dataset.do==='tab:'+tab));
  $('proposalcount').textContent=count?' '+count:'';
  $('roadnav').querySelector('[data-do=undo]').disabled=!undo;
  $('roadnav').querySelector('[data-do=redo]').disabled=!redo;
  $('returnview').textContent='← '+$('stylepicker').querySelector('[data-do="view:'+view+'"]').textContent;
  syncStylePicker({style:view});
  if(old&&!mode)refresh();
}
async function enterPlanner(action='view:plan',line){
  if(planning)return planning.run(action,line);
  if(!sourceReady)return;
  // A second click while the lazy module loads belongs to the same workspace.
  if(opening){
    await opening;
    return planning?.run(action,line);
  }
  try{await (opening=loadPlanning(action,line));}
  finally{opening=null;}
}
async function loadPlanning(action,line){
  $('planner').disabled = true;
  $('plannerstatus').hidden = true;
  try{
    const {openPlanning} = await import('./planning/app.js');
    await loadEditor();
    planning=await openPlanning({
      display:displayPlan,
      baselines:()=>Array.from($('snapsel').options,o=>o.textContent).slice(1),
      compare(index){
        const sel=$('snapsel');
        sel.value=index;sel.dispatchEvent(new Event('change'));
        refreshNow();
      },
      status:message=>{
        $('plannerstatus').textContent=message;
        $('plannerstatus').hidden=!message;
      },
      source: editor.getText, link: planningLink, linked: !!linkedText && editor.getText() === linkedText,
      change(text){
        if(text === editor.getText()) return;
        editor.setText(text);
        // A commit is discrete. A reload during the typing debounce must
        // not prefer a stale URL over the just-accepted local revision.
        if(rememberSource('roadmap-src',text) && location.hash)
          history.replaceState(null,'',location.pathname + location.search);
        writeHash();
        refreshNow();
      },
      leave(){
        if(planningLink){ planningLink = null; writeHash(); }
      },
    },action,line);
  }catch(error){
    $('plannerstatus').textContent = error.message || 'Could not open Planner. Try again.';
    $('plannerstatus').hidden = false;
  }finally{ $('planner').disabled = false; }
}
$('roadnav').addEventListener('click',e=>{
  const op=e.target.closest('button')?.dataset.do;
  if(op && !(op==='tab:Plan'&&!planning))enterPlanner(op);
});
$('returnview').onclick=()=>enterPlanner('tab:Plan');
$('customise').onclick=()=>{ $('appearance').open=false;enterPlanner('custom'); };
const showingPlan=()=>$('workspace').hasAttribute('data-planning');
$('stylepicker').addEventListener('click',e=>{
  const op=e.target.closest('[data-do]')?.dataset.do;
  if(op && (op==='view:plan'||showingPlan())){
    e.stopImmediatePropagation();
    enterPlanner(op);
  }
});
document.querySelector('[data-act=share]').addEventListener('click',e=>{
  if(showingPlan()){e.stopPropagation();enterPlanner('share');}
});
// The original File menu and palette write to the local document. A
// shared session has its own copy until explicitly saved by the reader.
for(const [selector,op] of [['[data-shell-file] summary','file'],['#appearance summary','custom']]){
  document.querySelector(selector).addEventListener('click',e=>{
    if(!$('workspace').hasAttribute('data-shared-plan'))return;
    e.preventDefault();enterPlanner(op);
  });
}
$('railtab').addEventListener('click',e=>{
  if(showingPlan()&&$('workspace').hasAttribute('data-shared-plan')){
    e.stopImmediatePropagation();enterPlanner('source');
  }
},true);
mountTouchUndo($('zoomctl').closest('.actions'), editor);
let readingPosition;
function openEditor(){
  if(ws.collapsed() || ws.reading()) ws.setCollapsed(false);
  // The phone editor scrolls internally. Reveal the panel in the outer page
  // before CodeMirror positions the caret within it.
  if(matchMedia('(max-width: 900px)').matches) $('workspace').scrollIntoView({block:'start'});
}
const ws = initWorkspace({
  workspace: $('workspace'), tab: $('railtab'),
  preview: $('preview'), zoomHost: $('zoomctl'), autoFold: true, initialCollapsed: true,
  async focusEditor(){
    openEditor();
    const origin = document.activeElement;
    try{
      const {view} = await loadEditor();
      if(ws.collapsed() || document.activeElement !== origin) return;
      view.focus();
      view.dispatch({scrollIntoView:true});
    }catch{ showEditorError(); }
  },
  fitToFold: false, // Chapter reflows source previews; preserve type size and scroll vertically.
  collapsedLabel: 'Edit source',
  collapsedAriaLabel: 'Edit source',
  expandedLabel: 'Hide source',
  onCollapseChange(_collapsed, {auto = false} = {}){
    if(!_collapsed && !live) loadEditor().catch(showEditorError);
    if(!auto && matchMedia('(max-width: 900px)').matches){
      if(!_collapsed) readingPosition = scrollY;
      else if(readingPosition != null) scrollTo(0, readingPosition);
    }
    // A phone collapse leaves the preview unchanged; keep its live edit targets. A reader's own toggle draws in this
    // task (no frame shows the old drawing at the new width); the automatic fold happens inside a render, so it waits a frame.
    if(auto) refresh(); else doRefresh();
    /* Auto-fold is a reading safeguard, not a preference the URL should impose
       on a collaborator opening the same roadmap. Manual rail choices persist. */
    if(!auto){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); }
  },
});

/* Fresh-document handoff: encode the starter with the target tool's ordinary
   URL-state codec, then navigate. No source edit, export or background sync is
   involved; Paths remains responsible for surfacing its completion warnings. */
$('pathsstarter').addEventListener('click', async () => {
  const starter = pathsStarter;
  const revision = pathsStarterRevision;
  if(!starter) return;
  const button = $('pathsstarter');
  button.disabled = true;
  try{
    const returnTo = await handoffReturnHref('/roadmap/',
      {t:editor.getText(), ...ws.railHash()});
    const href = returnTo && await handoffHref('/paths/', {t:starter},
      handoffMeta('roadmap', 'decision-plan', model?.title || 'Roadmap', returnTo));
    /* Text can change during async compression. Refuse a stale navigation;
       the refreshed CTA represents the new eligible source. */
    if(revision !== pathsStarterRevision || starter !== pathsStarter) return;
    if(href) location.href = href;
    else $('conditionalitymsg').textContent = 'This roadmap is too large to send to Conditional plan with a safe return link.';
  } finally {
    button.disabled = false;
  }
});

// Rebuild on open so the current horizons also work as touch drag alternatives.
function itemMenu(m, srcLine, whatIfMap){
  const item = m && m.items.find(i => i.srcLine === srcLine);
  /* Resolve…: bet items only, rewrites the item's OWN [bet: …] token. `on`
     reflects the WRITTEN outcome (item.bet.outcome), never the what-if
     preview — resolving is a text edit, so it must read the text's truth. */
  const resolveRow = (item && item.bet) ? {label: 'Resolve…', submenu: [
    {label: 'paid off', on: item.bet.outcome === 'won',
      commit: {kind: 'resolvebet', line: srcLine, oldRaw: item.bet.outcome || '', value: 'won'}},
    {label: 'did not pay off', on: item.bet.outcome === 'lost',
      commit: {kind: 'resolvebet', line: srcLine, oldRaw: item.bet.outcome || '', value: 'lost'}},
    ...(item.bet.outcome ? [{label: 'reopen', on: false,
      commit: {kind: 'resolvebet', line: srcLine, oldRaw: item.bet.outcome, value: ''}}] : []),
  ]} : null;
  // Share the capsule's unresolved-bet test. What-if changes the view only.
  const whatIfName = item ? previewableBet(m && m.bets, item) : null;
  const whatIfRows = whatIfName ? [
    {label: 'What if: it pays off', on: (whatIfMap || {})[whatIfName] === 'won',
      commit: {kind: 'whatif', line: srcLine, oldRaw: '', value: 'won'}},
    {label: 'What if: it does not pay off', on: (whatIfMap || {})[whatIfName] === 'lost',
      commit: {kind: 'whatif', line: srcLine, oldRaw: '', value: 'lost'}},
    {label: 'clear preview', on: !(whatIfMap || {})[whatIfName],
      commit: {kind: 'whatif', line: srcLine, oldRaw: '', value: ''}},
  ] : [];
  /* Condition…: every item, whenever ≥1 bet is declared anywhere in the doc —
     one "if <name>" / "unless <name>" pair per declared bet, skipping the
     item's own bet (a fork can never condition on itself, same rule parse.js
     enforces on the text). "clear condition" appears only when one is set. */
  const selfBetLc = (item && item.bet) ? item.bet.name.toLowerCase() : null;
  const condNames = Object.keys(m && m.bets || {}).filter(nameLc => nameLc !== selfBetLc);
  const conditionRow = (item && condNames.length) ? {label: 'Condition…', submenu: [
    ...condNames.flatMap(nameLc => {
      const display = m.bets[nameLc].display;
      return ['if', 'unless'].map(when => ({
        label: when + ' ' + display,
        on: !!(item.cond && item.cond.name.toLowerCase() === nameLc && item.cond.when === when),
        commit: {kind: 'condition', line: srcLine, oldRaw: '', value: when + ':' + display},
      }));
    }),
    ...(item.cond ? [{label: 'clear condition', on: false,
      commit: {kind: 'clearcondition', line: srcLine, oldRaw: '', value: ''}}] : []),
  ]} : null;
  const moveRows = item ? m.horizons.map(h => ({
    label: h, on: m.horizons[item.h] === h,
    commit: {kind: 'movehorizon', line: srcLine, oldRaw: m.horizons[item.h], value: h},
  })) : [];
  // Touch equivalent of dragging the end of a dated span. An end beyond
  // the board has no checked row. Checking the last visible column would
  // let a tap on the 'current' value silently shorten the span (x6 to x4).
  // Longer spans beyond this list remain editable in source.
  const untilRows = (item && m.timeAxis && item.h < m.datedCount)
    ? m.horizons.slice(item.h, m.datedCount).map((hName, k) => ({
        label: hName,
        on: !item.spanEnd && k === Math.max(1, item.span || 1) - 1,
        commit: {kind: 'setspan', line: srcLine, oldRaw: '', value: String(k + 1)},
      }))
    : [];
  // Every Chapter item supports the same fields. Empty fields and coarse-pointer
  // cards use data-*-raw fallbacks, so supporting items need no hidden controls.
  const rows = [{label: 'Rename…', opens: 'title'}, {label: 'Show in source', commit: {kind:'source', line:srcLine}}, {label: 'Edit note…', opens: 'note'},
    {label: 'Status…', opens: 'status'}, {label: 'Needs…', panel: () => import('./needs-menu.js').then(mod => mod.needsPanel(m, item))}, {label: 'Fixed date…', opens: 'fixed'},
    {label: 'Owner…', opens: 'owner'}, {label: 'Key…', opens: 'trackerkey'}];
  if(resolveRow) rows.push(resolveRow);
  rows.push(...whatIfRows);
  if(conditionRow) rows.push(conditionRow);
  if(m && (m.style === 'register' || m.style === 'board' || m.style === 'focus'))
    rows.push({label: 'Lane…', opens: 'lane'});
  rows.push({label: 'Move to…', submenu: moveRows});
  if(untilRows.length > 1) rows.push({label: 'Runs until…', submenu: untilRows});
  rows.push({label: 'Plan this item', commit: {kind: 'plan-item', line: srcLine, oldRaw: '', value: ''}});
  rows.push({label: 'Inspect item', commit: {kind: 'inspect', line: srcLine, oldRaw: '', value: ''}});
  rows.push({label: 'Remove item', action: true, danger: true});
  return rows;
}

const eip = attachEditInPlace($('preview'), {
  kinds: {
    title: {validate: eipValidators.title, hint: 'enter a name for the item.'},
    note: {validate: eipValidators.note},
    status: {options: EDIT_STATUSES},
    /* [fixed: …] — typed any readable way, written back as ISO; empty removes it */
    fixed: {validate: v => !v.trim() || !!parseFixedDate(v), hint: 'write a date like 2027-11-30, 30 Nov 2027 or Nov 2027.', placeholder: '2027-11-30'},
    /* [owner: …] and [key: …] — an empty value removes the tag */
    owner: {validate: v => validateOwner(v), hint: 'a name, with no brackets, " -- " or " -> ".', placeholder: 'Priya'},
    trackerkey: {validate: v => validateKey(v), hint: 'one word of at most 32 characters, like LAN-101.', placeholder: 'LAN-101'},
    lane: {validate: (v) => { const s = v.trim(); return !CONFIG_KEYS.test(s) && !/[\n[\]]/.test(v) && !s.startsWith('//') && !v.includes(': '); }},
    additem: {validate: eipValidators.title},
    cardmenu: {menu: (el) => itemMenu(model, +el.dataset.line, whatIf)},
    /* the authored words edit where they read (2026-08-02) — same rewrites the
       page's headline field and config lines use, one undo step each */
    headline: {validate: v => !v.trim().startsWith('//')},
    story: {validate: v => !v.trim().startsWith('//')},
  },
  async onCommit(kind, lineNo, oldRaw, newValue, el){
    const origin = document.activeElement;
    if(!live && kind !== 'inspect' && kind !== 'whatif'){
      try{ await loadEditor(); }catch{ showEditorError(); return; }
    }
    if(kind === 'source'){
      // Dismissing an item menu may have restored its trigger while the
      // editor loaded. Respect any other focus the reader has moved to.
      if(!el.isConnected || (origin !== document.activeElement && document.activeElement !== el)) return;
      sourceLink.show(lineNo);
      return;
    }
    commitEdit(kind, lineNo, oldRaw, newValue, el);
    if(kind !== 'inspect') refreshNow();   // opening the review changes no source: nothing to repaint, and a repaint would rebuild the receipt that is taking focus
  },
});
function commitEdit(kind, lineNo, oldRaw, newValue, el){
    if(kind === 'plan-item'){ enterPlanner('item',lineNo); return; }
    if(kind === 'inspect'){ inspectItem(lineNo); return; }
    if(kind === 'headline'){ editor.setText(setHeadline(editor.getText(), newValue)); return; }
    if(kind === 'story'){ editor.setText(setStory(editor.getText(), newValue)); return; }
    if(kind === 'additem'){
      let text = editor.getText();
      /* register + board + focus only: their horizon groups are synthesised even
         when the source has no header line for them (the common default Now/Next/
         Later case where only NOW is ever written) — addItemLine can't find a line
         to anchor after, and misfiles the new item into whatever section happens to
         sit last in the file. Give the target horizon a real header first;
         ensureHorizonHeader is a no-op when the line already exists, and appending
         at the end never shifts any other item's srcLine. */
      if(model && (model.style === 'register' || model.style === 'board' || model.style === 'focus')){
        const hIdx = model.horizons.findIndex(h => h.toLowerCase() === String(el.dataset.col).toLowerCase());
        if(hIdx >= 0) text = ensureHorizonHeader(text, model, hIdx);
      }
      const {afterLine} = addItemLine(text, el.dataset.lane || null, el.dataset.col);
      const lane = el.dataset.lane;
      const lines = text.split(/\r?\n/);
      lines.splice(afterLine + 1, 0, lane ? lane + ': ' + newValue : newValue);
      editor.setText(lines.join('\n'));   // one transaction → one undo step, even when a header was inserted too
      eip.focusAt({kind: 'cardmenu', line: afterLine + 1}, {origin: el});   // focus follows the new item
      return;
    }
    if(kind === 'movehorizon'){
      const current = editor.getText();
      const change = moveCommit(current, moveHorizon(current, lineNo, newValue));
      if(change){
        flipNext = change.flip;
        editor.setText(change.text);   // one transaction → one undo step, same as drag
      }
      return;
    }
    if(kind === 'setspan'){
      /* picking the end an item already has is not an edit — committing it anyway
         would push an empty transaction onto the undo stack */
      const cur = editor.getText(), next = setSpan(cur, lineNo, +newValue);
      if(next !== cur) editor.setText(next);
      return;
    }
    if(kind === 'resolvebet'){
      const cur = editor.getText(), next = resolveBet(cur, lineNo, newValue || null);
      if(next !== cur) editor.setText(next);
      return;
    }
    if(kind === 'condition'){
      const i = newValue.indexOf(':'), when = newValue.slice(0, i), name = newValue.slice(i + 1);
      const cur = editor.getText(), next = setCondition(cur, lineNo, name, when);
      if(next !== cur) editor.setText(next);
      return;
    }
    if(kind === 'fixed' || kind === 'needsset' || kind === 'owner' || kind === 'trackerkey'){
      /* the tag writers load on first use; the edit is still one setText, so one undo step */
      import('./edit-links.js').then(({setNeeds, setFixed, setOwner, setKey}) => {
        const cur = editor.getText(), next = kind === 'fixed' ? setFixed(cur, lineNo, newValue) : kind === 'owner' ? setOwner(cur, lineNo, newValue)
          : kind === 'trackerkey' ? setKey(cur, lineNo, newValue) : setNeeds(cur, lineNo, JSON.parse(newValue));
        if(next !== cur) editor.setText(next);
      });
      return;
    }
    if(kind === 'clearcondition'){
      const cur = editor.getText(), next = clearCondition(cur, lineNo);
      if(next !== cur) editor.setText(next);
      return;
    }
    if(kind === 'whatif'){
      /* View-state only — never a text edit (spec §3): mutate the whatIf map
         directly and force the repaint the menu's own commit dispatch expects. */
      const it = model && model.items.find(i => i.srcLine === lineNo);
      if(it && it.bet) setWhatIf(it.bet.name.toLowerCase(), newValue || null);
      return;
    }
    if(newValue === '✖Remove item'){
      if(removeItemLine(editor.getText(), lineNo)) live.removeLine(lineNo);
      return;
    }
    if(kind === 'lane'){
      const next = setLane(editor.getText(), lineNo, newValue);
      if(next !== editor.getText()) editor.setText(next);
      return;
    }
    if(kind === 'note' && !oldRaw){                 // adding a note where there was none
      const next = addNote(editor.getText(), lineNo, newValue);
      if(next !== editor.getText()) editor.setText(next);
      return;
    }
    if(kind === 'status' && !oldRaw){               // setting a status where there was none
      const next = addStatus(editor.getText(), lineNo, newValue);
      if(next !== editor.getText()) editor.setText(next);
      return;
    }
    const line = live.getLine(lineNo);
    const newLine = eipApplies[kind](line, oldRaw, newValue);
    if(kind === 'title' && newLine !== line && model){
      editor.setText(renameKeepingNeeds(editor.getText(), model, lineNo, newLine, newValue));   // dependents follow, one undo step
      return;
    }
    if(newLine !== line) live.replaceLine(lineNo, newLine);
}

/* Keep the verdict handler on its own sibling root: a stage-wide handler also
   receives successful preview edits and falsely announces an unsupported kind. */
attachEditInPlace($('verdict').parentElement, {
  kinds: {
    verdict: {menu: () => verdictMenuRows(model && model.verdict)},
    verdictedit: {validate: validVerdictInput,
      placeholder: () => (model ? (roadmapVerdict(model) || {}).line : '') || ''},
  },
  onCommit(kind, lineNo, oldRaw, newValue){
    handleVerdictCommit(kind, newValue, {
      getText: () => editor.getText(), setText: t => editor.setText(t),
      configRe: new RegExp('^(' + KEYS + '|links|column)\\s*:', 'i'),
      getLine: () => (model ? (roadmapVerdict(model) || {}).line : '') || '',
    });
  },
});

/* ---------- example + import chips ---------- */
mountModelLink({getState: modelLinkState});
mountAssistantItems({tool: 'roadmap', editor, pasteHost: $('cmhost'), loadEditor,
  reset:f => f?.view ? setStyle(f.source,f.view) : undefined});   // Copy syntax for an assistant, Paste source, the unread-source line
provide({
  blank: () => { editor.setText(STARTER); ws.setCollapsed(true); },
  examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => editor.setText(ex.src)})),
  items: {'planning-archives':()=>enterPlanner('library'),'import-markdown': () => {
    ws.setCollapsed(false);
    $('importbox').classList.toggle('open');
    $('importreport').hidden = true;
    if($('importbox').classList.contains('open')){ $('importarea').focus(); loadImporter().catch(() => {}); }
  }},
});

/* ---------- exports ---------- */
/* Download SVG/PNG and Copy PNG are one picture: the current STYLE's plain, content-sized artefact
   (WYSIWYG), independent of phone reflow, the window and the slide dialog. Slides live in the dialog. */
function plainStyleSvg({dark = isDark()} = {}){
  if(!model || !model.items.length || !chapterFontsReady()) return null;
  return embedChapterFonts(renderChapter(model,{measure,diff:makeDiff(model),dark,today:todayISO()}));
}
wirePrintArtefact({getSvg: () => plainStyleSvg({dark: false}), shrinkLimit: .85});   // R1: print is the light artefact alone

/* A compact source stays a single, style-faithful 16:9 slide. A genuinely dense
   roadmap earns a complete slide set, available through the exact export preview. */
let deckCache = null;
function deckSet(){
  if(!model || !model.items.length || !chapterFontsReady()) return null;
  const titlesOnly = $('exportdetail').value === 'titles';
  const dark = isDark();
  if(deckCache?.model === model && deckCache.dark === dark && deckCache.titlesOnly === titlesOnly) return deckCache.set;
  const result = renderChapterPages(selectedModel(model),{measure,diff:makeDiff(model),dark,titlesOnly,today:todayISO()});
  const set = result.complete ? {...result,pages:result.pages.map(embedChapterFonts)} : null;
  deckCache = {model,dark,titlesOnly,set};
  return set;
}

function syncDeckActions(){
  const comparison = makeDiff(model);
  $('exportdeck').disabled = !model?.items.length;
  $('changepreview').hidden = !comparison?.any;
}
function slug(){
  return slugify(model.title, 'roadmap');
}
wireExports({
  editable: {button:$('exportmd'), tool:'roadmap', read:()=>editor.getText(), parse},
  buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng')},
  getSvg: () => plainStyleSvg(),
  slug,
});

/* ---------- multi-page 16:9 export ---------- */
let slides;
async function openSlidePreview(change = false){
  // After the first load, replace the previous slide in this same click.
  // Yielding before each open can expose the last deck to a second action.
  if(!slides){
    try{
      const {wireSlideDelivery}=await import('../assets/slide-delivery.js');
      slides ??= wireSlideDelivery();
    }catch{
      announceExport('Could not load slide export. Please try again.');
      return;
    }
  }
  const pages = deckSet()?.pages;
  $('slidezoom').hidden = !pages?.length;
  $('slidepreviewtitle').textContent = change ? 'Change deck preview' : 'Roadmap slide set';
  $('slidecopy').textContent = !pages?.length ? 'Your roadmap is preserved. Adjust the framing and try again.'
    : change ? 'The comparison slide set shows current work, change markers, dropped work and the story.'
    : $('exportdetail').value === 'titles' ? 'Every item is included. Commentary is not included.'
    : 'Every horizon, item and commentary is included.';
  slides.open({pages, slug: slug()});
}
$('changepreview').addEventListener('click', () => openSlidePreview(true));
/* clicking a chip COMMITS style: as a text edit (one transaction, one undo
   step, URL-coherent) — the doc stays the only source of truth, the normal
   refresh loop re-syncs the active chip */
const syncAppearance = wireAppearance({
  editor, refresh, getModel: () => model, pageDefault: false, dark: isDark,
  setKey: setConfigKey, colors: (m, dark) => schemeColors(m, {dark}),
});
for(const b of $('columnpicker').querySelectorAll('button')) b.addEventListener('click', () => setColumn(b.dataset.column));
$('columncustom').addEventListener('change', e => setColumn(e.target.value));
function setColumn(value){ editor.setText(setConfigKey(editor.getText(), 'column', value)); refresh(); }
/* Spotlight's side column: plain, the accent, or a colour of your own. Offered where the column is. */
function syncColumn(m){
  $('columnset').hidden = selectedStyle(m) !== 'focus';
  for(const b of $('columnpicker').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.column === (m.column || '')));
  if(document.activeElement !== $('columncustom')) $('columncustom').value = /^#/.test(m.column) ? m.column : schemeColors(m, {dark: isDark()}).rail.toLowerCase();
}
$('exportdeck').addEventListener('click',()=>showingPlan()?enterPlanner('export'):openSlidePreview());
function zoomSlide(zoom){
  $('slidezoom').setAttribute('aria-pressed', String(zoom));
  $('slidezoom').textContent = zoom ? 'Fit slide' : 'Zoom in';
  $('slidecanvas').classList.toggle('zoomed', zoom);
  $('slidecanvas').tabIndex = zoom ? 0 : -1;
}
$('slidezoom').addEventListener('click', () => zoomSlide(!$('slidecanvas').classList.contains('zoomed')));
$('slidepreviewdialog').addEventListener('close', () => zoomSlide(false));
$('exportdetail').addEventListener('change',()=>{ deckCache=null; syncDeckActions(); if($('slidepreviewdialog').open) openSlidePreview(); });
$('stylepicker').addEventListener('click', e => {
  const b = e.target.closest('[data-style]');
  // setText fires the editor's 120ms typing debounce; a chip is a single-shot edit,
  // so refresh() immediately (rafBatched → next frame) — the switch feels instant,
  // not ~150ms behind a bets-style toggle (audit 2026-07-16). The debounced pass
  // still fires and coalesces (same doc ⇒ memoised render, no flash).
  if(b){
    b.focus({preventScroll: true});              // Safari does not focus a button on click
    syncStylePicker({style: b.dataset.style});   // the pressed state moves with the press, not a frame behind the new view
    fadeNext = true;
    editor.setText(setStyle(editor.getText(), b.dataset.style)); refreshNow();
  }
});
$('boardprev').addEventListener('click', () => setBoardWindowStart(boardWindowStart - 1));
$('boardnext').addEventListener('click', () => setBoardWindowStart(boardWindowStart + 1));
$('boardjump').addEventListener('change', e => setBoardWindowStart(Number(e.target.value)));
/* By lane / By outcome — same one-transaction pattern as the style picker.
   setGroup already clears the line for the default ('lane'), so choosing it
   never writes a noise `group: lane` line into the doc. */
$('grouppicker').addEventListener('click', e => {
  const b = e.target.closest('[data-group]');
  if(b){ editor.setText(setGroup(editor.getText(), b.dataset.group)); refresh(); }
});
/* the headline field is the same act as typing `headline:` — one debounced text
   edit into the doc, so it undoes, persists and travels in the URL like the rest.
   editor.setText replaces the WHOLE doc, so a commit still pending when the user
   clicks into the editor would remap their selection and teleport the cursor —
   and a commit still pending when they hit Download would export the old deck.
   Committing on blur closes both: whatever fires the debounce afterwards finds
   the text already correct and the guard below makes it a no-op. */
function commitHeadlineNow(){
  const cur = editor.getText();
  const next = setHeadline(cur, $('headline').value);
  if(next !== cur) editor.setText(next);
}
const commitHeadline = debounced(commitHeadlineNow, 400);
$('headline').addEventListener('input', commitHeadline);
$('headline').addEventListener('blur', commitHeadlineNow);
$('headline').addEventListener('keydown', e => { if(e.key === 'Enter') commitHeadlineNow(); });
$('roadmapreceipt').addEventListener('click', event => {
  if(event.target.closest?.('[data-close-roadmap-receipt]')) clearInspection({restoreFocus:true});
});
$('copymd').addEventListener('click', () => {
  const state = modelLinkState(), doc = parse(state.t);
  if(!doc.items.length) return;
  const includeStory = !!makeDiff(doc);
  copyMarkdown({state, render: async href => (await import('./markdown.js')).roadmapToMarkdown(doc, {href, includeStory}),
    say: announceExport, copied: () => flashButton($('copymd'), 'Copied', 1500)});
});

/* ---------- snapshot wiring (shared) ---------- */
snaps = wireSnapshots({
  store: snapStore('roadmap-snaps'),
  parse,
  getSrc: () => editor.getText(),
  makeLabel: () => new Date().toISOString().slice(0, 10) +
    (model && model.title ? ' \u2014 ' + model.title.slice(0, 30) : ''),
  els: {snap: $('snap'), sel: $('snapsel'), del: $('snapdel')},
  canSnap: () => model && model.items.length,
  onChange(){ lastSvg = ''; paint.reset(); refresh(); },
});

/* ---------- markdown import ---------- */
/* The importer is fetched when the import box opens, not at first paint: most visits never paste a document. */
let importer = null;
const loadImporter = () => (importer ||= import('./import.js').catch(error => { importer = null; throw error; }));
/* What was read, and what was left out, by source line. Built with textContent: the lines quote the pasted text. */
function showImportReport(shown){
  const box = $('importreport');
  box.replaceChildren();
  const p = document.createElement('p');
  p.textContent = shown.summary;
  box.append(p);
  if(shown.lines.length){
    const ul = document.createElement('ul');
    for(const line of shown.lines){ const li = document.createElement('li'); li.textContent = line; ul.append(li); }
    box.append(ul);
  }
  const dismiss = document.createElement('button');
  dismiss.type = 'button'; dismiss.className = 'btn'; dismiss.textContent = 'Dismiss';
  dismiss.addEventListener('click', () => { box.hidden = true; });
  box.append(dismiss);
  box.hidden = false;
}
$('importgo').addEventListener('click', async () => {
  let reader;
  try{ reader = await loadImporter(); }
  catch{ showImportReport({summary: 'Could not load the importer. Reload and try again.', lines: []}); return; }
  const result = reader.importRoadmap($('importarea').value);
  showImportReport(reader.formatImportReport(result));
  const dsl = result.dsl;
  if(!result.count) return;   // nothing to replace the editor with: keep the paste so it can be fixed
  $('importbox').classList.remove('open');
  $('importarea').value = '';
  /* A Markdown copy does not carry the editor's own settings (wip, fade): an import keeps the ones already set,
     and basis too when the pasted copy has none. */
  const have = key => new RegExp('^' + key + '\\s*:', 'im').test(dsl);
  const kept = editor.getText().split('\n').filter(line => /^(wip|fade|basis)\s*:/i.test(line.trim()) && !have(line.trim().split(':')[0].toLowerCase()));
  editor.setText([...kept, dsl].join('\n'));
});

/* ---------- drag-and-drop: a drop is a text edit ---------- */
const postDragClick = createPostDragClickGuard();
let dragFrame = 0;   // pointermove only records where the pointer is; the hit test and dropline run once per frame
const drag = {armed: null, active: false, ghost: null, hover: null, srcEl: null, dropline: null,
  edge: null, edgeChip: null, pointerId: null};   // edge = the span edit gesture (left/right handle); its own mode
/* drag is a fine-pointer affordance only: on a coarse (touch) device it fights
   the narrow stack's vertical swipe-to-scroll (no auto-scroll, no drop-zone
   feedback that reads on a finger) — "Move to…" in the card menu is the phone
   path instead. Checked live (not cached) so a hybrid device's primary-pointer
   query stays current across the page's lifetime. */
const finePointer = () => matchMedia('(pointer: fine)').matches;
function cellAt(cx, cy){
  let cell = null, before = null;
  for(const el of document.elementsFromPoint(cx, cy)){
    if(before === null && el.matches && el.matches('#preview svg g[data-line]')){
      before = +el.dataset.line;
    }
    if(el.matches && el.matches('#preview svg rect[data-cell]')){ cell = el; break; }
  }
  if(!cell) return null;
  const [h, lane] = cell.dataset.cell.split('|');
  /* a spanning card paints over columns it does not START in, so the g[data-line]
     found here may belong to another cell entirely — moveItem trusts beforeLine
     blindly, and would misfile the drop into the span's start column */
  if(before !== null){
    const b = model && model.items.find(i => i.srcLine === before);
    if(!b || b.h !== +h || b.lane !== lane) before = null;
  }
  return {el: cell, h: +h, lane, beforeLine: before};
}
/* register: the drop target is a horizon BAND; the item keeps its own lane.
   The band is painted UNDER its rows (A2), so it's found by digging the
   elementsFromPoint stack — same idiom as cellAt, not "on top" like a normal
   hit target. */
function hbandAt(cx, cy){
  for(const el of document.elementsFromPoint(cx, cy))
    if(el.matches && el.matches('#preview svg rect[data-hdrop]')) return +el.dataset.hdrop;
  return null;
}
/* the horizon-band drag serves the live band-compositions (register + board +
   focus) and only when EXPLICITLY selected — a plain doc renders the chart, whose
   drag is the lane×horizon cell path (cellAt), not the band path. Lockstep with
   doRefresh (focus drags rail↔hero via its own data-hdrop bands, same mechanism). */
const inBandView = () => model && (model.style === 'register' || model.style === 'board' || model.style === 'focus');
function clearHover({keepDropline = false} = {}){
  if(drag.hover){
    drag.hover.el.setAttribute('fill', 'transparent');
    drag.hover = null;
  }
  if(drag.dropline){
    if(keepDropline) drag.dropline.style.display = 'none';   // one element per gesture, moved rather than recreated
    else{ drag.dropline.remove(); drag.dropline = null; }
  }
}
/* the accent is read once per gesture, not on every pointermove */
function dragTint(){
  if(drag.tint === undefined){
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    drag.tint = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent + '10' : 'transparent';
  }
  return drag.tint;
}
/* where the card would land: above the before-card, or under the cell's last card */
function positionDropline(cell, srcLine){
  const pv = $('preview');
  const pvRect = pv.getBoundingClientRect();
  let anchor = null, above = true;
  if(cell.beforeLine !== null && cell.beforeLine !== srcLine){
    anchor = pv.querySelector('g[data-line="' + cell.beforeLine + '"]');
  } else if(model){
    const cellLines = model.items
      .filter(i => i.h === cell.h && i.lane === cell.lane && i.srcLine !== srcLine)
      .map(i => i.srcLine);
    if(cellLines.length){
      anchor = pv.querySelector('g[data-line="' + Math.max(...cellLines) + '"]');
      above = false;
    }
  }
  const ref = anchor ? anchor.getBoundingClientRect() : cell.el.getBoundingClientRect();
  const yEdge = anchor ? (above ? ref.top - 5 : ref.bottom + 3) : ref.top + 6;
  let line = drag.dropline;
  if(!line){
    line = document.createElement('div');
    line.className = 'dropline';
    pv.appendChild(line);
    drag.dropline = line;
  }
  line.style.display = '';
  line.style.left = (ref.left - pvRect.left + pv.scrollLeft) + 'px';
  line.style.top = (yEdge - pvRect.top + pv.scrollTop) + 'px';
  line.style.width = ref.width + 'px';
}
/* After a drop the dragged card is never drawn back in its old slot: the source stays hidden and the drag chip stays up until the
   repaint, and the card then glides from where the chip was released. */
let dropChip = null;
function clearDropChip(){
  if(!dropChip) return;
  dropChip.ghost.remove();
  if(dropChip.srcEl.isConnected) dropChip.srcEl.style.opacity = '';
  dropChip = null;
}
function endDrag({keepForDrop = false} = {}){
  clearHover();
  if(keepForDrop && drag.ghost && drag.srcEl){
    dropChip = {key: drag.armed.title.toLowerCase().replace(/\s+/g, ' ').trim(), rect: drag.ghost.getBoundingClientRect(), ghost: drag.ghost, srcEl: drag.srcEl};
    drag.srcEl.style.opacity = '0';
    setTimeout(clearDropChip, 800);
  } else {
    if(drag.ghost) drag.ghost.remove();
    if(drag.srcEl) drag.srcEl.style.opacity = '';
  }
  if(drag.edgeChip) drag.edgeChip.remove();
  document.body.style.cursor = '';
  drag.armed = null; drag.active = false; drag.ghost = null; drag.srcEl = null;
  drag.edge = null; drag.edgeChip = null; drag.pointerId = null;   // a cancelled edge must not leave the mode armed
  drag.tint = undefined; drag.pt = null;
  if(dragFrame){ cancelAnimationFrame(dragFrame); dragFrame = 0; }
}
/* (FLIP glide migrated to the shared motion.js applyFlip — keyed data-key=title,
   zoom-scale-aware; triggered via flipNext on a drop, see doRefresh.) */
$('preview').addEventListener('pointerdown', e => {
  postDragClick.clear();
  if(!finePointer()) return;   // coarse pointers use the card menu's Move to… / Runs until… rows
  if(e.button !== 0) return;
  /* a pointerup lost outside the window (drag off-screen, alt-tab mid-gesture) can
     leave a mode armed; starting a new gesture always begins from a clean slate */
  endDrag();
  /* the edge gesture, checked FIRST: the handle rects are siblings painted AFTER
     (never children of) the card's own <g>, so this can never be confused with
     the card-body drag below. No ghost, no dropline — an edge is not a card move. */
  const edgeEl = e.target.closest && e.target.closest('[data-span-edge]');
  if(edgeEl){
    e.preventDefault();
    drag.edge = {side: edgeEl.dataset.spanEdge, line: +edgeEl.dataset.line};
    drag.pointerId = e.pointerId;
    document.body.style.cursor = 'col-resize';
    return;
  }
  /* the what-if capsule: checked next, same sibling discipline as the edge
     handle above — never armed as a drag (the click/keydown listeners below
     do the actual cycling). */
  if(e.target.closest && e.target.closest('[data-whatif]')) return;
  const g = e.target.closest && e.target.closest('#preview svg g[data-line]');
  if(!g) return;
  const item = model && model.items.find(i => i.srcLine === +g.dataset.line);
  if(!item) return;
  e.preventDefault();   // no text selection while dragging
  drag.armed = {line: +g.dataset.line, title: item.title, x: e.clientX, y: e.clientY};
  drag.pointerId = e.pointerId;
  drag.srcEl = g;
});
window.addEventListener('pointermove', e => {
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  if(drag.edge){
    /* no re-render during the gesture — cards must not jump under the cursor.
       Highlight the target column band (the same hover mechanism the card drag
       uses) and float a live range chip; the edit commits once, on release, and
       the shipped FLIP glides the result into place afterwards. */
    clearHover();
    const cell = cellAt(e.clientX, e.clientY);
    const it = model && model.items.find(i => i.srcLine === drag.edge.line);
    if(cell){
      cell.el.setAttribute('fill', dragTint());
      drag.hover = cell;
    }
    if(!drag.edgeChip){
      const chip = document.createElement('div');
      chip.className = 'spanchip';
      document.body.appendChild(chip);
      drag.edgeChip = chip;
    }
    if(it && cell){
      const span = Math.max(1, cell.h - it.h + 1);
      drag.edgeChip.textContent = drag.edge.side === 'r'
        ? it.title + ' → ' + span + ' col' + (span === 1 ? '' : 's')
        : it.title + ' from ' + model.horizons[cell.h];
    }
    drag.edgeChip.style.left = (e.clientX + 12) + 'px';
    drag.edgeChip.style.top = (e.clientY + 14) + 'px';
    return;
  }
  if(!drag.armed) return;
  if(!drag.active){
    if(Math.hypot(e.clientX - drag.armed.x, e.clientY - drag.armed.y) < 4) return;
    drag.active = true;
    const ghost = document.createElement('div');
    ghost.className = 'dragghost';
    ghost.textContent = drag.armed.title;
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    drag.srcEl.style.opacity = '0.3';
    document.body.style.cursor = 'grabbing';
  }
  drag.ghost.style.left = (e.clientX + 12) + 'px';
  drag.ghost.style.top = (e.clientY + 14) + 'px';
  drag.pt = {x: e.clientX, y: e.clientY};
  if(!dragFrame) dragFrame = requestAnimationFrame(dragStep);
});
function dragStep(){
  dragFrame = 0;
  if(!drag.active || !drag.pt) return;
  const {x, y} = drag.pt;
  clearHover({keepDropline: true});
  if(inBandView()){
    /* register/board: no drop-line (there's no lane/order to preview — the row
       keeps its own lane and lands at the end of the target horizon), just the
       band highlight. */
    const h = hbandAt(x, y);
    if(h !== null){
      const band = document.querySelector('#preview svg rect[data-hdrop="' + h + '"]');
      band.setAttribute('fill', dragTint());
      drag.hover = {el: band, h, lane: null};
    }
  } else {
    const cell = cellAt(x, y);
    if(cell){
      cell.el.setAttribute('fill', dragTint());
      drag.hover = cell;
      positionDropline(cell, drag.armed.line);
    }
  }
}
/* an item dropped into an undated column loses its span there: an undated column has no length */
function dropIntoUndated(text, line, h){
  return model && model.timeAxis && h >= model.datedCount ? setSpan(text, line, 1) : text;
}
window.addEventListener('pointerup', e => {
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  if(drag.edge){
    const edge = drag.edge;
    const cell = cellAt(e.clientX, e.clientY);
    endDrag();
    postDragClick.arm($('preview').contains(e.target));
    if(!cell || !model) return;
    const it = model.items.find(i => i.srcLine === edge.line);
    /* a span never enters an undated column: the end stops at the last dated one */
    const targetH = cell ? Math.min(cell.h, model.timeAxis ? model.datedCount - 1 : cell.h) : null;
    if(it && targetH !== null && !(model.timeAxis && it.h >= model.datedCount)){
      const next = edge.side === 'r'
        ? setSpan(editor.getText(), it.srcLine, targetH - it.h + 1)   // setSpan clamps at 1
        : setSpanStart(editor.getText(), it.srcLine, targetH, model);
      if(next !== editor.getText()){ flipNext = true; editor.setText(next); refreshNow(); }
    }
    return;
  }
  if(!drag.armed) return;
  const wasActive = drag.active;
  const src = drag.armed.line;
  const it = model && model.items.find(i => i.srcLine === src);
  let target = null;
  if(wasActive && inBandView() && it){
    const h = hbandAt(e.clientX, e.clientY);
    if(h !== null && h !== it.h) target = {h, lane: it.lane, beforeLine: null};   // keep the row's own lane
  } else if(wasActive){
    const cell = cellAt(e.clientX, e.clientY);
    if(cell) target = {h: cell.h, lane: cell.lane, beforeLine: cell.beforeLine === src ? null : cell.beforeLine};
  }
  endDrag({keepForDrop: !!target && !!model});
  postDragClick.arm(wasActive && $('preview').contains(e.target));
  if(!target || !model) return;
  if(inBandView()){
    /* the target horizon may have no header line yet (a synthesised empty
       group in the default Now/Next/Later doc) — moveItem needs one to
       anchor on; re-parse because the header may be new, but existing
       srcLines are unshifted (ensureHorizonHeader appends at the END), so
       `src` stays valid. */
    const t = ensureHorizonHeader(editor.getText(), model, target.h);
    const m2 = parse(t);
    const r = moveItem(t, m2, src, target);
    if(!r){ clearDropChip(); return; }
    flipNext = true;
    editor.setText(dropIntoUndated(r.text, r.cursorLine, target.h));
    refreshNow();
    return;
  }
  const r = moveItem(editor.getText(), model, src, target);
  if(!r){ clearDropChip(); return; }
  flipNext = true;   // the post-drop re-render captures + glides cards into place (shared FLIP)
  editor.setText(dropIntoUndated(r.text, r.cursorLine, target.h));   // one transaction → one undo step
  refreshNow();
});
window.addEventListener('keydown', e => {
  if(e.key !== 'Escape') return;
  if(e.defaultPrevented) return;
  if(!document.querySelector('.eip-input,.eip-pop') && inspectedIdentity){
    e.preventDefault();
    clearInspection({restoreFocus:true});
    return;
  }
  if(drag.armed || drag.edge) endDrag();
});
/* the browser can claim the gesture mid-drag (scroll/gesture) → clean up the
   ghost + dropline instead of stranding them until the next pointerup */
window.addEventListener('pointercancel', e => {
  if(!drag.armed && !drag.edge) return;
  if(drag.pointerId !== null && e.pointerId !== drag.pointerId) return;
  postDragClick.clear();
  endDrag();
});
/* No element ever calls setPointerCapture here (move/up live on window, not
   the dragged element), so a lostpointercapture listener never fires — it's
   dead. A release outside the browser window during a drag delivers no
   pointerup to this page at all; the pointerdown-time endDrag() above is a
   lazy fallback (clears on the NEXT gesture) but can leave a ghost/dropline
   stuck on screen indefinitely until then. window losing focus is the signal
   we actually get in that case — clear proactively instead of waiting. */
window.addEventListener('blur', () => {
  if(!drag.armed && !drag.edge) return;
  postDragClick.clear();
  endDrag();
});
$('preview').addEventListener('click', e => {
  if(postDragClick.consume()){ e.preventDefault(); e.stopPropagation(); }
}, true);

/* the focus lens: a rail header (data-lens="<horizon>") commits focus:<horizon> —
   a plain click, not edit-in-place, so it needs its own handler + keyboard mirror
   (eip's Enter/Space shell only fires for [data-edit], and the header carries
   neither [data-edit] nor sits inside a [data-menu] cardmenu group, so there is no
   collision with either). The capture-phase post-drag click guard above still
   guards a drag-ended click — it stops the event before it ever reaches this
   bubble-phase listener, same as it already does for edit-in-place. */
function commitLens(name){
  const cur = editor.getText(), next = setFocus(cur, name);
  if(next !== cur) editor.setText(next);   // guard: naming the current hero is a no-op
}
$('preview').addEventListener('click', e => {
  const lens = e.target.closest && e.target.closest('[data-lens]');
  if(lens){ e.preventDefault(); commitLens(lens.dataset.lens); }
}, false);
$('preview').addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const lens = e.target.closest && e.target.closest('[data-lens]');
  if(lens){ e.preventDefault(); commitLens(lens.dataset.lens); }
});

/* the what-if capsule (A4): same shape as data-lens above — a plain click,
   not edit-in-place (the sibling hit rect carries no [data-edit], precisely
   so eip's own closest('[data-edit]') never resolves it to the cardmenu
   ancestor — see cond-parts.js's whatifHitRect comment). Keyboard mirrors
   the lens pattern too: tabindex/role live on the rect itself (render.js/
   render-*.js), Enter/Space cycles regardless of pointer type — only the
   CLICK path is fine-pointer-only (CSS `pointer-events` gates that in
   style.css, coarse taps land on the card instead). */
$('preview').addEventListener('click', e => {
  const wi = e.target.closest && e.target.closest('[data-whatif]');
  if(wi){ e.preventDefault(); cycleWhatIf(wi.dataset.whatif, false, wi.dataset.zone, wi); }
}, false);
$('preview').addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const wi = e.target.closest && e.target.closest('[data-whatif]');
  if(wi){ e.preventDefault(); cycleWhatIf(wi.dataset.whatif, true, wi.dataset.zone, wi); }
});

/* ---------- theme change → re-render ---------- */
/* A re-render that the reader did not ask for (a theme change, a pane that changed width while Fit lays the grid out
   for it) swaps the SVG and would drop keyboard focus to <body>. The focused element is remembered by what it is, not
   where it is, and the same element in the new markup takes focus back (restoreRerenderFocus, after the paint). */
let pendingRerenderFocus = null;
const focusKey = el => el.tagName + '|' + [...el.attributes].filter(a => a.name.startsWith('data-') || a.name === 'aria-label' || a.name === 'role')
  .map(a => a.name + '=' + a.value).sort().join('|');
function rerender(){
  const ae = document.activeElement;
  if(ae && ae !== previewEl && previewEl.contains(ae)) pendingRerenderFocus = focusKey(ae);
  lastSvg = ''; paint.reset(); refresh();
}
function restoreRerenderFocus(pv){
  if(!pendingRerenderFocus) return;
  const key = pendingRerenderFocus; pendingRerenderFocus = null;
  if(pv.contains(document.activeElement)) return;
  [...pv.querySelectorAll('[tabindex],[data-whatif],a[href],button')].find(el => focusKey(el) === key)?.focus({preventScroll: true});
}
onThemeChange(rerender);

/* ---------- narrow-bucket resize: re-render only when the bucket flips ---------- */
watchNarrowBucket(previewEl, rerender);
new ResizeObserver(() => {
  const widthChanged = previewEl.clientWidth !== previousStageWidth;
  previousStageWidth = previewEl.clientWidth;
  const reflowNow = !!(model && fitReflows(model.style === 'board' ? 1440 : chapterNativeWidth(model), renderWidth() < 520 && !!renderWidth()));
  const capacityChanged = model?.style === 'board' && boardCapacity(model) !== boardCapacityLast;
  // Inspector margins only change zoom in reading view. Replacing the SVG
  // there would detach the card that regains focus when its receipt closes.
  if((widthChanged && (!ws.collapsed() && !ws.reading() || fitReflowing)) || reflowNow !== fitReflowing || capacityChanged) rerender();
}).observe(previewEl);

/* ---------- boot: hash > localStorage > empty ---------- */
async function prepareTypography(){
  /* a normal load never shows a loading note: only a slow one does */
  const slow = setTimeout(() => { delete $('fontstatus').dataset.failed;$('fontstatus').hidden = false; }, 800);
  try{ await loadChapterFonts(); clearTimeout(slow); $('fontstatus').hidden=true; refresh(); }
  catch(error){ clearTimeout(slow); $('fontstatus').dataset.failed='';$('fontstatus').hidden=false; $('fontmessage').textContent='The fonts did not load. Retry to draw and export the roadmap with the correct typeface.'; setActionsEnabled(false); }
}
$('retryfonts').addEventListener('click',prepareTypography);
prepareTypography();
(async function(){
  let text = '';
  const state = initialLink;
  if(state && typeof state.t === 'string'){
    text = state.t;
    inboundHandoff = validHandoffMeta(state.x, {from:'paths', kind:'delivery-projection'});
    if(inboundHandoff?.returnTo){
      $('handofftitle').textContent = 'Delivery projection from ' + (inboundHandoff.label || 'Conditional plan');
      $('handoffreturn').href = inboundHandoff.returnTo;
      $('handoffstrip').hidden = false;
    }
    ws.restoreRail(state.e);
    if(Number.isInteger(state.b)) boardWindowStart = state.b;
  } else if(location.hash && location.hash.length > 1){
    /* legacy links: hash is the raw base64 source text */
    try{ text = decodeURIComponent(escape(atob(location.hash.slice(1)))); }catch(e){}
  }
  const linked = text !== '';
  if(!text){
    try{ text = localStorage.getItem('roadmap-src') || ''; }catch(e){}
  }
  snaps.refresh();
  if(snaps.current()) await loadDiffer().catch(() => {});
  sourceReady = true;
  $('planner').disabled = false;
  if(!linked) unreadableLink(!!text);
  if(text){
    if(!linkedText) editor.setText(text);
    adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked);
    refreshNow();
    if(planningLink) enterPlanner('shared');
  }else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
  if(chosenTab && !planningLink) enterPlanner('tab:' + chosenTab);
})();
